/**
 * @jest-environment jsdom
 */
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom';
import { LaborHelpersCard } from '../LaborHelpersCard';

// Mock next/link
jest.mock('next/link', () => {
  return function MockLink({
    children,
    href,
  }: {
    children: React.ReactNode;
    href: string;
  }) {
    return <a href={href}>{children}</a>;
  };
});

// Mock fetch
const mockFetch = jest.fn();
global.fetch = mockFetch;

// Mock window.open
const mockWindowOpen = jest.fn();
window.open = mockWindowOpen;

const mockEstimationData = {
  projectId: 'project-1',
  estimation: {
    itemCount: 50,
    containerCount: 15,
    estimatedWeight: 800,
    laborHoursEstimated: 4,
    laborersNeeded: 2,
    confidence: 'medium' as const,
    breakdown: {
      itemsPerHourPerLaborer: 15,
      weightPerHourPerLaborer: 400,
      hoursBasedOnItems: 1.7,
      hoursBasedOnWeight: 1.0,
    },
  },
  quotes: [],
  cheapestQuote: null,
  hasQuotes: false,
};

const mockQuotesData = {
  projectId: 'project-1',
  estimation: mockEstimationData.estimation,
  quotes: [
    {
      id: 'quote-1',
      provider: 'hireahelper' as const,
      laborHoursEstimated: '4.0',
      laborersNeeded: 2,
      laborerDescription: '2 professional movers',
      hourlyRate: '35.00',
      minimumHours: '2.0',
      travelFee: '0.00',
      totalPrice: '280.00',
      serviceType: 'full_move',
      serviceDescription: 'Vetted local moving labor on demand',
      isAvailable: true,
      availabilityMessage: null,
      bookingUrl: 'https://hireahelper.com/book',
      isSelected: false,
      expiresAt: new Date(Date.now() + 86400000).toISOString(),
    },
    {
      id: 'quote-2',
      provider: 'dolly' as const,
      laborHoursEstimated: '4.0',
      laborersNeeded: 2,
      laborerDescription: '2 professional movers',
      hourlyRate: '40.00',
      minimumHours: '2.0',
      travelFee: '20.00',
      totalPrice: '340.00',
      serviceType: 'full_move',
      serviceDescription: 'On-demand moving and delivery',
      isAvailable: true,
      availabilityMessage: null,
      bookingUrl: 'https://dolly.com/book',
      isSelected: false,
      expiresAt: new Date(Date.now() + 86400000).toISOString(),
    },
    {
      id: 'quote-3',
      provider: 'taskrabbit' as const,
      laborHoursEstimated: '4.0',
      laborersNeeded: 2,
      laborerDescription: '2 professional movers',
      hourlyRate: '45.00',
      minimumHours: '2.0',
      travelFee: '0.00',
      totalPrice: '360.00',
      serviceType: 'full_move',
      serviceDescription: 'Same-day movers and helpers',
      isAvailable: false,
      availabilityMessage: 'No helpers available on this date',
      bookingUrl: null,
      isSelected: false,
      expiresAt: new Date(Date.now() + 86400000).toISOString(),
    },
  ],
  cheapestQuote: {
    id: 'quote-1',
    provider: 'hireahelper' as const,
    totalPrice: '280.00',
  },
  hasQuotes: true,
};

