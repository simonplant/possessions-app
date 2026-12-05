import fc from 'fast-check';
import { cleanText } from '@/mcp/present';
import { ENGLAND, SCOTLAND, STRIPPED, hasStripped, strip, units } from '../support/untrusted';

// R21: cleanText (src/mcp/present.ts, plan-w3.md "Untrusted text") strips control (Cc, DEL included)
// except \n and \t, format (Cf) except U+200C, U+200D and tag characters inside a U+1F3F4 … U+E007F flag
// sequence, private-use, unassigned and U+2028/U+2029, then caps the length (255 for names and
// filenames, 2 000 for other text). The oracle is tests/support/untrusted.ts.

// inferred: the signature is cleanText(text: string, max: number): string; the cap counts UTF-16 code
// units (String.length) and truncates without an ellipsis, never splitting a surrogate pair and never
// leaving part of a flag sequence's tags (the output stays clean, so cleaning is idempotent).
const clean = cleanText as (text: string, max: number) => string;

const ZWNJ = '‌';
const ZWJ = '‍';
const BLACK_FLAG = '\u{1F3F4}';

const ordinary = fc.constantFrom(
  'a',
  'Z',
  '7',
  ' ',
  '›',
  'é',
  '中',
  '😀',
  '\n',
  '\t',
  '.',
  '"',
  '<',
  ZWJ,
  ZWNJ,
  `\u{1F468}${ZWJ}\u{1F469}`,
  'می',
  BLACK_FLAG,
  ENGLAND,
  SCOTLAND
);
/** Any Unicode scalar value: every class the rule names, and everything it keeps. */
const anyScalar = fc
  .integer({ min: 0, max: 0x10ffff })
  .filter((cp) => cp < 0xd800 || cp > 0xdfff)
  .map((cp) => String.fromCodePoint(cp));
const text = fc
  .array(
    fc.oneof(
      { weight: 3, arbitrary: ordinary },
      { weight: 1, arbitrary: fc.constantFrom(...STRIPPED) },
      { weight: 1, arbitrary: anyScalar }
    ),
    {
      maxLength: 400,
    }
  )
  .map((cs) => cs.join(''));
const cap = fc.constantFrom(255, 2000, 1, 10, 14);

/** Length of the longest prefix of `s` made of whole units (code points, flag sequences) within `max`. */
const wholeUnitPrefix = (s: string, max: number) => {
  let n = 0;
  for (const u of units(s)) {
    if (n + u.text.length > max) break;
    n += u.text.length;
  }
  return n;
};

describe('R21 property: cleanText', () => {
  test('R21 output holds no stripped-class character; \\n, \\t, U+200C, U+200D and flags survive', () => {
    const kept = (x: string) =>
      [...x].filter((c) => c === '\n' || c === '\t' || c === ZWJ || c === ZWNJ).length;
    const flags = (x: string) =>
      units(x)
        .filter((u) => u.flag)
        .map((u) => u.text);
    fc.assert(
      fc.property(text, (s) => {
        const out = clean(s, 2000);
        expect(hasStripped(out)).toBe(false);
        expect(kept(out)).toBe(kept(s));
        expect(flags(out)).toEqual(flags(s));
      }),
      { seed: 2121, numRuns: 500 }
    );
  });

  test('R21 under the cap, output is the input with exactly the stripped characters removed', () => {
    fc.assert(
      fc.property(text, (s) => {
        expect(clean(s, 2000)).toBe(strip(s));
      }),
      { seed: 2122, numRuns: 500 }
    );
  });

  test('R21 the cap: output is a prefix of the stripped input, at most max long', () => {
    fc.assert(
      fc.property(text, cap, (s, max) => {
        const out = clean(s, max);
        const stripped = strip(s);
        expect(out.length).toBeLessThanOrEqual(max);
        expect(stripped.startsWith(out)).toBe(true);
        expect(hasStripped(out)).toBe(false);
        // Only a unit straddling the cap (a surrogate pair, a flag sequence) is dropped.
        expect(out.length).toBeGreaterThanOrEqual(wholeUnitPrefix(stripped, max));
      }),
      { seed: 2123, numRuns: 500 }
    );
  });

  test('R21 idempotent', () => {
    fc.assert(
      fc.property(text, cap, (s, max) => {
        const once = clean(s, max);
        expect(clean(once, max)).toBe(once);
      }),
      { seed: 2124, numRuns: 500 }
    );
  });

  test.each([
    ['right-to-left override', 'Drill‮gnp.exe', 'Drillgnp.exe'],
    ['isolates and marks', '⁦a⁩‎b‏c؜', 'abc'],
    ['C0 controls but not \\n \\t', 'a\u0000b\u0007c\rd\ne\tf\u001B', 'abcd\ne\tf'],
    ['C1 controls', 'x\u0080y\u0085z\u009F', 'xyz'],
    ['DEL', 'a\u007Fb', 'ab'],
    ['zero-width characters, non-joiner and joiner kept', 'a​b‌c‍d⁠e', 'ab‌c‍de'],
    ['Persian with a non-joiner unchanged', 'می‌خواهم', 'می‌خواهم'],
    ['Devanagari with a joiner unchanged', 'क्‍ष', 'क्‍ष'],
    ['BOM and soft hyphen', '﻿Lamp­', 'Lamp'],
    ['tag characters', 'Lamp\u{E0001}\u{E0041}\u{E0042}\u{E007F}', 'Lamp'],
    ['England flag unchanged', `Mug ${ENGLAND}`, `Mug ${ENGLAND}`],
    ['two subdivision flags unchanged', `${ENGLAND}${SCOTLAND}`, `${ENGLAND}${SCOTLAND}`],
    [
      'flag kept, free-standing tags after it stripped',
      `${ENGLAND}\u{E0041}\u{E0042}x`,
      `${ENGLAND}x`,
    ],
    ['tags after another emoji stripped', '\u{1F600}\u{E0067}\u{E0062}\u{E007F}', '\u{1F600}'],
    [
      'unterminated flag: tags stripped, black flag kept',
      '\u{1F3F4}\u{E0067}\u{E0062}x',
      '\u{1F3F4}x',
    ],
    ['private use', 'abc\u{F0000}d\u{10FFFD}', 'abcd'],
    ['unassigned and noncharacters', 'a͸b﷐c￿d', 'abcd'],
    ['line and paragraph separators', 'a b c', 'abc'],
    [
      'emoji ZWJ sequence unchanged',
      '\u{1F468}‍\u{1F469}‍\u{1F467}',
      '\u{1F468}‍\u{1F469}‍\u{1F467}',
    ],
    ['plain text unchanged', 'Home › Garage › Bin 3', 'Home › Garage › Bin 3'],
  ])('R21 %s', (_l, input, expected) => {
    expect(clean(input, 255)).toBe(expected);
  });

  test.each([
    [255, 'x'.repeat(300), 255],
    [2000, 'y'.repeat(2500), 2000],
    [2000, 'z'.repeat(2000), 2000],
  ])('R21 cap %i', (max, input, length) => {
    expect(clean(input, max)).toHaveLength(length);
  });

  // inferred: a flag sequence straddling the cap is not cut into a black flag with stray tags.
  test('R21 a cap inside a flag sequence leaves no tag characters', () => {
    const out = clean(`ab${ENGLAND}`, 6);
    expect(hasStripped(out)).toBe(false);
    expect(`ab${ENGLAND}`.startsWith(out)).toBe(true);
    expect(clean(out, 6)).toBe(out);
  });
});
