/**
 * @jest-environment jsdom
 */

import React from 'react';
import { render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';
import { MobileQuickActions } from '../MobileQuickActions';

// Mock Next.js Link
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

// Mock the button components that depend on complex state
jest.mock('../QuickAddButtonInline', () => ({
  QuickAddButtonInline: ({ className }: { className?: string }) => (
    <button className={className} data-testid="quick-add-inline">
      Quick Capture
    </button>
  ),
}));

jest.mock('../AddItemButton', () => ({
  AddItemButton: ({ className }: { className?: string }) => (
    <button className={className} data-testid="add-item-button">
      Add Item
    </button>
  ),
}));

describe('MobileQuickActions', () => {
  describe('with items (existing user)', () => {
    it('renders the quick actions card', () => {
      render(<MobileQuickActions itemCount={10} />);
      expect(screen.getByText('Quick Actions')).toBeInTheDocument();
    });

    it('renders quick capture button prominently', () => {
      render(<MobileQuickActions itemCount={10} />);
      expect(screen.getByTestId('quick-add-inline')).toBeInTheDocument();
    });

    it('renders add item button', () => {
      render(<MobileQuickActions itemCount={10} />);
      expect(screen.getByTestId('add-item-button')).toBeInTheDocument();
    });

    it('renders find item link', () => {
      render(<MobileQuickActions itemCount={10} />);
      expect(screen.getByRole('link', { name: /find item/i })).toHaveAttribute('href', '/search');
    });

    it('renders locations link for existing users', () => {
      render(<MobileQuickActions itemCount={10} />);
      expect(screen.getByRole('link', { name: /locations/i })).toHaveAttribute(
        'href',
        '/locations'
      );
    });

    it('renders containers link for existing users', () => {
      render(<MobileQuickActions itemCount={10} />);
      expect(screen.getByRole('link', { name: /containers/i })).toHaveAttribute(
        'href',
        '/containers'
      );
    });

    it('does not render "Add Your First Location" for existing users', () => {
      render(<MobileQuickActions itemCount={10} />);
      expect(screen.queryByRole('link', { name: /add your first location/i })).not.toBeInTheDocument();
    });
  });

  describe('with zero items (new user)', () => {
    it('renders the quick actions card', () => {
      render(<MobileQuickActions itemCount={0} />);
      expect(screen.getByText('Quick Actions')).toBeInTheDocument();
    });

    it('renders quick capture button', () => {
      render(<MobileQuickActions itemCount={0} />);
      expect(screen.getByTestId('quick-add-inline')).toBeInTheDocument();
    });

    it('renders find item link', () => {
      render(<MobileQuickActions itemCount={0} />);
      expect(screen.getByRole('link', { name: /find item/i })).toBeInTheDocument();
    });

    it('renders "Add Your First Location" button for new users', () => {
      render(<MobileQuickActions itemCount={0} />);
      expect(screen.getByRole('link', { name: /add your first location/i })).toHaveAttribute(
        'href',
        '/locations/new?type=home'
      );
    });

    it('does not render locations/containers links for new users', () => {
      render(<MobileQuickActions itemCount={0} />);
      // The locations link for new users is different
      expect(screen.queryByRole('link', { name: /^locations$/i })).not.toBeInTheDocument();
      expect(screen.queryByRole('link', { name: /^containers$/i })).not.toBeInTheDocument();
    });
  });

  describe('accessibility', () => {
    it('has proper group role with aria-labelledby', () => {
      render(<MobileQuickActions itemCount={10} />);
      expect(screen.getByRole('group')).toHaveAttribute(
        'aria-labelledby',
        'mobile-quick-actions-heading'
      );
    });

    it('has title element with correct id', () => {
      render(<MobileQuickActions itemCount={10} />);
      expect(screen.getByText('Quick Actions')).toHaveAttribute('id', 'mobile-quick-actions-heading');
    });
  });

  describe('mobile-only visibility class', () => {
    it('has md:hidden class for mobile-only display', () => {
      const { container } = render(<MobileQuickActions itemCount={10} />);
      // The Card component should have md:hidden class
      const card = container.firstChild;
      expect(card).toHaveClass('md:hidden');
    });
  });
});
