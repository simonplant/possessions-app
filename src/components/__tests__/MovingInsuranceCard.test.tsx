/**
 * @jest-environment jsdom
 */

import React from 'react';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom';
import { MovingInsuranceCard } from '../MovingInsuranceCard';

// Mock fetch
const mockFetch = jest.fn();
global.fetch = mockFetch;

// Mock window.open
const mockWindowOpen = jest.fn();
window.open = mockWindowOpen;

describe('MovingInsuranceCard', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  const mockCoverageNeeds = {
    totalInventoryValue: 25000,
    itemCount: 50,
    highValueItemCount: 2,
    highValueItems: [
      { id: 'item-1', name: 'Watch', value: 6000, category: 'jewelry', requiresRider: true },
      { id: 'item-2', name: 'Painting', value: 8000, category: 'art', requiresRider: true },
    ],
    recommendedCoverage: 27500,
    minimumCoverage: 25000,
  };

  const mockQuotes = [
    {
      id: 'quote-1',
      provider: 'movinginsurance',
      coverageTier: 'standard',
      coverageName: 'Standard Coverage',
      coverageDescription: 'Balanced protection for most moves',
      totalCoverageAmount: '25000',
      perItemLimit: '5000',
      deductible: '250',
      premiumAmount: '375.00',
      premiumRate: '0.015',
      includedPerils: ['Damage', 'Theft', 'Loss'],
      providerRating: '4.5',
      providerReviewCount: 250,
      isAvailable: true,
      isSelected: false,
      purchaseUrl: 'https://example.com/purchase',
      purchasedAt: null,
      policyNumber: null,
      expiresAt: null,
    },
    {
      id: 'quote-2',
      provider: 'reli',
      coverageTier: 'standard',
      coverageName: 'Standard Coverage',
      coverageDescription: 'Modern digital-first coverage',
      totalCoverageAmount: '25000',
      perItemLimit: '5000',
      deductible: '200',
      premiumAmount: '340.00',
      premiumRate: '0.0136',
      includedPerils: ['Damage', 'Theft'],
      providerRating: '4.3',
      providerReviewCount: 180,
      isAvailable: true,
      isSelected: false,
      purchaseUrl: 'https://reli.com/purchase',
      purchasedAt: null,
      policyNumber: null,
      expiresAt: null,
    },
  ];

  const mockDataNoQuotes = {
    projectId: 'project-1',
    coverageNeeds: mockCoverageNeeds,
    quotes: [],
    cheapestQuote: null,
    bestCoverageQuote: null,
    hasQuotes: false,
  };

  const mockDataWithQuotes = {
    projectId: 'project-1',
    coverageNeeds: mockCoverageNeeds,
    quotes: mockQuotes,
    cheapestQuote: mockQuotes[1], // Reli is cheaper
    bestCoverageQuote: mockQuotes[0],
    hasQuotes: true,
  };

  describe('loading state', () => {
    it('shows skeleton while loading', () => {
      mockFetch.mockImplementation(
        () =>
          new Promise((resolve) =>
            setTimeout(
              () =>
                resolve({
                  ok: true,
                  json: () => Promise.resolve({ data: mockDataNoQuotes }),
                }),
              100
            )
          )
      );

      render(<MovingInsuranceCard projectId="project-1" />);
      // Should show a skeleton during loading
      expect(document.querySelector('.animate-pulse')).toBeInTheDocument();
    });
  });

  describe('rendering without quotes', () => {
    beforeEach(() => {
      mockFetch.mockResolvedValue({
        ok: true,
        json: () => Promise.resolve({ data: mockDataNoQuotes }),
      });
    });

    it('renders card header with title', async () => {
      render(<MovingInsuranceCard projectId="project-1" />);

      await waitFor(() => {
        expect(screen.getByText('Moving Insurance')).toBeInTheDocument();
      });
    });

    it('displays coverage recommendation', async () => {
      render(<MovingInsuranceCard projectId="project-1" />);

      await waitFor(() => {
        expect(screen.getByText('Coverage Recommendation')).toBeInTheDocument();
      });
    });

    it('displays item count', async () => {
      render(<MovingInsuranceCard projectId="project-1" />);

      await waitFor(() => {
        expect(screen.getByText(/50 items/)).toBeInTheDocument();
      });
    });

    it('displays recommended coverage amount', async () => {
      render(<MovingInsuranceCard projectId="project-1" />);

      await waitFor(() => {
        expect(screen.getByText('$27,500')).toBeInTheDocument();
      });
    });

    it('displays Get Insurance Quotes button', async () => {
      render(<MovingInsuranceCard projectId="project-1" />);

      await waitFor(() => {
        expect(screen.getByRole('button', { name: /Get Insurance Quotes/i })).toBeInTheDocument();
      });
    });

    it('displays high-value items warning', async () => {
      render(<MovingInsuranceCard projectId="project-1" />);

      await waitFor(() => {
        expect(screen.getByText(/2 high-value items require itemization/)).toBeInTheDocument();
      });
    });

    it('displays high-value item name', async () => {
      render(<MovingInsuranceCard projectId="project-1" />);

      await waitFor(() => {
        expect(screen.getByText(/Watch/)).toBeInTheDocument();
      });
    });
  });

  describe('rendering with quotes', () => {
    beforeEach(() => {
      mockFetch.mockResolvedValue({
        ok: true,
        json: () => Promise.resolve({ data: mockDataWithQuotes }),
      });
    });

    it('displays quotes count', async () => {
      render(<MovingInsuranceCard projectId="project-1" />);

      await waitFor(() => {
        expect(screen.getByText('2 quotes available')).toBeInTheDocument();
      });
    });

    it('displays provider names', async () => {
      render(<MovingInsuranceCard projectId="project-1" />);

      await waitFor(() => {
        expect(screen.getByText('MovingInsurance.com')).toBeInTheDocument();
        expect(screen.getByText('Reli Insurance')).toBeInTheDocument();
      });
    });

    it('displays Best Price badge on cheapest quote', async () => {
      render(<MovingInsuranceCard projectId="project-1" />);

      await waitFor(() => {
        expect(screen.getByText('Best Price')).toBeInTheDocument();
      });
    });

    it('displays coverage tier selection buttons', async () => {
      render(<MovingInsuranceCard projectId="project-1" />);

      await waitFor(() => {
        expect(screen.getByText('Basic')).toBeInTheDocument();
        expect(screen.getByText('Standard')).toBeInTheDocument();
        expect(screen.getByText('Comprehensive')).toBeInTheDocument();
        expect(screen.getByText('Premium')).toBeInTheDocument();
      });
    });

    it('displays cheapest price badge in header', async () => {
      render(<MovingInsuranceCard projectId="project-1" />);

      await waitFor(() => {
        expect(screen.getByText('From $340')).toBeInTheDocument();
      });
    });

    it('displays Get Coverage button', async () => {
      render(<MovingInsuranceCard projectId="project-1" />);

      await waitFor(() => {
        const buttons = screen.getAllByText('Get Coverage');
        expect(buttons.length).toBeGreaterThan(0);
      });
    });

    it('displays Select button for unselected quotes', async () => {
      render(<MovingInsuranceCard projectId="project-1" />);

      await waitFor(() => {
        const selectButtons = screen.getAllByText('Select');
        expect(selectButtons.length).toBe(2);
      });
    });
  });

  describe('expand/collapse', () => {
    beforeEach(() => {
      mockFetch.mockResolvedValue({
        ok: true,
        json: () => Promise.resolve({ data: mockDataNoQuotes }),
      });
    });

    it('collapses content when header is clicked', async () => {
      render(<MovingInsuranceCard projectId="project-1" />);

      await waitFor(() => {
        expect(screen.getByText('Moving Insurance')).toBeInTheDocument();
      });

      // Content should be visible initially
      expect(screen.getByText('Coverage Recommendation')).toBeInTheDocument();

      // Click to collapse
      fireEvent.click(screen.getByText('Moving Insurance'));

      // Content should be hidden
      await waitFor(() => {
        expect(screen.queryByText('Coverage Recommendation')).not.toBeInTheDocument();
      });
    });

    it('expands content when header is clicked again', async () => {
      render(<MovingInsuranceCard projectId="project-1" />);

      await waitFor(() => {
        expect(screen.getByText('Moving Insurance')).toBeInTheDocument();
      });

      // Click to collapse
      fireEvent.click(screen.getByText('Moving Insurance'));

      // Click to expand
      fireEvent.click(screen.getByText('Moving Insurance'));

      // Content should be visible again
      await waitFor(() => {
        expect(screen.getByText('Coverage Recommendation')).toBeInTheDocument();
      });
    });
  });

  describe('actions', () => {
    it('fetches new quotes when Get Insurance Quotes is clicked', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({ data: mockDataNoQuotes }),
      });

      render(<MovingInsuranceCard projectId="project-1" />);

      await waitFor(() => {
        expect(screen.getByRole('button', { name: /Get Insurance Quotes/i })).toBeInTheDocument();
      });

      // Mock the POST response
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({ data: mockDataWithQuotes }),
      });

      fireEvent.click(screen.getByRole('button', { name: /Get Insurance Quotes/i }));

      await waitFor(() => {
        expect(mockFetch).toHaveBeenCalledWith(
          '/api/moves/project-1/insurance-quotes',
          expect.objectContaining({
            method: 'POST',
          })
        );
      });
    });

    it('tracks click and opens purchase URL', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({ data: mockDataWithQuotes }),
      });

      render(<MovingInsuranceCard projectId="project-1" />);

      await waitFor(() => {
        expect(screen.getAllByText('Get Coverage')[0]).toBeInTheDocument();
      });

      // Mock the click tracking response
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () =>
          Promise.resolve({
            data: {
              quote: mockQuotes[0],
              trackingId: 'track-1',
              purchaseUrl: 'https://example.com/purchase',
            },
          }),
      });

      fireEvent.click(screen.getAllByText('Get Coverage')[0]);

      await waitFor(() => {
        expect(mockWindowOpen).toHaveBeenCalledWith(
          'https://example.com/purchase',
          '_blank',
          'noopener,noreferrer'
        );
      });
    });

    it('selects quote when Select is clicked', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({ data: mockDataWithQuotes }),
      });

      render(<MovingInsuranceCard projectId="project-1" />);

      await waitFor(() => {
        expect(screen.getByText('MovingInsurance.com')).toBeInTheDocument();
      });

      // Mock the selection response
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({ data: { ...mockQuotes[0], isSelected: true } }),
      });

      // Mock refresh response
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({ data: mockDataWithQuotes }),
      });

      const selectButtons = screen.getAllByText('Select');
      fireEvent.click(selectButtons[0]);

      await waitFor(() => {
        expect(mockFetch).toHaveBeenCalledWith(
          expect.stringMatching(/\/api\/moves\/project-1\/insurance-quotes\/quote-/),
          { method: 'PUT' }
        );
      });
    });

    it('refreshes quotes when Refresh is clicked', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({ data: mockDataWithQuotes }),
      });

      render(<MovingInsuranceCard projectId="project-1" />);

      await waitFor(() => {
        expect(screen.getByText('MovingInsurance.com')).toBeInTheDocument();
      });

      // Mock the refresh POST response
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({ data: mockDataWithQuotes }),
      });

      const refreshBtn = screen.getByRole('button', { name: /Refresh/i });
      fireEvent.click(refreshBtn);

      await waitFor(() => {
        expect(mockFetch).toHaveBeenCalledWith(
          '/api/moves/project-1/insurance-quotes',
          expect.objectContaining({
            method: 'POST',
          })
        );
      });
    });
  });

  describe('error handling', () => {
    it('shows error message when fetch fails', async () => {
      mockFetch.mockRejectedValue(new Error('Network error'));

      render(<MovingInsuranceCard projectId="project-1" />);

      await waitFor(() => {
        expect(screen.getByText('Failed to load insurance quotes')).toBeInTheDocument();
      });
    });

    it('shows Retry button when fetch fails', async () => {
      mockFetch.mockRejectedValue(new Error('Network error'));

      render(<MovingInsuranceCard projectId="project-1" />);

      await waitFor(() => {
        expect(screen.getByRole('button', { name: /Retry/i })).toBeInTheDocument();
      });
    });

    it('retries fetch when Retry is clicked', async () => {
      mockFetch.mockRejectedValueOnce(new Error('Network error'));

      render(<MovingInsuranceCard projectId="project-1" />);

      await waitFor(() => {
        expect(screen.getByRole('button', { name: /Retry/i })).toBeInTheDocument();
      });

      // Mock successful retry
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({ data: mockDataNoQuotes }),
      });

      fireEvent.click(screen.getByRole('button', { name: /Retry/i }));

      await waitFor(() => {
        expect(mockFetch).toHaveBeenCalledTimes(2);
      });
    });

    it('opens purchase URL directly if click tracking fails', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({ data: mockDataWithQuotes }),
      });

      render(<MovingInsuranceCard projectId="project-1" />);

      await waitFor(() => {
        expect(screen.getByText('MovingInsurance.com')).toBeInTheDocument();
      });

      // Mock click tracking failure
      mockFetch.mockRejectedValueOnce(new Error('Network error'));

      const getCoverageButtons = screen.getAllByText('Get Coverage');
      fireEvent.click(getCoverageButtons[0]);

      await waitFor(() => {
        expect(mockWindowOpen).toHaveBeenCalledWith(
          expect.stringMatching(/https:\/\/.*\/purchase/),
          '_blank',
          'noopener,noreferrer'
        );
      });
    });
  });

  describe('purchased quotes', () => {
    it('shows Purchased badge for purchased quotes', async () => {
      const purchasedQuote = {
        ...mockQuotes[0],
        purchasedAt: '2024-01-15T10:00:00Z',
        policyNumber: 'POL-12345',
      };

      mockFetch.mockResolvedValue({
        ok: true,
        json: () =>
          Promise.resolve({
            data: {
              projectId: 'project-1',
              coverageNeeds: mockCoverageNeeds,
              quotes: [purchasedQuote],
              hasQuotes: true,
            },
          }),
      });

      render(<MovingInsuranceCard projectId="project-1" />);

      await waitFor(() => {
        expect(screen.getByText('Purchased')).toBeInTheDocument();
      });
    });

    it('shows policy number for purchased quotes', async () => {
      const purchasedQuote = {
        ...mockQuotes[0],
        purchasedAt: '2024-01-15T10:00:00Z',
        policyNumber: 'POL-12345',
      };

      mockFetch.mockResolvedValue({
        ok: true,
        json: () =>
          Promise.resolve({
            data: {
              projectId: 'project-1',
              coverageNeeds: mockCoverageNeeds,
              quotes: [purchasedQuote],
              hasQuotes: true,
            },
          }),
      });

      render(<MovingInsuranceCard projectId="project-1" />);

      await waitFor(() => {
        expect(screen.getByText('POL-12345')).toBeInTheDocument();
      });
    });
  });

  describe('API call', () => {
    it('fetches insurance quotes for correct project', async () => {
      mockFetch.mockResolvedValue({
        ok: true,
        json: () => Promise.resolve({ data: mockDataNoQuotes }),
      });

      render(<MovingInsuranceCard projectId="my-project-id" />);

      await waitFor(() => {
        expect(mockFetch).toHaveBeenCalledWith('/api/moves/my-project-id/insurance-quotes');
      });
    });
  });
});
