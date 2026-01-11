/**
 * @jest-environment node
 */
import {
  getConfidenceLevel,
  getConfidenceLabel,
  getConfidencePercentage,
  isLowConfidence,
  isHighConfidence,
  CONFIDENCE_THRESHOLDS,
} from '../confidence';

describe('Confidence Utilities', () => {
  describe('getConfidenceLevel', () => {
    it('returns "high" for confidence > 0.8', () => {
      expect(getConfidenceLevel(0.85)).toBe('high');
      expect(getConfidenceLevel(0.9)).toBe('high');
      expect(getConfidenceLevel(1.0)).toBe('high');
      expect(getConfidenceLevel(0.95)).toBe('high');
    });

    it('returns "medium" for confidence 0.5-0.8', () => {
      expect(getConfidenceLevel(0.5)).toBe('medium');
      expect(getConfidenceLevel(0.7)).toBe('medium');
      expect(getConfidenceLevel(0.8)).toBe('medium');
      expect(getConfidenceLevel(0.65)).toBe('medium');
    });

    it('returns "low" for confidence < 0.5', () => {
      expect(getConfidenceLevel(0.1)).toBe('low');
      expect(getConfidenceLevel(0.3)).toBe('low');
      expect(getConfidenceLevel(0.49)).toBe('low');
      expect(getConfidenceLevel(0)).toBe('low');
    });

    it('returns "medium" for undefined confidence', () => {
      expect(getConfidenceLevel(undefined)).toBe('medium');
    });

    it('handles edge cases at threshold boundaries', () => {
      // Exactly at high threshold (0.8) is medium (not strictly greater)
      expect(getConfidenceLevel(0.8)).toBe('medium');
      // Just above high threshold is high
      expect(getConfidenceLevel(0.801)).toBe('high');
      // Just below medium threshold is low
      expect(getConfidenceLevel(0.499)).toBe('low');
      // Exactly at medium threshold is medium
      expect(getConfidenceLevel(0.5)).toBe('medium');
    });
  });

  describe('getConfidenceLabel', () => {
    it('returns correct label for each confidence level', () => {
      expect(getConfidenceLabel('high')).toBe('High confidence');
      expect(getConfidenceLabel('medium')).toBe('Medium confidence');
      expect(getConfidenceLabel('low')).toBe('AI guess');
    });
  });

  describe('getConfidencePercentage', () => {
    it('converts decimal to percentage string', () => {
      expect(getConfidencePercentage(0.85)).toBe('85%');
      expect(getConfidencePercentage(0.5)).toBe('50%');
      expect(getConfidencePercentage(1.0)).toBe('100%');
      expect(getConfidencePercentage(0)).toBe('0%');
    });

    it('rounds to nearest integer', () => {
      expect(getConfidencePercentage(0.854)).toBe('85%');
      expect(getConfidencePercentage(0.855)).toBe('86%');
      expect(getConfidencePercentage(0.123)).toBe('12%');
    });

    it('returns "Unknown" for undefined', () => {
      expect(getConfidencePercentage(undefined)).toBe('Unknown');
    });
  });

  describe('isLowConfidence', () => {
    it('returns true for low confidence values', () => {
      expect(isLowConfidence(0.1)).toBe(true);
      expect(isLowConfidence(0.3)).toBe(true);
      expect(isLowConfidence(0.49)).toBe(true);
    });

    it('returns false for medium and high confidence values', () => {
      expect(isLowConfidence(0.5)).toBe(false);
      expect(isLowConfidence(0.7)).toBe(false);
      expect(isLowConfidence(0.9)).toBe(false);
    });

    it('returns false for undefined (treated as medium)', () => {
      expect(isLowConfidence(undefined)).toBe(false);
    });
  });

  describe('isHighConfidence', () => {
    it('returns true for high confidence values', () => {
      expect(isHighConfidence(0.85)).toBe(true);
      expect(isHighConfidence(0.9)).toBe(true);
      expect(isHighConfidence(1.0)).toBe(true);
    });

    it('returns false for medium and low confidence values', () => {
      expect(isHighConfidence(0.5)).toBe(false);
      expect(isHighConfidence(0.7)).toBe(false);
      expect(isHighConfidence(0.3)).toBe(false);
    });

    it('returns false for undefined (treated as medium)', () => {
      expect(isHighConfidence(undefined)).toBe(false);
    });
  });

  describe('CONFIDENCE_THRESHOLDS', () => {
    it('has correct threshold values', () => {
      expect(CONFIDENCE_THRESHOLDS.HIGH).toBe(0.8);
      expect(CONFIDENCE_THRESHOLDS.MEDIUM).toBe(0.5);
    });
  });
});
