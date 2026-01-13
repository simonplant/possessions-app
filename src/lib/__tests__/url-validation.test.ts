/**
 * Tests for URL domain whitelist validation
 *
 * SEC-007: Implement URL domain whitelist for external redirects
 *
 * These tests verify:
 * - External redirects only allowed to whitelisted domains
 * - Stripe redirects validated against checkout.stripe.com, billing.stripe.com
 * - Partner URLs validated against known partner domains
 * - Unknown domains rejected with appropriate error
 * - Whitelist configurable via environment variable
 */

import {
  validateRedirectUrl,
  isRedirectUrlAllowed,
  assertRedirectUrlAllowed,
  getWhitelistedDomains,
  validateListingUrl,
  isListingUrlValid,
  getMarketplaceDomains,
} from '../url-validation';

describe('URL Domain Whitelist Validation', () => {
  // Store original env
  const originalEnv = process.env.ALLOWED_REDIRECT_DOMAINS;

  afterEach(() => {
    // Restore env after each test
    if (originalEnv === undefined) {
      delete process.env.ALLOWED_REDIRECT_DOMAINS;
    } else {
      process.env.ALLOWED_REDIRECT_DOMAINS = originalEnv;
    }
  });

  describe('getWhitelistedDomains', () => {
    it('returns default Stripe domains when no env var is set', () => {
      delete process.env.ALLOWED_REDIRECT_DOMAINS;
      const domains = getWhitelistedDomains();
      expect(domains).toContain('checkout.stripe.com');
      expect(domains).toContain('billing.stripe.com');
    });

    it('includes domains from ALLOWED_REDIRECT_DOMAINS env var', () => {
      process.env.ALLOWED_REDIRECT_DOMAINS = 'example.com,partner.com';
      const domains = getWhitelistedDomains();
      expect(domains).toContain('example.com');
      expect(domains).toContain('partner.com');
      expect(domains).toContain('checkout.stripe.com');
    });

    it('handles whitespace in env var', () => {
      process.env.ALLOWED_REDIRECT_DOMAINS = '  example.com , partner.com  ';
      const domains = getWhitelistedDomains();
      expect(domains).toContain('example.com');
      expect(domains).toContain('partner.com');
    });

    it('deduplicates domains', () => {
      process.env.ALLOWED_REDIRECT_DOMAINS = 'checkout.stripe.com,example.com';
      const domains = getWhitelistedDomains();
      const stripeCount = domains.filter((d) => d === 'checkout.stripe.com').length;
      expect(stripeCount).toBe(1);
    });

    it('normalizes domains to lowercase', () => {
      process.env.ALLOWED_REDIRECT_DOMAINS = 'EXAMPLE.COM,Partner.Com';
      const domains = getWhitelistedDomains();
      expect(domains).toContain('example.com');
      expect(domains).toContain('partner.com');
    });
  });

  describe('validateRedirectUrl', () => {
    describe('URL format validation', () => {
      it('rejects invalid URL format', () => {
        const result = validateRedirectUrl('not-a-url');
        expect(result.valid).toBe(false);
        expect(result.error).toBe('Invalid URL format');
      });

      it('rejects URLs without protocol', () => {
        const result = validateRedirectUrl('checkout.stripe.com/pay/123');
        expect(result.valid).toBe(false);
        expect(result.error).toBe('Invalid URL format');
      });

      it('rejects javascript: protocol', () => {
        const result = validateRedirectUrl('javascript:alert(1)');
        expect(result.valid).toBe(false);
        expect(result.error).toBe('URL must use http or https protocol');
      });

      it('rejects file: protocol', () => {
        const result = validateRedirectUrl('file:///etc/passwd');
        expect(result.valid).toBe(false);
        expect(result.error).toBe('URL must use http or https protocol');
      });

      it('rejects data: protocol', () => {
        const result = validateRedirectUrl('data:text/html,<script>alert(1)</script>');
        expect(result.valid).toBe(false);
        expect(result.error).toBe('URL must use http or https protocol');
      });

      it('accepts https protocol', () => {
        const result = validateRedirectUrl('https://checkout.stripe.com/pay/123');
        expect(result.valid).toBe(true);
      });

      it('accepts http protocol', () => {
        process.env.ALLOWED_REDIRECT_DOMAINS = 'example.com';
        const result = validateRedirectUrl('http://example.com/path');
        expect(result.valid).toBe(true);
      });
    });

    describe('Stripe domain validation (AC-2)', () => {
      it('accepts checkout.stripe.com URLs', () => {
        const result = validateRedirectUrl('https://checkout.stripe.com/pay/cs_test_123');
        expect(result.valid).toBe(true);
        expect(result.hostname).toBe('checkout.stripe.com');
      });

      it('accepts billing.stripe.com URLs', () => {
        const result = validateRedirectUrl('https://billing.stripe.com/p/login/test_456');
        expect(result.valid).toBe(true);
        expect(result.hostname).toBe('billing.stripe.com');
      });

      it('accepts checkout.stripe.com with query parameters', () => {
        const result = validateRedirectUrl(
          'https://checkout.stripe.com/pay/cs_test_123?locale=en'
        );
        expect(result.valid).toBe(true);
      });

      it('rejects other stripe.com subdomains', () => {
        const result = validateRedirectUrl('https://dashboard.stripe.com/test');
        expect(result.valid).toBe(false);
        expect(result.error).toContain("domain 'dashboard.stripe.com' is not allowed");
      });

      it('rejects base stripe.com domain', () => {
        const result = validateRedirectUrl('https://stripe.com/docs');
        expect(result.valid).toBe(false);
        expect(result.error).toContain("domain 'stripe.com' is not allowed");
      });
    });

    describe('Partner domain validation (AC-3)', () => {
      beforeEach(() => {
        process.env.ALLOWED_REDIRECT_DOMAINS = 'partner.com,affiliate.example.org';
      });

      it('accepts URLs to whitelisted partner domains', () => {
        const result = validateRedirectUrl('https://partner.com/product/123');
        expect(result.valid).toBe(true);
        expect(result.hostname).toBe('partner.com');
      });

      it('accepts URLs to whitelisted partner with subdomains', () => {
        const result = validateRedirectUrl('https://shop.partner.com/buy');
        expect(result.valid).toBe(true);
      });

      it('accepts URLs to affiliate domains', () => {
        const result = validateRedirectUrl('https://affiliate.example.org/link/abc');
        expect(result.valid).toBe(true);
      });

      it('rejects URLs to non-whitelisted domains', () => {
        const result = validateRedirectUrl('https://malicious.com/steal');
        expect(result.valid).toBe(false);
        expect(result.error).toContain("domain 'malicious.com' is not allowed");
      });
    });

    describe('Unknown domain rejection (AC-4)', () => {
      it('rejects unknown domains with appropriate error message', () => {
        const result = validateRedirectUrl('https://evil.com/attack');
        expect(result.valid).toBe(false);
        expect(result.error).toBe("Redirect to domain 'evil.com' is not allowed");
      });

      it('returns the hostname in rejection result', () => {
        const result = validateRedirectUrl('https://unknown-site.net/path');
        expect(result.valid).toBe(false);
        expect(result.hostname).toBe('unknown-site.net');
      });
    });

    describe('Subdomain handling', () => {
      beforeEach(() => {
        process.env.ALLOWED_REDIRECT_DOMAINS = 'example.com';
      });

      it('accepts exact domain match', () => {
        const result = validateRedirectUrl('https://example.com/page');
        expect(result.valid).toBe(true);
      });

      it('accepts subdomains of whitelisted domains', () => {
        const result = validateRedirectUrl('https://sub.example.com/page');
        expect(result.valid).toBe(true);
      });

      it('accepts multi-level subdomains', () => {
        const result = validateRedirectUrl('https://a.b.c.example.com/page');
        expect(result.valid).toBe(true);
      });

      it('rejects domains that end with but are not subdomains of whitelisted', () => {
        const result = validateRedirectUrl('https://fakeexample.com/page');
        expect(result.valid).toBe(false);
      });

      it('rejects domains that contain whitelisted domain as substring', () => {
        const result = validateRedirectUrl('https://example.com.evil.com/page');
        expect(result.valid).toBe(false);
      });
    });

    describe('Case insensitivity', () => {
      beforeEach(() => {
        process.env.ALLOWED_REDIRECT_DOMAINS = 'Example.COM';
      });

      it('matches domains case-insensitively', () => {
        const result = validateRedirectUrl('https://EXAMPLE.com/page');
        expect(result.valid).toBe(true);
      });
    });

    describe('Custom allowlist parameter', () => {
      it('uses custom allowlist when provided', () => {
        const customList = ['custom.com'];
        const result = validateRedirectUrl('https://custom.com/page', customList);
        expect(result.valid).toBe(true);
      });

      it('ignores default whitelist when custom provided', () => {
        const customList = ['custom.com'];
        const result = validateRedirectUrl('https://checkout.stripe.com/pay', customList);
        expect(result.valid).toBe(false);
      });
    });
  });

  describe('isRedirectUrlAllowed', () => {
    it('returns true for allowed URLs', () => {
      expect(isRedirectUrlAllowed('https://checkout.stripe.com/pay')).toBe(true);
    });

    it('returns false for disallowed URLs', () => {
      expect(isRedirectUrlAllowed('https://evil.com/attack')).toBe(false);
    });

    it('returns false for invalid URLs', () => {
      expect(isRedirectUrlAllowed('not-a-url')).toBe(false);
    });
  });

  describe('assertRedirectUrlAllowed', () => {
    it('does not throw for allowed URLs', () => {
      expect(() => {
        assertRedirectUrlAllowed('https://checkout.stripe.com/pay');
      }).not.toThrow();
    });

    it('throws for disallowed URLs', () => {
      expect(() => {
        assertRedirectUrlAllowed('https://evil.com/attack');
      }).toThrow("Redirect to domain 'evil.com' is not allowed");
    });

    it('throws for invalid URLs', () => {
      expect(() => {
        assertRedirectUrlAllowed('not-a-url');
      }).toThrow('Invalid URL format');
    });

    it('throws for dangerous protocols', () => {
      expect(() => {
        assertRedirectUrlAllowed('javascript:alert(1)');
      }).toThrow('URL must use http or https protocol');
    });
  });

  describe('Open Redirect Prevention (AC-1)', () => {
    const attackVectors = [
      { name: 'basic external redirect', url: 'https://attacker.com/steal' },
      { name: 'external redirect with path', url: 'https://attacker.com/fake/stripe' },
      {
        name: 'double URL encoding bypass attempt',
        url: 'https://attacker.com/%2e%2e/checkout.stripe.com',
      },
      { name: 'IPv4 address', url: 'https://192.168.1.1/malware' },
      { name: 'IPv6 address', url: 'https://[::1]/attack' },
      { name: 'localhost bypass', url: 'https://localhost:8080/internal' },
      { name: 'domain with @ symbol', url: 'https://checkout.stripe.com@evil.com/pay' },
    ];

    it.each(attackVectors)('blocks $name', ({ url }) => {
      const result = validateRedirectUrl(url);
      expect(result.valid).toBe(false);
    });

    it('handles backslash in URL safely (converted to forward slash by URL parser)', () => {
      // Node.js URL parser converts backslashes to forward slashes,
      // so 'checkout.stripe.com\\@evil.com' becomes a path on checkout.stripe.com
      // This is safe because the hostname remains checkout.stripe.com
      const result = validateRedirectUrl('https://checkout.stripe.com\\@evil.com/pay');
      expect(result.valid).toBe(true);
      expect(result.hostname).toBe('checkout.stripe.com');
    });
  });
});

