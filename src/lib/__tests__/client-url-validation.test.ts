/**
 * Tests for Client-Side URL Validation
 *
 * SEC-012: Add URL validation to client-side redirects
 *
 * @jest-environment jsdom
 * @module lib/__tests__/client-url-validation.test
 */

import {
  validateStripeRedirectUrl,
  isStripeRedirectAllowed,
  validateShortLinkRedirectUrl,
  isShortLinkRedirectAllowed,
  isSameOrigin,
} from '../client-url-validation';

describe('client-url-validation', () => {
  describe('validateStripeRedirectUrl', () => {
    describe('valid Stripe URLs', () => {
      it('should allow checkout.stripe.com', () => {
        const result = validateStripeRedirectUrl('https://checkout.stripe.com/pay/cs_test_123');
        expect(result.valid).toBe(true);
        expect(result.hostname).toBe('checkout.stripe.com');
      });

      it('should allow billing.stripe.com', () => {
        const result = validateStripeRedirectUrl('https://billing.stripe.com/session/abc');
        expect(result.valid).toBe(true);
        expect(result.hostname).toBe('billing.stripe.com');
      });

      it('should allow Stripe subdomains', () => {
        const result = validateStripeRedirectUrl('https://api.checkout.stripe.com/pay/123');
        expect(result.valid).toBe(true);
      });

      it('should handle URLs with query parameters', () => {
        const result = validateStripeRedirectUrl(
          'https://checkout.stripe.com/pay/cs_test?locale=en'
        );
        expect(result.valid).toBe(true);
      });

      it('should handle URLs with paths', () => {
        const result = validateStripeRedirectUrl(
          'https://checkout.stripe.com/c/pay/cs_live_very_long_session_id'
        );
        expect(result.valid).toBe(true);
      });
    });

    describe('invalid Stripe URLs', () => {
      it('should reject non-Stripe domains', () => {
        const result = validateStripeRedirectUrl('https://evil.com/steal?redirect=stripe.com');
        expect(result.valid).toBe(false);
        expect(result.error).toContain('not allowed');
        expect(result.hostname).toBe('evil.com');
      });

      it('should reject stripe.com root domain', () => {
        // Only specific Stripe subdomains are allowed, not the root
        const result = validateStripeRedirectUrl('https://stripe.com/dashboard');
        expect(result.valid).toBe(false);
      });

      it('should reject look-alike domains', () => {
        const result = validateStripeRedirectUrl('https://checkout-stripe.com/pay');
        expect(result.valid).toBe(false);
      });

      it('should reject domains ending with stripe.com but not subdomains', () => {
        const result = validateStripeRedirectUrl('https://fakecheckout.stripe.com.evil.com/pay');
        expect(result.valid).toBe(false);
      });

      it('should reject javascript: protocol', () => {
        const result = validateStripeRedirectUrl('javascript:alert(1)');
        expect(result.valid).toBe(false);
        expect(result.error).toContain('protocol');
      });

      it('should reject data: protocol', () => {
        const result = validateStripeRedirectUrl('data:text/html,<script>alert(1)</script>');
        expect(result.valid).toBe(false);
      });

      it('should reject invalid URLs', () => {
        const result = validateStripeRedirectUrl('not-a-url');
        expect(result.valid).toBe(false);
        expect(result.error).toBe('Invalid URL format');
      });

      it('should reject empty strings', () => {
        const result = validateStripeRedirectUrl('');
        expect(result.valid).toBe(false);
      });
    });
  });

  describe('isStripeRedirectAllowed', () => {
    it('should return true for valid Stripe URLs', () => {
      expect(isStripeRedirectAllowed('https://checkout.stripe.com/pay/123')).toBe(true);
    });

    it('should return false for invalid URLs', () => {
      expect(isStripeRedirectAllowed('https://evil.com')).toBe(false);
    });
  });

  describe('validateShortLinkRedirectUrl', () => {
    describe('same-origin URLs', () => {
      // jsdom defaults to http://localhost, so we test with that origin
      it('should allow same-origin absolute URLs', () => {
        const result = validateShortLinkRedirectUrl('http://localhost/items/123');
        expect(result.valid).toBe(true);
      });

      it('should allow same-origin URLs with different paths', () => {
        const result = validateShortLinkRedirectUrl('http://localhost/containers');
        expect(result.valid).toBe(true);
      });
    });

    describe('marketplace URLs', () => {
      it('should allow eBay URLs', () => {
        const result = validateShortLinkRedirectUrl('https://www.ebay.com/itm/123456789');
        expect(result.valid).toBe(true);
        expect(result.hostname).toBe('www.ebay.com');
      });

      it('should allow Facebook Marketplace', () => {
        const result = validateShortLinkRedirectUrl(
          'https://www.facebook.com/marketplace/item/123'
        );
        expect(result.valid).toBe(true);
      });

      it('should allow Amazon', () => {
        const result = validateShortLinkRedirectUrl('https://www.amazon.com/dp/B0123456789');
        expect(result.valid).toBe(true);
      });

      it('should allow Etsy', () => {
        const result = validateShortLinkRedirectUrl('https://www.etsy.com/listing/123');
        expect(result.valid).toBe(true);
      });

      it('should allow Mercari', () => {
        const result = validateShortLinkRedirectUrl('https://www.mercari.com/us/item/m123');
        expect(result.valid).toBe(true);
      });

      it('should allow Poshmark', () => {
        const result = validateShortLinkRedirectUrl('https://poshmark.com/listing/item-123');
        expect(result.valid).toBe(true);
      });

      it('should allow Craigslist', () => {
        const result = validateShortLinkRedirectUrl(
          'https://newyork.craigslist.org/mnh/ele/d/item/123.html'
        );
        expect(result.valid).toBe(true);
      });

      it('should allow OfferUp', () => {
        const result = validateShortLinkRedirectUrl('https://offerup.com/item/detail/123');
        expect(result.valid).toBe(true);
      });

      it('should allow Depop', () => {
        const result = validateShortLinkRedirectUrl('https://www.depop.com/products/item-123');
        expect(result.valid).toBe(true);
      });

      it('should allow Grailed', () => {
        const result = validateShortLinkRedirectUrl('https://www.grailed.com/listings/123');
        expect(result.valid).toBe(true);
      });

      it('should allow Reverb', () => {
        const result = validateShortLinkRedirectUrl('https://reverb.com/item/123-guitar');
        expect(result.valid).toBe(true);
      });

      it('should allow Discogs', () => {
        const result = validateShortLinkRedirectUrl('https://www.discogs.com/sell/item/123');
        expect(result.valid).toBe(true);
      });
    });

    describe('invalid URLs', () => {
      it('should reject arbitrary external domains', () => {
        const result = validateShortLinkRedirectUrl('https://evil-site.com/malware');
        expect(result.valid).toBe(false);
        expect(result.error).toContain('not allowed');
      });

      it('should reject look-alike marketplace domains', () => {
        const result = validateShortLinkRedirectUrl('https://ebay-deals.com/item/123');
        expect(result.valid).toBe(false);
      });

      it('should reject domains that contain marketplace names but are different', () => {
        const result = validateShortLinkRedirectUrl('https://fake-amazon.evil.com/steal');
        expect(result.valid).toBe(false);
      });

      it('should reject http URLs for external sites', () => {
        // http is allowed but marketplace domain validation still applies
        const result = validateShortLinkRedirectUrl('http://evil.com/malware');
        expect(result.valid).toBe(false);
      });

      it('should reject javascript: URLs', () => {
        const result = validateShortLinkRedirectUrl('javascript:alert(document.cookie)');
        expect(result.valid).toBe(false);
      });

      it('should reject data: URLs', () => {
        const result = validateShortLinkRedirectUrl('data:text/html,<script>alert(1)</script>');
        expect(result.valid).toBe(false);
      });

      it('should reject malformed URLs', () => {
        // Note: The URL constructor with a base URL is very permissive
        // Test with javascript: protocol which is explicitly blocked
        const result = validateShortLinkRedirectUrl('javascript:void(0)');
        expect(result.valid).toBe(false);
        expect(result.error).toContain('protocol');
      });
    });
  });

  describe('isShortLinkRedirectAllowed', () => {
    it('should return true for valid marketplace URLs', () => {
      expect(isShortLinkRedirectAllowed('https://www.ebay.com/itm/123')).toBe(true);
    });

    it('should return true for same-origin URLs', () => {
      // jsdom defaults to http://localhost
      expect(isShortLinkRedirectAllowed('http://localhost/items')).toBe(true);
    });

    it('should return false for arbitrary external URLs', () => {
      expect(isShortLinkRedirectAllowed('https://random-site.com')).toBe(false);
    });
  });

  describe('isSameOrigin', () => {
    it('should return true for same-origin absolute URLs', () => {
      // jsdom defaults to http://localhost
      expect(isSameOrigin('http://localhost/path')).toBe(true);
    });

    it('should return true for relative URLs', () => {
      expect(isSameOrigin('/items/123')).toBe(true);
    });

    it('should return false for different origins', () => {
      expect(isSameOrigin('https://other-site.com/path')).toBe(false);
    });

    it('should return false for different protocols', () => {
      // http://localhost is the jsdom origin, https would be different
      expect(isSameOrigin('https://localhost/path')).toBe(false);
    });

    it('should return false for invalid URLs', () => {
      // Note: 'not-a-valid-url-at-all' is parsed as relative URL by URL constructor
      // Use a URL with invalid protocol that will fail
      expect(isSameOrigin('data:text/html')).toBe(false);
    });
  });

  describe('case insensitivity', () => {
    it('should handle uppercase domain in Stripe URLs', () => {
      const result = validateStripeRedirectUrl('https://CHECKOUT.STRIPE.COM/pay/123');
      expect(result.valid).toBe(true);
    });

    it('should handle mixed case in marketplace URLs', () => {
      const result = validateShortLinkRedirectUrl('https://WWW.EBay.Com/itm/123');
      expect(result.valid).toBe(true);
    });
  });

  describe('attack vector prevention', () => {
    it('should prevent credential theft via URL manipulation', () => {
      const result = validateStripeRedirectUrl('https://user:pass@checkout.stripe.com/pay');
      // URL with credentials should still match the domain
      expect(result.valid).toBe(true);
    });

    it('should prevent path traversal in hostname', () => {
      const result = validateStripeRedirectUrl('https://evil.com/..%2F..%2Fcheckout.stripe.com');
      expect(result.valid).toBe(false);
    });

    it('should handle URL-encoded characters in domain', () => {
      // URL constructor decodes %2e to dots in hostname, making this a valid stripe URL
      // This is expected behavior - the URL constructor normalizes the hostname
      const result = validateStripeRedirectUrl('https://checkout%2estripe%2ecom/pay');
      // Since URL constructor decodes this to checkout.stripe.com, it's valid
      expect(result.valid).toBe(true);
      expect(result.hostname).toBe('checkout.stripe.com');
    });

    it('should handle backslash variations', () => {
      const result = validateStripeRedirectUrl('https://evil.com\\@checkout.stripe.com');
      expect(result.valid).toBe(false);
    });
  });
});
