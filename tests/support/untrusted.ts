/**
 * R21's character rule (plan-w3.md, Untrusted text): C0/C1 controls except \n and \t, and the bidi and
 * direction marks U+061C, U+200E, U+200F, U+202A–U+202E, U+2066–U+2069, are stripped on output.
 */
export const isStripped = (cp: number) =>
  (cp <= 0x1f && cp !== 0x09 && cp !== 0x0a) ||
  (cp >= 0x80 && cp <= 0x9f) ||
  cp === 0x061c ||
  cp === 0x200e ||
  cp === 0x200f ||
  (cp >= 0x202a && cp <= 0x202e) ||
  (cp >= 0x2066 && cp <= 0x2069);

/** Every stripped code point (excluding U+007F, which the plan does not name). */
export const STRIPPED: string[] = [
  ...Array.from({ length: 0x20 }, (_, i) => i),
  ...Array.from({ length: 0x20 }, (_, i) => 0x80 + i),
  0x061c,
  0x200e,
  0x200f,
  0x202a,
  0x202b,
  0x202c,
  0x202d,
  0x202e,
  0x2066,
  0x2067,
  0x2068,
  0x2069,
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
