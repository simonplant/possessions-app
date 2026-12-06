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
