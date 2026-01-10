/**
 * @jest-environment jsdom
 */

/**
 * Integration Settings Page Tests
 * INTEG-001: User settings allow enabling/disabling integrations
 */

import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom';
import IntegrationSettingsPage from '../page';

// Mock fetch
const mockFetch = jest.fn();
global.fetch = mockFetch;

describe('IntegrationSettingsPage', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('shows loading state initially', () => {
    mockFetch.mockImplementation(() => new Promise(() => {}));
    render(<IntegrationSettingsPage />);

    expect(screen.getByText('Integrations')).toBeInTheDocument();
  });

  it('displays partners grouped by type', async () => {
    mockFetch
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          partners: [
            {
              id: 'p1',
              name: 'Amazon',
              slug: 'amazon',
              description: 'Shopping affiliate',
              type: 'affiliate',
              status: 'active',
              features: { deepLinking: true },
            },
            {
              id: 'p2',
              name: 'eBay',
              slug: 'ebay',
              description: 'Online auction site',
              type: 'marketplace',
              status: 'active',
              features: { sellIntegration: true },
            },
          ],
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          preferences: [{ partnerId: 'p1', enabled: true }],
        }),
      });

    render(<IntegrationSettingsPage />);

    await waitFor(() => {
      expect(screen.getByText('Amazon')).toBeInTheDocument();
    });

    expect(screen.getByText('eBay')).toBeInTheDocument();
    expect(screen.getByText('Shopping affiliate')).toBeInTheDocument();
    expect(screen.getByText('Shopping')).toBeInTheDocument();
    expect(screen.getByText('Marketplace')).toBeInTheDocument();
  });

  it('shows enabled badge for enabled integrations', async () => {
    mockFetch
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          partners: [
            { id: 'p1', name: 'Partner', slug: 'partner', type: 'affiliate', status: 'active' },
          ],
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          preferences: [{ partnerId: 'p1', enabled: true }],
        }),
      });

    render(<IntegrationSettingsPage />);

    await waitFor(() => {
      expect(screen.getByText('Enabled')).toBeInTheDocument();
    });
  });

  it('shows disabled badge for disabled integrations', async () => {
    mockFetch
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          partners: [
            { id: 'p1', name: 'Partner', slug: 'partner', type: 'affiliate', status: 'active' },
          ],
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          preferences: [{ partnerId: 'p1', enabled: false }],
        }),
      });

    render(<IntegrationSettingsPage />);

    await waitFor(() => {
      expect(screen.getByText('Disabled')).toBeInTheDocument();
    });
  });

  it('toggles integration when switch clicked', async () => {
    mockFetch
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          partners: [
            { id: 'p1', name: 'Test Partner', slug: 'test', type: 'affiliate', status: 'active' },
          ],
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          preferences: [{ partnerId: 'p1', enabled: true }],
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ preference: { partnerId: 'p1', enabled: false } }),
      });

    render(<IntegrationSettingsPage />);

    await waitFor(() => {
      expect(screen.getByText('Test Partner')).toBeInTheDocument();
    });

    const toggle = screen.getByRole('switch');
    fireEvent.click(toggle);

    await waitFor(() => {
      expect(mockFetch).toHaveBeenCalledWith('/api/integrations/preferences', expect.objectContaining({
        method: 'PUT',
        body: expect.stringContaining('"enabled":false'),
      }));
    });
  });

  it('displays partner features as badges', async () => {
    mockFetch
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          partners: [
            {
              id: 'p1',
              name: 'Partner',
              slug: 'partner',
              type: 'affiliate',
              status: 'active',
              features: {
                deepLinking: true,
                priceComparison: true,
                productLookup: false,
              },
            },
          ],
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ preferences: [] }),
      });

    render(<IntegrationSettingsPage />);

    await waitFor(() => {
      expect(screen.getByText('Deep Linking')).toBeInTheDocument();
    });

    expect(screen.getByText('Price Comparison')).toBeInTheDocument();
    expect(screen.queryByText('Product Lookup')).not.toBeInTheDocument();
  });

  it('shows error state when fetch fails', async () => {
    mockFetch.mockResolvedValueOnce({
      ok: false,
      status: 500,
    });

    render(<IntegrationSettingsPage />);

    await waitFor(() => {
      expect(screen.getByText('Error loading integrations')).toBeInTheDocument();
    });

    expect(screen.getByText('Try Again')).toBeInTheDocument();
  });

  it('shows empty state when no partners', async () => {
    mockFetch
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ partners: [] }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ preferences: [] }),
      });

    render(<IntegrationSettingsPage />);

    await waitFor(() => {
      expect(screen.getByText('No integrations available')).toBeInTheDocument();
    });
  });

  it('has accessible toggle switches', async () => {
    mockFetch
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          partners: [
            { id: 'p1', name: 'Test Partner', slug: 'test', type: 'affiliate', status: 'active' },
          ],
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          preferences: [{ partnerId: 'p1', enabled: true }],
        }),
      });

    render(<IntegrationSettingsPage />);

    await waitFor(() => {
      const toggle = screen.getByRole('switch');
      expect(toggle).toHaveAttribute('aria-checked', 'true');
      expect(toggle).toHaveAttribute('aria-label', 'Disable Test Partner integration');
    });
  });

  it('shows privacy notice', async () => {
    mockFetch
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ partners: [] }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ preferences: [] }),
      });

    render(<IntegrationSettingsPage />);

    await waitFor(() => {
      expect(screen.getByText('Your privacy matters')).toBeInTheDocument();
    });
  });

  it('displays external link for partner website', async () => {
    mockFetch
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          partners: [
            {
              id: 'p1',
              name: 'Partner',
              slug: 'partner',
              type: 'affiliate',
              status: 'active',
              websiteUrl: 'https://example.com',
            },
          ],
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ preferences: [] }),
      });

    render(<IntegrationSettingsPage />);

    await waitFor(() => {
      const link = screen.getByRole('link', { name: /visit partner website/i });
      expect(link).toHaveAttribute('href', 'https://example.com');
      expect(link).toHaveAttribute('target', '_blank');
    });
  });

  it('has back to settings link', async () => {
    mockFetch
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ partners: [] }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ preferences: [] }),
      });

    render(<IntegrationSettingsPage />);

    await waitFor(() => {
      expect(screen.getByRole('link', { name: /back to settings/i })).toHaveAttribute(
        'href',
        '/settings'
      );
    });
  });

  it('groups partners by type with correct icons', async () => {
    mockFetch
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          partners: [
            { id: 'p1', name: 'P1', slug: 'p1', type: 'insurance', status: 'active' },
            { id: 'p2', name: 'P2', slug: 'p2', type: 'moving', status: 'active' },
          ],
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ preferences: [] }),
      });

    render(<IntegrationSettingsPage />);

    await waitFor(() => {
      expect(screen.getByText('Insurance')).toBeInTheDocument();
    });

    expect(screen.getByText('Moving Services')).toBeInTheDocument();
  });

  it('defaults to enabled when no preference exists', async () => {
    mockFetch
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          partners: [
            { id: 'p1', name: 'Partner', slug: 'partner', type: 'affiliate', status: 'active' },
          ],
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ preferences: [] }),
      });

    render(<IntegrationSettingsPage />);

    await waitFor(() => {
      // Default is enabled when no preference
      expect(screen.getByText('Enabled')).toBeInTheDocument();
    });
  });

  it('has minimum 44px touch targets on toggles', async () => {
    mockFetch
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          partners: [
            { id: 'p1', name: 'Partner', slug: 'partner', type: 'affiliate', status: 'active' },
          ],
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ preferences: [] }),
      });

    render(<IntegrationSettingsPage />);

    await waitFor(() => {
      const toggle = screen.getByRole('switch');
      // Check for 44px minimum touch target classes in the className attribute
      expect(toggle.className).toContain('min-w-[44px]');
      expect(toggle.className).toContain('min-h-[44px]');
    });
  });
});
