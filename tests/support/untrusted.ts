/**
 * R21's character rule (plan-w3.md, Untrusted text): control (Cc, DEL included) except \n and \t, format
 * (Cf: bidi marks, zero-width, BOM, tag characters) except U+200D, private-use (Co), unassigned (Cn), and
 * U+2028/U+2029 are stripped on output.
 */
const CLASSES = new RegExp('^[\\p{Cc}\\p{Cf}\\p{Co}\\p{Cn}\\u2028\\u2029]$', 'u');

export const isStripped = (cp: number) =>
  cp !== 0x09 && cp !== 0x0a && cp !== 0x200d && CLASSES.test(String.fromCodePoint(cp));

/** A representative of every stripped class and every range the plan names. */
export const STRIPPED: string[] = [
  ...Array.from({ length: 0x20 }, (_, i) => i),
  0x7f,
  ...Array.from({ length: 0x20 }, (_, i) => 0x80 + i),
  0x00ad,
  0x061c,
  0x200b,
  0x200c,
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

export const hasStripped = (s: string) => [...s].some((c) => isStripped(c.codePointAt(0) ?? 0));

/** `s` with every stripped character removed: the oracle for cleanText before any cap. */
export const strip = (s: string) =>
  [...s].filter((c) => !isStripped(c.codePointAt(0) ?? 0)).join('');

/** Every string value anywhere inside `v`. */
export function allStrings(v: unknown, out: string[] = []): string[] {
  if (typeof v === 'string') out.push(v);
  else if (Array.isArray(v)) v.forEach((x) => allStrings(x, out));
  else if (v && typeof v === 'object') Object.values(v).forEach((x) => allStrings(x, out));
  return out;
}
