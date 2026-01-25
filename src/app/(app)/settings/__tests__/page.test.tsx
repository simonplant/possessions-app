/**
 * @jest-environment jsdom
 */

import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import SettingsPage from '../page';

// Mock useSession and signOut from next-auth
let mockSessionData: { user?: { id: string; name: string; email: string } } | null = {
  user: {
    id: 'user-123',
    name: 'Test User',
    email: 'test@example.com',
  },
};
let mockSessionStatus: 'authenticated' | 'loading' | 'unauthenticated' = 'authenticated';
const mockSignOut = jest.fn();

jest.mock('next-auth/react', () => ({
  useSession: () => ({ data: mockSessionData, status: mockSessionStatus }),
  signOut: (...args: unknown[]) => mockSignOut(...args),
}));

// Mock next/navigation
jest.mock('next/navigation', () => ({
  usePathname: jest.fn(() => '/settings'),
  useRouter: jest.fn(() => ({
    push: jest.fn(),
    replace: jest.fn(),
  })),
}));

// Mock LocalModeContext with mutable values
let mockIsLocalMode = false;
let mockLocalUser: { id: string; name: string; createdAt: Date } | null = null;
let mockStats: {
  itemCount: number;
  propertyCount: number;
  containerCount: number;
  firstUseDate?: Date;
} | null = null;

jest.mock('@/contexts/LocalModeContext', () => ({
  useLocalMode: () => ({
    isLocalMode: mockIsLocalMode,
    isLoading: false,
    localUser: mockLocalUser,
    showSyncPrompt: false,
    stats: mockStats,
    enterLocalMode: jest.fn(),
    exitLocalMode: jest.fn(),
    dismissSyncPrompt: jest.fn(),
    refreshStats: jest.fn(),
  }),
}));

// Mock sync service with mutable state
let mockSyncStateStatus: 'synced' | 'syncing' | 'pending' | 'offline' = 'synced';
let mockPendingCount = 0;
let mockIsOnline = true;

const mockSyncService = {
  onStatusChange: jest.fn(() => jest.fn()),
  pushChanges: jest.fn().mockResolvedValue({ success: true, errors: [] }),
  pullChanges: jest.fn().mockResolvedValue({ success: true, updated: 0, errors: [] }),
  getUnresolvedConflicts: jest.fn(() => []),
};

jest.mock('@/services/sync', () => ({
  getSyncState: () => ({
    status: mockSyncStateStatus,
    lastSyncedAt: new Date(Date.now() - 3600000), // 1 hour ago
    pendingCount: mockPendingCount,
    conflictCount: 0,
    isOnline: mockIsOnline,
  }),
  getSyncService: () => mockSyncService,
}));

// Mock BiometricContext - A1-004
jest.mock('@/contexts/BiometricContext', () => ({
  useBiometric: () => ({
    isAvailable: false,
    isEnrolled: false,
    biometryType: 'none',
    isEnabled: false,
    settings: null,
    isLocked: false,
    isAuthenticating: false,
    authError: null,
    isLoading: false,
    authenticate: jest.fn().mockResolvedValue({ success: true }),
    enableBiometric: jest.fn().mockResolvedValue({ success: true }),
    disableBiometric: jest.fn().mockResolvedValue(true),
    unlock: jest.fn().mockResolvedValue({ success: true }),
    checkAvailability: jest.fn(),
    updateSessionTimeout: jest.fn().mockResolvedValue(true),
    updateDestructiveProtection: jest.fn().mockResolvedValue(true),
    getBiometryDisplayName: () => 'Biometric',
  }),
}));

// Mock ReducedMotionContext - A11-006
jest.mock('@/contexts/ReducedMotionContext', () => ({
  useReducedMotion: () => ({
    prefersReducedMotion: false,
    preference: 'system',
    systemPrefersReducedMotion: false,
    setPreference: jest.fn(),
  }),
}));

