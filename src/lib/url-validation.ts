/**
 * Marketplace URL validation for item listing inputs.
 *
 * @module lib/url-validation
 */

/**
 * Known marketplace domains for item listing validation.
 * These are trusted platforms where users can list items for sale.
 */
const MARKETPLACE_DOMAINS = [
  // Major marketplaces
  'ebay.com',
  'facebook.com',
  'craigslist.org',
  'offerup.com',
  'poshmark.com',
  'mercari.com',
  // Additional common platforms
  'etsy.com',
  'amazon.com',
  'depop.com',
  'grailed.com',
  'reverb.com',
  'discogs.com',
];

// ============================================================================
// Marketplace URL Validation (for item listings)
// ============================================================================

/**
 * Get the list of allowed marketplace domains.
 * Can be extended via ALLOWED_MARKETPLACE_DOMAINS environment variable.
 */
export function getMarketplaceDomains(): string[] {
  const envDomains = process.env.ALLOWED_MARKETPLACE_DOMAINS;
  const additionalDomains = envDomains
    ? envDomains
        .split(',')
        .map((d) => d.trim().toLowerCase())
        .filter((d) => d.length > 0)
    : [];
  const allDomains = [...MARKETPLACE_DOMAINS, ...additionalDomains];
  return [...new Set(allDomains.map((d) => d.toLowerCase()))];
}

/**
 * Result of listing URL validation.
 */
export interface ListingUrlValidationResult {
  /** Whether the URL passed validation */
  valid: boolean;
  /** Error message if validation failed */
  error?: string;
  /** The parsed hostname (if URL was valid) */
  hostname?: string;
}

/**
 * Validate a marketplace listing URL.
 *
 * Requirements:
 * - Must be a valid URL format
 * - Must use https:// protocol (security requirement)
 * - Must be from a known marketplace domain
 *
 * @param url - The listing URL to validate
 * @returns Validation result with success/failure and error message
 *
 * @example
 * ```typescript
 * const result = validateListingUrl('https://www.ebay.com/itm/123456');
 * if (!result.valid) {
 *   return ApiError.badRequest(result.error);
 * }
 * ```
 */
export function validateListingUrl(url: string): ListingUrlValidationResult {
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

  // Must use https:// protocol
  if (parsedUrl.protocol !== 'https:') {
    return {
      valid: false,
      error: 'Listing URL must use https://',
    };
  }

  const hostname = parsedUrl.hostname.toLowerCase();
  const allowedDomains = getMarketplaceDomains();

  // Check if hostname matches any marketplace domain
  const isAllowed = allowedDomains.some((domain) => {
    const normalizedDomain = domain.toLowerCase();
    // Exact match
    if (hostname === normalizedDomain) {
      return true;
    }
    // Subdomain match (e.g., "www.ebay.com" matches "ebay.com")
    if (hostname.endsWith('.' + normalizedDomain)) {
      return true;
    }
    return false;
  });

  if (!isAllowed) {
    return {
      valid: false,
      error: `Listing URL must be from a known marketplace (e.g., eBay, Facebook, Craigslist)`,
      hostname,
    };
  }

  return {
    valid: true,
    hostname,
  };
}

/**
 * Check if a listing URL is valid.
 * Simpler boolean version of validateListingUrl.
 *
 * @param url - The listing URL to check
 * @returns true if the URL is valid for a marketplace listing
 */
export function isListingUrlValid(url: string): boolean {
  return validateListingUrl(url).valid;
}
