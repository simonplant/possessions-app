/**
 * @jest-environment jsdom
 */

/**
 * TrackerMarketplace Component Tests
 * HW-INT-002: Bluetooth tracker marketplace - AirTag, Tile affiliate
 */
import React from 'react';
import '@testing-library/jest-dom';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { TrackerMarketplace } from '../TrackerMarketplace';

// Mock fetch
global.fetch = jest.fn();

// Mock window.open
const mockWindowOpen = jest.fn();
window.open = mockWindowOpen;

// Sample API responses
const mockRecommendationsResponse = {
  data: {
    recommendations: [
      {
        tracker: {
          id: 'apple-airtag-1pack',
          brand: 'Apple',
          model: 'AirTag',
          name: 'Apple AirTag',
          description: 'Test description',
          imageUrl: '/test.png',
          trackerType: 'airtag',
          features: ['Feature 1', 'Feature 2'],
          priceUsd: 29.0,
          affiliateUrl: 'https://amazon.com/test',
          pairingGuideUrl: 'https://apple.com/support',
          useCases: ['moving', 'travel'],
          rating: 4.7,
          reviewCount: 89432,
          inStock: true,
          batteryType: 'replaceable',
          batteryLifeMonths: 12,
          waterResistant: true,
          findNetwork: 'apple',
          rangeMeters: 10,
        },
        reason: 'Great for tracking moving boxes',
        matchScore: 80,
        useCaseBenefit: 'Track your boxes during the move',
      },
      {
        tracker: {
          id: 'tile-mate-2024',
          brand: 'Tile',
          model: 'Mate',
          name: 'Tile Mate',
          description: 'Test description',
          imageUrl: '/test.png',
          trackerType: 'tile',
          features: ['Feature 1'],
          priceUsd: 24.99,
          affiliateUrl: 'https://amazon.com/tile',
          pairingGuideUrl: 'https://tile.com/support',
          useCases: ['daily'],
          rating: 4.4,
          reviewCount: 34521,
          inStock: true,
          batteryType: 'non-replaceable',
          batteryLifeMonths: 36,
          waterResistant: true,
          findNetwork: 'tile',
          rangeMeters: 76,
        },
        reason: 'Works with iOS and Android',
        matchScore: 70,
        useCaseBenefit: 'Find items with the Tile app',
      },
    ],
    useCase: {
      title: 'Tracking Containers During a Move',
      description: 'Attach trackers to your moving boxes',
      benefits: ['Find boxes quickly', 'Track across trips'],
      tips: ['Put trackers inside boxes', 'Use consistent naming'],
    },
  },
};

const mockPairingGuideResponse = {
  data: {
    trackerType: 'airtag',
    trackerName: 'Apple AirTag',
    estimatedTimeMinutes: 2,
    requirements: ['iPhone', 'Bluetooth enabled'],
    steps: [
      { stepNumber: 1, title: 'Remove tab', description: 'Pull the plastic tab' },
      { stepNumber: 2, title: 'Bring close', description: 'Hold near iPhone' },
    ],
    troubleshootingTips: ['Try resetting', 'Check iOS version'],
  },
};

const mockClickResponse = {
  data: {
    clickId: 'click-123',
    affiliateUrl: 'https://amazon.com/tracked-link',
    trackingId: 'tm-123',
  },
};