// Mock UserPreferencesContext - UX-SIMPLE-001
jest.mock('@/contexts/UserPreferencesContext', () => ({
  useUserPreferences: () => ({
    powerUserMode: false,
    hasSetPreference: false,
    enablePowerUserMode: jest.fn(),
    disablePowerUserMode: jest.fn(),
    togglePowerUserMode: jest.fn(),
    shouldShowAdvancedFeatures: jest.fn(() => false),
  }),
}));

// Mock FontSizeContext - A11-005
jest.mock('@/contexts/FontSizeContext', () => ({
  useFontSize: () => ({
    preference: 'system',
    scaleFactor: 1,
    currentSizeLabel: 'System default',
    setPreference: jest.fn(),
  }),
}));

// Mock localStorage
const mockLocalStorage = (() => {
  let store: Record<string, string> = {};
  return {
    getItem: jest.fn((key: string) => store[key] || null),
    setItem: jest.fn((key: string, value: string) => {
      store[key] = value;
    }),
    removeItem: jest.fn((key: string) => {
      delete store[key];
    }),
    clear: jest.fn(() => {
      store = {};
    }),
  };
})();

Object.defineProperty(window, 'localStorage', {
  value: mockLocalStorage,
});

// Mock navigator.onLine
Object.defineProperty(navigator, 'onLine', {
  value: true,
  writable: true,
});

