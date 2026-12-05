import { InprocAgent, boot } from '../../support/inproc-mcp';
import { contentText, type ItemDetail, type ItemOut } from '../../support/mcp';
import { STRIPPED, allStrings, hasStripped } from '../../support/untrusted';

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