describe('TrackerMarketplace', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (global.fetch as jest.Mock).mockImplementation((url: string) => {
      if (url.includes('/recommendations')) {
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve(mockRecommendationsResponse),
        });
      }
      if (url.includes('/guides')) {
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve(mockPairingGuideResponse),
        });
      }
      if (url.includes('/marketplace') && !url.includes('?')) {
        // POST request
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve(mockClickResponse),
        });
      }
      return Promise.resolve({
        ok: true,
        json: () => Promise.resolve({ data: [] }),
      });
    });
  });

  describe('Loading State', () => {
    it('shows loading skeletons initially', () => {
      render(<TrackerMarketplace />);

      // Should show skeleton elements while loading
      expect(document.querySelectorAll('[class*="animate-pulse"]').length).toBeGreaterThan(0);
    });
  });

  describe('Full Marketplace View', () => {
    it('renders marketplace header', async () => {
      render(<TrackerMarketplace />);

      await waitFor(() => {
        expect(screen.getByText('Bluetooth Trackers')).toBeInTheDocument();
      });
    });

    it('displays product cards after loading', async () => {
      render(<TrackerMarketplace useCase="moving" />);

      await waitFor(() => {
        expect(screen.getByText('Apple AirTag')).toBeInTheDocument();
        expect(screen.getByText('Tile Mate')).toBeInTheDocument();
      });
    });

    it('shows product prices', async () => {
      render(<TrackerMarketplace />);

      await waitFor(() => {
        expect(screen.getByText('$29.00')).toBeInTheDocument();
        expect(screen.getByText('$24.99')).toBeInTheDocument();
      });
    });

    it('shows product ratings', async () => {
      render(<TrackerMarketplace />);

      await waitFor(() => {
        expect(screen.getByText(/4\.7/)).toBeInTheDocument();
        expect(screen.getByText(/89,432 reviews/)).toBeInTheDocument();
      });
    });

    it('shows recommendation reasons', async () => {
      render(<TrackerMarketplace useCase="moving" />);

      await waitFor(() => {
        expect(screen.getByText('Great for tracking moving boxes')).toBeInTheDocument();
      });
    });

    it('shows use case benefits', async () => {
      render(<TrackerMarketplace useCase="moving" />);

      await waitFor(() => {
        expect(screen.getByText('Track your boxes during the move')).toBeInTheDocument();
      });
    });

    it('displays feature badges', async () => {
      render(<TrackerMarketplace />);

      await waitFor(() => {
        expect(screen.getAllByText(/Water Resistant/).length).toBeGreaterThan(0);
        expect(screen.getAllByText(/12mo battery/).length).toBeGreaterThan(0);
        expect(screen.getAllByText(/10m range/).length).toBeGreaterThan(0);
      });
    });
  });

  describe('Compact View', () => {
    it('renders compact card header', async () => {
      render(<TrackerMarketplace compact />);

      await waitFor(() => {
        expect(screen.getByText('Add a Tracker')).toBeInTheDocument();
      });
    });

    it('shows description in compact view', async () => {
      render(<TrackerMarketplace compact />);

      await waitFor(() => {
        expect(
          screen.getByText(/Track this container.*location with a Bluetooth tracker/)
        ).toBeInTheDocument();
      });
    });
  });

  describe('Use Case Explanation', () => {
    it('displays use case title when provided', async () => {
      render(<TrackerMarketplace useCase="moving" />);

      await waitFor(() => {
        expect(screen.getByText('Tracking Containers During a Move')).toBeInTheDocument();
      });
    });

    it('expands to show benefits on click', async () => {
      render(<TrackerMarketplace useCase="moving" />);

      await waitFor(() => {
        expect(screen.getByText('Learn more')).toBeInTheDocument();
      });

      fireEvent.click(screen.getByText('Learn more'));

      await waitFor(() => {
        expect(screen.getByText('Find boxes quickly')).toBeInTheDocument();
      });
    });
  });

  describe('Product Actions', () => {
    it('calls API and opens link on buy click', async () => {
      const onProductClick = jest.fn();
      render(<TrackerMarketplace onProductClick={onProductClick} />);

      await waitFor(() => {
        expect(screen.getAllByText('Buy on Amazon').length).toBeGreaterThan(0);
      });

      fireEvent.click(screen.getAllByText('Buy on Amazon')[0]);

      await waitFor(() => {
        expect(global.fetch).toHaveBeenCalledWith(
          '/api/trackers/marketplace',
          expect.objectContaining({
            method: 'POST',
            body: expect.stringContaining('apple-airtag-1pack'),
          })
        );
        expect(mockWindowOpen).toHaveBeenCalledWith(
          'https://amazon.com/tracked-link',
          '_blank',
          'noopener,noreferrer'
        );
        expect(onProductClick).toHaveBeenCalled();
      });
    });

    it('opens setup guide dialog on guide click', async () => {
      render(<TrackerMarketplace />);

      await waitFor(() => {
        expect(screen.getAllByText('Setup Guide').length).toBeGreaterThan(0);
      });

      fireEvent.click(screen.getAllByText('Setup Guide')[0]);

      await waitFor(() => {
        expect(screen.getByText('Apple AirTag Setup Guide')).toBeInTheDocument();
      });
    });
  });

  describe('Pairing Guide Dialog', () => {
    it('displays guide steps', async () => {
      render(<TrackerMarketplace />);

      await waitFor(() => {
        expect(screen.getAllByText('Setup Guide').length).toBeGreaterThan(0);
      });

      fireEvent.click(screen.getAllByText('Setup Guide')[0]);

      await waitFor(() => {
        expect(screen.getByText('Remove tab')).toBeInTheDocument();
        expect(screen.getByText('Pull the plastic tab')).toBeInTheDocument();
        expect(screen.getByText('Bring close')).toBeInTheDocument();
      });
    });

    it('displays requirements', async () => {
      render(<TrackerMarketplace />);

      await waitFor(() => {
        expect(screen.getAllByText('Setup Guide').length).toBeGreaterThan(0);
      });

      fireEvent.click(screen.getAllByText('Setup Guide')[0]);

      await waitFor(() => {
        expect(screen.getByText('Requirements')).toBeInTheDocument();
        expect(screen.getByText('iPhone')).toBeInTheDocument();
      });
    });

    it('displays troubleshooting tips', async () => {
      render(<TrackerMarketplace />);

      await waitFor(() => {
        expect(screen.getAllByText('Setup Guide').length).toBeGreaterThan(0);
      });

      fireEvent.click(screen.getAllByText('Setup Guide')[0]);

      await waitFor(() => {
        expect(screen.getByText('Troubleshooting')).toBeInTheDocument();
        expect(screen.getByText('Try resetting')).toBeInTheDocument();
      });
    });
  });

  describe('Premium Upsell', () => {
    it('shows upsell for free users with trackers', async () => {
      render(<TrackerMarketplace userTier="free" trackerCount={1} />);

      await waitFor(() => {
        expect(screen.getByText('Upgrade to Premium')).toBeInTheDocument();
      });
    });

    it('shows limit message for free users at limit', async () => {
      render(<TrackerMarketplace userTier="free" trackerCount={3} />);

      await waitFor(() => {
        expect(screen.getByText(/reached the free tier limit/)).toBeInTheDocument();
      });
    });

    it('does not show upsell for premium users', async () => {
      render(<TrackerMarketplace userTier="premium" trackerCount={10} />);

      await waitFor(() => {
        expect(screen.queryByText('Upgrade to Premium')).not.toBeInTheDocument();
      });
    });

    it('calls onUpgradeClick when upgrade clicked', async () => {
      const onUpgradeClick = jest.fn();
      render(
        <TrackerMarketplace userTier="free" trackerCount={1} onUpgradeClick={onUpgradeClick} />
      );

      await waitFor(() => {
        expect(screen.getByText('Upgrade Now')).toBeInTheDocument();
      });

      fireEvent.click(screen.getByText('Upgrade Now'));
      expect(onUpgradeClick).toHaveBeenCalled();
    });

    it('expands to show premium features', async () => {
      render(<TrackerMarketplace userTier="free" trackerCount={1} />);

      await waitFor(() => {
        expect(screen.getByText('See premium features')).toBeInTheDocument();
      });

      fireEvent.click(screen.getByText('See premium features'));

      await waitFor(() => {
        expect(screen.getByText(/Unlimited Trackers/)).toBeInTheDocument();
      });
    });
  });

  describe('Error Handling', () => {
    it('shows error message when fetch fails', async () => {
      (global.fetch as jest.Mock).mockImplementation(() =>
        Promise.resolve({
          ok: false,
          json: () => Promise.resolve({ error: 'Failed' }),
        })
      );

      render(<TrackerMarketplace />);

      await waitFor(() => {
        expect(screen.getByText('Failed to fetch recommendations')).toBeInTheDocument();
      });
    });

    it('shows try again button on error', async () => {
      (global.fetch as jest.Mock).mockImplementation(() =>
        Promise.resolve({
          ok: false,
          json: () => Promise.resolve({ error: 'Failed' }),
        })
      );

      render(<TrackerMarketplace />);

      await waitFor(() => {
        expect(screen.getByText('Try Again')).toBeInTheDocument();
      });
    });
  });

  describe('Platform Filtering', () => {
    it('passes platform to API', async () => {
      render(<TrackerMarketplace platform="ios" />);

      await waitFor(() => {
        const fetchCalls = (global.fetch as jest.Mock).mock.calls;
        const recommendationsCall = fetchCalls.find(
          (call: [string, object?]) =>
            typeof call[0] === 'string' && call[0].includes('/recommendations')
        );
        expect(recommendationsCall).toBeDefined();
        expect(recommendationsCall[0]).toContain('platform=ios');
      });
    });

    it('passes android platform to API', async () => {
      render(<TrackerMarketplace platform="android" />);

      await waitFor(() => {
        const fetchCalls = (global.fetch as jest.Mock).mock.calls;
        const recommendationsCall = fetchCalls.find(
          (call: [string, object?]) =>
            typeof call[0] === 'string' && call[0].includes('/recommendations')
        );
        expect(recommendationsCall).toBeDefined();
        expect(recommendationsCall[0]).toContain('platform=android');
      });
    });
  });

  describe('Container Context', () => {
    it('passes container context to API', async () => {
      render(
        <TrackerMarketplace
          containerContext={{
            type: 'suitcase',
            isForMoving: true,
            hasValuables: true,
          }}
        />
      );

      await waitFor(() => {
        // Find the recommendations call which contains all params
        const fetchCalls = (global.fetch as jest.Mock).mock.calls;
        const recommendationsCall = fetchCalls.find(
          (call: [string, object?]) =>
            typeof call[0] === 'string' && call[0].includes('/recommendations')
        );
        expect(recommendationsCall).toBeDefined();
        const url = recommendationsCall[0] as string;
        expect(url).toContain('containerType=suitcase');
        expect(url).toContain('isForMoving=true');
        expect(url).toContain('hasValuables=true');
      });
    });
  });

  describe('Accessibility', () => {
    it('buy buttons have minimum touch target size', async () => {
      render(<TrackerMarketplace />);

      await waitFor(() => {
        const buyButtons = screen.getAllByText('Buy on Amazon');
        buyButtons.forEach((button) => {
          expect(button.closest('button')).toHaveClass('min-h-[44px]');
        });
      });
    });
  });
});
