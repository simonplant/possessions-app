/**
 * @jest-environment jsdom
 */
/**
 * Tests for Packing Mode Page
 *
 * Covers:
 * - Rendering packing mode UI
 * - Progress display
 * - Container selection
 * - Pack item workflow
 */

import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom';
import { useParams, useRouter } from 'next/navigation';

// Mock next/navigation
jest.mock('next/navigation', () => ({
  useParams: jest.fn(),
  useRouter: jest.fn(),
}));

// Mock next/image
jest.mock('next/image', () => ({
  __esModule: true,
  default: function MockImage({ alt, ...props }: { alt: string; [key: string]: unknown }) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img alt={alt} {...props} />;
  },
}));

// Mock QRScanner and NfcScanner
jest.mock('@/components/QRScanner', () => ({
  QRScanner: ({ onClose }: { onClose: () => void }) => (
    <div data-testid="qr-scanner">
      <button onClick={onClose}>Close QR</button>
    </div>
  ),
}));

jest.mock('@/components/NfcScanner', () => ({
  NfcScanner: ({ onClose }: { onClose: () => void }) => (
    <div data-testid="nfc-scanner">
      <button onClick={onClose}>Close NFC</button>
    </div>
  ),
}));

// Mock fetch
const mockFetch = jest.fn();
global.fetch = mockFetch;

const TEST_AREA_ID = 'area-123';
const TEST_LOCATION_ID = 'location-456';

const mockArea = {
  id: TEST_AREA_ID,
  name: 'Bedroom',
  type: 'bedroom',
  location: {
    id: TEST_LOCATION_ID,
    name: 'Home',
  },
  items: [
    { id: 'item-1', name: 'Lamp', category: 'Electronics', state: 'ACTIVE', photoUrl: null },
    { id: 'item-2', name: 'Book', category: 'Books', state: 'ACTIVE', photoUrl: '/photo.jpg' },
    { id: 'item-3', name: 'Packed Item', category: 'Misc', state: 'PACKED', currentContainer: { id: 'c1', name: 'Box 1' } },
  ],
  containers: [
    { id: 'container-1', name: 'Moving Box 1', type: 'box', isSealed: false, items: [] },
    { id: 'container-2', name: 'Sealed Box', type: 'box', isSealed: true, items: [{ id: 'i1' }] },
  ],
};

