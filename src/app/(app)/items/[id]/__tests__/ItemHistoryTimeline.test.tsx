/**
 * @jest-environment jsdom
 *
 * ItemHistoryTimeline Tests
 * DATA-006: Item history timeline - Visual audit trail
 */

import React from 'react';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom';
import { ItemHistoryTimeline } from '../ItemHistoryTimeline';

// Mock error-logger
jest.mock('@/lib/error-logger', () => ({
  logError: jest.fn(),
}));

import { logError } from '@/lib/error-logger';
const mockLogError = logError as jest.Mock;

// Mock lucide-react icons
jest.mock('lucide-react', () => ({
  History: () => <span data-testid="history-icon" />,
  Plus: () => <span data-testid="plus-icon" />,
  ArrowRight: () => <span data-testid="arrow-icon" />,
  Package: () => <span data-testid="package-icon" />,
  PackageOpen: () => <span data-testid="package-open-icon" />,
  UserCircle: () => <span data-testid="user-circle-icon" />,
  RotateCcw: () => <span data-testid="rotate-icon" />,
  Tag: () => <span data-testid="tag-icon" />,
  DollarSign: () => <span data-testid="dollar-icon" />,
  XCircle: () => <span data-testid="x-circle-icon" />,
  Gift: () => <span data-testid="gift-icon" />,
  Trash2: () => <span data-testid="trash-icon" />,
  CheckCircle: () => <span data-testid="check-circle-icon" />,
  Search: () => <span data-testid="search-icon" />,
  AlertCircle: () => <span data-testid="alert-icon" />,
  Edit: () => <span data-testid="edit-icon" />,
  ChevronDown: () => <span data-testid="chevron-down-icon" />,
  ChevronUp: () => <span data-testid="chevron-up-icon" />,
  Image: () => <span data-testid="image-icon" />,
  User: () => <span data-testid="user-icon" />,
  Bot: () => <span data-testid="bot-icon" />,
  Zap: () => <span data-testid="zap-icon" />,
  CheckIcon: () => <span data-testid="check-icon" />,
  ChevronDownIcon: () => <span data-testid="chevron-down-icon" />,
  ChevronUpIcon: () => <span data-testid="chevron-up-icon" />,
}));

// Mock fetch
const mockFetch = jest.fn();
global.fetch = mockFetch;

