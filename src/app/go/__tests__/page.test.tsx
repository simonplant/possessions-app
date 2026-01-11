/**
 * @jest-environment jsdom
 */
import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';

/**
 * Unit tests for Short Link Redirect Page
 * INTEG-002: Deep linking service - Generate tracked links to partners
 */

// Mock next/navigation
jest.mock('next/navigation', () => ({
  useParams: jest.fn(() => ({ shortCode: 'abc123xyz0' })),
  useRouter: jest.fn(() => ({ push: jest.fn() })),
}));

// Mock fetch
const mockFetch = jest.fn();
global.fetch = mockFetch;

describe('ShortLinkRedirectPage', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('shows loading state initially', async () => {
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        data: {
          url: 'https://partner.example.com/product',
          platform: 'web',
        },
      }),
    });

    const ShortLinkRedirectPage = (await import('../[shortCode]/page')).default;

    render(<ShortLinkRedirectPage />);

    expect(screen.getByText('Redirecting...')).toBeInTheDocument();
  });

  it('fetches with correct short code on successful resolution', async () => {
    const targetUrl = 'https://partner.example.com/product?ref=abc123xyz0';
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        data: {
          url: targetUrl,
          platform: 'web',
        },
      }),
    });

    const ShortLinkRedirectPage = (await import('../[shortCode]/page')).default;

    render(<ShortLinkRedirectPage />);

    // Wait for fetch to complete
    await waitFor(() => {
      expect(mockFetch).toHaveBeenCalledWith(
        '/api/deep-links/resolve?code=abc123xyz0'
      );
    });

    // Note: Cannot verify window.location.href in jsdom - verify API call was made
    // The actual redirect happens via window.location.href = url in the component
  });

  it('shows error state for invalid link', async () => {
    mockFetch.mockResolvedValueOnce({
      ok: false,
      json: async () => ({
        error: 'Link not found or has expired',
      }),
    });

    const ShortLinkRedirectPage = (await import('../[shortCode]/page')).default;

    render(<ShortLinkRedirectPage />);

    await waitFor(() => {
      expect(screen.getByText('Link Unavailable')).toBeInTheDocument();
    });

    expect(
      screen.getByText('Link not found or has expired')
    ).toBeInTheDocument();
  });

  it('shows error state when fetch fails', async () => {
    mockFetch.mockRejectedValueOnce(new Error('Network error'));

    const ShortLinkRedirectPage = (await import('../[shortCode]/page')).default;

    render(<ShortLinkRedirectPage />);

    await waitFor(() => {
      expect(screen.getByText('Link Unavailable')).toBeInTheDocument();
    });

    expect(
      screen.getByText('Failed to resolve link. Please try again.')
    ).toBeInTheDocument();
  });

  it('displays Go Home button on error', async () => {
    mockFetch.mockResolvedValueOnce({
      ok: false,
      json: async () => ({ error: 'Link expired' }),
    });

    const ShortLinkRedirectPage = (await import('../[shortCode]/page')).default;

    render(<ShortLinkRedirectPage />);

    await waitFor(() => {
      expect(screen.getByText('Go Home')).toBeInTheDocument();
    });
  });

  it('displays Try Again button on error', async () => {
    mockFetch.mockResolvedValueOnce({
      ok: false,
      json: async () => ({ error: 'Link expired' }),
    });

    const ShortLinkRedirectPage = (await import('../[shortCode]/page')).default;

    render(<ShortLinkRedirectPage />);

    await waitFor(() => {
      expect(screen.getByText('Try Again')).toBeInTheDocument();
    });
  });

  it('handles missing URL in response', async () => {
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        data: {
          platform: 'web',
          // url is missing
        },
      }),
    });

    const ShortLinkRedirectPage = (await import('../[shortCode]/page')).default;

    render(<ShortLinkRedirectPage />);

    await waitFor(() => {
      expect(screen.getByText('Link Unavailable')).toBeInTheDocument();
    });

    expect(screen.getByText('Unable to resolve link')).toBeInTheDocument();
  });

  it('shows informational text about partner redirect', async () => {
    mockFetch.mockImplementation(() => new Promise(() => {})); // Never resolves

    const ShortLinkRedirectPage = (await import('../[shortCode]/page')).default;

    render(<ShortLinkRedirectPage />);

    expect(
      screen.getByText("You're being redirected to our partner site.")
    ).toBeInTheDocument();
  });

  it('shows expiration info message in error state', async () => {
    mockFetch.mockResolvedValueOnce({
      ok: false,
      json: async () => ({ error: 'Link expired' }),
    });

    const ShortLinkRedirectPage = (await import('../[shortCode]/page')).default;

    render(<ShortLinkRedirectPage />);

    await waitFor(() => {
      expect(
        screen.getByText(/This link may have expired, been revoked, or reached its click limit/)
      ).toBeInTheDocument();
    });
  });
});
