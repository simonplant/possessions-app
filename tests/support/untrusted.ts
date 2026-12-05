/**
 * R21's character rule (plan-w3.md, Untrusted text): control (Cc, DEL included) except \n and \t, format
 * (Cf: bidi marks, zero-width, BOM, tag characters) except U+200C, U+200D and tag characters inside a
 * U+1F3F4 … U+E007F flag sequence, private-use (Co), unassigned (Cn), and U+2028/U+2029 are stripped on
 * output.
 */
const CLASSES = new RegExp('^[\\p{Cc}\\p{Cf}\\p{Co}\\p{Cn}\\u2028\\u2029]$', 'u');

/** Whether `cp`, standing outside any flag sequence, is stripped. */
export const isStripped = (cp: number) =>
  cp !== 0x09 &&
  cp !== 0x0a &&
  cp !== 0x200c &&
  cp !== 0x200d &&
  CLASSES.test(String.fromCodePoint(cp));

/**
 * inferred: a flag sequence is the Unicode emoji tag sequence U+1F3F4, one or more tag specs
 * (U+E0020–U+E007E), then U+E007F, with nothing between them. An unterminated run, or one broken by any
 * other character, is not a flag sequence and its tag characters are stripped.
 */
export const FLAG_SEQUENCE = /\u{1F3F4}[\u{E0020}-\u{E007E}]+\u{E007F}/gu;

/** England: 🏴 g b e n g, cancel tag. */
export const ENGLAND = '\u{1F3F4}\u{E0067}\u{E0062}\u{E0065}\u{E006E}\u{E0067}\u{E007F}';
/** Scotland: 🏴 g b s c t, cancel tag. */
export const SCOTLAND = '\u{1F3F4}\u{E0067}\u{E0062}\u{E0073}\u{E0063}\u{E0074}\u{E007F}';

/** `s` split into units cleanText keeps or drops whole: flag sequences and single code points. */
export function units(s: string): { text: string; flag: boolean }[] {
  const out: { text: string; flag: boolean }[] = [];
  let at = 0;
  for (const m of s.matchAll(FLAG_SEQUENCE)) {
    for (const c of s.slice(at, m.index)) out.push({ text: c, flag: false });
    out.push({ text: m[0], flag: true });
    at = m.index + m[0].length;
  }
  for (const c of s.slice(at)) out.push({ text: c, flag: false });
  return out;
}

/** `s` with every stripped character removed: the oracle for cleanText before any cap. */
export const strip = (s: string) =>
  units(s)
    .filter((u) => u.flag || !isStripped(u.text.codePointAt(0) ?? 0))
    .map((u) => u.text)
    .join('');

export const hasStripped = (s: string) => strip(s) !== s;

/** A representative of every class stripped when free-standing, and every range the plan names. */
export const STRIPPED: string[] = [
  ...Array.from({ length: 0x20 }, (_, i) => i),
  0x7f,
  ...Array.from({ length: 0x20 }, (_, i) => 0x80 + i),
  0x00ad,
  0x061c,
  0x200b,
  0x200e,
  0x200f,
  0x2028,
  0x2029,
  0x202a,
  0x202b,
  0x202c,
  0x202d,
  0x202e,
  0x2060,
  0x2066,
  0x2067,
  0x2068,
  0x2069,
  0xfeff,
  0xfff9,
  0xe0001,
  ...Array.from({ length: 0x60 }, (_, i) => 0xe0020 + i),
  0xe000,
  0xf8ff,
  0xf0000,
  0x10fffd,
  0x0378,
  0xfdd0,
  0xffff,
  0x10ffff,
]
  .filter(isStripped)
  .map((cp) => String.fromCodePoint(cp));

/** Every string value anywhere inside `v`. */
export function allStrings(v: unknown, out: string[] = []): string[] {
  if (typeof v === 'string') out.push(v);
  else if (Array.isArray(v)) v.forEach((x) => allStrings(x, out));
  else if (v && typeof v === 'object') Object.values(v).forEach((x) => allStrings(x, out));
  return out;
}
