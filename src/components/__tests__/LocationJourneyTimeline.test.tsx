/**
 * @jest-environment jsdom
 */
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom';
import { LocationJourneyTimeline } from '@/app/(app)/items/[id]/LocationJourneyTimeline';

// Mock fetch
const mockFetch = jest.fn();
global.fetch = mockFetch;

// Mock error logger
jest.mock('@/lib/error-logger', () => ({
  logError: jest.fn(),
}));

const mockJourneyData = [
  {
    buildingId: 'building-1',
    buildingName: 'Home',
    locationId: 'loc-1',
    locationName: 'Living Room',
    containerId: null,
    containerName: null,
    arrivedAt: '2024-01-01T10:00:00.000Z',
    departedAt: '2024-01-15T14:00:00.000Z',
    durationMs: 14 * 24 * 60 * 60 * 1000 + 4 * 60 * 60 * 1000, // 14 days, 4 hours
    isCurrent: false,
    arrivalEventType: 'created',
    verifications: [],
  },
  {
    buildingId: 'building-2',
    buildingName: 'Office',
    locationId: 'loc-2',
    locationName: 'Desk',
    containerId: null,
    containerName: null,
    arrivedAt: '2024-01-15T14:00:00.000Z',
    departedAt: null,
    durationMs: 30 * 24 * 60 * 60 * 1000, // 30 days
    isCurrent: true,
    arrivalEventType: 'moved',
    verifications: [
      {
        verifiedAt: '2024-02-01T10:00:00.000Z',
        status: 'confirmed',
        evidencePhotoUrl: 'https://example.com/photo.jpg',
        notes: 'Found on desk',
      },
    ],
  },
];