describe('LaborHelpersCard', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockFetch.mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({ data: mockEstimationData }),
    });
  });

  describe('loading state', () => {
    it('shows skeleton while loading', () => {
      mockFetch.mockImplementation(
        () =>
          new Promise((resolve) =>
            setTimeout(
              () =>
                resolve({
                  ok: true,
                  json: () => Promise.resolve({ data: mockEstimationData }),
                }),
              100
            )
          )
      );

      render(<LaborHelpersCard projectId="project-1" />);
      // Should show a skeleton during loading
      expect(document.querySelector('.animate-pulse')).toBeInTheDocument();
    });
  });

  describe('rendering without quotes', () => {
    it('renders card header with title', async () => {
      render(<LaborHelpersCard projectId="project-1" />);

      await waitFor(() => {
        expect(screen.getByText('Moving Labor')).toBeInTheDocument();
      });
    });

    it('displays labor estimation summary', async () => {
      render(<LaborHelpersCard projectId="project-1" />);

      await waitFor(() => {
        expect(screen.getByText(/Estimated: 4 hours with 2 helpers/)).toBeInTheDocument();
      });
    });

    it('displays item count', async () => {
      render(<LaborHelpersCard projectId="project-1" />);

      await waitFor(() => {
        expect(screen.getByText('50 items')).toBeInTheDocument();
      });
    });

    it('displays estimated weight', async () => {
      render(<LaborHelpersCard projectId="project-1" />);

      await waitFor(() => {
        expect(screen.getByText(/~800 lbs/)).toBeInTheDocument();
      });
    });

    it('displays confidence level', async () => {
      render(<LaborHelpersCard projectId="project-1" />);

      await waitFor(() => {
        expect(screen.getByText('Medium confidence')).toBeInTheDocument();
      });
    });

    it('displays Get Helper Quotes button when no quotes', async () => {
      render(<LaborHelpersCard projectId="project-1" />);

      await waitFor(() => {
        expect(screen.getByRole('button', { name: /Get Helper Quotes/i })).toBeInTheDocument();
      });
    });
  });

  describe('rendering with quotes', () => {
    beforeEach(() => {
      mockFetch.mockResolvedValue({
        ok: true,
        json: () => Promise.resolve({ data: mockQuotesData }),
      });
    });

    it('displays cheapest price badge in header', async () => {
      render(<LaborHelpersCard projectId="project-1" />);

      await waitFor(() => {
        expect(screen.getByText('From $280')).toBeInTheDocument();
      });
    });

    it('displays all provider quotes', async () => {
      render(<LaborHelpersCard projectId="project-1" />);

      await waitFor(() => {
        expect(screen.getByText('HireAHelper')).toBeInTheDocument();
        expect(screen.getByText('Dolly')).toBeInTheDocument();
        expect(screen.getByText('TaskRabbit')).toBeInTheDocument();
      });
    });

    it('displays quote prices', async () => {
      render(<LaborHelpersCard projectId="project-1" />);

      await waitFor(() => {
        expect(screen.getByText('$280')).toBeInTheDocument();
        expect(screen.getByText('$340')).toBeInTheDocument();
        expect(screen.getByText('$360')).toBeInTheDocument();
      });
    });

    it('marks cheapest quote with Best Price badge', async () => {
      render(<LaborHelpersCard projectId="project-1" />);

      await waitFor(() => {
        expect(screen.getByText('Best Price')).toBeInTheDocument();
      });
    });

    it('shows Unavailable badge for unavailable quotes', async () => {
      render(<LaborHelpersCard projectId="project-1" />);

      await waitFor(() => {
        expect(screen.getByText('Unavailable')).toBeInTheDocument();
      });
    });

    it('displays availability count', async () => {
      render(<LaborHelpersCard projectId="project-1" />);

      await waitFor(() => {
        expect(screen.getByText('2 of 3 available')).toBeInTheDocument();
      });
    });

    it('shows Book Now button for available quotes', async () => {
      render(<LaborHelpersCard projectId="project-1" />);

      await waitFor(() => {
        const bookButtons = screen.getAllByText('Book Now');
        // Should have 2 Book Now buttons (2 available quotes)
        expect(bookButtons.length).toBe(2);
      });
    });

    it('shows Select button for unselected quotes', async () => {
      render(<LaborHelpersCard projectId="project-1" />);

      await waitFor(() => {
        const selectButtons = screen.getAllByText('Select');
        expect(selectButtons.length).toBe(2); // 2 available, unselected quotes
      });
    });

    it('displays price breakdown', async () => {
      render(<LaborHelpersCard projectId="project-1" />);

      await waitFor(() => {
        // HireAHelper: $35/hr x 2 helpers x 4 hrs
        expect(screen.getByText('$35/hr x 2 helpers x 4.0 hrs')).toBeInTheDocument();
      });
    });

    it('displays travel fee when applicable', async () => {
      render(<LaborHelpersCard projectId="project-1" />);

      await waitFor(() => {
        expect(screen.getByText('Travel fee: $20.00')).toBeInTheDocument();
      });
    });

    it('displays disclaimer', async () => {
      render(<LaborHelpersCard projectId="project-1" />);

      await waitFor(() => {
        expect(screen.getByText(/Prices are estimates based on your inventory/)).toBeInTheDocument();
      });
    });
  });

  describe('expand/collapse', () => {
    it('collapses content when header is clicked', async () => {
      render(<LaborHelpersCard projectId="project-1" />);

      await waitFor(() => {
        expect(screen.getByText('Moving Labor')).toBeInTheDocument();
      });

      // Content should be visible initially
      expect(screen.getByText(/Estimated:/)).toBeInTheDocument();

      // Click to collapse (first button in the header)
      const headerButton = screen.getAllByRole('button')[0];
      fireEvent.click(headerButton);

      // Content should be hidden
      expect(screen.queryByText(/Estimated:/)).not.toBeInTheDocument();
    });

    it('expands content when header is clicked again', async () => {
      render(<LaborHelpersCard projectId="project-1" />);

      await waitFor(() => {
        expect(screen.getByText('Moving Labor')).toBeInTheDocument();
      });

      // Click to collapse
      const headerButton = screen.getAllByRole('button')[0];
      fireEvent.click(headerButton);

      // Click to expand
      fireEvent.click(headerButton);

      // Content should be visible again
      expect(screen.getByText(/Estimated:/)).toBeInTheDocument();
    });
  });

  describe('actions', () => {
    beforeEach(() => {
      mockFetch.mockResolvedValue({
        ok: true,
        json: () => Promise.resolve({ data: mockQuotesData }),
      });
    });

    it('fetches new quotes when Get Helper Quotes is clicked', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({ data: mockEstimationData }),
      });

      render(<LaborHelpersCard projectId="project-1" moveDate="2026-02-01" />);

      await waitFor(() => {
        expect(screen.getByRole('button', { name: /Get Helper Quotes/i })).toBeInTheDocument();
      });

      // Mock the POST response
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({ data: mockQuotesData }),
      });

      const getQuotesBtn = screen.getByRole('button', { name: /Get Helper Quotes/i });
      fireEvent.click(getQuotesBtn);

      await waitFor(() => {
        expect(mockFetch).toHaveBeenCalledWith(
          '/api/moves/project-1/labor-quotes',
          expect.objectContaining({
            method: 'POST',
            body: JSON.stringify({ moveDate: '2026-02-01' }),
          })
        );
      });
    });

    it('tracks click when Book Now is clicked', async () => {
      render(<LaborHelpersCard projectId="project-1" />);

      await waitFor(() => {
        expect(screen.getByText('HireAHelper')).toBeInTheDocument();
      });

      // Mock the click tracking response
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () =>
          Promise.resolve({
            data: {
              quote: mockQuotesData.quotes[0],
              trackingId: 'track-123',
              bookingUrl: 'https://hireahelper.com/book',
            },
          }),
      });

      const bookButtons = screen.getAllByText('Book Now');
      fireEvent.click(bookButtons[0]);

      await waitFor(() => {
        expect(mockFetch).toHaveBeenCalledWith(
          '/api/labor-quotes/quote-1/click',
          expect.objectContaining({
            method: 'POST',
          })
        );
      });
    });

    it('opens booking URL in new tab after click tracking', async () => {
      render(<LaborHelpersCard projectId="project-1" />);

      await waitFor(() => {
        expect(screen.getByText('HireAHelper')).toBeInTheDocument();
      });

      // Mock the click tracking response
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () =>
          Promise.resolve({
            data: {
              quote: mockQuotesData.quotes[0],
              trackingId: 'track-123',
              bookingUrl: 'https://hireahelper.com/book',
            },
          }),
      });

      const bookButtons = screen.getAllByText('Book Now');
      fireEvent.click(bookButtons[0]);

      await waitFor(() => {
        expect(mockWindowOpen).toHaveBeenCalledWith(
          'https://hireahelper.com/book',
          '_blank',
          'noopener,noreferrer'
        );
      });
    });

    it('selects quote when Select is clicked', async () => {
      render(<LaborHelpersCard projectId="project-1" />);

      await waitFor(() => {
        expect(screen.getByText('HireAHelper')).toBeInTheDocument();
      });

      // Mock the selection response
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({ data: { ...mockQuotesData.quotes[0], isSelected: true } }),
      });

      // Mock refresh response
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({ data: mockQuotesData }),
      });

      const selectButtons = screen.getAllByText('Select');
      fireEvent.click(selectButtons[0]);

      await waitFor(() => {
        expect(mockFetch).toHaveBeenCalledWith('/api/labor-quotes/quote-1', {
          method: 'PUT',
        });
      });
    });

    it('refreshes quotes when Refresh is clicked', async () => {
      render(<LaborHelpersCard projectId="project-1" />);

      await waitFor(() => {
        expect(screen.getByText('HireAHelper')).toBeInTheDocument();
      });

      // Mock the refresh POST response
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({ data: mockQuotesData }),
      });

      const refreshBtn = screen.getByRole('button', { name: /Refresh/i });
      fireEvent.click(refreshBtn);

      await waitFor(() => {
        expect(mockFetch).toHaveBeenCalledWith(
          '/api/moves/project-1/labor-quotes',
          expect.objectContaining({
            method: 'POST',
          })
        );
      });
    });
  });

  describe('error handling', () => {
    it('shows error message when fetch fails', async () => {
      mockFetch.mockResolvedValue({
        ok: false,
        json: () => Promise.resolve({ error: 'Not found' }),
      });

      render(<LaborHelpersCard projectId="project-1" />);

      await waitFor(() => {
        expect(screen.getByText('Failed to load labor helper quotes')).toBeInTheDocument();
      });
    });

    it('shows Retry button when fetch fails', async () => {
      mockFetch.mockResolvedValue({
        ok: false,
        json: () => Promise.resolve({ error: 'Not found' }),
      });

      render(<LaborHelpersCard projectId="project-1" />);

      await waitFor(() => {
        expect(screen.getByRole('button', { name: /Retry/i })).toBeInTheDocument();
      });
    });

    it('retries fetch when Retry is clicked', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: false,
        json: () => Promise.resolve({ error: 'Not found' }),
      });

      render(<LaborHelpersCard projectId="project-1" />);

      await waitFor(() => {
        expect(screen.getByRole('button', { name: /Retry/i })).toBeInTheDocument();
      });

      // Mock successful retry
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({ data: mockEstimationData }),
      });

      const retryBtn = screen.getByRole('button', { name: /Retry/i });
      fireEvent.click(retryBtn);

      await waitFor(() => {
        expect(mockFetch).toHaveBeenCalledTimes(2);
      });
    });

    it('opens booking URL directly if click tracking fails', async () => {
      // Set up mock to return quotes data first
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({ data: mockQuotesData }),
      });

      render(<LaborHelpersCard projectId="project-1" />);

      await waitFor(() => {
        expect(screen.getByText('HireAHelper')).toBeInTheDocument();
      });

      // Mock click tracking failure
      mockFetch.mockRejectedValueOnce(new Error('Network error'));

      const bookButtons = screen.getAllByText('Book Now');
      fireEvent.click(bookButtons[0]);

      await waitFor(() => {
        expect(mockWindowOpen).toHaveBeenCalledWith(
          'https://hireahelper.com/book',
          '_blank',
          'noopener,noreferrer'
        );
      });
    });
  });

  describe('API call', () => {
    it('fetches labor quotes for correct project', async () => {
      render(<LaborHelpersCard projectId="my-project-id" />);

      await waitFor(() => {
        expect(mockFetch).toHaveBeenCalledWith('/api/moves/my-project-id/labor-quotes');
      });
    });
  });

  describe('confidence levels', () => {
    it('displays low confidence correctly', async () => {
      mockFetch.mockResolvedValue({
        ok: true,
        json: () =>
          Promise.resolve({
            data: {
              ...mockEstimationData,
              estimation: { ...mockEstimationData.estimation, confidence: 'low' },
            },
          }),
      });

      render(<LaborHelpersCard projectId="project-1" />);

      await waitFor(() => {
        expect(screen.getByText('Low confidence')).toBeInTheDocument();
      });
    });

    it('displays high confidence correctly', async () => {
      mockFetch.mockResolvedValue({
        ok: true,
        json: () =>
          Promise.resolve({
            data: {
              ...mockEstimationData,
              estimation: { ...mockEstimationData.estimation, confidence: 'high' },
            },
          }),
      });

      render(<LaborHelpersCard projectId="project-1" />);

      await waitFor(() => {
        expect(screen.getByText('High confidence')).toBeInTheDocument();
      });
    });
  });
});
