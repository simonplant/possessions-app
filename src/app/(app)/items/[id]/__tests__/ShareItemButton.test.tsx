/**
 * @jest-environment jsdom
 */
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom';
import { ShareItemButton } from '../ShareItemButton';

// Mock fetch API
const mockFetch = jest.fn();
global.fetch = mockFetch;

// Mock navigator.clipboard
const mockClipboardWriteText = jest.fn().mockResolvedValue(undefined);
Object.defineProperty(navigator, 'clipboard', {
  value: {
    writeText: mockClipboardWriteText,
  },
  writable: true,
  configurable: true,
});

// Mock window.URL
const mockCreateObjectURL = jest.fn();
const mockRevokeObjectURL = jest.fn();
global.URL.createObjectURL = mockCreateObjectURL;
global.URL.revokeObjectURL = mockRevokeObjectURL;

// Mock window.open
const mockWindowOpen = jest.fn();
window.open = mockWindowOpen;

describe('ShareItemButton', () => {
  const defaultProps = {
    itemId: 'item-123',
    itemName: 'Test Item',
  };

  beforeEach(() => {
    jest.clearAllMocks();
    mockCreateObjectURL.mockReturnValue('blob:test-url');
  });

  it('renders the Share button', () => {
    render(<ShareItemButton {...defaultProps} />);

    expect(screen.getByRole('button', { name: /share/i })).toBeInTheDocument();
  });

  it('opens dialog when Share button is clicked', async () => {
    const user = userEvent.setup();
    render(<ShareItemButton {...defaultProps} />);

    await user.click(screen.getByRole('button', { name: /share/i }));

    expect(screen.getByText('Share Item')).toBeInTheDocument();
    expect(screen.getByText(/create a shareable link/i)).toBeInTheDocument();
  });

  it('shows share options form by default', async () => {
    const user = userEvent.setup();
    render(<ShareItemButton {...defaultProps} />);

    await user.click(screen.getByRole('button', { name: /share/i }));

    expect(screen.getByText('Share Purpose')).toBeInTheDocument();
    expect(screen.getByText('Link Expires In')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /create share link/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /pdf/i })).toBeInTheDocument();
  });

  it('creates share link when button clicked', async () => {
    const user = userEvent.setup();
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: () =>
        Promise.resolve({
          data: {
            id: 'share-1',
            shareCode: 'ABC123',
            shareUrl: 'http://localhost:3000/share/ABC123',
            expiresAt: new Date(Date.now() + 72 * 60 * 60 * 1000).toISOString(),
          },
        }),
    });

    render(<ShareItemButton {...defaultProps} />);

    await user.click(screen.getByRole('button', { name: /share/i }));
    await user.click(screen.getByRole('button', { name: /create share link/i }));

    await waitFor(() => {
      expect(screen.getByText(/share link created!/i)).toBeInTheDocument();
    });

    expect(mockFetch).toHaveBeenCalledWith(
      '/api/items/item-123/share',
      expect.objectContaining({
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
      })
    );
  });

  it('copies link to clipboard and shows confirmation', async () => {
    const user = userEvent.setup();
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: () =>
        Promise.resolve({
          data: {
            shareUrl: 'http://localhost:3000/share/ABC123',
          },
        }),
    });

    render(<ShareItemButton {...defaultProps} />);

    await user.click(screen.getByRole('button', { name: /share/i }));
    await user.click(screen.getByRole('button', { name: /create share link/i }));

    await waitFor(() => {
      expect(screen.getByText(/share link created!/i)).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: /copy/i }));

    // Verify the UI shows "Copied" confirmation
    await waitFor(() => {
      expect(screen.getByText(/copied/i)).toBeInTheDocument();
    });
  });

  it('closes dialog when X button clicked', async () => {
    const user = userEvent.setup();
    render(<ShareItemButton {...defaultProps} />);

    await user.click(screen.getByRole('button', { name: /share/i }));
    expect(screen.getByText('Share Item')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /close dialog/i }));

    await waitFor(() => {
      expect(screen.queryByText('Share Item')).not.toBeInTheDocument();
    });
  });

  it('shows email share option after creating link', async () => {
    const user = userEvent.setup();
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: () =>
        Promise.resolve({
          data: {
            shareUrl: 'http://localhost:3000/share/ABC123',
          },
        }),
    });

    render(<ShareItemButton {...defaultProps} />);

    await user.click(screen.getByRole('button', { name: /share/i }));
    await user.click(screen.getByRole('button', { name: /create share link/i }));

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /email/i })).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: /email/i }));

    expect(mockWindowOpen).toHaveBeenCalledWith(
      expect.stringContaining('mailto:')
    );
  });

  it('handles create share error gracefully', async () => {
    const user = userEvent.setup();
    const alertMock = jest.spyOn(window, 'alert').mockImplementation(() => {});
    mockFetch.mockResolvedValueOnce({
      ok: false,
      json: () => Promise.resolve({ error: 'Server error' }),
    });

    render(<ShareItemButton {...defaultProps} />);

    await user.click(screen.getByRole('button', { name: /share/i }));
    await user.click(screen.getByRole('button', { name: /create share link/i }));

    await waitFor(() => {
      expect(alertMock).toHaveBeenCalledWith('Server error');
    });

    alertMock.mockRestore();
  });

  it('allows selecting different share purpose', async () => {
    const user = userEvent.setup();
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: () =>
        Promise.resolve({
          data: {
            shareUrl: 'http://localhost:3000/share/ABC123',
          },
        }),
    });

    render(<ShareItemButton {...defaultProps} />);

    await user.click(screen.getByRole('button', { name: /share/i }));

    // Get the purpose select (first combobox)
    const selects = screen.getAllByRole('combobox');
    await user.selectOptions(selects[0], 'insurer');

    await user.click(screen.getByRole('button', { name: /create share link/i }));

    expect(mockFetch).toHaveBeenCalledWith(
      '/api/items/item-123/share',
      expect.objectContaining({
        body: expect.stringContaining('"purpose":"insurer"'),
      })
    );
  });

  it('allows toggling include location option', async () => {
    const user = userEvent.setup();
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: () =>
        Promise.resolve({
          data: {
            shareUrl: 'http://localhost:3000/share/ABC123',
          },
        }),
    });

    render(<ShareItemButton {...defaultProps} />);

    await user.click(screen.getByRole('button', { name: /share/i }));

    const locationCheckbox = screen.getByRole('checkbox');
    await user.click(locationCheckbox);

    await user.click(screen.getByRole('button', { name: /create share link/i }));

    expect(mockFetch).toHaveBeenCalledWith(
      '/api/items/item-123/share',
      expect.objectContaining({
        body: expect.stringContaining('"includeLocation":true'),
      })
    );
  });

  it('allows creating another link after first one', async () => {
    const user = userEvent.setup();
    mockFetch.mockResolvedValue({
      ok: true,
      json: () =>
        Promise.resolve({
          data: {
            shareUrl: 'http://localhost:3000/share/ABC123',
          },
        }),
    });

    render(<ShareItemButton {...defaultProps} />);

    await user.click(screen.getByRole('button', { name: /share/i }));
    await user.click(screen.getByRole('button', { name: /create share link/i }));

    await waitFor(() => {
      expect(screen.getByText(/share link created!/i)).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: /create another link/i }));

    expect(screen.getByText('Share Purpose')).toBeInTheDocument();
  });
});