describe('LocationJourneyTimeline', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('Loading state', () => {
    it('shows skeleton loading state initially', () => {
      mockFetch.mockImplementation(
        () => new Promise(() => {}) // Never resolves
      );

      render(<LocationJourneyTimeline itemId="item-1" />);

      expect(screen.getByText('Location Journey')).toBeInTheDocument();
    });
  });

  describe('Empty state', () => {
    it('shows empty message when no journey data', async () => {
      mockFetch.mockResolvedValue({
        ok: true,
        json: () => Promise.resolve({ data: [] }),
      });

      render(<LocationJourneyTimeline itemId="item-1" />);

      await waitFor(() => {
        expect(screen.getByText('No location history found')).toBeInTheDocument();
      });
    });

    it('shows helpful hint about when history appears', async () => {
      mockFetch.mockResolvedValue({
        ok: true,
        json: () => Promise.resolve({ data: [] }),
      });

      render(<LocationJourneyTimeline itemId="item-1" />);

      await waitFor(() => {
        expect(
          screen.getByText('Location history will appear when the item is moved or verified')
        ).toBeInTheDocument();
      });
    });
  });

  describe('Journey display', () => {
    it('displays location entries', async () => {
      mockFetch.mockResolvedValue({
        ok: true,
        json: () => Promise.resolve({ data: mockJourneyData }),
      });

      render(<LocationJourneyTimeline itemId="item-1" />);

      await waitFor(() => {
        expect(screen.getByText('Home → Living Room')).toBeInTheDocument();
        expect(screen.getByText('Office → Desk')).toBeInTheDocument();
      });
    });

    it('shows location count badge', async () => {
      mockFetch.mockResolvedValue({
        ok: true,
        json: () => Promise.resolve({ data: mockJourneyData }),
      });

      render(<LocationJourneyTimeline itemId="item-1" />);

      await waitFor(() => {
        expect(screen.getByText('2 locations')).toBeInTheDocument();
      });
    });

    it('highlights current location', async () => {
      mockFetch.mockResolvedValue({
        ok: true,
        json: () => Promise.resolve({ data: mockJourneyData }),
      });

      render(<LocationJourneyTimeline itemId="item-1" />);

      await waitFor(() => {
        expect(screen.getByText('Current')).toBeInTheDocument();
      });
    });

    it('shows arrival event type', async () => {
      mockFetch.mockResolvedValue({
        ok: true,
        json: () => Promise.resolve({ data: mockJourneyData }),
      });

      render(<LocationJourneyTimeline itemId="item-1" />);

      await waitFor(() => {
        expect(screen.getByText(/Created here on/)).toBeInTheDocument();
        expect(screen.getByText(/Moved here on/)).toBeInTheDocument();
      });
    });
  });

  describe('Duration formatting', () => {
    it('formats days correctly', async () => {
      mockFetch.mockResolvedValue({
        ok: true,
        json: () => Promise.resolve({ data: mockJourneyData }),
      });

      render(<LocationJourneyTimeline itemId="item-1" />);

      await waitFor(() => {
        // 14 days and 4 hours
        expect(screen.getByText('14d 4h')).toBeInTheDocument();
      });
    });

    it('formats months correctly', async () => {
      mockFetch.mockResolvedValue({
        ok: true,
        json: () => Promise.resolve({ data: mockJourneyData }),
      });

      render(<LocationJourneyTimeline itemId="item-1" />);

      await waitFor(() => {
        // 30 days = 1 month
        expect(screen.getByText('1mo')).toBeInTheDocument();
      });
    });
  });

  describe('Verification display', () => {
    it('shows verification count', async () => {
      mockFetch.mockResolvedValue({
        ok: true,
        json: () => Promise.resolve({ data: mockJourneyData }),
      });

      render(<LocationJourneyTimeline itemId="item-1" />);

      await waitFor(() => {
        expect(screen.getByText('Verified 1 time')).toBeInTheDocument();
      });
    });

    it('expands verification details on click', async () => {
      mockFetch.mockResolvedValue({
        ok: true,
        json: () => Promise.resolve({ data: mockJourneyData }),
      });

      render(<LocationJourneyTimeline itemId="item-1" />);

      await waitFor(() => {
        expect(screen.getByText('Verified 1 time')).toBeInTheDocument();
      });

      // Find and click the expand button
      const expandButtons = screen.getAllByRole('button');
      fireEvent.click(expandButtons[0]);

      await waitFor(() => {
        expect(screen.getByText('Verification History')).toBeInTheDocument();
        expect(screen.getByText('(confirmed)')).toBeInTheDocument();
        expect(screen.getByText('Found on desk')).toBeInTheDocument();
        expect(screen.getByText('View evidence photo')).toBeInTheDocument();
      });
    });
  });

  describe('Container display', () => {
    it('shows container name when item is in container', async () => {
      const containerData = [
        {
          buildingId: 'building-1',
          buildingName: 'Storage',
          locationId: 'loc-1',
          locationName: 'Unit A',
          containerId: 'container-1',
          containerName: 'Box 5',
          arrivedAt: '2024-01-01T10:00:00.000Z',
          departedAt: null,
          durationMs: 24 * 60 * 60 * 1000,
          isCurrent: true,
          arrivalEventType: 'created',
          verifications: [],
        },
      ];

      mockFetch.mockResolvedValue({
        ok: true,
        json: () => Promise.resolve({ data: containerData }),
      });

      render(<LocationJourneyTimeline itemId="item-1" />);

      await waitFor(() => {
        expect(screen.getByText('Storage → Unit A → in Box 5')).toBeInTheDocument();
      });
    });
  });

  describe('API interaction', () => {
    it('fetches from correct endpoint', async () => {
      mockFetch.mockResolvedValue({
        ok: true,
        json: () => Promise.resolve({ data: [] }),
      });

      render(<LocationJourneyTimeline itemId="item-123" />);

      await waitFor(() => {
        expect(mockFetch).toHaveBeenCalledWith('/api/items/item-123/location-history');
      });
    });

    it('handles API error gracefully', async () => {
      mockFetch.mockResolvedValue({
        ok: false,
        status: 500,
      });

      render(<LocationJourneyTimeline itemId="item-1" />);

      await waitFor(() => {
        expect(screen.getByText('No location history found')).toBeInTheDocument();
      });
    });

    it('handles network error gracefully', async () => {
      mockFetch.mockRejectedValue(new Error('Network error'));

      render(<LocationJourneyTimeline itemId="item-1" />);

      await waitFor(() => {
        expect(screen.getByText('No location history found')).toBeInTheDocument();
      });
    });
  });

  describe('Singular/plural grammar', () => {
    it('shows singular "location" for single entry', async () => {
      const singleLocation = [mockJourneyData[0]];

      mockFetch.mockResolvedValue({
        ok: true,
        json: () => Promise.resolve({ data: singleLocation }),
      });

      render(<LocationJourneyTimeline itemId="item-1" />);

      await waitFor(() => {
        expect(screen.getByText('1 location')).toBeInTheDocument();
      });
    });

    it('shows plural "locations" for multiple entries', async () => {
      mockFetch.mockResolvedValue({
        ok: true,
        json: () => Promise.resolve({ data: mockJourneyData }),
      });

      render(<LocationJourneyTimeline itemId="item-1" />);

      await waitFor(() => {
        expect(screen.getByText('2 locations')).toBeInTheDocument();
      });
    });
  });
});
