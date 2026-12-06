/** Date formatting shared by server and client components. */
const DATE = new Intl.DateTimeFormat('en-US', { dateStyle: 'medium' });
const DATE_TIME = new Intl.DateTimeFormat('en-US', {
  dateStyle: 'medium',
  timeStyle: 'short',
  timeZone: 'UTC',
});
export const formatDate = (d: Date | string) => DATE.format(new Date(d));
/** Server-side date-time, in UTC and labelled; `LocalTime` shows the reader's zone. */
export const formatDateTime = (d: Date | string) => `${DATE_TIME.format(new Date(d))} UTC`;
