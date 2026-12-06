/** RFC 8252 loopback hosts: a redirect to one of these matches its registration on any port. */
export const LOOPBACK_HOSTS = ['127.0.0.1', 'localhost'];

export const isLoopbackUri = (uri: string) => LOOPBACK_HOSTS.includes(new URL(uri).hostname);

/** A redirect URI a client may register: absolute, no fragment or userinfo, https, or http to loopback. */
export function isRegistrableRedirectUri(raw: string): boolean {
  if (raw.includes('#')) return false;
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return false;
  }
  if (url.username || url.password) return false;
  if (url.protocol === 'https:') return true;
  return url.protocol === 'http:' && LOOPBACK_HOSTS.includes(url.hostname);
}

/** scheme, loopback host, optional port, the rest (path and query) of a raw loopback URI. */
const LOOPBACK = /^(https?):\/\/(127\.0\.0\.1|localhost)(?::\d{1,5})?([/?][^#]*)?$/;

/**
 * Exact string equality, except that two URIs with the same loopback host, scheme and rest match
 * whatever their ports.
 */
export function redirectMatches(requested: string, registered: string): boolean {
  if (requested === registered) return true;
  const a = LOOPBACK.exec(requested);
  const b = LOOPBACK.exec(registered);
  return (
    a !== null &&
    b !== null &&
    URL.canParse(requested) &&
    a[1] === b[1] &&
    a[2] === b[2] &&
    (a[3] ?? '') === (b[3] ?? '')
  );
}
