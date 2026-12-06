'use client';

import { useSyncExternalStore } from 'react';
import { formatDateTime } from '@/lib/screen';

const LOCAL = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });
const noop = () => () => {};

/** A date-time in the reader's time zone; the server render shows UTC, labelled. */
export function LocalTime({ value }: { value: Date | string }) {
  const date = new Date(value);
  const hydrated = useSyncExternalStore(
    noop,
    () => true,
    () => false
  );
  return (
    <time dateTime={date.toISOString()}>
      {hydrated ? LOCAL.format(date) : formatDateTime(date)}
    </time>
  );
}
