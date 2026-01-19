/**
 * AC Parser Tests
 *
 * Tests for parsing acceptance criteria text into structured data.
 */

import {
  parseAC,
  parseACList,
  extractMetrics,
  hasTiming,
  hasHttpStatus,
  hasPercentage,
  getHttpStatus,
  getTimingThreshold,
  getPercentageThreshold,
} from '../../ac-compiler/parser';

describe('AC Parser', () => {
  describe('parseAC', () => {
    it('should parse basic AC text', () => {
      const result = parseAC('Button is visible on dashboard', 0);

      expect(result.id).toBe('AC-1');
      expect(result.raw).toBe('Button is visible on dashboard');
      expect(result.subjects).toContain('button');
    });

    it('should assign sequential IDs', () => {
      const results = parseACList([
        'First criterion',
        'Second criterion',
        'Third criterion',
      ]);

      expect(results[0].id).toBe('AC-1');
      expect(results[1].id).toBe('AC-2');
      expect(results[2].id).toBe('AC-3');
    });

    it('should extract multiple subjects', () => {
      const result = parseAC('Button and input field visible in modal', 0);

      expect(result.subjects).toContain('button');
      expect(result.subjects).toContain('input');
      expect(result.subjects).toContain('field');
      expect(result.subjects).toContain('modal');
    });

    it('should extract actions', () => {
      const result = parseAC('API returns data and saves to database', 0);

      expect(result.actions).toContain('returns');
      expect(result.actions).toContain('saves');
    });

    it('should extract conditions', () => {
      const result = parseAC('Shows error when input is invalid', 0);

      expect(result.conditions).toContain('when');
    });

    it('should deduplicate subjects and actions', () => {
      const result = parseAC('Button shows button state when button clicked', 0);

      // Should only have one 'button' entry
      const buttonCount = result.subjects.filter((s) => s === 'button').length;
      expect(buttonCount).toBe(1);
    });
  });

  describe('extractMetrics', () => {
    describe('timing metrics', () => {
      it('should extract milliseconds', () => {
        const metrics = extractMetrics('Camera opens in <500ms');

        expect(metrics).toHaveLength(1);
        expect(metrics[0].value).toBe(500);
        expect(metrics[0].unit).toBe('ms');
        expect(metrics[0].comparison).toBe('<');
        expect(metrics[0].context).toBe('timing');
      });

      it('should extract seconds and convert to ms', () => {
        const metrics = extractMetrics('Completes within 3 seconds');

        expect(metrics).toHaveLength(1);
        expect(metrics[0].value).toBe(3000); // 3s = 3000ms
        expect(metrics[0].unit).toBe('ms');
      });

      it('should handle "under X ms" format', () => {
        const metrics = extractMetrics('Response time under 200ms');

        expect(metrics).toHaveLength(1);
        expect(metrics[0].value).toBe(200);
      });

      it('should handle "less than X seconds" format', () => {
        const metrics = extractMetrics('AI analysis completes in less than 3 seconds');

        expect(metrics).toHaveLength(1);
        expect(metrics[0].value).toBe(3000);
      });
    });

    describe('percentage metrics', () => {
      it('should extract "greater than" percentages', () => {
        const metrics = extractMetrics('Accuracy >80%');

        expect(metrics).toHaveLength(1);
        expect(metrics[0].value).toBe(80);
        expect(metrics[0].unit).toBe('%');
        expect(metrics[0].comparison).toBe('>=');
      });

      it('should extract "at least" percentages', () => {
        const metrics = extractMetrics('Coverage at least 90%');

        expect(metrics).toHaveLength(1);
        expect(metrics[0].value).toBe(90);
      });

      it('should extract "less than" percentages', () => {
        const metrics = extractMetrics('Error rate under 5%');

        expect(metrics).toHaveLength(1);
        expect(metrics[0].value).toBe(5);
        expect(metrics[0].comparison).toBe('<=');
      });
    });

    describe('count metrics', () => {
      it('should extract minimum counts', () => {
        const metrics = extractMetrics('At least 3 acceptance criteria');

        expect(metrics).toHaveLength(1);
        expect(metrics[0].value).toBe(3);
        expect(metrics[0].unit).toBe('count');
        expect(metrics[0].comparison).toBe('>=');
      });

      it('should extract maximum counts', () => {
        const metrics = extractMetrics('Maximum 10 items per page');

        expect(metrics).toHaveLength(1);
        expect(metrics[0].value).toBe(10);
        expect(metrics[0].comparison).toBe('<=');
      });
    });

    describe('HTTP status metrics', () => {
      it('should extract "returns 200" format', () => {
        const metrics = extractMetrics('API returns 200');

        expect(metrics).toHaveLength(1);
        expect(metrics[0].value).toBe(200);
        expect(metrics[0].context).toBe('http_status');
        expect(metrics[0].comparison).toBe('=');
      });

      it('should extract "status 404" format', () => {
        const metrics = extractMetrics('Returns status 404 for missing items');

        expect(metrics).toHaveLength(1);
        expect(metrics[0].value).toBe(404);
      });

      it('should extract "responds with 201" format', () => {
        const metrics = extractMetrics('Endpoint responds with 201 on success');

        expect(metrics).toHaveLength(1);
        expect(metrics[0].value).toBe(201);
      });
    });

    describe('multiple metrics', () => {
      it('should extract multiple metrics from one AC', () => {
        const metrics = extractMetrics(
          'API returns 200 in <500ms with accuracy >80%'
        );

        expect(metrics.length).toBeGreaterThanOrEqual(3);

        const httpMetric = metrics.find((m) => m.context === 'http_status');
        const timingMetric = metrics.find((m) => m.context === 'timing');
        const percentMetric = metrics.find((m) => m.unit === '%');

        expect(httpMetric?.value).toBe(200);
        expect(timingMetric?.value).toBe(500);
        expect(percentMetric?.value).toBe(80);
      });
    });

    describe('no metrics', () => {
      it('should return empty array for AC without metrics', () => {
        const metrics = extractMetrics('Button is visible on dashboard');

        expect(metrics).toHaveLength(0);
      });
    });
  });

  describe('helper functions', () => {
    describe('hasTiming', () => {
      it('should return true for AC with timing', () => {
        const ac = parseAC('Completes in <500ms', 0);
        expect(hasTiming(ac)).toBe(true);
      });

      it('should return false for AC without timing', () => {
        const ac = parseAC('Button is visible', 0);
        expect(hasTiming(ac)).toBe(false);
      });
    });

    describe('hasHttpStatus', () => {
      it('should return true for AC with HTTP status', () => {
        const ac = parseAC('API returns 200', 0);
        expect(hasHttpStatus(ac)).toBe(true);
      });

      it('should return false for AC without HTTP status', () => {
        const ac = parseAC('Data is saved', 0);
        expect(hasHttpStatus(ac)).toBe(false);
      });
    });

    describe('hasPercentage', () => {
      it('should return true for AC with percentage', () => {
        const ac = parseAC('Accuracy >80%', 0);
        expect(hasPercentage(ac)).toBe(true);
      });

      it('should return false for AC without percentage', () => {
        const ac = parseAC('All tests pass', 0);
        expect(hasPercentage(ac)).toBe(false);
      });
    });

    describe('getHttpStatus', () => {
      it('should return HTTP status when present', () => {
        const ac = parseAC('Returns 201 on success', 0);
        expect(getHttpStatus(ac)).toBe(201);
      });

      it('should return null when not present', () => {
        const ac = parseAC('Button visible', 0);
        expect(getHttpStatus(ac)).toBeNull();
      });
    });

    describe('getTimingThreshold', () => {
      it('should return timing in ms when present', () => {
        const ac = parseAC('Loads within 2 seconds', 0);
        expect(getTimingThreshold(ac)).toBe(2000);
      });

      it('should return null when not present', () => {
        const ac = parseAC('Data saved', 0);
        expect(getTimingThreshold(ac)).toBeNull();
      });
    });

    describe('getPercentageThreshold', () => {
      it('should return percentage when present', () => {
        const ac = parseAC('Coverage at least 80%', 0);
        expect(getPercentageThreshold(ac)).toBe(80);
      });

      it('should return null when not present', () => {
        const ac = parseAC('Tests pass', 0);
        expect(getPercentageThreshold(ac)).toBeNull();
      });
    });
  });

  describe('parseACList', () => {
    it('should parse multiple AC', () => {
      const criteria = [
        'Button visible',
        'API returns 200',
        'Completes in <500ms',
      ];

      const results = parseACList(criteria);

      expect(results).toHaveLength(3);
      expect(results[0].subjects).toContain('button');
      expect(hasHttpStatus(results[1])).toBe(true);
      expect(hasTiming(results[2])).toBe(true);
    });

    it('should handle empty list', () => {
      const results = parseACList([]);
      expect(results).toHaveLength(0);
    });
  });

  describe('real-world AC examples', () => {
    it('should parse AI-CAP-001 criteria', () => {
      const criteria = [
        'Camera opens in <500ms from tap',
        'AI analysis completes in <3 seconds',
        'Pre-filled accuracy >80% for common items',
        'Confirm-to-save is single tap',
        'Total flow: photo to saved <10 seconds',
        'Works offline (queues for AI when online)',
        'Batch mode allows 10+ items in 2 minutes',
      ];

      const results = parseACList(criteria);

      expect(results).toHaveLength(7);

      // AC-1: timing
      expect(hasTiming(results[0])).toBe(true);
      expect(getTimingThreshold(results[0])).toBe(500);

      // AC-2: timing
      expect(hasTiming(results[1])).toBe(true);
      expect(getTimingThreshold(results[1])).toBe(3000);

      // AC-3: percentage
      expect(hasPercentage(results[2])).toBe(true);
      expect(getPercentageThreshold(results[2])).toBe(80);

      // AC-5: timing
      expect(hasTiming(results[4])).toBe(true);
      expect(getTimingThreshold(results[4])).toBe(10000);
    });

    it('should parse boilerplate criteria', () => {
      const criteria = [
        'Unit test coverage meets minimum 80% for new code',
        'All code passes TypeScript strict mode without errors',
        'Code follows project conventions from CLAUDE.md',
      ];

      const results = parseACList(criteria);

      expect(results).toHaveLength(3);
      expect(hasPercentage(results[0])).toBe(true);
      expect(getPercentageThreshold(results[0])).toBe(80);
    });
  });
});
