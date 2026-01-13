/**
 * Client-Side URL Validation for Redirects
 *
 * Prevents open redirect vulnerabilities by validating that redirect URLs
 * are safe before navigation. Works in the browser without server-side
 * environment variables.
 *
 * @module lib/client-url-validation
 */

/**
 * Stripe payment domains - always allowed for payment redirects.
 */
const STRIPE_DOMAINS = ['checkout.stripe.com', 'billing.stripe.com'];

/**
 * Known marketplace domains for partner/affiliate redirects.
 * Must be kept in sync with MARKETPLACE_DOMAINS in url-validation.ts.
 */
const MARKETPLACE_DOMAINS = [
  'ebay.com',
  'facebook.com',
  'craigslist.org',
  'offerup.com',
  'poshmark.com',
  'mercari.com',
  'etsy.com',
  'amazon.com',
  'depop.com',
  'grailed.com',
  'reverb.com',
  'discogs.com',
];

/**
 * Result of client-side URL validation.
 */
export interface ClientUrlValidationResult {
  /** Whether the URL passed validation */
  valid: boolean;
  /** Error message if validation failed */
  error?: string;
  /** The parsed hostname (if URL was valid) */
  hostname?: string;
}

/**
 * Check if a URL is for the same origin (internal redirect).
 *
 * @param url - The URL to check
 * @returns true if the URL is same-origin
 */
export function isSameOrigin(url: string): boolean {
  try {
    const parsedUrl = new URL(url, window.location.origin);
    return parsedUrl.origin === window.location.origin;
  } catch {
    return false;
  }
}

/**
 * Check if hostname matches a domain (exact or subdomain match).
 *
 * @param hostname - The hostname to check (e.g., "www.ebay.com")
 * @param domain - The domain to match against (e.g., "ebay.com")
 * @returns true if hostname matches domain
 */
function matchesDomain(hostname: string, domain: string): boolean {
  const normalizedHostname = hostname.toLowerCase();
  const normalizedDomain = domain.toLowerCase();

  // Exact match
  if (normalizedHostname === normalizedDomain) {
    return true;
  }

  // Subdomain match (e.g., "www.ebay.com" matches "ebay.com")
  if (normalizedHostname.endsWith('.' + normalizedDomain)) {
    return true;
  }

  return false;
}

/**
 * Validate a URL for client-side redirect.
 *
 * @param url - The URL to validate
 * @param allowedDomains - List of allowed external domains
 * @returns Validation result with success/failure and error message
 */
function validateClientRedirectUrl(
  url: string,
  allowedDomains: string[]
): ClientUrlValidationResult {
  // Parse the URL
  let parsedUrl: URL;
  try {
    parsedUrl = new URL(url);
  } catch {
    return {
      valid: false,
      error: 'Invalid URL format',
    };
  }

  // Only allow http/https protocols
  if (!['http:', 'https:'].includes(parsedUrl.protocol)) {
    return {
      valid: false,
      error: 'URL must use http or https protocol',
    };
  }

  const hostname = parsedUrl.hostname.toLowerCase();

  // Check if hostname matches any allowed domain
  const isAllowed = allowedDomains.some((domain) => matchesDomain(hostname, domain));

  if (!isAllowed) {
    return {
      valid: false,
      error: `Redirect to domain '${hostname}' is not allowed`,
      hostname,
    };
  }

  return {
    valid: true,
    hostname,
  };
}

/**
 * Validate a Stripe redirect URL.
 * Only allows redirects to known Stripe payment domains.
 *
 * @param url - The URL to validate
 * @returns Validation result
 *
 * @example
 * ```typescript
 * const result = validateStripeRedirectUrl('https://checkout.stripe.com/pay/cs_123');
 * if (!result.valid) {
 *   console.error('Invalid Stripe URL:', result.error);
 *   return;
 * }
 * window.location.href = url;
 * ```
 */
export function validateStripeRedirectUrl(url: string): ClientUrlValidationResult {
  return validateClientRedirectUrl(url, STRIPE_DOMAINS);
}

/**
 * Check if a URL is a valid Stripe redirect.
 * Simpler boolean version of validateStripeRedirectUrl.
 *
 * @param url - The URL to check
 * @returns true if the URL is safe to redirect to Stripe
 */
export function isStripeRedirectAllowed(url: string): boolean {
  return validateStripeRedirectUrl(url).valid;
}

/**
 * Validate a short link (deep link) redirect URL.
 * Allows same-origin URLs and known marketplace domains.
 *
 * @param url - The URL to validate
 * @returns Validation result
 *
 * @example
 * ```typescript
 * const result = validateShortLinkRedirectUrl('https://www.ebay.com/itm/123');
 * if (!result.valid) {
 *   setError('This link destination is not allowed');
 *   return;
 * }
 * window.location.href = url;
 * ```
 */
export function validateShortLinkRedirectUrl(url: string): ClientUrlValidationResult {
  // First check if it's same-origin (always allowed)
  if (isSameOrigin(url)) {
    try {
      const parsedUrl = new URL(url, window.location.origin);
      return {
        valid: true,
        hostname: parsedUrl.hostname,
      };
    } catch {
      return {
        valid: false,
        error: 'Invalid URL format',
      };
    }
  }

  // For external URLs, check against marketplace whitelist
  return validateClientRedirectUrl(url, MARKETPLACE_DOMAINS);
}

/**
 * Check if a short link redirect URL is valid.
 * Simpler boolean version of validateShortLinkRedirectUrl.
 *
 * @param url - The URL to check
 * @returns true if the URL is safe to redirect
 */
export function isShortLinkRedirectAllowed(url: string): boolean {
  return validateShortLinkRedirectUrl(url).valid;
}
