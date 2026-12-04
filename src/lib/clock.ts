/**
 * The one source of "now" for domain code. `CLOCK_START` (ISO 8601) pins the
 * clock's starting instant for tests; it then advances in real time, so order is
 * preserved. Unset, it is the system clock.
 */
const start = process.env.CLOCK_START ? Date.parse(process.env.CLOCK_START) : NaN;
if (process.env.CLOCK_START && Number.isNaN(start)) {
  throw new Error(`CLOCK_START is not an ISO 8601 instant: ${process.env.CLOCK_START}`);
}
const bootedAt = Date.now();

export function now(): Date {
  return Number.isNaN(start) ? new Date() : new Date(start + (Date.now() - bootedAt));
}
