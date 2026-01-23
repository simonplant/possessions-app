/**
 * @jest-environment jsdom
 */

/**
 * SharingIndicator Component Tests
 * L3-001: Permission management - Show permission indicator on shared items
 */

import React from 'react';
import { render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';
import { SharingIndicator, SharedBadge } from '../SharingIndicator';

describe('SharingIndicator', () => {
  describe('Rendering', () => {
    it('should not render when isShared is false', () => {
      const { container } = render(<SharingIndicator isShared={false} />);
      expect(container.firstChild).toBeNull();
    });

    it('should render when isShared is true', () => {
      render(<SharingIndicator isShared={true} />);
      expect(screen.getByLabelText(/shared/i)).toBeInTheDocument();
    });

    it('should render as icon by default', () => {
      const { container } = render(<SharingIndicator isShared={true} />);
      const span = container.querySelector('span');
      expect(span).toBeInTheDocument();
    });

    it('should render as badge when variant is badge', () => {
      render(<SharingIndicator isShared={true} variant="badge" />);
      // Badge renders with data-slot="badge"
      const badge = document.querySelector('[data-slot="badge"]');
      expect(badge).toBeInTheDocument();
    });
  });

  describe('Share Count Display', () => {
    it('should show share count in badge variant', () => {
      render(<SharingIndicator isShared={true} shareCount={3} variant="badge" />);
      expect(screen.getByText('3')).toBeInTheDocument();
    });

    it('should show share count > 1 in icon variant', () => {
      render(<SharingIndicator isShared={true} shareCount={5} variant="icon" />);
      expect(screen.getByText('5')).toBeInTheDocument();
    });

    it('should not show count of 1 in icon variant', () => {
      const { container } = render(<SharingIndicator isShared={true} shareCount={1} variant="icon" />);
      // Should not contain standalone "1" text
      const textContent = container.textContent;
      expect(textContent).not.toMatch(/^\s*1\s*$/);
    });

    it('should include share count in title', () => {
      render(<SharingIndicator isShared={true} shareCount={3} />);
      expect(screen.getByTitle(/shared with 3 members/i)).toBeInTheDocument();
    });
  });

  describe('Permission Level Display', () => {
    it('should show view permission styling', () => {
      const { container } = render(
        <SharingIndicator isShared={true} highestPermission="view" />
      );
      expect(container.querySelector('.text-blue-600')).toBeInTheDocument();
    });

    it('should show edit permission styling', () => {
      const { container } = render(
        <SharingIndicator isShared={true} highestPermission="edit" />
      );
      expect(container.querySelector('.text-amber-600')).toBeInTheDocument();
    });

    it('should show admin permission styling', () => {
      const { container } = render(
        <SharingIndicator isShared={true} highestPermission="admin" />
      );
      expect(container.querySelector('.text-green-600')).toBeInTheDocument();
    });

    it('should include permission level in title', () => {
      render(<SharingIndicator isShared={true} shareCount={2} highestPermission="edit" />);
      expect(screen.getByTitle(/edit access/i)).toBeInTheDocument();
    });
  });

  describe('Size Variants', () => {
    it('should use small size by default', () => {
      const { container } = render(<SharingIndicator isShared={true} />);
      const icon = container.querySelector('svg');
      expect(icon).toHaveClass('h-4', 'w-4');
    });

    it('should use medium size when specified', () => {
      const { container } = render(<SharingIndicator isShared={true} size="md" />);
      const icon = container.querySelector('svg');
      expect(icon).toHaveClass('h-5', 'w-5');
    });
  });

  describe('Custom Class Names', () => {
    it('should apply custom className', () => {
      const { container } = render(
        <SharingIndicator isShared={true} className="custom-class" />
      );
      expect(container.firstChild).toHaveClass('custom-class');
    });
  });

  describe('Accessibility', () => {
    it('should have aria-label on icon variant', () => {
      render(<SharingIndicator isShared={true} />);
      const element = screen.getByLabelText(/shared/i);
      expect(element).toBeInTheDocument();
    });

    it('should have title attribute for tooltip', () => {
      render(<SharingIndicator isShared={true} />);
      expect(screen.getByTitle(/shared/i)).toBeInTheDocument();
    });

    it('should hide icon from screen readers', () => {
      const { container } = render(<SharingIndicator isShared={true} />);
      const icon = container.querySelector('svg');
      expect(icon).toHaveAttribute('aria-hidden', 'true');
    });
  });

  describe('Memoization', () => {
    it('should have displayName set', () => {
      expect(SharingIndicator.displayName).toBe('SharingIndicator');
    });
  });
});

describe('SharedBadge', () => {
  describe('Rendering', () => {
    it('should render "Shared" text', () => {
      render(<SharedBadge />);
      expect(screen.getByText('Shared')).toBeInTheDocument();
    });

    it('should render as outline badge', () => {
      const { container } = render(<SharedBadge />);
      const badge = container.firstChild;
      expect(badge).toHaveClass('gap-1');
    });

    it('should include users icon', () => {
      const { container } = render(<SharedBadge />);
      const icon = container.querySelector('svg');
      expect(icon).toBeInTheDocument();
      expect(icon).toHaveClass('h-3', 'w-3');
    });
  });

  describe('Custom Class Names', () => {
    it('should apply custom className', () => {
      const { container } = render(<SharedBadge className="custom-badge-class" />);
      expect(container.firstChild).toHaveClass('custom-badge-class');
    });
  });

  describe('Memoization', () => {
    it('should have displayName set', () => {
      expect(SharedBadge.displayName).toBe('SharedBadge');
    });
  });
});
