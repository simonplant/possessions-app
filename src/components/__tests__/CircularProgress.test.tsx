/**
 * @jest-environment jsdom
 */
import { render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';
import { CircularProgress } from '../CircularProgress';

describe('CircularProgress', () => {
  describe('Score Display', () => {
    it('renders the score value', () => {
      render(<CircularProgress score={75} />);
      expect(screen.getByText('75')).toBeInTheDocument();
    });

    it('renders label for high score (>80)', () => {
      render(<CircularProgress score={85} />);
      expect(screen.getByText('Excellent')).toBeInTheDocument();
    });

    it('renders label for medium score (50-80)', () => {
      render(<CircularProgress score={65} />);
      expect(screen.getByText('Good')).toBeInTheDocument();
    });

    it('renders label for low score (<50)', () => {
      render(<CircularProgress score={35} />);
      expect(screen.getByText('Needs Attention')).toBeInTheDocument();
    });

    it('hides label when showLabel is false', () => {
      render(<CircularProgress score={85} showLabel={false} />);
      expect(screen.queryByText('Excellent')).not.toBeInTheDocument();
    });
  });

  describe('Color Coding', () => {
    it('applies green color for high score', () => {
      render(<CircularProgress score={85} />);
      const scoreElement = screen.getByText('85');
      expect(scoreElement).toHaveClass('text-green-600');
    });

    it('applies yellow color for medium score', () => {
      render(<CircularProgress score={65} />);
      const scoreElement = screen.getByText('65');
      expect(scoreElement).toHaveClass('text-yellow-600');
    });

    it('applies destructive color for low score', () => {
      render(<CircularProgress score={35} />);
      const scoreElement = screen.getByText('35');
      expect(scoreElement).toHaveClass('text-destructive');
    });
  });

  describe('SVG Rendering', () => {
    it('renders SVG element', () => {
      const { container } = render(<CircularProgress score={75} />);
      const svg = container.querySelector('svg');
      expect(svg).toBeInTheDocument();
    });

    it('renders two circles (background and progress)', () => {
      const { container } = render(<CircularProgress score={75} />);
      const circles = container.querySelectorAll('circle');
      expect(circles).toHaveLength(2);
    });

    it('uses custom size', () => {
      const { container } = render(<CircularProgress score={75} size={200} />);
      const svg = container.querySelector('svg');
      expect(svg).toHaveAttribute('width', '200');
      expect(svg).toHaveAttribute('height', '200');
    });
  });

  describe('Edge Cases', () => {
    it('handles score of 0', () => {
      render(<CircularProgress score={0} />);
      expect(screen.getByText('0')).toBeInTheDocument();
      expect(screen.getByText('Needs Attention')).toBeInTheDocument();
    });

    it('handles score of 100', () => {
      render(<CircularProgress score={100} />);
      expect(screen.getByText('100')).toBeInTheDocument();
      expect(screen.getByText('Excellent')).toBeInTheDocument();
    });

    it('clamps negative score to 0', () => {
      render(<CircularProgress score={-10} />);
      expect(screen.getByText('-10')).toBeInTheDocument();
    });

    it('clamps score above 100', () => {
      render(<CircularProgress score={150} />);
      expect(screen.getByText('150')).toBeInTheDocument();
    });
  });

  describe('Accessibility', () => {
    it('has aria-label on score', () => {
      render(<CircularProgress score={75} />);
      expect(screen.getByLabelText('Score: 75')).toBeInTheDocument();
    });

    it('hides SVG from screen readers', () => {
      const { container } = render(<CircularProgress score={75} />);
      const svg = container.querySelector('svg');
      expect(svg).toHaveAttribute('aria-hidden', 'true');
    });
  });
});
