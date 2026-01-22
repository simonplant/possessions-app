/**
 * @jest-environment jsdom
 */
import React from 'react';
import { render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';
import { Navbar } from '../Navbar';
import { KeyboardShortcutsProvider } from '@/contexts/KeyboardShortcutsContext';
import { UserPreferencesProvider } from '@/contexts/UserPreferencesContext';

// Mock next/navigation
jest.mock('next/navigation', () => ({
  usePathname: jest.fn(),
  useRouter: jest.fn(() => ({
    push: jest.fn(),
    back: jest.fn(),
    forward: jest.fn(),
  })),
}));

// Mock next-auth/react
jest.mock('next-auth/react', () => ({
  signOut: jest.fn(),
}));

// Mock SyncStatusIndicator
jest.mock('../SyncStatusIndicator', () => ({
  SyncStatusIndicator: () => <div data-testid="sync-indicator" />,
}));

import { usePathname } from 'next/navigation';

// Wrapper to provide required context
const renderWithContext = (ui: React.ReactElement) => {
  return render(
    <UserPreferencesProvider>
      <KeyboardShortcutsProvider>{ui}</KeyboardShortcutsProvider>
    </UserPreferencesProvider>
  );
};

const mockUsePathname = usePathname as jest.Mock;

describe('Navbar', () => {
  const mockUser = {
    name: 'Test User',
    email: 'test@example.com',
  };

  beforeEach(() => {
    mockUsePathname.mockReturnValue('/');
  });

  describe('ARIA Landmarks and Roles', () => {
    it('has role="navigation" for proper landmark identification', () => {
      renderWithContext(<Navbar user={mockUser} />);
      const nav = screen.getByRole('navigation');
      expect(nav).toBeInTheDocument();
    });

    it('has aria-label="Primary navigation" for screen readers', () => {
      renderWithContext(<Navbar user={mockUser} />);
      const nav = screen.getByRole('navigation');
      expect(nav).toHaveAttribute('aria-label', 'Primary navigation');
    });

    it('desktop menu has role="menubar" with aria-label', () => {
      renderWithContext(<Navbar user={mockUser} />);
      const menubar = screen.getByRole('menubar');
      expect(menubar).toHaveAttribute('aria-label', 'Main menu');
    });

    it('all navigation items have role="menuitem"', () => {
      renderWithContext(<Navbar user={mockUser} />);
      const menuItems = screen.getAllByRole('menuitem');
      expect(menuItems.length).toBeGreaterThan(0);
    });
  });

  describe('aria-current for Active State', () => {
    it('sets aria-current="page" on active Dashboard link', () => {
      mockUsePathname.mockReturnValue('/');
      renderWithContext(<Navbar user={mockUser} />);
      const dashboardLink = screen.getByRole('menuitem', { name: /Dashboard/i });
      expect(dashboardLink).toHaveAttribute('aria-current', 'page');
    });

    it('sets aria-current="page" on active Items link', () => {
      mockUsePathname.mockReturnValue('/items');
      renderWithContext(<Navbar user={mockUser} />);
      const itemsLink = screen.getByRole('menuitem', { name: /Items/i });
      expect(itemsLink).toHaveAttribute('aria-current', 'page');
    });

    it('sets aria-current="page" on active Locations link', () => {
      mockUsePathname.mockReturnValue('/locations');
      renderWithContext(<Navbar user={mockUser} />);
      const locationsLink = screen.getByRole('menuitem', { name: /Locations/i });
      expect(locationsLink).toHaveAttribute('aria-current', 'page');
    });

    it('does not set aria-current on inactive links', () => {
      mockUsePathname.mockReturnValue('/');
      renderWithContext(<Navbar user={mockUser} />);
      const itemsLink = screen.getByRole('menuitem', { name: /Items/i });
      expect(itemsLink).not.toHaveAttribute('aria-current');
    });

    // UX-SIMPLE-001: Analytics is in "More" menu - the "More" button shows active state
    it('handles nested analytics paths by highlighting More menu', () => {
      mockUsePathname.mockReturnValue('/analytics/costs');
      renderWithContext(<Navbar user={mockUser} />);
      const moreButton = screen.getByRole('menuitem', { name: /More/i });
      // More button has active styling when any of its items are active
      expect(moreButton).toHaveClass('bg-accent');
    });

    // UX-SIMPLE-001: Insurance is in "More" menu - the "More" button shows active state
    it('handles nested insurance paths by highlighting More menu', () => {
      mockUsePathname.mockReturnValue('/insurance/policies');
      renderWithContext(<Navbar user={mockUser} />);
      const moreButton = screen.getByRole('menuitem', { name: /More/i });
      expect(moreButton).toHaveClass('bg-accent');
    });
  });

  describe('Icon Accessibility', () => {
    it('all navigation icons have aria-hidden="true"', () => {
      renderWithContext(<Navbar user={mockUser} />);
      // Icons should not be announced by screen readers
      const nav = screen.getByRole('navigation');
      const svgs = nav.querySelectorAll('svg');
      svgs.forEach((svg) => {
        expect(svg).toHaveAttribute('aria-hidden', 'true');
      });
    });

    it('logo icon has aria-hidden="true"', () => {
      renderWithContext(<Navbar user={mockUser} />);
      const homeLink = screen.getByLabelText('Possessions - Home');
      const icon = homeLink.querySelector('svg');
      expect(icon).toHaveAttribute('aria-hidden', 'true');
    });
  });

  describe('Accessible Labels', () => {
    it('home link has aria-label for branding', () => {
      renderWithContext(<Navbar user={mockUser} />);
      const homeLink = screen.getByLabelText('Possessions - Home');
      expect(homeLink).toBeInTheDocument();
    });

    it('sign out button has descriptive aria-label', () => {
      renderWithContext(<Navbar user={mockUser} />);
      const signOutButton = screen.getByRole('button', { name: 'Sign out of your account' });
      expect(signOutButton).toBeInTheDocument();
    });

    it('mobile menu button has aria-label', () => {
      renderWithContext(<Navbar user={mockUser} />);
      const menuButton = screen.getByRole('button', { name: 'Open navigation menu' });
      expect(menuButton).toBeInTheDocument();
    });

    it('displays user name or email with proper labeling', () => {
      renderWithContext(<Navbar user={mockUser} />);
      expect(screen.getByLabelText(/Signed in as Test User/i)).toBeInTheDocument();
    });
  });

  describe('Touch Target Sizes', () => {
    it('desktop navigation links have min-h-[44px] for touch targets', () => {
      renderWithContext(<Navbar user={mockUser} />);
      const menuItems = screen.getAllByRole('menuitem');
      menuItems.forEach((item) => {
        expect(item).toHaveClass('min-h-[44px]');
      });
    });

    it('sign out button has min-h-[44px] for touch target', () => {
      renderWithContext(<Navbar user={mockUser} />);
      const signOutButton = screen.getByRole('button', { name: 'Sign out of your account' });
      expect(signOutButton).toHaveClass('min-h-[44px]');
    });

    it('mobile menu button has min-h-[44px] and min-w-[44px]', () => {
      renderWithContext(<Navbar user={mockUser} />);
      const menuButton = screen.getByRole('button', { name: 'Open navigation menu' });
      expect(menuButton).toHaveClass('min-h-[44px]');
      expect(menuButton).toHaveClass('min-w-[44px]');
    });
  });

  describe('All Navigation Items Present', () => {
    // UX-SIMPLE-001: In simplified mode, only primary items + "More" are shown
    it('renders primary navigation items and More menu', () => {
      renderWithContext(<Navbar user={mockUser} />);
      // Primary navigation items visible in simplified mode
      const primaryItems = [
        'Dashboard',
        'Items',
        'Locations',
        'Search',
      ];
      primaryItems.forEach((label) => {
        expect(screen.getByRole('menuitem', { name: new RegExp(label, 'i') })).toBeInTheDocument();
      });
      // "More" button for additional items
      expect(screen.getByRole('menuitem', { name: /More/i })).toBeInTheDocument();
    });
  });

  describe('Without User', () => {
    it('does not render user info or sign out when no user', () => {
      renderWithContext(<Navbar />);
      expect(screen.queryByLabelText(/Signed in as/i)).not.toBeInTheDocument();
      expect(
        screen.queryByRole('button', { name: 'Sign out of your account' })
      ).not.toBeInTheDocument();
    });
  });
});
