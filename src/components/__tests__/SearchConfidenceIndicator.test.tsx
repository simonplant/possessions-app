/**
 * @jest-environment jsdom
 */
import { render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';
import {
  SearchConfidenceIndicator,
  getSearchConfidenceLevel,
  getSearchConfidenceLabel,
  isHighSearchConfidence,
  SEARCH_CONFIDENCE_THRESHOLDS,
} from '../SearchConfidenceIndicator';

/**
 * SEARCH-001: Unit tests for search confidence display
 */
describe('SearchConfidenceIndicator', () => {
  describe('getSearchConfidenceLevel', () => {
    it('returns "high" for scores above 80', () => {
      expect(getSearchConfidenceLevel(100)).toBe('high');
      expect(getSearchConfidenceLevel(90)).toBe('high');
      expect(getSearchConfidenceLevel(81)).toBe('high');
    });

    it('returns "medium" for scores between 50-80', () => {
      expect(getSearchConfidenceLevel(80)).toBe('medium');
      expect(getSearchConfidenceLevel(65)).toBe('medium');
      expect(getSearchConfidenceLevel(50)).toBe('medium');
    });

    it('returns "low" for scores below 50', () => {
      expect(getSearchConfidenceLevel(49)).toBe('low');
      expect(getSearchConfidenceLevel(25)).toBe('low');
      expect(getSearchConfidenceLevel(0)).toBe('low');
    });

    it('returns "low" for undefined scores', () => {
      expect(getSearchConfidenceLevel(undefined)).toBe('low');
    });

    it('handles edge cases at threshold boundaries', () => {
      // Exactly at high threshold (80) should be medium
      expect(getSearchConfidenceLevel(SEARCH_CONFIDENCE_THRESHOLDS.HIGH)).toBe('medium');
      // Just above high threshold should be high
      expect(getSearchConfidenceLevel(SEARCH_CONFIDENCE_THRESHOLDS.HIGH + 0.1)).toBe('high');
      // Exactly at medium threshold (50) should be medium
      expect(getSearchConfidenceLevel(SEARCH_CONFIDENCE_THRESHOLDS.MEDIUM)).toBe('medium');
      // Just below medium threshold should be low
      expect(getSearchConfidenceLevel(SEARCH_CONFIDENCE_THRESHOLDS.MEDIUM - 0.1)).toBe('low');
    });
  });

  describe('getSearchConfidenceLabel', () => {
    it('returns "High confidence" for high level', () => {
      expect(getSearchConfidenceLabel('high')).toBe('High confidence');
    });

    it('returns "Medium confidence" for medium level', () => {
      expect(getSearchConfidenceLabel('medium')).toBe('Medium confidence');
    });

    it('returns "Best guess" for low level', () => {
      expect(getSearchConfidenceLabel('low')).toBe('Best guess');
    });
  });

  describe('isHighSearchConfidence', () => {
    it('returns true for scores above 80', () => {
      expect(isHighSearchConfidence(100)).toBe(true);
      expect(isHighSearchConfidence(85)).toBe(true);
      expect(isHighSearchConfidence(81)).toBe(true);
    });

    it('returns false for scores at or below 80', () => {
      expect(isHighSearchConfidence(80)).toBe(false);
      expect(isHighSearchConfidence(50)).toBe(false);
      expect(isHighSearchConfidence(0)).toBe(false);
    });

    it('returns false for undefined scores', () => {
      expect(isHighSearchConfidence(undefined)).toBe(false);
    });
  });

  describe('SearchConfidenceIndicator component', () => {
    it('renders high confidence with green styling', () => {
      render(<SearchConfidenceIndicator matchScore={95} />);
      const badge = screen.getByText('95%');
      expect(badge).toBeInTheDocument();
      // Check for green background class
      expect(badge.className).toContain('bg-green');
    });

    it('renders medium confidence with yellow styling', () => {
      render(<SearchConfidenceIndicator matchScore={65} />);
      const badge = screen.getByText('65%');
      expect(badge).toBeInTheDocument();
      // Check for yellow background class
      expect(badge.className).toContain('bg-yellow');
    });

    it('renders low confidence with gray styling and "Best guess" label', () => {
      render(<SearchConfidenceIndicator matchScore={30} />);
      expect(screen.getByText('30%')).toBeInTheDocument();
      expect(screen.getByText(/· Best guess/)).toBeInTheDocument();
      // Check for gray background class
      expect(screen.getByText('30%').className).toContain('bg-gray');
    });

    it('shows percentage when showPercentage is true', () => {
      render(<SearchConfidenceIndicator matchScore={85} showPercentage={true} />);
      expect(screen.getByText('85%')).toBeInTheDocument();
    });

    it('shows label instead of percentage when showPercentage is false', () => {
      render(<SearchConfidenceIndicator matchScore={85} showPercentage={false} />);
      expect(screen.getByText('High confidence')).toBeInTheDocument();
      expect(screen.queryByText('85%')).not.toBeInTheDocument();
    });

    it('renders with proper aria-label for accessibility', () => {
      render(<SearchConfidenceIndicator matchScore={75} />);
      const badge = screen.getByLabelText(/Match confidence: Medium confidence, 75%/);
      expect(badge).toBeInTheDocument();
    });

    it('handles undefined matchScore gracefully', () => {
      render(<SearchConfidenceIndicator matchScore={undefined} />);
      // When undefined, it shows "Best guess" as the label (not with prefix)
      expect(screen.getByText('Best guess')).toBeInTheDocument();
    });

    it('applies size variant correctly', () => {
      const { rerender } = render(<SearchConfidenceIndicator matchScore={80} size="sm" />);
      expect(screen.getByText('80%').className).toContain('text-xs');

      rerender(<SearchConfidenceIndicator matchScore={80} size="md" />);
      expect(screen.getByText('80%').className).toContain('text-sm');
    });
  });

  describe('threshold constants', () => {
    it('has correct high threshold at 80', () => {
      expect(SEARCH_CONFIDENCE_THRESHOLDS.HIGH).toBe(80);
    });

    it('has correct medium threshold at 50', () => {
      expect(SEARCH_CONFIDENCE_THRESHOLDS.MEDIUM).toBe(50);
    });
  });
});
