/**
 * @jest-environment jsdom
 */

import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import ApiTokensPage from '../page';

// Mock fetch globally
const mockFetch = jest.fn();
global.fetch = mockFetch;

// Mock useSession
let mockSessionStatus: 'authenticated' | 'loading' | 'unauthenticated' = 'authenticated';

jest.mock('next-auth/react', () => ({
  useSession: () => ({ data: { user: { id: 'user-123' } }, status: mockSessionStatus }),
}));

// Mock next/navigation
jest.mock('next/navigation', () => ({
  useRouter: () => ({
    push: jest.fn(),
  }),
}));

// Mock error logger
jest.mock('@/lib/error-logger', () => ({
  logError: jest.fn(),
}));

// Mock clipboard API
const mockClipboard = {
  writeText: jest.fn().mockResolvedValue(undefined),
};
Object.assign(navigator, { clipboard: mockClipboard });

// Mock window.confirm for token dialog close warning
const mockConfirm = jest.fn(() => true);
window.confirm = mockConfirm;

describe('ApiTokensPage', () => {
  const mockTokens = [
    {
      id: 'token-1',
      name: 'Home Assistant',
      keyPrefix: 'pos_abc1',
      scope: 'read',
      isActive: true,
      expiresAt: null,
      lastUsedAt: '2026-01-09T12:00:00.000Z',
      totalRequests: 150,
      rateLimitPerMinute: 60,
      rateLimitPerHour: 1000,
      createdAt: '2026-01-01T00:00:00.000Z',
    },
    {
      id: 'token-2',
      name: 'Automation Script',
      keyPrefix: 'pos_xyz2',
      scope: 'read_write',
      isActive: true,
      expiresAt: '2026-03-01T00:00:00.000Z',
      lastUsedAt: null,
      totalRequests: 0,
      rateLimitPerMinute: 60,
      rateLimitPerHour: 1000,
      createdAt: '2026-01-05T00:00:00.000Z',
    },
  ];

  beforeEach(() => {
    jest.clearAllMocks();
    mockFetch.mockReset();
    mockSessionStatus = 'authenticated';
    mockClipboard.writeText.mockResolvedValue(undefined);
    mockConfirm.mockReturnValue(true);

    // Default: premium user with tokens
    mockFetch.mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({ data: mockTokens }),
    });
  });

  describe('Page Header', () => {
    it('renders the API tokens header', async () => {
      render(<ApiTokensPage />);

      await waitFor(() => {
        expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('API Tokens');
      });
    });

    it('renders back button to settings', async () => {
      render(<ApiTokensPage />);

      await waitFor(() => {
        const backLink = screen.getByRole('link', { name: /back to settings/i });
        expect(backLink).toHaveAttribute('href', '/settings');
      });
    });

    it('displays page description', async () => {
      render(<ApiTokensPage />);

      await waitFor(() => {
        expect(screen.getByText('Manage your API access tokens')).toBeInTheDocument();
      });
    });

    it('shows New Token button for premium users', async () => {
      render(<ApiTokensPage />);

      await waitFor(() => {
        expect(screen.getByRole('button', { name: /new token/i })).toBeInTheDocument();
      });
    });
  });

  describe('Loading State', () => {
    it('shows loading spinner while fetching tokens', () => {
      mockFetch.mockReturnValue(new Promise(() => {}));

      render(<ApiTokensPage />);

      expect(screen.getByText('Loading tokens...')).toBeInTheDocument();
    });

    it('shows loading state when session is loading', () => {
      mockSessionStatus = 'loading';

      render(<ApiTokensPage />);

      expect(screen.getByText('Loading tokens...')).toBeInTheDocument();
    });
  });

  describe('Unauthenticated State', () => {
    it('shows sign in prompt for unauthenticated users', async () => {
      mockSessionStatus = 'unauthenticated';

      render(<ApiTokensPage />);

      await waitFor(() => {
        expect(screen.getByText('Sign in required')).toBeInTheDocument();
        expect(
          screen.getByText('Please sign in to manage your API tokens.')
        ).toBeInTheDocument();
      });
    });

    it('shows sign in button with callback URL', async () => {
      mockSessionStatus = 'unauthenticated';

      render(<ApiTokensPage />);

      await waitFor(() => {
        const signInLink = screen.getByRole('link', { name: /sign in/i });
        expect(signInLink).toHaveAttribute(
          'href',
          '/auth/signin?callbackUrl=/settings/api-tokens'
        );
      });
    });
  });

  describe('Non-Premium State', () => {
    beforeEach(() => {
      mockFetch.mockResolvedValue({
        ok: false,
        status: 403,
        json: () => Promise.resolve({ error: 'Premium required' }),
      });
    });

    it('shows premium feature prompt for non-premium users', async () => {
      render(<ApiTokensPage />);

      await waitFor(() => {
        expect(screen.getByText('Premium Feature')).toBeInTheDocument();
        expect(
          screen.getByText(/api access is available for premium subscribers/i)
        ).toBeInTheDocument();
      });
    });

    it('shows upgrade button', async () => {
      render(<ApiTokensPage />);

      await waitFor(() => {
        const upgradeLink = screen.getByRole('link', { name: /upgrade to premium/i });
        expect(upgradeLink).toHaveAttribute('href', '/settings/subscription');
      });
    });

    it('displays API token benefits for non-premium users', async () => {
      render(<ApiTokensPage />);

      await waitFor(() => {
        expect(
          screen.getByText('What can you do with API tokens?')
        ).toBeInTheDocument();
        expect(
          screen.getByText('Access your inventory data programmatically')
        ).toBeInTheDocument();
        expect(
          screen.getByText('Build custom integrations and automations')
        ).toBeInTheDocument();
      });
    });
  });

  describe('Token List Display', () => {
    it('displays existing tokens', async () => {
      render(<ApiTokensPage />);

      await waitFor(() => {
        expect(screen.getByText('Home Assistant')).toBeInTheDocument();
        expect(screen.getByText('Automation Script')).toBeInTheDocument();
      });
    });

    it('shows token prefixes with masked values', async () => {
      render(<ApiTokensPage />);

      await waitFor(() => {
        expect(screen.getByText('pos_abc1••••••••')).toBeInTheDocument();
        expect(screen.getByText('pos_xyz2••••••••')).toBeInTheDocument();
      });
    });

    it('displays scope badges for tokens', async () => {
      render(<ApiTokensPage />);

      await waitFor(() => {
        expect(screen.getByText('Read only')).toBeInTheDocument();
        expect(screen.getByText('Read & Write')).toBeInTheDocument();
      });
    });

    it('shows usage statistics', async () => {
      render(<ApiTokensPage />);

      await waitFor(() => {
        expect(screen.getByText('150 requests')).toBeInTheDocument();
        expect(screen.getByText('0 requests')).toBeInTheDocument();
      });
    });

    it('shows last used time', async () => {
      render(<ApiTokensPage />);

      await waitFor(() => {
        // Token 1 was used recently - shows as "Xd ago" since it was yesterday
        // Token 2 was never used
        const lastUsedTexts = screen.getAllByText(/last used/i);
        expect(lastUsedTexts.length).toBeGreaterThanOrEqual(1);
      });
    });

    it('shows expiration dates', async () => {
      render(<ApiTokensPage />);

      await waitFor(() => {
        expect(screen.getByText('Never expires')).toBeInTheDocument();
        // Token 2 expires March 1, 2026 - check for the expiration text
        const expiresTexts = screen.getAllByText(/expires/i);
        expect(expiresTexts.length).toBeGreaterThanOrEqual(2); // "Never expires" + "Expires ..."
      });
    });
  });

  describe('Empty State', () => {
    beforeEach(() => {
      mockFetch.mockResolvedValue({
        ok: true,
        json: () => Promise.resolve({ data: [] }),
      });
    });

    it('shows empty state when no tokens exist', async () => {
      render(<ApiTokensPage />);

      await waitFor(() => {
        expect(screen.getByText('No API tokens yet')).toBeInTheDocument();
        expect(
          screen.getByText(
            'Create your first API token to start integrating with external tools.'
          )
        ).toBeInTheDocument();
      });
    });

    it('shows create button in empty state', async () => {
      render(<ApiTokensPage />);

      await waitFor(() => {
        const createButton = screen.getByRole('button', { name: /create token/i });
        expect(createButton).toBeInTheDocument();
      });
    });
  });

  describe('Create Token Dialog', () => {
    it('opens create dialog when clicking New Token button', async () => {
      render(<ApiTokensPage />);

      await waitFor(() => {
        expect(screen.getByRole('button', { name: /new token/i })).toBeInTheDocument();
      });

      fireEvent.click(screen.getByRole('button', { name: /new token/i }));

      await waitFor(() => {
        expect(screen.getByText('Create API Token')).toBeInTheDocument();
        expect(
          screen.getByText(
            'Generate a new API token for external integrations. The token will only be shown once.'
          )
        ).toBeInTheDocument();
      });
    });

    it('has token name input field', async () => {
      render(<ApiTokensPage />);

      await waitFor(() => {
        expect(screen.getByRole('button', { name: /new token/i })).toBeInTheDocument();
      });

      fireEvent.click(screen.getByRole('button', { name: /new token/i }));

      await waitFor(() => {
        expect(screen.getByLabelText('Token Name')).toBeInTheDocument();
      });
    });

    it('has scope selection dropdown', async () => {
      render(<ApiTokensPage />);

      await waitFor(() => {
        expect(screen.getByRole('button', { name: /new token/i })).toBeInTheDocument();
      });

      fireEvent.click(screen.getByRole('button', { name: /new token/i }));

      await waitFor(() => {
        expect(screen.getByLabelText('Permissions')).toBeInTheDocument();
      });
    });

    it('has expiration selection dropdown', async () => {
      render(<ApiTokensPage />);

      await waitFor(() => {
        expect(screen.getByRole('button', { name: /new token/i })).toBeInTheDocument();
      });

      fireEvent.click(screen.getByRole('button', { name: /new token/i }));

      await waitFor(() => {
        expect(screen.getByLabelText('Expiration')).toBeInTheDocument();
      });
    });

    it('creates token with correct payload', async () => {
      mockFetch
        .mockResolvedValueOnce({
          ok: true,
          json: () => Promise.resolve({ data: mockTokens }),
        })
        .mockResolvedValueOnce({
          ok: true,
          json: () =>
            Promise.resolve({
              data: {
                id: 'new-token-id',
                key: 'pos_newtoken123456789012345678901234',
                keyPrefix: 'pos_newt',
                name: 'Test Token',
                scope: 'read',
                expiresAt: null,
                rateLimitPerMinute: 60,
                rateLimitPerHour: 1000,
              },
            }),
        })
        .mockResolvedValueOnce({
          ok: true,
          json: () => Promise.resolve({ data: mockTokens }),
        });

      render(<ApiTokensPage />);

      await waitFor(() => {
        expect(screen.getByRole('button', { name: /new token/i })).toBeInTheDocument();
      });

      fireEvent.click(screen.getByRole('button', { name: /new token/i }));

      await waitFor(() => {
        expect(screen.getByLabelText('Token Name')).toBeInTheDocument();
      });

      fireEvent.change(screen.getByLabelText('Token Name'), {
        target: { value: 'Test Token' },
      });

      // Click the Create Token button in the dialog
      const createButtons = screen.getAllByRole('button', { name: /create token/i });
      const dialogCreateButton = createButtons[createButtons.length - 1];
      fireEvent.click(dialogCreateButton);

      await waitFor(() => {
        expect(mockFetch).toHaveBeenCalledWith('/api/api-keys', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ name: 'Test Token', scope: 'read' }),
        });
      });
    });

    it('shows error when token name is empty', async () => {
      render(<ApiTokensPage />);

      await waitFor(() => {
        expect(screen.getByRole('button', { name: /new token/i })).toBeInTheDocument();
      });

      fireEvent.click(screen.getByRole('button', { name: /new token/i }));

      await waitFor(() => {
        expect(screen.getByLabelText('Token Name')).toBeInTheDocument();
      });

      // Click Create without entering name
      const createButtons = screen.getAllByRole('button', { name: /create token/i });
      const dialogCreateButton = createButtons[createButtons.length - 1];

      // Button should be disabled when name is empty
      expect(dialogCreateButton).toBeDisabled();
    });
  });

  describe('Generated Token Display', () => {
    beforeEach(() => {
      mockFetch
        .mockResolvedValueOnce({
          ok: true,
          json: () => Promise.resolve({ data: mockTokens }),
        })
        .mockResolvedValueOnce({
          ok: true,
          json: () =>
            Promise.resolve({
              data: {
                id: 'new-token-id',
                key: 'pos_newtoken123456789012345678901234',
                keyPrefix: 'pos_newt',
                name: 'Test Token',
                scope: 'read',
                expiresAt: null,
                rateLimitPerMinute: 60,
                rateLimitPerHour: 1000,
              },
            }),
        })
        .mockResolvedValueOnce({
          ok: true,
          json: () => Promise.resolve({ data: mockTokens }),
        });
    });

    it('shows generated token dialog after creation', async () => {
      render(<ApiTokensPage />);

      await waitFor(() => {
        expect(screen.getByRole('button', { name: /new token/i })).toBeInTheDocument();
      });

      fireEvent.click(screen.getByRole('button', { name: /new token/i }));

      await waitFor(() => {
        expect(screen.getByLabelText('Token Name')).toBeInTheDocument();
      });

      fireEvent.change(screen.getByLabelText('Token Name'), {
        target: { value: 'Test Token' },
      });

      const createButtons = screen.getAllByRole('button', { name: /create token/i });
      const dialogCreateButton = createButtons[createButtons.length - 1];
      fireEvent.click(dialogCreateButton);

      await waitFor(() => {
        expect(screen.getByText('Token Created')).toBeInTheDocument();
      });
    });

    it('displays security warning about token visibility', async () => {
      render(<ApiTokensPage />);

      await waitFor(() => {
        expect(screen.getByRole('button', { name: /new token/i })).toBeInTheDocument();
      });

      fireEvent.click(screen.getByRole('button', { name: /new token/i }));

      await waitFor(() => {
        expect(screen.getByLabelText('Token Name')).toBeInTheDocument();
      });

      fireEvent.change(screen.getByLabelText('Token Name'), {
        target: { value: 'Test Token' },
      });

      const createButtons = screen.getAllByRole('button', { name: /create token/i });
      const dialogCreateButton = createButtons[createButtons.length - 1];
      fireEvent.click(dialogCreateButton);

      await waitFor(() => {
        expect(
          screen.getByText("Store this token securely. You won't be able to see it again.")
        ).toBeInTheDocument();
      });
    });
  });

  describe('Copy Token Functionality', () => {
    beforeEach(() => {
      mockFetch
        .mockResolvedValueOnce({
          ok: true,
          json: () => Promise.resolve({ data: mockTokens }),
        })
        .mockResolvedValueOnce({
          ok: true,
          json: () =>
            Promise.resolve({
              data: {
                id: 'new-token-id',
                key: 'pos_newtoken123456789012345678901234',
                keyPrefix: 'pos_newt',
                name: 'Test Token',
                scope: 'read',
                expiresAt: null,
                rateLimitPerMinute: 60,
                rateLimitPerHour: 1000,
              },
            }),
        })
        .mockResolvedValueOnce({
          ok: true,
          json: () => Promise.resolve({ data: mockTokens }),
        });
    });

    it('copies token to clipboard when copy button is clicked', async () => {
      render(<ApiTokensPage />);

      await waitFor(() => {
        expect(screen.getByRole('button', { name: /new token/i })).toBeInTheDocument();
      });

      fireEvent.click(screen.getByRole('button', { name: /new token/i }));

      await waitFor(() => {
        expect(screen.getByLabelText('Token Name')).toBeInTheDocument();
      });

      fireEvent.change(screen.getByLabelText('Token Name'), {
        target: { value: 'Test Token' },
      });

      const createButtons = screen.getAllByRole('button', { name: /create token/i });
      const dialogCreateButton = createButtons[createButtons.length - 1];
      fireEvent.click(dialogCreateButton);

      await waitFor(() => {
        expect(screen.getByText('Token Created')).toBeInTheDocument();
      });

      const copyButton = screen.getByRole('button', { name: /copy token to clipboard/i });
      fireEvent.click(copyButton);

      await waitFor(() => {
        expect(mockClipboard.writeText).toHaveBeenCalledWith(
          'pos_newtoken123456789012345678901234'
        );
      });
    });

    it('shows confirmation after copying', async () => {
      render(<ApiTokensPage />);

      await waitFor(() => {
        expect(screen.getByRole('button', { name: /new token/i })).toBeInTheDocument();
      });

      fireEvent.click(screen.getByRole('button', { name: /new token/i }));

      await waitFor(() => {
        expect(screen.getByLabelText('Token Name')).toBeInTheDocument();
      });

      fireEvent.change(screen.getByLabelText('Token Name'), {
        target: { value: 'Test Token' },
      });

      const createButtons = screen.getAllByRole('button', { name: /create token/i });
      const dialogCreateButton = createButtons[createButtons.length - 1];
      fireEvent.click(dialogCreateButton);

      await waitFor(() => {
        expect(screen.getByText('Token Created')).toBeInTheDocument();
      });

      const copyButton = screen.getByRole('button', { name: /copy token to clipboard/i });
      fireEvent.click(copyButton);

      await waitFor(() => {
        expect(screen.getByText('Token copied to clipboard!')).toBeInTheDocument();
      });
    });
  });

  describe('Delete Token', () => {
    it('shows delete confirmation dialog', async () => {
      render(<ApiTokensPage />);

      await waitFor(() => {
        expect(screen.getByText('Home Assistant')).toBeInTheDocument();
      });

      const deleteButton = screen.getByRole('button', {
        name: /delete token home assistant/i,
      });
      fireEvent.click(deleteButton);

      await waitFor(() => {
        expect(screen.getByRole('dialog')).toBeInTheDocument();
        expect(
          screen.getByText(
            /are you sure you want to revoke the token "home assistant"/i
          )
        ).toBeInTheDocument();
      });
    });

    it('deletes token on confirmation', async () => {
      mockFetch
        .mockResolvedValueOnce({
          ok: true,
          json: () => Promise.resolve({ data: mockTokens }),
        })
        .mockResolvedValueOnce({
          ok: true,
          json: () => Promise.resolve({ success: true }),
        })
        .mockResolvedValueOnce({
          ok: true,
          json: () => Promise.resolve({ data: [mockTokens[1]] }),
        });

      render(<ApiTokensPage />);

      await waitFor(() => {
        expect(screen.getByText('Home Assistant')).toBeInTheDocument();
      });

      const deleteButton = screen.getByRole('button', {
        name: /delete token home assistant/i,
      });
      fireEvent.click(deleteButton);

      await waitFor(() => {
        expect(screen.getByRole('dialog')).toBeInTheDocument();
      });

      const confirmButton = screen.getByRole('button', { name: /^revoke token$/i });
      fireEvent.click(confirmButton);

      await waitFor(() => {
        expect(mockFetch).toHaveBeenCalledWith('/api/api-keys/token-1', {
          method: 'DELETE',
        });
      });
    });

    it('cancels deletion when cancel is clicked', async () => {
      render(<ApiTokensPage />);

      await waitFor(() => {
        expect(screen.getByText('Home Assistant')).toBeInTheDocument();
      });

      const deleteButton = screen.getByRole('button', {
        name: /delete token home assistant/i,
      });
      fireEvent.click(deleteButton);

      await waitFor(() => {
        expect(screen.getByRole('dialog')).toBeInTheDocument();
      });

      const cancelButton = screen.getByRole('button', { name: /cancel/i });
      fireEvent.click(cancelButton);

      await waitFor(() => {
        // Dialog should close
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      });

      // Should not have made delete request
      expect(mockFetch).toHaveBeenCalledTimes(1); // Only initial fetch
    });
  });

  describe('Expired/Revoked Tokens', () => {
    it('shows expired badge for expired tokens', async () => {
      const tokensWithExpired = [
        {
          ...mockTokens[0],
          expiresAt: '2025-01-01T00:00:00.000Z', // Past date
        },
      ];

      mockFetch.mockResolvedValue({
        ok: true,
        json: () => Promise.resolve({ data: tokensWithExpired }),
      });

      render(<ApiTokensPage />);

      await waitFor(() => {
        expect(screen.getByText('Expired')).toBeInTheDocument();
      });
    });

    it('shows revoked badge for inactive tokens', async () => {
      const tokensWithRevoked = [
        {
          ...mockTokens[0],
          isActive: false,
        },
      ];

      mockFetch.mockResolvedValue({
        ok: true,
        json: () => Promise.resolve({ data: tokensWithRevoked }),
      });

      render(<ApiTokensPage />);

      await waitFor(() => {
        expect(screen.getByText('Revoked')).toBeInTheDocument();
      });
    });

    it('disables delete button for revoked tokens', async () => {
      const tokensWithRevoked = [
        {
          ...mockTokens[0],
          isActive: false,
        },
      ];

      mockFetch.mockResolvedValue({
        ok: true,
        json: () => Promise.resolve({ data: tokensWithRevoked }),
      });

      render(<ApiTokensPage />);

      await waitFor(() => {
        const deleteButton = screen.getByRole('button', {
          name: /delete token home assistant/i,
        });
        expect(deleteButton).toBeDisabled();
      });
    });
  });

  describe('Error Handling', () => {
    it('shows error message on token creation failure', async () => {
      mockFetch
        .mockResolvedValueOnce({
          ok: true,
          json: () => Promise.resolve({ data: [] }),
        })
        .mockResolvedValueOnce({
          ok: false,
          status: 400,
          json: () => Promise.resolve({ error: 'Token limit reached' }),
        });

      render(<ApiTokensPage />);

      await waitFor(() => {
        expect(screen.getByRole('button', { name: /create token/i })).toBeInTheDocument();
      });

      fireEvent.click(screen.getByRole('button', { name: /create token/i }));

      await waitFor(() => {
        expect(screen.getByLabelText('Token Name')).toBeInTheDocument();
      });

      fireEvent.change(screen.getByLabelText('Token Name'), {
        target: { value: 'Test Token' },
      });

      const createButtons = screen.getAllByRole('button', { name: /create token/i });
      const dialogCreateButton = createButtons[createButtons.length - 1];
      fireEvent.click(dialogCreateButton);

      await waitFor(() => {
        expect(screen.getByText('Token limit reached')).toBeInTheDocument();
      });
    });

    it('shows error message on delete failure', async () => {
      mockFetch
        .mockResolvedValueOnce({
          ok: true,
          json: () => Promise.resolve({ data: mockTokens }),
        })
        .mockResolvedValueOnce({
          ok: false,
          status: 500,
          json: () => Promise.resolve({ error: 'Failed to delete token' }),
        });

      render(<ApiTokensPage />);

      await waitFor(() => {
        expect(screen.getByText('Home Assistant')).toBeInTheDocument();
      });

      // Open delete dialog
      const deleteButton = screen.getByRole('button', {
        name: /delete token home assistant/i,
      });
      fireEvent.click(deleteButton);

      await waitFor(() => {
        expect(screen.getByRole('dialog')).toBeInTheDocument();
      });

      // Confirm deletion
      const confirmButton = screen.getByRole('button', { name: /^revoke token$/i });
      fireEvent.click(confirmButton);

      await waitFor(() => {
        expect(screen.getByText('Failed to delete token')).toBeInTheDocument();
      });
    });

    it('allows dismissing error message', async () => {
      // Use delete failure to trigger error without dialog interference
      mockFetch
        .mockResolvedValueOnce({
          ok: true,
          json: () => Promise.resolve({ data: mockTokens }),
        })
        .mockResolvedValueOnce({
          ok: false,
          status: 500,
          json: () => Promise.resolve({ error: 'Delete failed' }),
        });

      render(<ApiTokensPage />);

      await waitFor(() => {
        expect(screen.getByText('Home Assistant')).toBeInTheDocument();
      });

      // Open delete dialog
      const deleteButton = screen.getByRole('button', {
        name: /delete token home assistant/i,
      });
      fireEvent.click(deleteButton);

      await waitFor(() => {
        expect(screen.getByRole('dialog')).toBeInTheDocument();
      });

      // Confirm deletion (will fail)
      const confirmButton = screen.getByRole('button', { name: /^revoke token$/i });
      fireEvent.click(confirmButton);

      await waitFor(() => {
        expect(screen.getByText('Delete failed')).toBeInTheDocument();
      });

      // Close the dialog first
      const cancelButton = screen.getByRole('button', { name: /cancel/i });
      fireEvent.click(cancelButton);

      await waitFor(() => {
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      });

      // Now dismiss the error
      const dismissButton = screen.getByRole('button', { name: /dismiss/i });
      fireEvent.click(dismissButton);

      await waitFor(() => {
        expect(screen.queryByText('Delete failed')).not.toBeInTheDocument();
      });
    });
  });

  describe('API Documentation Section', () => {
    it('shows API documentation link section', async () => {
      render(<ApiTokensPage />);

      await waitFor(() => {
        expect(screen.getByText('API Documentation')).toBeInTheDocument();
        expect(screen.getByText('/api/v1/openapi')).toBeInTheDocument();
      });
    });
  });

  describe('Accessibility', () => {
    it('all buttons have minimum 44px touch targets', async () => {
      render(<ApiTokensPage />);

      await waitFor(() => {
        const buttons = screen.getAllByRole('button');
        buttons.forEach((button) => {
          expect(button).toHaveClass('min-h-[44px]');
        });
      });
    });

    it('back button has accessible label', async () => {
      render(<ApiTokensPage />);

      await waitFor(() => {
        expect(screen.getByRole('link', { name: /back to settings/i })).toBeInTheDocument();
      });
    });

    it('delete buttons have accessible labels', async () => {
      render(<ApiTokensPage />);

      await waitFor(() => {
        expect(
          screen.getByRole('button', { name: /delete token home assistant/i })
        ).toBeInTheDocument();
        expect(
          screen.getByRole('button', { name: /delete token automation script/i })
        ).toBeInTheDocument();
      });
    });

    it('form inputs have associated labels', async () => {
      render(<ApiTokensPage />);

      await waitFor(() => {
        expect(screen.getByRole('button', { name: /new token/i })).toBeInTheDocument();
      });

      fireEvent.click(screen.getByRole('button', { name: /new token/i }));

      await waitFor(() => {
        expect(screen.getByLabelText('Token Name')).toBeInTheDocument();
        expect(screen.getByLabelText('Permissions')).toBeInTheDocument();
        expect(screen.getByLabelText('Expiration')).toBeInTheDocument();
      });
    });
  });

  describe('Token Visibility Toggle', () => {
    beforeEach(() => {
      mockFetch
        .mockResolvedValueOnce({
          ok: true,
          json: () => Promise.resolve({ data: mockTokens }),
        })
        .mockResolvedValueOnce({
          ok: true,
          json: () =>
            Promise.resolve({
              data: {
                id: 'new-token-id',
                key: 'pos_newtoken123456789012345678901234',
                keyPrefix: 'pos_newt',
                name: 'Test Token',
                scope: 'read',
                expiresAt: null,
                rateLimitPerMinute: 60,
                rateLimitPerHour: 1000,
              },
            }),
        })
        .mockResolvedValueOnce({
          ok: true,
          json: () => Promise.resolve({ data: mockTokens }),
        });
    });

    it('hides token by default in generated token dialog', async () => {
      render(<ApiTokensPage />);

      await waitFor(() => {
        expect(screen.getByRole('button', { name: /new token/i })).toBeInTheDocument();
      });

      fireEvent.click(screen.getByRole('button', { name: /new token/i }));

      await waitFor(() => {
        expect(screen.getByLabelText('Token Name')).toBeInTheDocument();
      });

      fireEvent.change(screen.getByLabelText('Token Name'), {
        target: { value: 'Test Token' },
      });

      const createButtons = screen.getAllByRole('button', { name: /create token/i });
      const dialogCreateButton = createButtons[createButtons.length - 1];
      fireEvent.click(dialogCreateButton);

      await waitFor(() => {
        expect(screen.getByText('Token Created')).toBeInTheDocument();
      });

      // Token should be masked (40 dots)
      expect(screen.getByText('••••••••••••••••••••••••••••••••••••••••')).toBeInTheDocument();
    });

    it('shows token when show button is clicked', async () => {
      render(<ApiTokensPage />);

      await waitFor(() => {
        expect(screen.getByRole('button', { name: /new token/i })).toBeInTheDocument();
      });

      fireEvent.click(screen.getByRole('button', { name: /new token/i }));

      await waitFor(() => {
        expect(screen.getByLabelText('Token Name')).toBeInTheDocument();
      });

      fireEvent.change(screen.getByLabelText('Token Name'), {
        target: { value: 'Test Token' },
      });

      const createButtons = screen.getAllByRole('button', { name: /create token/i });
      const dialogCreateButton = createButtons[createButtons.length - 1];
      fireEvent.click(dialogCreateButton);

      await waitFor(() => {
        expect(screen.getByText('Token Created')).toBeInTheDocument();
      });

      const showButton = screen.getByRole('button', { name: /show token/i });
      fireEvent.click(showButton);

      await waitFor(() => {
        expect(
          screen.getByText('pos_newtoken123456789012345678901234')
        ).toBeInTheDocument();
      });
    });
  });
});
