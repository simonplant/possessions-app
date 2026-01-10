/**
 * @jest-environment jsdom
 */

/**
 * UpgradePrompt Component Tests
 * PAY-003: Tier enforcement - Apply limits based on subscription
 *
 * Tests cover:
 * - Rendering variants (inline, banner, modal)
 * - Context messages (items, properties, feature)
 * - Dismiss functionality
 * - Accessibility (ARIA labels, touch targets)
 * - Upgrade links
 */

import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom';
import { UpgradePrompt } from '../UpgradePrompt';

// Mock next/link
jest.mock('next/link', () => {
  const MockLink = ({ children, href }: { children: React.ReactNode; href: string }) => (
    <a href={href}>{children}</a>
  );
  MockLink.displayName = 'MockLink';
  return MockLink;
});

describe('UpgradePrompt', () => {
  describe('Rendering', () => {
    it('renders inline variant by default', () => {
      render(<UpgradePrompt context="items" limit={50} tier="free" />);
      expect(screen.getByText('Item limit reached')).toBeInTheDocument();
    });

    it('renders banner variant', () => {
      render(<UpgradePrompt variant="banner" context="items" limit={50} tier="free" />);
      expect(screen.getByRole('alert')).toBeInTheDocument();
      expect(screen.getByText(/Item limit reached/)).toBeInTheDocument();
    });

    it('renders modal variant with card structure', () => {
      render(<UpgradePrompt variant="modal" context="items" limit={50} tier="free" />);
      expect(screen.getByRole('alertdialog')).toBeInTheDocument();
      expect(screen.getByText('Item limit reached')).toBeInTheDocument();
    });
  });

  describe('Context Messages', () => {
    it('shows item limit message for items context', () => {
      render(<UpgradePrompt context="items" limit={50} tier="free" />);
      expect(screen.getByText(/50 item limit/)).toBeInTheDocument();
      expect(screen.getByText(/free plan/)).toBeInTheDocument();
    });

    it('shows property limit message for properties context', () => {
      render(<UpgradePrompt context="properties" limit={1} tier="free" />);
      expect(screen.getByText('Property limit reached')).toBeInTheDocument();
      expect(screen.getByText(/1 property limit/)).toBeInTheDocument();
    });

    it('shows feature message for feature context', () => {
      render(<UpgradePrompt context="feature" featureName="AI categorization" />);
      expect(screen.getByText('Premium feature')).toBeInTheDocument();
      expect(screen.getByText(/AI categorization is available/)).toBeInTheDocument();
    });

    it('uses default feature name when not provided', () => {
      render(<UpgradePrompt context="feature" />);
      expect(screen.getByText(/This feature is available/)).toBeInTheDocument();
    });
  });

  describe('Tier Names', () => {
    it('shows free tier name', () => {
      render(<UpgradePrompt context="items" limit={50} tier="free" />);
      expect(screen.getByText(/free plan/)).toBeInTheDocument();
    });

    it('shows personal tier name', () => {
      render(<UpgradePrompt context="items" limit={500} tier="personal" />);
      expect(screen.getByText(/personal plan/)).toBeInTheDocument();
    });

    it('uses free as default tier when not provided', () => {
      render(<UpgradePrompt context="items" limit={50} />);
      expect(screen.getByText(/free plan/)).toBeInTheDocument();
    });
  });

  describe('Dismiss Functionality', () => {
    it('shows dismiss button when dismissible is true', () => {
      render(<UpgradePrompt context="items" dismissible={true} />);
      expect(screen.getByLabelText('Dismiss upgrade prompt')).toBeInTheDocument();
    });

    it('hides component when dismiss button is clicked', () => {
      render(<UpgradePrompt context="items" dismissible={true} />);

      const dismissButton = screen.getByLabelText('Dismiss upgrade prompt');
      fireEvent.click(dismissButton);

      expect(screen.queryByText('Item limit reached')).not.toBeInTheDocument();
    });

    it('calls onDismiss callback when dismissed', () => {
      const onDismiss = jest.fn();
      render(<UpgradePrompt context="items" dismissible={true} onDismiss={onDismiss} />);

      const dismissButton = screen.getByLabelText('Dismiss upgrade prompt');
      fireEvent.click(dismissButton);

      expect(onDismiss).toHaveBeenCalledTimes(1);
    });

    it('hides dismiss button when dismissible is false', () => {
      render(<UpgradePrompt context="items" dismissible={false} />);
      expect(screen.queryByLabelText('Dismiss upgrade prompt')).not.toBeInTheDocument();
    });
  });

  describe('Upgrade Links', () => {
    it('includes upgrade link to subscription page', () => {
      render(<UpgradePrompt context="items" />);
      const link = screen.getByRole('link', { name: /upgrade/i });
      expect(link).toHaveAttribute('href', '/settings/subscription');
    });

    it('shows "View Plans" button in modal variant', () => {
      render(<UpgradePrompt variant="modal" context="items" />);
      expect(screen.getByRole('link', { name: /view plans/i })).toBeInTheDocument();
    });
  });

  describe('Progress Bar (Modal Variant)', () => {
    it('shows progress bar when current count and limit are provided', () => {
      render(
        <UpgradePrompt variant="modal" context="items" currentCount={40} limit={50} tier="free" />
      );
      expect(screen.getByRole('progressbar')).toBeInTheDocument();
      expect(screen.getByText('40 / 50')).toBeInTheDocument();
    });

    it('sets correct progress bar values', () => {
      render(
        <UpgradePrompt variant="modal" context="items" currentCount={40} limit={50} tier="free" />
      );
      const progressBar = screen.getByRole('progressbar');
      expect(progressBar).toHaveAttribute('aria-valuenow', '40');
      expect(progressBar).toHaveAttribute('aria-valuemax', '50');
    });

    it('does not show progress bar when counts are not provided', () => {
      render(<UpgradePrompt variant="modal" context="items" tier="free" />);
      expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
    });
  });

  describe('Accessibility', () => {
    it('has role="alert" for inline variant', () => {
      render(<UpgradePrompt variant="inline" context="items" />);
      expect(screen.getByRole('alert')).toBeInTheDocument();
    });

    it('has role="alert" for banner variant', () => {
      render(<UpgradePrompt variant="banner" context="items" />);
      expect(screen.getByRole('alert')).toBeInTheDocument();
    });

    it('has role="alertdialog" for modal variant', () => {
      render(<UpgradePrompt variant="modal" context="items" />);
      expect(screen.getByRole('alertdialog')).toBeInTheDocument();
    });

    it('has aria-live="polite" for dynamic content', () => {
      render(<UpgradePrompt variant="inline" context="items" />);
      expect(screen.getByRole('alert')).toHaveAttribute('aria-live', 'polite');
    });

    it('has accessible upgrade link with visible text', () => {
      render(<UpgradePrompt context="items" />);
      // The upgrade link is accessible via its visible text content
      expect(screen.getByRole('link', { name: /upgrade/i })).toBeInTheDocument();
    });

    it('has aria-labelledby for modal title', () => {
      render(<UpgradePrompt variant="modal" context="items" />);
      const dialog = screen.getByRole('alertdialog');
      expect(dialog).toHaveAttribute('aria-labelledby', 'upgrade-prompt-title');
    });

    it('has aria-describedby for modal description', () => {
      render(<UpgradePrompt variant="modal" context="items" />);
      const dialog = screen.getByRole('alertdialog');
      expect(dialog).toHaveAttribute('aria-describedby', 'upgrade-prompt-description');
    });
  });

  describe('Touch Targets', () => {
    it('has clickable upgrade link', () => {
      render(<UpgradePrompt context="items" />);
      const link = screen.getByRole('link', { name: /upgrade/i });
      // Verify the upgrade link is present and clickable
      expect(link).toHaveAttribute('href', '/settings/subscription');
    });

    it('has minimum 44px touch target on dismiss button', () => {
      render(<UpgradePrompt context="items" dismissible={true} />);
      const dismissButton = screen.getByLabelText('Dismiss upgrade prompt');
      expect(dismissButton).toHaveClass('min-h-[44px]');
      expect(dismissButton).toHaveClass('min-w-[44px]');
    });
  });

  describe('Custom Styling', () => {
    it('applies custom className', () => {
      const { container } = render(<UpgradePrompt context="items" className="custom-class" />);
      expect(container.firstChild).toHaveClass('custom-class');
    });
  });

  describe('displayName', () => {
    it('has displayName set for debugging', () => {
      expect(UpgradePrompt.displayName).toBe('UpgradePrompt');
    });
  });

  describe('Variants Visual Distinction', () => {
    it('inline variant has warning background color', () => {
      const { container } = render(<UpgradePrompt variant="inline" context="items" />);
      expect(container.firstChild).toHaveClass('bg-amber-50');
    });

    it('banner variant has warning background color', () => {
      const { container } = render(<UpgradePrompt variant="banner" context="items" />);
      expect(container.firstChild).toHaveClass('bg-amber-50');
    });
  });
});