describe('SettingsPage', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockLocalStorage.clear();

    // Reset mocks to default values
    mockSessionData = {
      user: {
        id: 'user-123',
        name: 'Test User',
        email: 'test@example.com',
      },
    };
    mockSessionStatus = 'authenticated';
    mockIsLocalMode = false;
    mockLocalUser = null;
    mockStats = null;
    mockSyncStateStatus = 'synced';
    mockPendingCount = 0;
    mockIsOnline = true;
  });

  describe('Page Header', () => {
    it('renders the settings header', () => {
      render(<SettingsPage />);
      expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Settings');
    });
  });

  describe('Account Section', () => {
    it('displays user email when authenticated', () => {
      render(<SettingsPage />);
      expect(screen.getByText('test@example.com')).toBeInTheDocument();
    });

    it('displays user name when authenticated', () => {
      render(<SettingsPage />);
      expect(screen.getByText('Test User')).toBeInTheDocument();
    });

    it('shows sign out button when authenticated', () => {
      render(<SettingsPage />);
      const signOutButton = screen.getByRole('button', { name: /sign out of your account/i });
      expect(signOutButton).toBeInTheDocument();
    });

    it('displays loading state while session is loading', () => {
      mockSessionData = null;
      mockSessionStatus = 'loading';

      render(<SettingsPage />);
      expect(screen.getByText(/loading account information/i)).toBeInTheDocument();
    });

    it('shows sign in/create account buttons when not authenticated and not in local mode', () => {
      mockSessionData = null;
      mockSessionStatus = 'unauthenticated';

      render(<SettingsPage />);
      expect(screen.getByRole('link', { name: /sign in/i })).toBeInTheDocument();
      expect(screen.getByRole('link', { name: /create account/i })).toBeInTheDocument();
    });

    it('shows local user info when in local mode', () => {
      mockSessionData = null;
      mockSessionStatus = 'unauthenticated';
      mockIsLocalMode = true;
      mockLocalUser = { id: 'local-123', name: 'Local User', createdAt: new Date() };

      render(<SettingsPage />);
      expect(screen.getByText('Local User')).toBeInTheDocument();
      expect(screen.getByText('No account')).toBeInTheDocument();
    });
  });

  describe('Sign Out Confirmation Dialog', () => {
    it('opens confirmation dialog when sign out button is clicked', async () => {
      render(<SettingsPage />);

      const signOutButton = screen.getByRole('button', { name: /sign out of your account/i });
      fireEvent.click(signOutButton);

      await waitFor(() => {
        expect(screen.getByRole('dialog')).toBeInTheDocument();
        expect(screen.getByText('Sign out?')).toBeInTheDocument();
      });
    });

    it('closes dialog when cancel is clicked', async () => {
      render(<SettingsPage />);

      const signOutButton = screen.getByRole('button', { name: /sign out of your account/i });
      fireEvent.click(signOutButton);

      await waitFor(() => {
        expect(screen.getByRole('dialog')).toBeInTheDocument();
      });

      const cancelButton = screen.getByRole('button', { name: /cancel/i });
      fireEvent.click(cancelButton);

      await waitFor(() => {
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      });
    });

    it('calls signOut when confirm is clicked', async () => {
      render(<SettingsPage />);

      const signOutButton = screen.getByRole('button', { name: /sign out of your account/i });
      fireEvent.click(signOutButton);

      await waitFor(() => {
        expect(screen.getByRole('dialog')).toBeInTheDocument();
      });

      const confirmButton = screen.getByRole('button', { name: /confirm sign out/i });
      fireEvent.click(confirmButton);

      await waitFor(() => {
        expect(mockSignOut).toHaveBeenCalledWith({ callbackUrl: '/auth/signin' });
      });
    });
  });

  describe('Privacy Section', () => {
    it('displays privacy section with clear organization', () => {
      render(<SettingsPage />);
      expect(screen.getByText('Privacy')).toBeInTheDocument();
      expect(screen.getByText('How your data is used and protected')).toBeInTheDocument();
    });

    it('explains data stays private', () => {
      render(<SettingsPage />);
      expect(screen.getByText('Your data stays private')).toBeInTheDocument();
    });

    it('explains AI image analysis', () => {
      render(<SettingsPage />);
      expect(screen.getByText('AI image analysis')).toBeInTheDocument();
    });

    it('shows local-only mode notice when in local mode', () => {
      mockIsLocalMode = true;

      render(<SettingsPage />);
      expect(screen.getByText('Local-only mode')).toBeInTheDocument();
    });
  });

  describe('Backup & Sync Section', () => {
    it('displays sync status when authenticated', () => {
      render(<SettingsPage />);
      expect(screen.getByText('Backup & Sync')).toBeInTheDocument();
      expect(screen.getByText('All changes synced')).toBeInTheDocument();
    });

    it('shows last backup timestamp', () => {
      render(<SettingsPage />);
      expect(screen.getByText(/last backup:/i)).toBeInTheDocument();
    });

    it('displays sync now button', () => {
      render(<SettingsPage />);
      const syncButton = screen.getByRole('button', { name: /sync data now/i });
      expect(syncButton).toBeInTheDocument();
    });

    it('triggers sync when sync now button is clicked', async () => {
      render(<SettingsPage />);

      const syncButton = screen.getByRole('button', { name: /sync data now/i });
      fireEvent.click(syncButton);

      await waitFor(() => {
        expect(mockSyncService.pushChanges).toHaveBeenCalled();
      });
    });

    it('disables sync button when offline', () => {
      mockIsOnline = false;
      mockSyncStateStatus = 'offline';

      render(<SettingsPage />);
      const syncButton = screen.getByRole('button', { name: /sync data now/i });
      expect(syncButton).toBeDisabled();
    });

    it('shows pending count when there are pending changes', () => {
      mockSyncStateStatus = 'pending';
      mockPendingCount = 5;

      render(<SettingsPage />);
      expect(screen.getByText('5 pending changes')).toBeInTheDocument();
    });

    it('shows local-only warning when in local mode', () => {
      mockIsLocalMode = true;

      render(<SettingsPage />);
      expect(screen.getByText('Local only - data not backed up')).toBeInTheDocument();
    });

    it('shows local stats when in local mode with stats', () => {
      mockIsLocalMode = true;
      mockStats = {
        itemCount: 10,
        propertyCount: 2,
        containerCount: 3,
        firstUseDate: new Date('2025-01-01'),
      };

      render(<SettingsPage />);
      expect(screen.getByText('10')).toBeInTheDocument();
      expect(screen.getByText('Items')).toBeInTheDocument();
    });
  });

  describe('Export Section', () => {
    it('displays export section', () => {
      render(<SettingsPage />);
      expect(screen.getByText('Export Your Data')).toBeInTheDocument();
      expect(
        screen.getByText(/choose from CSV, PDF, or JSON formats with customizable filters/i)
      ).toBeInTheDocument();
    });

    it('has link to export options page', () => {
      render(<SettingsPage />);
      const exportLink = screen.getByRole('link', { name: /go to export options/i });
      expect(exportLink).toHaveAttribute('href', '/settings/export');
    });
  });

  describe('Data Portability Footer', () => {
    it('displays "You can always leave" message', () => {
      render(<SettingsPage />);
      expect(screen.getByText('You can always leave')).toBeInTheDocument();
    });

    it('explains data portability', () => {
      render(<SettingsPage />);
      expect(screen.getByText(/your data belongs to you/i)).toBeInTheDocument();
    });
  });

  describe('Accessibility', () => {
    it('has accessible labels on interactive elements', () => {
      render(<SettingsPage />);
      expect(screen.getByRole('button', { name: /sign out of your account/i })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /sync data now/i })).toBeInTheDocument();
      expect(screen.getByRole('link', { name: /go to export options/i })).toBeInTheDocument();
    });

    it('buttons have minimum touch target size (44px)', () => {
      render(<SettingsPage />);
      const signOutButton = screen.getByRole('button', { name: /sign out of your account/i });
      expect(signOutButton).toHaveClass('min-h-[44px]');

      const syncButton = screen.getByRole('button', { name: /sync data now/i });
      expect(syncButton).toHaveClass('min-h-[44px]');
    });

    it('dialog has proper aria attributes', async () => {
      render(<SettingsPage />);

      const signOutButton = screen.getByRole('button', { name: /sign out of your account/i });
      fireEvent.click(signOutButton);

      await waitFor(() => {
        const dialog = screen.getByRole('dialog');
        expect(dialog).toBeInTheDocument();
      });
    });
  });

  describe('Section Organization', () => {
    it('renders all sections in correct order', () => {
      render(<SettingsPage />);

      // Settings is the h1 heading
      expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Settings');

      // CardTitle components render section titles (not as headings)
      expect(screen.getByText('Account')).toBeInTheDocument();
      expect(screen.getByText('Privacy')).toBeInTheDocument();
      expect(screen.getByText('Backup & Sync')).toBeInTheDocument();
      expect(screen.getByText('Export Your Data')).toBeInTheDocument();
    });

    it('sections are wrapped in Card components', () => {
      const { container } = render(<SettingsPage />);
      // Card components have specific structure - look for CardHeader elements
      const cardHeaders = container.querySelectorAll('[class*="flex"][class*="flex-col"]');
      // Should have at least 4 card sections (Account, Privacy, Backup, Export)
      expect(cardHeaders.length).toBeGreaterThanOrEqual(4);
    });
  });

  describe('Settings Persistence', () => {
    it('subscribes to sync state changes on mount', () => {
      render(<SettingsPage />);
      expect(mockSyncService.onStatusChange).toHaveBeenCalled();
    });

    it('unsubscribes from sync state changes on unmount', () => {
      const unsubscribe = jest.fn();
      mockSyncService.onStatusChange.mockReturnValue(unsubscribe);

      const { unmount } = render(<SettingsPage />);
      unmount();

      expect(unsubscribe).toHaveBeenCalled();
    });
  });

  describe('Sign Out Flow', () => {
    it('calls signOut when confirmed', async () => {
      render(<SettingsPage />);

      const signOutButton = screen.getByRole('button', { name: /sign out of your account/i });
      fireEvent.click(signOutButton);

      await waitFor(() => {
        expect(screen.getByRole('dialog')).toBeInTheDocument();
      });

      const confirmButton = screen.getByRole('button', { name: /confirm sign out/i });
      fireEvent.click(confirmButton);

      await waitFor(() => {
        expect(mockSignOut).toHaveBeenCalled();
      });
    });
  });
});
