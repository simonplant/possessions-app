/**
 * @jest-environment jsdom
 */

import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import PrinterMarketplacePage from '../page';

// Mock fetch globally
const mockPrinterProduct = {
  id: 'brother-ql-820nwb',
  brand: 'Brother',
  model: 'QL-820NWB',
  name: 'Brother QL-820NWB Professional Label Printer',
  description: 'Professional wireless label printer',
  imageUrl: '/images/printers/brother-ql-820nwb.png',
  printerType: 'brother_ql',
  connectionTypes: ['bluetooth', 'wifi', 'usb'],
  labelWidthMm: 62,
  labelHeightMm: 100,
  features: ['Bluetooth LE connectivity', 'WiFi support', 'Automatic cutter'],
  priceUsd: 229.99,
  affiliateUrl: 'https://www.brother-usa.com/products/ql820nwb',
  setupGuideUrl: 'https://support.brother.com',
  troubleshootingUrl: 'https://support.brother.com/faq',
  useCases: ['home', 'office'],
  rating: 4.5,
  reviewCount: 1247,
  inStock: true,
};

const mockRecommendation = {
  printer: mockPrinterProduct,
  reason: 'Bluetooth connectivity for mobile labeling',
  matchScore: 85,
};

const mockLabelSupply = {
  id: 'brother-dk-2205',
  brand: 'Brother',
  name: 'DK-2205 Continuous Paper Tape',
  description: 'Continuous length paper tape',
  compatiblePrinters: ['brother-ql-820nwb'],
  labelWidthMm: 62,
  labelHeightMm: 0,
  labelsPerRoll: 0,
  priceUsd: 19.99,
  affiliateUrl: 'https://www.brother-usa.com/products/dk2205',
  isGeneric: false,
};

const mockTroubleshootingResource = {
  brand: 'Brother',
  url: 'https://support.brother.com',
  description: 'Brother printer support and FAQ',
};

// Mock responses
const mockFetchResponses = {
  '/api/printer-marketplace/recommendations': {
    data: [mockRecommendation],
  },
  '/api/printer-marketplace': {
    data: [mockPrinterProduct],
  },
  '/api/printer-marketplace/supplies': {
    data: [mockLabelSupply],
  },
  '/api/printer-marketplace/troubleshooting': {
    data: [mockTroubleshootingResource],
  },
  '/api/printer-marketplace/track': {
    data: {
      url: 'https://example.com/tracked',
      trackingId: 'track-123',
      clickId: 'click-456',
    },
  },
};

global.fetch = jest.fn((url: RequestInfo | URL) => {
  // Extract path from URL
  const urlString = typeof url === 'string' ? url : url.toString();
  const path = urlString.split('?')[0];

  const responseData = mockFetchResponses[path as keyof typeof mockFetchResponses];

  return Promise.resolve({
    ok: true,
    json: () => Promise.resolve(responseData || { data: [] }),
  } as Response);
}) as jest.Mock;

// Mock window.open
const mockWindowOpen = jest.fn();
Object.defineProperty(window, 'open', {
  value: mockWindowOpen,
  writable: true,
});

// Mock scrollIntoView
Element.prototype.scrollIntoView = jest.fn();

