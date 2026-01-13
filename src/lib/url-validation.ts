/**
 * URL Domain Whitelist Validation
 *
 * Prevents open redirect vulnerabilities by validating that external redirect
 * URLs belong to whitelisted domains only.
 *
 * @module lib/url-validation
 */

/**
 * Default whitelisted domains for external redirects.
 * Includes Stripe payment domains and can be extended via environment variable.
 */
const DEFAULT_WHITELISTED_DOMAINS = [
  // Stripe payment domains
  'checkout.stripe.com',
  'billing.stripe.com',
];

/**
 * Parse the ALLOWED_REDIRECT_DOMAINS environment variable.
 * Format: comma-separated list of domains (e.g., "example.com,partner.com")
 */
function parseEnvDomains(): string[] {
  const envDomains = process.env.ALLOWED_REDIRECT_DOMAINS;
  if (!envDomains) {
    return [];
  }
  return envDomains
    .split(',')
    .map((domain) => domain.trim().toLowerCase())
    .filter((domain) => domain.length > 0);
}

/**
 * Get the complete list of whitelisted domains.
 * Combines default domains with any configured via environment variable.
 */
export function getWhitelistedDomains(): string[] {
  const envDomains = parseEnvDomains();
  const allDomains = [...DEFAULT_WHITELISTED_DOMAINS, ...envDomains];
  // Deduplicate
  return [...new Set(allDomains.map((d) => d.toLowerCase()))];
}

/**
 * Result of URL domain validation.
 */
export interface UrlValidationResult {
  /** Whether the URL passed validation */
  valid: boolean;
  /** Error message if validation failed */
  error?: string;
  /** The parsed hostname (if URL was valid) */
  hostname?: string;
}

/**
 * Validate that a URL's domain is in the whitelist.
 *
 * @param url - The URL to validate
 * @param allowedDomains - Optional custom whitelist (defaults to configured whitelist)
 * @returns Validation result with success/failure and error message
 *
 * @example
 * ```typescript
 * const result = validateRedirectUrl('https://checkout.stripe.com/pay/123');
 * if (!result.valid) {
 *   return ApiError.badRequest(result.error);
 * }
 * ```
 */
export function validateRedirectUrl(
  url: string,
  allowedDomains?: string[]
): UrlValidationResult {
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
  const whitelist = allowedDomains ?? getWhitelistedDomains();

  // Check if hostname matches any whitelisted domain
  const isAllowed = whitelist.some((domain) => {
    const normalizedDomain = domain.toLowerCase();
    // Exact match
    if (hostname === normalizedDomain) {
      return true;
    }
    // Subdomain match (e.g., "api.stripe.com" matches "stripe.com")
    if (hostname.endsWith('.' + normalizedDomain)) {
      return true;
    }
    return false;
  });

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
 * Check if a URL is safe for external redirect.
 * Simpler boolean version of validateRedirectUrl.
 *
 * @param url - The URL to check
 * @param allowedDomains - Optional custom whitelist
 * @returns true if the URL is safe to redirect to
 */
export function isRedirectUrlAllowed(
  url: string,
  allowedDomains?: string[]
): boolean {
  return validateRedirectUrl(url, allowedDomains).valid;
}

/**
 * Validate a URL and throw an error if invalid.
 * Useful for service-layer validation where exceptions are preferred.
 *
 * @param url - The URL to validate
 * @param allowedDomains - Optional custom whitelist
 * @throws Error if URL is not allowed
 */
export function assertRedirectUrlAllowed(
  url: string,
  allowedDomains?: string[]
): void {
  const result = validateRedirectUrl(url, allowedDomains);
  if (!result.valid) {
    throw new Error(result.error);
  }
}
