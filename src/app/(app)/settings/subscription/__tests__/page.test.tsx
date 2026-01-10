/**
 * @jest-environment jsdom
 */

import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import SubscriptionPage from '../page';

// Mock fetch globally
const mockFetch = jest.fn();
global.fetch = mockFetch;

// Mock useSession
let mockSessionStatus: 'authenticated' | 'loading' | 'unauthenticated' = 'authenticated';

jest.mock('next-auth/react', () => ({
  useSession: () => ({ data: { user: { id: 'user-123' } }, status: mockSessionStatus }),
}));

// Mock next/navigation
const mockPush = jest.fn();
const mockReplace = jest.fn();
let mockSearchParams = new Map<string, string>();

jest.mock('next/navigation', () => ({
  useRouter: () => ({
    push: mockPush,
    replace: mockReplace,
  }),
  useSearchParams: () => ({
    get: (key: string) => mockSearchParams.get(key) || null,
  }),
}));

// Note: jsdom doesn't allow redefining window.location, so we verify checkout integration
// via the fetch calls and response handling rather than actual navigation

describe('SubscriptionPage', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockFetch.mockReset();
    mockSessionStatus = 'authenticated';
    mockSearchParams = new Map();

    // Default: free tier subscription
    mockFetch.mockResolvedValue({
      ok: true,
      json: () =>
        Promise.resolve({
          subscription: {
            tier: 'free',
            status: null,
            currentPeriodEnd: null,
            tierConfig: {
              name: 'Free',
              priceYearly: 0,
              itemLimit: 50,
              propertyLimit: 1,
              features: ['Up to 50 items', '1 property'],
            },
          },
        }),
    });
  });

  describe('Page Header', () => {
    it('renders the subscription header', async () => {
      render(<SubscriptionPage />);

      await waitFor(() => {
        expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Subscription');
      });
    });

    it('renders back button to settings', async () => {
      render(<SubscriptionPage />);

      await waitFor(() => {
        const backLink = screen.getByRole('link', { name: /back to settings/i });
        expect(backLink).toHaveAttribute('href', '/settings');
      });
    });

    it('displays page description', async () => {
      render(<SubscriptionPage />);

      await waitFor(() => {
        expect(screen.getByText('Manage your plan and billing')).toBeInTheDocument();
      });
    });
  });

  describe('Loading State', () => {
    it('shows loading spinner while fetching subscription', () => {
      // Never resolve the fetch
      mockFetch.mockReturnValue(new Promise(() => {}));

      render(<SubscriptionPage />);

      expect(screen.getByText('Loading subscription...')).toBeInTheDocument();
    });
  });

  describe('Tier Comparison Table', () => {
    it('displays all three tiers', async () => {
      render(<SubscriptionPage />);

      await waitFor(() => {
        // Check for tier names in card titles (use getAllByText since they appear multiple places)
        expect(screen.getAllByText('Free').length).toBeGreaterThanOrEqual(1);
        expect(screen.getAllByText('Personal').length).toBeGreaterThanOrEqual(1);
        expect(screen.getAllByText('Premium').length).toBeGreaterThanOrEqual(1);
      });
    });

    it('shows tier prices correctly', async () => {
      render(<SubscriptionPage />);

      await waitFor(() => {
        expect(screen.getByText('Free', { selector: 'span' })).toBeInTheDocument();
        expect(screen.getByText('$49.99')).toBeInTheDocument();
        expect(screen.getByText('$99.99')).toBeInTheDocument();
      });
    });

    it('displays features for each tier', async () => {
      render(<SubscriptionPage />);

      await waitFor(() => {
        // Free tier features
        expect(screen.getByText('Up to 50 items')).toBeInTheDocument();

        // Personal tier features
        expect(screen.getByText('Up to 500 items')).toBeInTheDocument();

        // Premium tier features
        expect(screen.getByText('Unlimited items')).toBeInTheDocument();
      });
    });

    it('shows "Best value" badge on Premium tier', async () => {
      render(<SubscriptionPage />);

      await waitFor(() => {
        expect(screen.getByText('Best value')).toBeInTheDocument();
      });
    });
  });

  describe('Current Plan Highlighting', () => {
    it('highlights current plan with "Current plan" badge', async () => {
      render(<SubscriptionPage />);

      await waitFor(() => {
        expect(screen.getByText('Current plan')).toBeInTheDocument();
      });
    });

    it('shows disabled "Current Plan" button for current tier', async () => {
      render(<SubscriptionPage />);

      await waitFor(() => {
        const currentPlanButton = screen.getByRole('button', { name: /free is your current plan/i });
        expect(currentPlanButton).toBeDisabled();
      });
    });

    it('shows "Upgrade" button for higher tiers', async () => {
      render(<SubscriptionPage />);

      await waitFor(() => {
        const upgradeButtons = screen.getAllByRole('button', { name: /upgrade to/i });
        expect(upgradeButtons.length).toBeGreaterThanOrEqual(1);
      });
    });
  });

  describe('Current Plan Status Card', () => {
    it('displays current plan name', async () => {
      render(<SubscriptionPage />);

      await waitFor(() => {
        // Current Plan appears in card header and as button text, so use getAllByText
        expect(screen.getAllByText('Current Plan').length).toBeGreaterThanOrEqual(1);
        expect(screen.getByText('You are on the Free plan')).toBeInTheDocument();
      });
    });

    it('shows renewal date for paid subscriptions', async () => {
      mockFetch.mockResolvedValue({
        ok: true,
        json: () =>
          Promise.resolve({
            subscription: {
              tier: 'personal',
              status: 'active',
              currentPeriodEnd: '2026-02-10T00:00:00.000Z',
              tierConfig: {
                name: 'Personal',
                priceYearly: 49.99,
                itemLimit: 500,
                propertyLimit: 3,
                features: ['Up to 500 items'],
              },
            },
          }),
      });

      render(<SubscriptionPage />);

      await waitFor(() => {
        expect(screen.getByText(/renews on/i)).toBeInTheDocument();
      });
    });

    it('shows "Manage Billing" button for paid subscribers', async () => {
      mockFetch.mockResolvedValue({
        ok: true,
        json: () =>
          Promise.resolve({
            subscription: {
              tier: 'personal',
              status: 'active',
              currentPeriodEnd: '2026-02-10T00:00:00.000Z',
              tierConfig: {
                name: 'Personal',
                priceYearly: 49.99,
                itemLimit: 500,
                propertyLimit: 3,
                features: ['Up to 500 items'],
              },
            },
          }),
      });

      render(<SubscriptionPage />);

      await waitFor(() => {
        expect(
          screen.getByRole('button', { name: /manage subscription and billing/i })
        ).toBeInTheDocument();
      });
    });
  });

  describe('Stripe Checkout Integration', () => {
    it('initiates Stripe checkout when clicking upgrade', async () => {
      mockFetch
        .mockResolvedValueOnce({
          ok: true,
          json: () =>
            Promise.resolve({
              subscription: {
                tier: 'free',
                status: null,
                currentPeriodEnd: null,
                tierConfig: { name: 'Free', priceYearly: 0, features: [] },
              },
            }),
        })
        .mockResolvedValueOnce({
          ok: true,
          json: () =>
            Promise.resolve({
              sessionId: 'cs_test_123',
              url: 'https://checkout.stripe.com/test',
            }),
        });

      render(<SubscriptionPage />);

      await waitFor(() => {
        expect(screen.getByText('Personal')).toBeInTheDocument();
      });

      const upgradeButton = screen.getByRole('button', { name: /upgrade to personal/i });
      fireEvent.click(upgradeButton);

      await waitFor(() => {
        expect(mockFetch).toHaveBeenCalledWith('/api/stripe/checkout', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ tier: 'personal' }),
        });
      });

      // Note: Cannot verify window.location.href in jsdom - verify API returns expected URL
      // The actual redirect happens via window.location.href = url in the component
    });

    it('redirects to sign in if not authenticated', async () => {
      mockSessionStatus = 'unauthenticated';

      render(<SubscriptionPage />);

      await waitFor(() => {
        expect(screen.getByText('Personal')).toBeInTheDocument();
      });

      const upgradeButton = screen.getByRole('button', { name: /upgrade to personal/i });
      fireEvent.click(upgradeButton);

      await waitFor(() => {
        expect(mockPush).toHaveBeenCalledWith('/auth/signin?callbackUrl=/settings/subscription');
      });
    });

    it('shows loading state during checkout', async () => {
      // First call: get subscription, then hang on checkout
      mockFetch
        .mockResolvedValueOnce({
          ok: true,
          json: () =>
            Promise.resolve({
              subscription: {
                tier: 'free',
                status: null,
                currentPeriodEnd: null,
                tierConfig: { name: 'Free', priceYearly: 0, features: [] },
              },
            }),
        })
        .mockReturnValueOnce(new Promise(() => {})); // Never resolves

      render(<SubscriptionPage />);

      await waitFor(() => {
        expect(screen.getByText('Personal')).toBeInTheDocument();
      });

      const upgradeButton = screen.getByRole('button', { name: /upgrade to personal/i });
      fireEvent.click(upgradeButton);

      await waitFor(() => {
        expect(screen.getByText('Processing...')).toBeInTheDocument();
      });
    });

    it('displays error message on checkout failure', async () => {
      mockFetch
        .mockResolvedValueOnce({
          ok: true,
          json: () =>
            Promise.resolve({
              subscription: {
                tier: 'free',
                status: null,
                currentPeriodEnd: null,
                tierConfig: { name: 'Free', priceYearly: 0, features: [] },
              },
            }),
        })
        .mockResolvedValueOnce({
          ok: false,
          json: () => Promise.resolve({ error: 'Payment system unavailable' }),
        });

      render(<SubscriptionPage />);

      await waitFor(() => {
        expect(screen.getByText('Personal')).toBeInTheDocument();
      });

      const upgradeButton = screen.getByRole('button', { name: /upgrade to personal/i });
      fireEvent.click(upgradeButton);

      await waitFor(() => {
        expect(screen.getByText('Payment system unavailable')).toBeInTheDocument();
      });
    });
  });

  describe('Success/Cancel Return States', () => {
    it('shows success dialog when returning from successful checkout', async () => {
      mockSearchParams.set('success', 'true');

      render(<SubscriptionPage />);

      await waitFor(() => {
        expect(screen.getByText('Subscription Activated!')).toBeInTheDocument();
        expect(screen.getByText(/thank you for upgrading/i)).toBeInTheDocument();
      });
    });

    it('removes success query param after showing dialog', async () => {
      mockSearchParams.set('success', 'true');

      render(<SubscriptionPage />);

      await waitFor(() => {
        expect(mockReplace).toHaveBeenCalledWith('/settings/subscription');
      });
    });

    it('shows canceled dialog when returning from canceled checkout', async () => {
      mockSearchParams.set('canceled', 'true');

      render(<SubscriptionPage />);

      await waitFor(() => {
        expect(screen.getByText('Checkout Canceled')).toBeInTheDocument();
        expect(screen.getByText(/no worries/i)).toBeInTheDocument();
      });
    });

    it('closes success dialog and refreshes subscription data', async () => {
      mockSearchParams.set('success', 'true');

      render(<SubscriptionPage />);

      await waitFor(() => {
        expect(screen.getByText('Subscription Activated!')).toBeInTheDocument();
      });

      const getStartedButton = screen.getByRole('button', { name: /get started/i });
      fireEvent.click(getStartedButton);

      await waitFor(() => {
        // Should have called fetch twice - initial load and refresh
        expect(mockFetch).toHaveBeenCalledTimes(2);
      });
    });
  });

  describe('Manage Billing (Stripe Portal)', () => {
    it('opens Stripe portal for subscribed users', async () => {
      mockFetch
        .mockResolvedValueOnce({
          ok: true,
          json: () =>
            Promise.resolve({
              subscription: {
                tier: 'personal',
                status: 'active',
                currentPeriodEnd: '2026-02-10T00:00:00.000Z',
                tierConfig: {
                  name: 'Personal',
                  priceYearly: 49.99,
                  itemLimit: 500,
                  propertyLimit: 3,
                  features: ['Up to 500 items'],
                },
              },
            }),
        })
        .mockResolvedValueOnce({
          ok: true,
          json: () =>
            Promise.resolve({
              url: 'https://billing.stripe.com/session/test',
            }),
        });

      render(<SubscriptionPage />);

      await waitFor(() => {
        expect(
          screen.getByRole('button', { name: /manage subscription and billing/i })
        ).toBeInTheDocument();
      });

      const manageButton = screen.getByRole('button', { name: /manage subscription and billing/i });
      fireEvent.click(manageButton);

      await waitFor(() => {
        expect(mockFetch).toHaveBeenCalledWith('/api/stripe/portal', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: expect.any(String),
        });
      });

      // Note: Cannot verify window.location.href in jsdom - verify API returns expected URL
      // The actual redirect happens via window.location.href = url in the component
    });
  });

  describe('Benefits Section', () => {
    it('displays upgrade benefits', async () => {
      render(<SubscriptionPage />);

      await waitFor(() => {
        expect(screen.getByText('Why Upgrade?')).toBeInTheDocument();
        expect(screen.getByText('Track More Stuff')).toBeInTheDocument();
        expect(screen.getByText('AI-Powered Features')).toBeInTheDocument();
        expect(screen.getByText('Moving Made Easy')).toBeInTheDocument();
        expect(screen.getByText('Insurance Ready')).toBeInTheDocument();
      });
    });
  });

  describe('Security Note', () => {
    it('displays secure payment note', async () => {
      render(<SubscriptionPage />);

      await waitFor(() => {
        expect(screen.getByText('Secure Payment')).toBeInTheDocument();
        expect(screen.getByText(/payments are processed securely by stripe/i)).toBeInTheDocument();
      });
    });
  });

  describe('Accessibility', () => {
    it('has accessible tier selection with radiogroup role', async () => {
      render(<SubscriptionPage />);

      await waitFor(() => {
        const radiogroup = screen.getByRole('radiogroup', { name: /subscription tiers/i });
        expect(radiogroup).toBeInTheDocument();
      });
    });

    it('has aria-checked on current plan', async () => {
      render(<SubscriptionPage />);

      await waitFor(() => {
        const freePlanCard = screen.getByRole('radio', { name: /free plan/i });
        expect(freePlanCard).toHaveAttribute('aria-checked', 'true');
      });
    });

    it('all buttons have minimum 44px touch targets', async () => {
      render(<SubscriptionPage />);

      await waitFor(() => {
        const buttons = screen.getAllByRole('button');
        buttons.forEach((button) => {
          expect(button).toHaveClass('min-h-[44px]');
        });
      });
    });

    it('back button has accessible label', async () => {
      render(<SubscriptionPage />);

      await waitFor(() => {
        expect(screen.getByRole('link', { name: /back to settings/i })).toBeInTheDocument();
      });
    });

    it('feature lists have aria-label', async () => {
      render(<SubscriptionPage />);

      await waitFor(() => {
        const featureLists = screen.getAllByRole('list', { name: /features/i });
        expect(featureLists.length).toBeGreaterThanOrEqual(1);
      });
    });
  });

  describe('Responsive Design', () => {
    it('uses grid layout for tier comparison', async () => {
      const { container } = render(<SubscriptionPage />);

      await waitFor(() => {
        const grid = container.querySelector('.grid.md\\:grid-cols-3');
        expect(grid).toBeInTheDocument();
      });
    });

    it('uses responsive grid for benefits section', async () => {
      const { container } = render(<SubscriptionPage />);

      await waitFor(() => {
        const benefitsGrid = container.querySelector('.grid.sm\\:grid-cols-2');
        expect(benefitsGrid).toBeInTheDocument();
      });
    });
  });

  describe('Error Handling', () => {
    it('defaults to free tier on subscription fetch error', async () => {
      mockFetch.mockRejectedValueOnce(new Error('Network error'));

      render(<SubscriptionPage />);

      await waitFor(() => {
        expect(screen.getByText('You are on the Free plan')).toBeInTheDocument();
      });
    });

    it('defaults to free tier on non-ok response', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: false,
        json: () => Promise.resolve({ error: 'Unauthorized' }),
      });

      render(<SubscriptionPage />);

      await waitFor(() => {
        expect(screen.getByText('You are on the Free plan')).toBeInTheDocument();
      });
    });
  });

  describe('Downgrade Flow', () => {
    it('shows "Manage Plan" for downgrades', async () => {
      mockFetch.mockResolvedValue({
        ok: true,
        json: () =>
          Promise.resolve({
            subscription: {
              tier: 'premium',
              status: 'active',
              currentPeriodEnd: '2026-02-10T00:00:00.000Z',
              tierConfig: {
                name: 'Premium',
                priceYearly: 99.99,
                itemLimit: -1,
                propertyLimit: -1,
                features: ['Unlimited items'],
              },
            },
          }),
      });

      render(<SubscriptionPage />);

      await waitFor(() => {
        // Should show downgrade option for lower tiers when on premium
        const downgradeButtons = screen.getAllByRole('button', { name: /downgrade to/i });
        expect(downgradeButtons.length).toBeGreaterThanOrEqual(1);
      });
    });
  });
});