/**
 * Tests for Marketplace URL Validation
 *
 * SEC-011: Validate external URLs in listing inputs
 *
 * These tests verify:
 * - Listing URLs validated for proper format (AC-1)
 * - Only https:// URLs accepted (AC-2)
 * - Clear error message for invalid URLs (AC-3)
 * - Domain whitelist for known marketplaces
 */
describe('Marketplace URL Validation', () => {
  // Store original env
  const originalEnv = process.env.ALLOWED_MARKETPLACE_DOMAINS;

  afterEach(() => {
    if (originalEnv === undefined) {
      delete process.env.ALLOWED_MARKETPLACE_DOMAINS;
    } else {
      process.env.ALLOWED_MARKETPLACE_DOMAINS = originalEnv;
    }
  });

  describe('getMarketplaceDomains', () => {
    it('returns default marketplace domains when no env var is set', () => {
      delete process.env.ALLOWED_MARKETPLACE_DOMAINS;
      const domains = getMarketplaceDomains();
      expect(domains).toContain('ebay.com');
      expect(domains).toContain('facebook.com');
      expect(domains).toContain('craigslist.org');
      expect(domains).toContain('offerup.com');
      expect(domains).toContain('poshmark.com');
      expect(domains).toContain('mercari.com');
    });

    it('includes domains from ALLOWED_MARKETPLACE_DOMAINS env var', () => {
      process.env.ALLOWED_MARKETPLACE_DOMAINS = 'custom-marketplace.com,local-shop.com';
      const domains = getMarketplaceDomains();
      expect(domains).toContain('custom-marketplace.com');
      expect(domains).toContain('local-shop.com');
      // Still includes defaults
      expect(domains).toContain('ebay.com');
    });

    it('deduplicates domains', () => {
      process.env.ALLOWED_MARKETPLACE_DOMAINS = 'ebay.com,custom.com';
      const domains = getMarketplaceDomains();
      const ebayCount = domains.filter((d) => d === 'ebay.com').length;
      expect(ebayCount).toBe(1);
    });

    it('normalizes domains to lowercase', () => {
      process.env.ALLOWED_MARKETPLACE_DOMAINS = 'CUSTOM.COM';
      const domains = getMarketplaceDomains();
      expect(domains).toContain('custom.com');
    });
  });

  describe('validateListingUrl', () => {
    describe('URL format validation (AC-1)', () => {
      it('rejects invalid URL format', () => {
        const result = validateListingUrl('not-a-url');
        expect(result.valid).toBe(false);
        expect(result.error).toBe('Invalid URL format');
      });

      it('rejects URLs without protocol', () => {
        const result = validateListingUrl('www.ebay.com/itm/123');
        expect(result.valid).toBe(false);
        expect(result.error).toBe('Invalid URL format');
      });

      it('accepts valid https:// URL from marketplace', () => {
        const result = validateListingUrl('https://www.ebay.com/itm/123456');
        expect(result.valid).toBe(true);
        expect(result.hostname).toBe('www.ebay.com');
      });
    });

    describe('https:// protocol requirement (AC-2)', () => {
      it('rejects http:// URLs', () => {
        const result = validateListingUrl('http://www.ebay.com/itm/123');
        expect(result.valid).toBe(false);
        expect(result.error).toBe('Listing URL must use https://');
      });

      it('rejects javascript: URLs', () => {
        const result = validateListingUrl('javascript:alert(1)');
        expect(result.valid).toBe(false);
        expect(result.error).toBe('Listing URL must use https://');
      });

      it('rejects file: URLs', () => {
        const result = validateListingUrl('file:///etc/passwd');
        expect(result.valid).toBe(false);
        expect(result.error).toBe('Listing URL must use https://');
      });

      it('rejects data: URLs', () => {
        const result = validateListingUrl('data:text/html,<script>alert(1)</script>');
        expect(result.valid).toBe(false);
        expect(result.error).toBe('Listing URL must use https://');
      });

      it('accepts https:// URLs', () => {
        const result = validateListingUrl('https://www.ebay.com/itm/123');
        expect(result.valid).toBe(true);
      });
    });

    describe('Marketplace domain validation', () => {
      it('accepts eBay URLs', () => {
        const result = validateListingUrl('https://www.ebay.com/itm/123456789');
        expect(result.valid).toBe(true);
      });

      it('accepts eBay with subdomain', () => {
        const result = validateListingUrl('https://pages.ebay.com/help/sell');
        expect(result.valid).toBe(true);
      });

      it('accepts Facebook Marketplace URLs', () => {
        const result = validateListingUrl('https://www.facebook.com/marketplace/item/123');
        expect(result.valid).toBe(true);
      });

      it('accepts Craigslist URLs', () => {
        const result = validateListingUrl('https://seattle.craigslist.org/see/for/d/test/123.html');
        expect(result.valid).toBe(true);
      });

      it('accepts OfferUp URLs', () => {
        const result = validateListingUrl('https://offerup.com/item/detail/123');
        expect(result.valid).toBe(true);
      });

      it('accepts Poshmark URLs', () => {
        const result = validateListingUrl('https://poshmark.com/listing/test-123abc');
        expect(result.valid).toBe(true);
      });

      it('accepts Mercari URLs', () => {
        const result = validateListingUrl('https://www.mercari.com/us/item/m123456');
        expect(result.valid).toBe(true);
      });

      it('accepts Etsy URLs', () => {
        const result = validateListingUrl('https://www.etsy.com/listing/123456');
        expect(result.valid).toBe(true);
      });

      it('accepts Amazon URLs', () => {
        const result = validateListingUrl('https://www.amazon.com/dp/B09XYZ123');
        expect(result.valid).toBe(true);
      });

      it('accepts Depop URLs', () => {
        const result = validateListingUrl('https://www.depop.com/products/user-item-123');
        expect(result.valid).toBe(true);
      });

      it('accepts Grailed URLs', () => {
        const result = validateListingUrl('https://www.grailed.com/listings/12345');
        expect(result.valid).toBe(true);
      });

      it('accepts Reverb URLs', () => {
        const result = validateListingUrl('https://reverb.com/item/123-guitar');
        expect(result.valid).toBe(true);
      });

      it('accepts Discogs URLs', () => {
        const result = validateListingUrl('https://www.discogs.com/sell/item/123');
        expect(result.valid).toBe(true);
      });
    });

    describe('Clear error messages (AC-3)', () => {
      it('provides clear error for unknown domains', () => {
        const result = validateListingUrl('https://malicious-site.com/fake-listing');
        expect(result.valid).toBe(false);
        expect(result.error).toBe(
          'Listing URL must be from a known marketplace (e.g., eBay, Facebook, Craigslist)'
        );
      });

      it('provides clear error for non-https URLs', () => {
        const result = validateListingUrl('http://ebay.com/itm/123');
        expect(result.valid).toBe(false);
        expect(result.error).toBe('Listing URL must use https://');
      });

      it('provides clear error for invalid format', () => {
        const result = validateListingUrl('not-a-valid-url');
        expect(result.valid).toBe(false);
        expect(result.error).toBe('Invalid URL format');
      });
    });

    describe('Subdomain handling', () => {
      it('accepts subdomains of marketplace domains', () => {
        const result = validateListingUrl('https://www.ebay.com/itm/123');
        expect(result.valid).toBe(true);
      });

      it('accepts regional Craigslist subdomains', () => {
        const result = validateListingUrl('https://newyork.craigslist.org/mnh/ele/d/test/123.html');
        expect(result.valid).toBe(true);
      });

      it('rejects domains that end with but are not subdomains of marketplace', () => {
        const result = validateListingUrl('https://fakeebay.com/itm/123');
        expect(result.valid).toBe(false);
      });

      it('rejects domains that contain marketplace as substring', () => {
        const result = validateListingUrl('https://ebay.com.malicious.com/itm/123');
        expect(result.valid).toBe(false);
      });
    });

    describe('Case insensitivity', () => {
      it('matches domains case-insensitively', () => {
        const result = validateListingUrl('https://WWW.EBAY.COM/itm/123');
        expect(result.valid).toBe(true);
      });
    });

    describe('Security attack prevention', () => {
      const attackVectors = [
        { name: 'phishing site', url: 'https://ebay-login.malicious.com/steal' },
        { name: 'typosquatting', url: 'https://ebby.com/itm/123' },
        { name: 'IPv4 address', url: 'https://192.168.1.1/listing' },
        { name: 'localhost', url: 'https://localhost:3000/listing' },
        { name: 'domain with @ symbol', url: 'https://ebay.com@evil.com/itm' },
      ];

      it.each(attackVectors)('blocks $name', ({ url }) => {
        const result = validateListingUrl(url);
        expect(result.valid).toBe(false);
      });
    });
  });

  describe('isListingUrlValid', () => {
    it('returns true for valid marketplace URLs', () => {
      expect(isListingUrlValid('https://www.ebay.com/itm/123')).toBe(true);
    });

    it('returns false for non-marketplace URLs', () => {
      expect(isListingUrlValid('https://unknown-site.com/listing')).toBe(false);
    });

    it('returns false for http:// URLs', () => {
      expect(isListingUrlValid('http://www.ebay.com/itm/123')).toBe(false);
    });

    it('returns false for invalid URLs', () => {
      expect(isListingUrlValid('not-a-url')).toBe(false);
    });
  });
});