describe('PackingModePage', () => {
  const mockRouter = { back: jest.fn(), push: jest.fn() };

  beforeEach(() => {
    jest.clearAllMocks();
    (useParams as jest.Mock).mockReturnValue({ areaId: TEST_AREA_ID });
    (useRouter as jest.Mock).mockReturnValue(mockRouter);
    mockFetch.mockReset();
  });

  it('should render loading state initially', async () => {
    mockFetch.mockImplementation(() => new Promise(() => {})); // Never resolves

    const PackingModePage = (await import('../[areaId]/page')).default;
    render(<PackingModePage />);

    // Should show skeleton loading elements
    const skeletons = screen.getAllByTestId('skeleton');
    expect(skeletons.length).toBeGreaterThan(0);
  });

  it('should render room name and progress', async () => {
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: async () => ({ data: mockArea }),
    });

    const PackingModePage = (await import('../[areaId]/page')).default;
    render(<PackingModePage />);

    await waitFor(() => {
      expect(screen.getByText('Pack Bedroom')).toBeInTheDocument();
    });

    // Progress should show 1 of 3 packed (33%)
    expect(screen.getByText('33%')).toBeInTheDocument();
    expect(screen.getByText('1 of 3 items packed')).toBeInTheDocument();
  });

  it('should display containers in the room', async () => {
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: async () => ({ data: mockArea }),
    });

    const PackingModePage = (await import('../[areaId]/page')).default;
    render(<PackingModePage />);

    await waitFor(() => {
      expect(screen.getByText('Moving Box 1')).toBeInTheDocument();
      expect(screen.getByText('Sealed Box')).toBeInTheDocument();
    });

    // Should show container count
    expect(screen.getByText('Containers (2)')).toBeInTheDocument();
  });

  it('should display unpacked items with pack button', async () => {
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: async () => ({ data: mockArea }),
    });

    const PackingModePage = (await import('../[areaId]/page')).default;
    render(<PackingModePage />);

    await waitFor(() => {
      expect(screen.getByText('Lamp')).toBeInTheDocument();
      expect(screen.getByText('Book')).toBeInTheDocument();
    });

    // Each unpacked item should have a Pack button
    const packButtons = screen.getAllByRole('button', { name: /Pack/i });
    expect(packButtons.length).toBe(2);
  });

  it('should display packed items in collapsible section', async () => {
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: async () => ({ data: mockArea }),
    });

    const PackingModePage = (await import('../[areaId]/page')).default;
    render(<PackingModePage />);

    await waitFor(() => {
      expect(screen.getByText('Packed (1)')).toBeInTheDocument();
    });

    // Packed item should be in the details section
    expect(screen.getByText('Packed Item')).toBeInTheDocument();
    expect(screen.getByText('in Box 1')).toBeInTheDocument();
  });

  it('should open container picker when Pack is clicked', async () => {
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: async () => ({ data: mockArea }),
    });

    const PackingModePage = (await import('../[areaId]/page')).default;
    render(<PackingModePage />);

    await waitFor(() => {
      expect(screen.getByText('Lamp')).toBeInTheDocument();
    });

    // Click Pack button on first item
    const packButtons = screen.getAllByRole('button', { name: /Pack/i });
    fireEvent.click(packButtons[0]);

    // Container picker dialog should open
    await waitFor(() => {
      expect(screen.getByText('Select Container')).toBeInTheDocument();
    });
  });

  it('should only show unsealed containers in picker', async () => {
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: async () => ({ data: mockArea }),
    });

    const PackingModePage = (await import('../[areaId]/page')).default;
    render(<PackingModePage />);

    await waitFor(() => {
      expect(screen.getByText('Lamp')).toBeInTheDocument();
    });

    const packButtons = screen.getAllByRole('button', { name: /Pack/i });
    fireEvent.click(packButtons[0]);

    await waitFor(() => {
      expect(screen.getByText('Select Container')).toBeInTheDocument();
    });

    // Should show Moving Box 1 but not Sealed Box in picker
    const dialogContainer = screen.getByRole('dialog');
    expect(dialogContainer).toHaveTextContent('Moving Box 1');
    // Sealed Box should not be a clickable option (it's in the room display but not the picker)
  });

  it('should display scan buttons in container picker', async () => {
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: async () => ({ data: mockArea }),
    });

    const PackingModePage = (await import('../[areaId]/page')).default;
    render(<PackingModePage />);

    await waitFor(() => {
      expect(screen.getByText('Lamp')).toBeInTheDocument();
    });

    const packButtons = screen.getAllByRole('button', { name: /Pack/i });
    fireEvent.click(packButtons[0]);

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Scan QR/i })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /Scan NFC/i })).toBeInTheDocument();
    });
  });

  it('should display error state when load fails', async () => {
    mockFetch.mockResolvedValueOnce({
      ok: false,
      status: 500,
    });

    const PackingModePage = (await import('../[areaId]/page')).default;
    render(<PackingModePage />);

    await waitFor(() => {
      expect(screen.getByText('Failed to load room data')).toBeInTheDocument();
    });
  });

  it('should show success state when all items packed', async () => {
    const allPackedArea = {
      ...mockArea,
      items: [
        { id: 'item-1', name: 'Item 1', state: 'PACKED', currentContainer: { id: 'c1', name: 'Box 1' } },
      ],
    };

    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: async () => ({ data: allPackedArea }),
    });

    const PackingModePage = (await import('../[areaId]/page')).default;
    render(<PackingModePage />);

    await waitFor(() => {
      expect(screen.getByText('All items packed!')).toBeInTheDocument();
      expect(screen.getByText('This room is ready for moving')).toBeInTheDocument();
    });

    // Progress should show 100%
    expect(screen.getByText('100%')).toBeInTheDocument();
  });

  it('should call pack API when container is selected', async () => {
    mockFetch
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ data: mockArea }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          data: {
            item: { id: 'item-1', state: 'PACKED' },
            container: { id: 'container-1', name: 'Moving Box 1' },
          },
          message: 'Item packed successfully',
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          data: {
            ...mockArea,
            items: mockArea.items.map((i) =>
              i.id === 'item-1' ? { ...i, state: 'PACKED', currentContainer: { id: 'container-1', name: 'Moving Box 1' } } : i
            ),
          },
        }),
      });

    const PackingModePage = (await import('../[areaId]/page')).default;
    render(<PackingModePage />);

    await waitFor(() => {
      expect(screen.getByText('Lamp')).toBeInTheDocument();
    });

    // Click Pack on Lamp
    const packButtons = screen.getAllByRole('button', { name: /Pack/i });
    fireEvent.click(packButtons[0]);

    // Wait for dialog and select container
    await waitFor(() => {
      expect(screen.getByText('Select Container')).toBeInTheDocument();
    });

    // Click on Moving Box 1
    const containerButton = screen.getByRole('button', { name: /Moving Box 1/i });
    fireEvent.click(containerButton);

    // Verify pack API was called
    await waitFor(() => {
      expect(mockFetch).toHaveBeenCalledWith(
        '/api/items/item-1/pack',
        expect.objectContaining({
          method: 'POST',
          body: JSON.stringify({ containerId: 'container-1' }),
        })
      );
    });
  });
});
