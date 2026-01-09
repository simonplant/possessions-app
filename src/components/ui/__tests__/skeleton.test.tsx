/**
 * @jest-environment jsdom
 */
import { render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';
import {
  Skeleton,
  CardSkeleton,
  StatCardSkeleton,
  ListItemSkeleton,
  GridCardSkeleton,
  FormFieldSkeleton,
  PageHeaderSkeleton,
  ChartSkeleton,
} from '../skeleton';

describe('Skeleton Components', () => {
  describe('Skeleton', () => {
    it('renders with default classes', () => {
      render(<Skeleton data-testid="skeleton" />);
      const skeleton = screen.getByTestId('skeleton');
      expect(skeleton).toBeInTheDocument();
      expect(skeleton).toHaveClass('animate-pulse', 'rounded-md', 'bg-muted');
    });

    it('accepts custom className', () => {
      render(<Skeleton data-testid="skeleton" className="h-8 w-24" />);
      const skeleton = screen.getByTestId('skeleton');
      expect(skeleton).toHaveClass('h-8', 'w-24', 'animate-pulse');
    });

    it('has data-slot attribute', () => {
      render(<Skeleton data-testid="skeleton" />);
      expect(screen.getByTestId('skeleton')).toHaveAttribute('data-slot', 'skeleton');
    });

    it('passes through additional props', () => {
      render(<Skeleton data-testid="skeleton" aria-label="Loading content" />);
      expect(screen.getByTestId('skeleton')).toHaveAttribute('aria-label', 'Loading content');
    });
  });

  describe('CardSkeleton', () => {
    it('renders card skeleton structure', () => {
      render(<CardSkeleton data-testid="card-skeleton" />);
      const skeleton = screen.getByTestId('card-skeleton');
      expect(skeleton).toBeInTheDocument();
      expect(skeleton).toHaveClass('bg-card', 'rounded-xl', 'border', 'shadow-sm');
    });

    it('contains multiple skeleton elements', () => {
      const { container } = render(<CardSkeleton />);
      const skeletons = container.querySelectorAll('[class*="animate-pulse"]');
      expect(skeletons.length).toBeGreaterThan(1);
    });

    it('has data-slot attribute', () => {
      render(<CardSkeleton data-testid="card-skeleton" />);
      expect(screen.getByTestId('card-skeleton')).toHaveAttribute('data-slot', 'card-skeleton');
    });
  });

  describe('StatCardSkeleton', () => {
    it('renders stat card skeleton', () => {
      render(<StatCardSkeleton data-testid="stat-skeleton" />);
      const skeleton = screen.getByTestId('stat-skeleton');
      expect(skeleton).toBeInTheDocument();
      expect(skeleton).toHaveClass('bg-card', 'rounded-xl', 'border');
    });

    it('has correct data-slot attribute', () => {
      render(<StatCardSkeleton data-testid="stat-skeleton" />);
      expect(screen.getByTestId('stat-skeleton')).toHaveAttribute(
        'data-slot',
        'stat-card-skeleton'
      );
    });

    it('accepts custom className', () => {
      render(<StatCardSkeleton data-testid="stat-skeleton" className="h-[200px]" />);
      expect(screen.getByTestId('stat-skeleton')).toHaveClass('h-[200px]');
    });
  });

  describe('ListItemSkeleton', () => {
    it('renders with image by default', () => {
      const { container } = render(<ListItemSkeleton data-testid="list-skeleton" />);
      // Should have image placeholder (h-12 w-12 element)
      const imageSkeletons = container.querySelectorAll('.h-12.w-12');
      expect(imageSkeletons.length).toBe(1);
    });

    it('renders without image when showImage is false', () => {
      const { container } = render(
        <ListItemSkeleton showImage={false} data-testid="list-skeleton" />
      );
      const imageSkeletons = container.querySelectorAll('.h-12.w-12');
      expect(imageSkeletons.length).toBe(0);
    });

    it('has list item skeleton data-slot', () => {
      render(<ListItemSkeleton data-testid="list-skeleton" />);
      expect(screen.getByTestId('list-skeleton')).toHaveAttribute(
        'data-slot',
        'list-item-skeleton'
      );
    });

    it('contains badge skeleton element', () => {
      const { container } = render(<ListItemSkeleton />);
      // Should have badge-like element (rounded-full)
      const badges = container.querySelectorAll('.rounded-full');
      expect(badges.length).toBeGreaterThan(0);
    });
  });

  describe('GridCardSkeleton', () => {
    it('renders grid card skeleton', () => {
      render(<GridCardSkeleton data-testid="grid-skeleton" />);
      const skeleton = screen.getByTestId('grid-skeleton');
      expect(skeleton).toBeInTheDocument();
      expect(skeleton).toHaveClass('bg-card', 'rounded-xl', 'border', 'h-full');
    });

    it('has grid card skeleton data-slot', () => {
      render(<GridCardSkeleton data-testid="grid-skeleton" />);
      expect(screen.getByTestId('grid-skeleton')).toHaveAttribute(
        'data-slot',
        'grid-card-skeleton'
      );
    });

    it('contains icon placeholder', () => {
      const { container } = render(<GridCardSkeleton />);
      // Should have icon placeholder (h-9 w-9)
      const icons = container.querySelectorAll('.h-9.w-9');
      expect(icons.length).toBeGreaterThan(0);
    });
  });

  describe('FormFieldSkeleton', () => {
    it('renders form field skeleton', () => {
      render(<FormFieldSkeleton data-testid="form-skeleton" />);
      const skeleton = screen.getByTestId('form-skeleton');
      expect(skeleton).toBeInTheDocument();
      expect(skeleton).toHaveClass('space-y-2');
    });

    it('has form field skeleton data-slot', () => {
      render(<FormFieldSkeleton data-testid="form-skeleton" />);
      expect(screen.getByTestId('form-skeleton')).toHaveAttribute(
        'data-slot',
        'form-field-skeleton'
      );
    });

    it('contains label and input placeholders', () => {
      const { container } = render(<FormFieldSkeleton />);
      const skeletons = container.querySelectorAll('[class*="animate-pulse"]');
      expect(skeletons.length).toBe(2); // label + input
    });
  });

  describe('PageHeaderSkeleton', () => {
    it('renders page header skeleton', () => {
      render(<PageHeaderSkeleton data-testid="header-skeleton" />);
      const skeleton = screen.getByTestId('header-skeleton');
      expect(skeleton).toBeInTheDocument();
      expect(skeleton).toHaveClass('flex', 'items-center', 'justify-between');
    });

    it('has page header skeleton data-slot', () => {
      render(<PageHeaderSkeleton data-testid="header-skeleton" />);
      expect(screen.getByTestId('header-skeleton')).toHaveAttribute(
        'data-slot',
        'page-header-skeleton'
      );
    });

    it('contains title and action button placeholders', () => {
      const { container } = render(<PageHeaderSkeleton />);
      const skeletons = container.querySelectorAll('[class*="animate-pulse"]');
      // Title, subtitle, and action button
      expect(skeletons.length).toBeGreaterThanOrEqual(3);
    });
  });

  describe('ChartSkeleton', () => {
    it('renders chart skeleton', () => {
      render(<ChartSkeleton data-testid="chart-skeleton" />);
      const skeleton = screen.getByTestId('chart-skeleton');
      expect(skeleton).toBeInTheDocument();
      expect(skeleton).toHaveClass('bg-card', 'rounded-xl', 'border');
    });

    it('has chart skeleton data-slot', () => {
      render(<ChartSkeleton data-testid="chart-skeleton" />);
      expect(screen.getByTestId('chart-skeleton')).toHaveAttribute('data-slot', 'chart-skeleton');
    });

    it('contains large chart area placeholder', () => {
      const { container } = render(<ChartSkeleton />);
      const chartArea = container.querySelector('.h-48');
      expect(chartArea).toBeInTheDocument();
    });
  });

  describe('Animation classes', () => {
    it('all skeleton components use animate-pulse', () => {
      const { container: skeleton1 } = render(<Skeleton />);
      const { container: skeleton2 } = render(<CardSkeleton />);
      const { container: skeleton3 } = render(<StatCardSkeleton />);
      const { container: skeleton4 } = render(<ListItemSkeleton />);
      const { container: skeleton5 } = render(<GridCardSkeleton />);
      const { container: skeleton6 } = render(<FormFieldSkeleton />);
      const { container: skeleton7 } = render(<PageHeaderSkeleton />);
      const { container: skeleton8 } = render(<ChartSkeleton />);

      [
        skeleton1,
        skeleton2,
        skeleton3,
        skeleton4,
        skeleton5,
        skeleton6,
        skeleton7,
        skeleton8,
      ].forEach((container) => {
        const pulseElements = container.querySelectorAll('[class*="animate-pulse"]');
        expect(pulseElements.length).toBeGreaterThan(0);
      });
    });
  });

  describe('Accessibility', () => {
    it('skeleton can have aria-label for screen readers', () => {
      render(<Skeleton data-testid="skeleton" aria-label="Loading content" />);
      expect(screen.getByTestId('skeleton')).toHaveAttribute('aria-label', 'Loading content');
    });

    it('skeleton can have role attribute', () => {
      render(<Skeleton data-testid="skeleton" role="progressbar" />);
      expect(screen.getByTestId('skeleton')).toHaveAttribute('role', 'progressbar');
    });
  });
});
