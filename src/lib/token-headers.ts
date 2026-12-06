/** Headers on every view- and capture-link response (R23): the token never leaks by referrer, cache or index. */
export const TOKEN_HEADERS = {
  'Referrer-Policy': 'no-referrer',
  'Cache-Control': 'no-store',
  'X-Robots-Tag': 'noindex',
} as const;

/** Pages and routes that a link token opens. */
export const TOKEN_PATHS = ['/v/', '/capture/', '/api/v/', '/api/capture/'] as const;

/** A URL or path with each link token replaced by `[token]`, for anything that leaves the server (R23). */
export const redactTokens = (url: string) =>
  url.replace(/(\/(?:api\/)?(?:v|capture)\/)[^/?#]+/g, '$1[token]');

type Strings = Record<string, unknown> | undefined;
const redactValues = (data: Strings) => {
  if (!data) return;
  for (const [k, v] of Object.entries(data)) if (typeof v === 'string') data[k] = redactTokens(v);
};

/** A Sentry transaction with link tokens removed from its URL, name, trace data and spans (R23). */
export function redactTransaction<
  T extends {
    request?: { url?: string };
    transaction?: string;
    contexts?: { trace?: { data?: Strings } };
    spans?: { description?: string; data?: Strings }[];
  },
>(event: T): T {
  if (event.request?.url) event.request.url = redactTokens(event.request.url.split('?')[0]);
  if (event.transaction) event.transaction = redactTokens(event.transaction);
  redactValues(event.contexts?.trace?.data);
  for (const span of event.spans ?? []) {
    if (span.description) span.description = redactTokens(span.description);
    redactValues(span.data);
  }
  return event;
}
