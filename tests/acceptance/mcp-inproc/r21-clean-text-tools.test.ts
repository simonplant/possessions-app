import { InprocAgent, boot } from '../../support/inproc-mcp';
import { contentText, type ItemDetail, type ItemOut } from '../../support/mcp';
import { ENGLAND, SCOTLAND, STRIPPED, allStrings, hasStripped } from '../../support/untrusted';

// R21 through MCP (plan-w3.md, Untrusted text): stored text is cleaned on output, in structuredContent
// and in the text content; an error quoting agent input quotes it cleaned.

const TAGS = Array.from({ length: 0x1a }, (_, i) => String.fromCodePoint(0xe0041 + i)).join('');
const PAYLOAD = `Lamp${TAGS}\u{E007F}​﻿\u007F`;

let agent: InprocAgent;
let itemId: string;
beforeAll(async () => {
  await boot({
    NEXT_PUBLIC_APP_URL: 'https://inventory.inproc.example',
    MCP_RATE_LIMIT_PER_MINUTE: '100000',
  });
  agent = await InprocAgent.connect();
  itemId = (await agent.ok<{ items: ItemOut[] }>('add_items', { items: [{ name: PAYLOAD }] }))
    .items[0].id;
});
afterAll(async () => {
  await agent?.close();
});

const payloadChars = [...new Set([...PAYLOAD.slice(4)])];
const holdsPayload = (s: string) => payloadChars.some((c) => s.includes(c));

describe('R21 a name carrying tag, zero-width, BOM and DEL characters reads back as "Lamp"', () => {
  test('R21 search_items', async () => {
    const r = await agent.call('search_items', {});
    const items = (r.structuredContent as { items: ItemOut[] }).items;
    expect(items.map((i) => ({ id: i.id, name: i.name }))).toEqual([{ id: itemId, name: 'Lamp' }]);
    expect(allStrings(r.structuredContent).filter(hasStripped)).toEqual([]);
    const text = contentText(r);
    expect(text).toContain('Lamp');
    expect(holdsPayload(text)).toBe(false);
  });

  test('R21 get_item', async () => {
    const r = await agent.call('get_item', { itemId });
    expect((r.structuredContent as ItemDetail).name).toBe('Lamp');
    expect(allStrings(r.structuredContent).filter(hasStripped)).toEqual([]);
    const text = contentText(r);
    expect(text).toContain('Lamp');
    expect(holdsPayload(text)).toBe(false);
  });
});

describe('R21 R9 an unknown argument key carrying bidi and tag characters', () => {
  const KEY = `col‮or⁦x\u{E0041}\u{E0042}​‏`;
  const hostile = [...new Set([...KEY].filter((c) => STRIPPED.includes(c)))];

  test('R21 → INVALID_INPUT whose message and text content hold none of them', async () => {
    const e = await agent.err('get_item', { itemId, [KEY]: 1 });
    expect(e.code).toBe('INVALID_INPUT');
    expect(hostile.filter((c) => e.message.includes(c))).toEqual([]);
    expect(hostile.filter((c) => contentText(e.raw).includes(c))).toEqual([]);
    expect(allStrings(e.raw.structuredContent).filter(hasStripped)).toEqual([]);
  });
});

