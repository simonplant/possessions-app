/**
 * Tests for marketplace listing URL validation
 */

import { validateListingUrl, isListingUrlValid, getMarketplaceDomains } from '../url-validation';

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