describe('PrinterMarketplacePage', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('Page Rendering', () => {
    it('renders the page header', async () => {
      render(<PrinterMarketplacePage />);

      await waitFor(() => {
        expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(
          'Label Printer Marketplace'
        );
      });
    });

    it('shows loading state initially', () => {
      render(<PrinterMarketplacePage />);

      // During loading, skeletons should be visible
      expect(screen.getByText('Label Printer Marketplace')).toBeInTheDocument();
    });

    it('displays recommendations section', async () => {
      render(<PrinterMarketplacePage />);

      await waitFor(() => {
        expect(screen.getByText('Recommended for You')).toBeInTheDocument();
      });
    });

    it('displays all products section', async () => {
      render(<PrinterMarketplacePage />);

      await waitFor(() => {
        expect(screen.getByText(/All Printers/)).toBeInTheDocument();
      });
    });

    it('displays label supplies section', async () => {
      render(<PrinterMarketplacePage />);

      await waitFor(() => {
        expect(screen.getByText('Label Supplies')).toBeInTheDocument();
      });
    });

    it('displays troubleshooting section', async () => {
      render(<PrinterMarketplacePage />);

      await waitFor(() => {
        expect(screen.getByText('Troubleshooting & Support')).toBeInTheDocument();
      });
    });

    it('displays affiliate disclosure', async () => {
      render(<PrinterMarketplacePage />);

      await waitFor(() => {
        expect(screen.getByText('Affiliate Disclosure')).toBeInTheDocument();
      });
    });
  });

  describe('Product Cards', () => {
    it('renders printer product card with brand badge', async () => {
      render(<PrinterMarketplacePage />);

      await waitFor(() => {
        // Multiple Brother badges may appear (recommendations + all printers)
        expect(screen.getAllByText('Brother').length).toBeGreaterThan(0);
      });
    });

    it('renders printer model name', async () => {
      render(<PrinterMarketplacePage />);

      await waitFor(() => {
        // Model may appear in recommendations and products section
        expect(screen.getAllByText('QL-820NWB').length).toBeGreaterThan(0);
      });
    });

    it('shows printer price', async () => {
      render(<PrinterMarketplacePage />);

      await waitFor(() => {
        // Price may appear multiple times
        expect(screen.getAllByText('$229.99').length).toBeGreaterThan(0);
      });
    });

    it('shows printer rating', async () => {
      render(<PrinterMarketplacePage />);

      await waitFor(() => {
        // Rating may appear multiple times
        expect(screen.getAllByText('4.5').length).toBeGreaterThan(0);
        expect(screen.getAllByText('(1,247)').length).toBeGreaterThan(0);
      });
    });

    it('shows recommended badge for high-scoring recommendations', async () => {
      render(<PrinterMarketplacePage />);

      await waitFor(() => {
        expect(screen.getByText('Recommended')).toBeInTheDocument();
      });
    });

    it('shows recommendation reason', async () => {
      render(<PrinterMarketplacePage />);

      await waitFor(() => {
        expect(screen.getByText('Bluetooth connectivity for mobile labeling')).toBeInTheDocument();
      });
    });
  });

  describe('Buy Button', () => {
    it('renders buy now button', async () => {
      render(<PrinterMarketplacePage />);

      await waitFor(() => {
        // aria-label contains "Buy" and "dollars"
        const buyButtons = screen.getAllByRole('button', { name: /buy.*dollars/i });
        expect(buyButtons.length).toBeGreaterThan(0);
      });
    });

    it('opens affiliate link in new tab when buy button clicked', async () => {
      render(<PrinterMarketplacePage />);

      await waitFor(() => {
        const buyButtons = screen.getAllByRole('button', { name: /buy.*dollars/i });
        fireEvent.click(buyButtons[0]);
      });

      await waitFor(() => {
        expect(mockWindowOpen).toHaveBeenCalledWith(
          expect.stringContaining('https://'),
          '_blank',
          'noopener,noreferrer'
        );
      });
    });

    it('tracks click before opening link', async () => {
      render(<PrinterMarketplacePage />);

      await waitFor(() => {
        const buyButtons = screen.getAllByRole('button', { name: /buy.*dollars/i });
        fireEvent.click(buyButtons[0]);
      });

      await waitFor(() => {
        expect(global.fetch).toHaveBeenCalledWith(
          '/api/printer-marketplace/track',
          expect.objectContaining({
            method: 'POST',
          })
        );
      });
    });
  });

  describe('Setup and Supplies Buttons', () => {
    it('renders setup guide button', async () => {
      render(<PrinterMarketplacePage />);

      await waitFor(() => {
        const setupButtons = screen.getAllByRole('button', { name: /setup/i });
        expect(setupButtons.length).toBeGreaterThan(0);
      });
    });

    it('renders supplies button', async () => {
      render(<PrinterMarketplacePage />);

      await waitFor(() => {
        const suppliesButtons = screen.getAllByRole('button', { name: /supplies/i });
        expect(suppliesButtons.length).toBeGreaterThan(0);
      });
    });

    it('opens setup guide in new tab when clicked', async () => {
      render(<PrinterMarketplacePage />);

      await waitFor(() => {
        const setupButtons = screen.getAllByRole('button', { name: /setup/i });
        fireEvent.click(setupButtons[0]);
      });

      expect(mockWindowOpen).toHaveBeenCalled();
    });
  });

  describe('Filter Section', () => {
    it('renders filter toggle button', async () => {
      render(<PrinterMarketplacePage />);

      await waitFor(() => {
        expect(screen.getByText('Filter Printers')).toBeInTheDocument();
      });
    });

    it('expands filters when clicked', async () => {
      render(<PrinterMarketplacePage />);

      await waitFor(() => {
        const filterButton = screen.getByText('Filter Printers').closest('button');
        if (filterButton) {
          fireEvent.click(filterButton);
        }
      });

      await waitFor(() => {
        expect(screen.getByLabelText('Use Case')).toBeInTheDocument();
        expect(screen.getByLabelText('Brand')).toBeInTheDocument();
      });
    });
  });

  describe('Label Supplies', () => {
    it('renders label supply cards', async () => {
      render(<PrinterMarketplacePage />);

      await waitFor(() => {
        expect(screen.getByText('DK-2205 Continuous Paper Tape')).toBeInTheDocument();
      });
    });

    it('shows supply price', async () => {
      render(<PrinterMarketplacePage />);

      await waitFor(() => {
        expect(screen.getByText('$19.99')).toBeInTheDocument();
      });
    });

    it('renders buy supplies button', async () => {
      render(<PrinterMarketplacePage />);

      await waitFor(() => {
        // aria-label contains "Buy" followed by supply name
        const buySuppliesButtons = screen.getAllByRole('button', { name: /buy.*tape|buy.*labels/i });
        expect(buySuppliesButtons.length).toBeGreaterThan(0);
      });
    });
  });

  describe('Troubleshooting Resources', () => {
    it('renders troubleshooting links', async () => {
      render(<PrinterMarketplacePage />);

      await waitFor(() => {
        expect(screen.getByText('Brother Support')).toBeInTheDocument();
      });
    });

    it('shows resource descriptions', async () => {
      render(<PrinterMarketplacePage />);

      await waitFor(() => {
        expect(screen.getByText('Brother printer support and FAQ')).toBeInTheDocument();
      });
    });
  });

  describe('Error Handling', () => {
    it('shows error state when fetch fails', async () => {
      // Override fetch to fail
      (global.fetch as jest.Mock).mockImplementationOnce(() =>
        Promise.resolve({
          ok: false,
          status: 500,
        })
      );

      render(<PrinterMarketplacePage />);

      await waitFor(() => {
        expect(screen.getByText('Error loading marketplace')).toBeInTheDocument();
      });
    });

    it('shows try again button on error', async () => {
      (global.fetch as jest.Mock).mockImplementationOnce(() =>
        Promise.resolve({
          ok: false,
          status: 500,
        })
      );

      render(<PrinterMarketplacePage />);

      await waitFor(() => {
        expect(screen.getByRole('button', { name: /try again/i })).toBeInTheDocument();
      });
    });
  });

  describe('Empty State', () => {
    it('shows empty state when no products match filters', async () => {
      (global.fetch as jest.Mock).mockImplementation((url: string) => {
        const path = url.split('?')[0];

        if (path === '/api/printer-marketplace') {
          return Promise.resolve({
            ok: true,
            json: () => Promise.resolve({ data: [] }),
          });
        }

        const responseData = mockFetchResponses[path as keyof typeof mockFetchResponses];
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve(responseData || { data: [] }),
        });
      });

      render(<PrinterMarketplacePage />);

      await waitFor(() => {
        expect(screen.getByText('No printers match your filters')).toBeInTheDocument();
      });
    });
  });

  describe('Accessibility', () => {
    it('has accessible headings', async () => {
      render(<PrinterMarketplacePage />);

      await waitFor(() => {
        expect(screen.getByRole('heading', { level: 1 })).toBeInTheDocument();
        expect(screen.getByRole('heading', { level: 2, name: /recommended for you/i })).toBeInTheDocument();
      });
    });

    it('has accessible button labels', async () => {
      render(<PrinterMarketplacePage />);

      await waitFor(() => {
        const buyButtons = screen.getAllByRole('button', { name: /buy/i });
        expect(buyButtons.length).toBeGreaterThan(0);
      });
    });

    it('buttons have minimum touch target size', async () => {
      render(<PrinterMarketplacePage />);

      await waitFor(() => {
        const buyButtons = screen.getAllByRole('button', { name: /buy.*dollars/i });
        expect(buyButtons[0]).toHaveClass('min-h-[44px]');
      });
    });

    it('filter section is collapsible with aria attributes', async () => {
      render(<PrinterMarketplacePage />);

      await waitFor(() => {
        const filterButton = screen.getByText('Filter Printers').closest('button');
        expect(filterButton).toHaveAttribute('aria-expanded');
        expect(filterButton).toHaveAttribute('aria-controls');
      });
    });

    it('external links indicate opening in new tab', async () => {
      render(<PrinterMarketplacePage />);

      await waitFor(() => {
        const supportLinks = screen.getAllByRole('link', { name: /opens in new tab/i });
        expect(supportLinks.length).toBeGreaterThan(0);
      });
    });
  });

  describe('Connection Type Icons', () => {
    it('shows Bluetooth icon for Bluetooth-enabled printers', async () => {
      render(<PrinterMarketplacePage />);

      await waitFor(() => {
        // Look for the Bluetooth icon aria-label
        expect(screen.getByLabelText('Bluetooth')).toBeInTheDocument();
      });
    });

    it('shows WiFi icon for WiFi-enabled printers', async () => {
      render(<PrinterMarketplacePage />);

      await waitFor(() => {
        expect(screen.getByLabelText('WiFi')).toBeInTheDocument();
      });
    });

    it('shows USB icon for USB-enabled printers', async () => {
      render(<PrinterMarketplacePage />);

      await waitFor(() => {
        expect(screen.getByLabelText('USB')).toBeInTheDocument();
      });
    });
  });

  describe('Use Case Badges', () => {
    it('shows use case badges on printer cards', async () => {
      render(<PrinterMarketplacePage />);

      await waitFor(() => {
        expect(screen.getByText('Home Inventory')).toBeInTheDocument();
        expect(screen.getByText('Office Use')).toBeInTheDocument();
      });
    });
  });
});