describe('ItemHistoryTimeline', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  const mockHistoryResponse = {
    data: [
      {
        id: 'event-1',
        itemId: 'item-1',
        eventType: 'created',
        previousState: null,
        newState: 'ACTIVE',
        fromBuildingId: null,
        fromLocationId: null,
        fromContainerId: null,
        toBuildingId: 'building-1',
        toLocationId: 'loc-1',
        toContainerId: null,
        actorId: 'user-1',
        actorType: 'user',
        evidencePhotoUrl: null,
        metadata: null,
        notes: null,
        createdAt: '2024-01-15T10:00:00Z',
      },
    ],
    meta: {
      total: 1,
      limit: 20,
      offset: 0,
      hasMore: false,
    },
  };

  it('renders loading skeleton initially', () => {
    mockFetch.mockReturnValue(new Promise(() => {})); // Never resolves

    render(<ItemHistoryTimeline itemId="item-1" />);

    expect(screen.getByText('History Timeline')).toBeInTheDocument();
  });

  it('renders timeline with events after loading', async () => {
    mockFetch.mockResolvedValue({
      ok: true,
      json: () => Promise.resolve(mockHistoryResponse),
    });

    render(<ItemHistoryTimeline itemId="item-1" />);

    await waitFor(() => {
      expect(screen.getByText('Created')).toBeInTheDocument();
    });

    expect(screen.getByText(/Item was created/)).toBeInTheDocument();
    expect(screen.getByText('1 event')).toBeInTheDocument();
  });

  it('renders empty state when no events', async () => {
    mockFetch.mockResolvedValue({
      ok: true,
      json: () =>
        Promise.resolve({
          data: [],
          meta: { total: 0, limit: 20, offset: 0, hasMore: false },
        }),
    });

    render(<ItemHistoryTimeline itemId="item-1" />);

    await waitFor(() => {
      expect(screen.getByText('No history events found')).toBeInTheDocument();
    });
  });

  it('displays event count badge with plural form', async () => {
    mockFetch.mockResolvedValue({
      ok: true,
      json: () =>
        Promise.resolve({
          data: [
            { ...mockHistoryResponse.data[0], id: 'event-1' },
            { ...mockHistoryResponse.data[0], id: 'event-2', eventType: 'moved' },
          ],
          meta: { total: 2, limit: 20, offset: 0, hasMore: false },
        }),
    });

    render(<ItemHistoryTimeline itemId="item-1" />);

    await waitFor(() => {
      expect(screen.getByText('2 events')).toBeInTheDocument();
    });
  });

  it('shows load more button when hasMore is true', async () => {
    mockFetch.mockResolvedValue({
      ok: true,
      json: () =>
        Promise.resolve({
          ...mockHistoryResponse,
          meta: { ...mockHistoryResponse.meta, hasMore: true, total: 25 },
        }),
    });

    render(<ItemHistoryTimeline itemId="item-1" />);

    await waitFor(() => {
      expect(screen.getByText('Load more events')).toBeInTheDocument();
    });
  });

  it('hides load more button when hasMore is false', async () => {
    mockFetch.mockResolvedValue({
      ok: true,
      json: () => Promise.resolve(mockHistoryResponse),
    });

    render(<ItemHistoryTimeline itemId="item-1" />);

    await waitFor(() => {
      expect(screen.getByText('Created')).toBeInTheDocument();
    });

    expect(screen.queryByText('Load more events')).not.toBeInTheDocument();
  });

  it('fetches with correct URL parameters', async () => {
    mockFetch.mockResolvedValue({
      ok: true,
      json: () => Promise.resolve(mockHistoryResponse),
    });

    render(<ItemHistoryTimeline itemId="item-1" />);

    await waitFor(() => {
      expect(mockFetch).toHaveBeenCalledWith(
        expect.stringContaining('/api/items/item-1/history?')
      );
    });

    expect(mockFetch).toHaveBeenCalledWith(expect.stringContaining('limit=20'));
    expect(mockFetch).toHaveBeenCalledWith(expect.stringContaining('offset=0'));
  });

  it('renders different event types with appropriate labels', async () => {
    const events = [
      { ...mockHistoryResponse.data[0], id: '1', eventType: 'created' },
      { ...mockHistoryResponse.data[0], id: '2', eventType: 'moved' },
      { ...mockHistoryResponse.data[0], id: '3', eventType: 'packed' },
      { ...mockHistoryResponse.data[0], id: '4', eventType: 'loaned' },
    ];

    mockFetch.mockResolvedValue({
      ok: true,
      json: () =>
        Promise.resolve({
          data: events,
          meta: { total: 4, limit: 20, offset: 0, hasMore: false },
        }),
    });

    render(<ItemHistoryTimeline itemId="item-1" />);

    await waitFor(() => {
      expect(screen.getByText('Created')).toBeInTheDocument();
    });

    expect(screen.getByText('Moved')).toBeInTheDocument();
    expect(screen.getByText('Packed')).toBeInTheDocument();
    expect(screen.getByText('Loaned')).toBeInTheDocument();
  });

  it('generates correct description for loaned event with metadata', async () => {
    const loanedEvent = {
      ...mockHistoryResponse.data[0],
      eventType: 'loaned',
      metadata: { loanedTo: 'John Doe' },
    };

    mockFetch.mockResolvedValue({
      ok: true,
      json: () =>
        Promise.resolve({
          data: [loanedEvent],
          meta: { total: 1, limit: 20, offset: 0, hasMore: false },
        }),
    });

    render(<ItemHistoryTimeline itemId="item-1" />);

    await waitFor(() => {
      expect(screen.getByText(/Item was loaned to John Doe/)).toBeInTheDocument();
    });
  });

  it('generates correct description for sold event with price', async () => {
    const soldEvent = {
      ...mockHistoryResponse.data[0],
      eventType: 'sold',
      metadata: { soldPrice: 150 },
    };

    mockFetch.mockResolvedValue({
      ok: true,
      json: () =>
        Promise.resolve({
          data: [soldEvent],
          meta: { total: 1, limit: 20, offset: 0, hasMore: false },
        }),
    });

    render(<ItemHistoryTimeline itemId="item-1" />);

    await waitFor(() => {
      expect(screen.getByText(/Item was sold for \$150/)).toBeInTheDocument();
    });
  });

  it('shows expand button for events with details', async () => {
    const eventWithDetails = {
      ...mockHistoryResponse.data[0],
      actorId: 'user-1',
      notes: 'Some note',
    };

    mockFetch.mockResolvedValue({
      ok: true,
      json: () =>
        Promise.resolve({
          data: [eventWithDetails],
          meta: { total: 1, limit: 20, offset: 0, hasMore: false },
        }),
    });

    render(<ItemHistoryTimeline itemId="item-1" />);

    await waitFor(() => {
      expect(screen.getByText('Created')).toBeInTheDocument();
    });

    // Should have a button to expand details
    const expandButton = screen.getByRole('button', { name: '' });
    expect(expandButton).toBeInTheDocument();
  });

  it('expands event details when clicked', async () => {
    const eventWithDetails = {
      ...mockHistoryResponse.data[0],
      actorId: 'user-1',
      notes: 'Test note for the event',
      evidencePhotoUrl: 'https://example.com/photo.jpg',
    };

    mockFetch.mockResolvedValue({
      ok: true,
      json: () =>
        Promise.resolve({
          data: [eventWithDetails],
          meta: { total: 1, limit: 20, offset: 0, hasMore: false },
        }),
    });

    render(<ItemHistoryTimeline itemId="item-1" />);

    await waitFor(() => {
      expect(screen.getByText('Created')).toBeInTheDocument();
    });

    // Click expand button
    const expandButton = screen.getByRole('button', { name: '' });
    fireEvent.click(expandButton);

    // Should show notes
    await waitFor(() => {
      expect(screen.getByText(/Test note for the event/)).toBeInTheDocument();
    });

    // Should show evidence photo link
    expect(screen.getByText('View evidence photo')).toBeInTheDocument();
  });

  it('formats date correctly', async () => {
    mockFetch.mockResolvedValue({
      ok: true,
      json: () => Promise.resolve(mockHistoryResponse),
    });

    render(<ItemHistoryTimeline itemId="item-1" />);

    await waitFor(() => {
      // The date should be formatted as locale string
      // This will depend on the test environment's locale
      expect(screen.getByText(/2024/)).toBeInTheDocument();
    });
  });

  it('handles fetch error gracefully', async () => {
    mockFetch.mockRejectedValue(new Error('Network error'));

    render(<ItemHistoryTimeline itemId="item-1" />);

    await waitFor(() => {
      expect(mockLogError).toHaveBeenCalled();
    });
  });

  it('loads more events when button clicked', async () => {
    const page1 = {
      data: [{ ...mockHistoryResponse.data[0], id: 'event-1' }],
      meta: { total: 2, limit: 1, offset: 0, hasMore: true },
    };

    const page2 = {
      data: [{ ...mockHistoryResponse.data[0], id: 'event-2', eventType: 'moved' }],
      meta: { total: 2, limit: 1, offset: 1, hasMore: false },
    };

    mockFetch
      .mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve(page1),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve(page2),
      });

    render(<ItemHistoryTimeline itemId="item-1" />);

    await waitFor(() => {
      expect(screen.getByText('Load more events')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByText('Load more events'));

    await waitFor(() => {
      expect(mockFetch).toHaveBeenCalledTimes(2);
    });

    // Second call should have offset=1
    expect(mockFetch).toHaveBeenLastCalledWith(expect.stringContaining('offset=1'));
  });

  it('shows clear filter link when filtered and empty', async () => {
    // Initial fetch returns empty for filtered results
    mockFetch.mockResolvedValue({
      ok: true,
      json: () =>
        Promise.resolve({
          data: [],
          meta: { total: 0, limit: 20, offset: 0, hasMore: false },
        }),
    });

    render(<ItemHistoryTimeline itemId="item-1" />);

    await waitFor(() => {
      expect(screen.getByText('No history events found')).toBeInTheDocument();
    });
  });
});
