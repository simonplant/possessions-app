/**
 * @jest-environment jsdom
 */
import { render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';
import { ConfidenceIndicator, CompactConfidenceIndicator } from '../ConfidenceIndicator';

describe('ConfidenceIndicator', () => {
  describe('Rendering', () => {
    it('renders without errors', () => {
      render(<ConfidenceIndicator confidence={0.8} />);
      expect(screen.getByText('Medium confidence')).toBeInTheDocument();
    });

    it('displays correct label for high confidence (>80%)', () => {
      render(<ConfidenceIndicator confidence={0.85} />);
      expect(screen.getByText('High confidence')).toBeInTheDocument();
    });

    it('displays correct label for medium confidence (50-80%)', () => {
      render(<ConfidenceIndicator confidence={0.65} />);
      expect(screen.getByText('Medium confidence')).toBeInTheDocument();
    });

    it('displays "AI guess" for low confidence (<50%)', () => {
      render(<ConfidenceIndicator confidence={0.3} />);
      expect(screen.getByText('AI guess')).toBeInTheDocument();
    });

    it('defaults to medium for undefined confidence', () => {
      render(<ConfidenceIndicator confidence={undefined} />);
      expect(screen.getByText('Medium confidence')).toBeInTheDocument();
    });
  });

  describe('Percentage Display', () => {
    it('shows percentage when showPercentage is true', () => {
      render(<ConfidenceIndicator confidence={0.85} showPercentage />);
      expect(screen.getByText('High confidence (85%)')).toBeInTheDocument();
    });

    it('does not show percentage by default', () => {
      render(<ConfidenceIndicator confidence={0.85} />);
      expect(screen.queryByText('(85%)')).not.toBeInTheDocument();
    });

    it('shows correct percentage for low confidence with showPercentage', () => {
      render(<ConfidenceIndicator confidence={0.25} showPercentage />);
      expect(screen.getByText('AI guess (25%)')).toBeInTheDocument();
    });
  });

  describe('Styling', () => {
    it('applies high confidence styling (green)', () => {
      const { container } = render(<ConfidenceIndicator confidence={0.9} />);
      const badge = container.querySelector('[data-slot="badge"]');
      expect(badge).toHaveClass('bg-green-100');
      expect(badge).toHaveClass('text-green-800');
      expect(badge).toHaveClass('border-solid');
    });

    it('applies medium confidence styling (blue)', () => {
      const { container } = render(<ConfidenceIndicator confidence={0.65} />);
      const badge = container.querySelector('[data-slot="badge"]');
      expect(badge).toHaveClass('bg-blue-100');
      expect(badge).toHaveClass('text-blue-800');
      expect(badge).toHaveClass('border-solid');
    });

    it('applies low confidence styling (yellow with dashed border)', () => {
      const { container } = render(<ConfidenceIndicator confidence={0.3} />);
      const badge = container.querySelector('[data-slot="badge"]');
      expect(badge).toHaveClass('bg-yellow-100');
      expect(badge).toHaveClass('text-yellow-800');
      expect(badge).toHaveClass('border-dashed');
    });

    it('applies small size styling by default', () => {
      const { container } = render(<ConfidenceIndicator confidence={0.8} />);
      const badge = container.querySelector('[data-slot="badge"]');
      expect(badge).toHaveClass('text-xs');
    });

    it('applies medium size styling when size="md"', () => {
      const { container } = render(<ConfidenceIndicator confidence={0.8} size="md" />);
      const badge = container.querySelector('[data-slot="badge"]');
      expect(badge).toHaveClass('text-sm');
    });
  });

  describe('Accessibility', () => {
    it('has accessible aria-label for high confidence', () => {
      render(<ConfidenceIndicator confidence={0.9} />);
      expect(screen.getByLabelText('AI confidence: High confidence')).toBeInTheDocument();
    });

    it('has accessible aria-label for low confidence', () => {
      render(<ConfidenceIndicator confidence={0.3} />);
      expect(screen.getByLabelText('AI confidence: AI guess')).toBeInTheDocument();
    });

    it('includes percentage in aria-label when showPercentage is true', () => {
      render(<ConfidenceIndicator confidence={0.85} showPercentage />);
      expect(screen.getByLabelText('AI confidence: High confidence, 85%')).toBeInTheDocument();
    });
  });

  describe('Custom className', () => {
    it('applies custom className', () => {
      const { container } = render(
        <ConfidenceIndicator confidence={0.8} className="custom-class" />
      );
      const badge = container.querySelector('[data-slot="badge"]');
      expect(badge).toHaveClass('custom-class');
    });
  });
});

describe('CompactConfidenceIndicator', () => {
  describe('Rendering', () => {
    it('renders "AI guess" for low confidence', () => {
      render(<CompactConfidenceIndicator confidence={0.3} />);
      expect(screen.getByText('AI guess')).toBeInTheDocument();
    });

    it('returns null for high confidence', () => {
      const { container } = render(<CompactConfidenceIndicator confidence={0.9} />);
      expect(container).toBeEmptyDOMElement();
    });

    it('returns null for medium confidence', () => {
      const { container } = render(<CompactConfidenceIndicator confidence={0.65} />);
      expect(container).toBeEmptyDOMElement();
    });

    it('returns null for undefined confidence', () => {
      const { container } = render(<CompactConfidenceIndicator confidence={undefined} />);
      expect(container).toBeEmptyDOMElement();
    });
  });

  describe('Styling', () => {
    it('applies yellow/dashed styling for low confidence', () => {
      const { container } = render(<CompactConfidenceIndicator confidence={0.25} />);
      const badge = container.querySelector('[data-slot="badge"]');
      expect(badge).toHaveClass('bg-yellow-100');
      expect(badge).toHaveClass('border-dashed');
    });
  });

  describe('Accessibility', () => {
    it('has accessible aria-label', () => {
      render(<CompactConfidenceIndicator confidence={0.3} />);
      expect(
        screen.getByLabelText('Low confidence AI suggestion - please verify')
      ).toBeInTheDocument();
    });
  });
});