describe('R21 text cleanText keeps reads back unchanged', () => {
  const ZWNJ = String.fromCodePoint(0x200c);
  const ZWJ = String.fromCodePoint(0x200d);
  const PERSIAN = `می${ZWNJ}خواهم`;
  const FAMILY = String.fromCodePoint(0x1f468) + ZWJ + String.fromCodePoint(0x1f469);

  test('R21 a Persian name with U+200C, a ZWJ sequence and subdivision flags round-trip through add_items and get_item', async () => {
    const description = `${FAMILY} ${ENGLAND} ${SCOTLAND}`;
    const added = await agent.ok<{ items: ItemOut[] }>('add_items', {
      items: [{ name: PERSIAN, description }],
    });
    const r = await agent.call('get_item', { itemId: added.items[0].id });
    const item = r.structuredContent as ItemDetail;
    expect({ name: item.name, description: item.description }).toEqual({
      name: PERSIAN,
      description,
    });
    expect(added.items[0].name).toBe(PERSIAN);
    expect(contentText(r)).toContain(PERSIAN);
  });

  test('R21 free-standing tag characters are stripped while the flag beside them is kept', async () => {
    const stray = String.fromCodePoint(0xe0041, 0xe0042);
    const added = await agent.ok<{ items: ItemOut[] }>('add_items', {
      items: [{ name: `Mug ${ENGLAND}${stray}`, description: `${stray}Tea ${ENGLAND}` }],
    });
    const item = await agent.ok<ItemDetail>('get_item', { itemId: added.items[0].id });
    expect({ name: item.name, description: item.description }).toEqual({
      name: `Mug ${ENGLAND}`,
      description: `Tea ${ENGLAND}`,
    });
  });
});

// plan-w3.md, Untrusted text: an error quoting an agent-supplied key quotes it cleaned and capped at 64
// characters, or as `(unprintable key)` when nothing printable is left.
// inferred (brief): the message carries an `allowed:` hint naming the tool's arguments.
describe('R21 R9 an unknown argument key is quoted cleaned, capped, with the allowed hint', () => {
  const longestRun = (s: string, c: string) =>
    Math.max(0, ...(s.match(new RegExp(`${c}+`, 'g')) ?? []).map((m) => m.length));

  test('R21 a bidi-wrapped key is quoted cleaned', async () => {
    const key = `${String.fromCodePoint(0x202e)}colo${String.fromCodePoint(0x200b)}ur`;
    const e = await agent.err('get_item', { itemId, [key]: 1 });
    expect({ code: e.code, quoted: e.message.includes('colour') }).toEqual({
      code: 'INVALID_INPUT',
      quoted: true,
    });
  });

  test.each([
    ['a 2000-character key', 'Q'.repeat(2000)],
    ['a 100-character key behind a bidi override', String.fromCodePoint(0x202e) + 'Q'.repeat(100)],
  ])('R21 %s is quoted at most 64 characters, the allowed hint intact', async (_l, key) => {
    const e = await agent.err('get_item', { itemId, [key]: 1 });
    const hint = e.message.indexOf('allowed:');
    expect({
      code: e.code,
      quoted: longestRun(e.message, 'Q') > 0,
      capped: longestRun(e.message, 'Q') <= 64,
      hint: hint >= 0,
      names: hint >= 0 && e.message.slice(hint).includes('itemId'),
      text: contentText(e.raw).includes('allowed:'),
    }).toEqual({
      code: 'INVALID_INPUT',
      quoted: true,
      capped: true,
      hint: true,
      names: true,
      text: true,
    });
  });

  // inferred: the cap is 64, not smaller: a key of 2000 printable characters keeps exactly 64.
  test('R21 a 2000-character key is quoted to exactly 64 characters', async () => {
    const e = await agent.err('get_item', { itemId, ['Q'.repeat(2000)]: 1 });
    expect(longestRun(e.message, 'Q')).toBe(64);
  });

  test.each([
    ['bidi and zero-width only', String.fromCodePoint(0x202e, 0x200b, 0x2066, 0xfeff)],
    ['free-standing tag characters only', String.fromCodePoint(0xe0041, 0xe0042, 0xe007f)],
    ['controls and private use only', String.fromCodePoint(0x7f, 0x85, 0xe000)],
  ])('R21 a key of %s is quoted as (unprintable key)', async (label, key) => {
    const e = await agent.err('get_item', { itemId, [key]: 1 });
    expect({
      label,
      code: e.code,
      quoted: e.message.includes('(unprintable key)'),
      leaked: [...key].filter((c) => e.message.includes(c)),
    }).toEqual({ label, code: 'INVALID_INPUT', quoted: true, leaked: [] });
  });
});
