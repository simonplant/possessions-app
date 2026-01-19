/**
 * AC Classifier Tests
 *
 * Tests for classifying acceptance criteria by type and test strategy.
 */

import { parseAC, parseACList } from '../../ac-compiler/parser';
import {
  classifyAC,
  classifyACList,
  getClassificationStats,
  isBoilerplate,
  requiresManual,
  getSuggestedTestFile,
} from '../../ac-compiler/classifier';
import type { ACType as _ACType, TestStrategy as _TestStrategy } from '../../ac-compiler/types';

describe('AC Classifier', () => {
  describe('classifyAC', () => {
    describe('boilerplate classification', () => {
      const boilerplateCriteria = [
        'Unit test coverage meets minimum 80% for new code',
        'All code passes TypeScript strict mode without errors',
        'Code follows project conventions from CLAUDE.md',
        'Service methods have corresponding unit tests',
        'No lint errors in new code',
      ];

      it.each(boilerplateCriteria)('should classify "%s" as boilerplate', (text) => {
        const parsed = parseAC(text, 0);
        const classified = classifyAC(parsed);

        expect(classified.type).toBe('boilerplate');
        expect(classified.testStrategy).toBe('unit');
        expect(classified.automatable).toBe(true);
        expect(classified.confidence).toBeGreaterThanOrEqual(0.8);
      });
    });

    describe('api_response classification', () => {
      const apiCriteria = [
        'API returns 200',
        'Endpoint returns 201 on success',
        'Returns status 404 for missing items',
        'POST request returns created item',
        'API responds with 400 for invalid input',
      ];

      it.each(apiCriteria)('should classify "%s" as api_response', (text) => {
        const parsed = parseAC(text, 0);
        const classified = classifyAC(parsed);

        expect(classified.type).toBe('api_response');
        expect(classified.testStrategy).toBe('api');
        expect(classified.automatable).toBe(true);
      });
    });

    describe('performance classification', () => {
      const perfCriteria = [
        'Camera opens in <500ms from tap',
        'AI analysis completes in <3 seconds',
        'Dashboard loads within 500ms',
        'Response time under 200ms',
        'Completes faster than 1 second',
      ];

      it.each(perfCriteria)('should classify "%s" as performance', (text) => {
        const parsed = parseAC(text, 0);
        const classified = classifyAC(parsed);

        expect(classified.type).toBe('performance');
        expect(classified.testStrategy).toBe('benchmark');
        expect(classified.automatable).toBe(true);
      });
    });

    describe('ui_presence classification', () => {
      const uiCriteria = [
        'Button visible on dashboard',
        'Input field shows placeholder text',
        'Icon displays in header',
        'Badge renders with count',
        'Modal shows confirmation message',
      ];

      it.each(uiCriteria)('should classify "%s" as ui_presence', (text) => {
        const parsed = parseAC(text, 0);
        const classified = classifyAC(parsed);

        expect(classified.type).toBe('ui_presence');
        expect(classified.testStrategy).toBe('component');
        expect(classified.automatable).toBe(true);
      });
    });

    describe('persistence classification', () => {
      const persistCriteria = [
        'State persists across app restarts',
        'Data survives page refresh',
        'Saves to IndexedDB for offline',
        'Workflow state persists across sessions',
        'Queues for sync when online',
      ];

      it.each(persistCriteria)('should classify "%s" as persistence', (text) => {
        const parsed = parseAC(text, 0);
        const classified = classifyAC(parsed);

        expect(classified.type).toBe('persistence');
        expect(classified.testStrategy).toBe('integration');
        expect(classified.automatable).toBe(true);
      });
    });

    describe('security classification', () => {
      const securityCriteria = [
        'User must be authenticated',
        'Requires authorization token',
        'Permission denied for non-owners',
        'API keys stored securely',
        'OAuth flow authenticates users',
      ];

      it.each(securityCriteria)('should classify "%s" as security', (text) => {
        const parsed = parseAC(text, 0);
        const classified = classifyAC(parsed);

        expect(classified.type).toBe('security');
        expect(classified.testStrategy).toBe('api');
        expect(classified.automatable).toBe(true);
      });
    });

    describe('accuracy classification', () => {
      const accuracyCriteria = [
        'Pre-filled accuracy >80% for common items',
        'Correctly identifies item category',
        'Fuzzy search finds synonyms',
        'Detection rate above 90%',
        'Matching accuracy exceeds threshold',
      ];

      it.each(accuracyCriteria)('should classify "%s" as accuracy', (text) => {
        const parsed = parseAC(text, 0);
        const classified = classifyAC(parsed);

        expect(classified.type).toBe('accuracy');
        expect(classified.testStrategy).toBe('unit');
        expect(classified.automatable).toBe(true);
      });
    });

    describe('error_handling classification', () => {
      const errorCriteria = [
        'Shows error message for invalid input',
        'Validation error displays clearly',
        'Gracefully handles network failures',
        'User-friendly error messages shown',
        'Proper error handling for failed requests',
      ];

      it.each(errorCriteria)('should classify "%s" as error_handling', (text) => {
        const parsed = parseAC(text, 0);
        const classified = classifyAC(parsed);

        expect(classified.type).toBe('error_handling');
        expect(classified.automatable).toBe(true);
      });
    });

    describe('manual classification', () => {
      const manualCriteria = [
        'Feels responsive and smooth',
        'Looks visually appealing',
        'Intuitive user experience',
        'Non-intrusive notifications',
      ];

      it.each(manualCriteria)('should classify "%s" as requiring manual verification', (text) => {
        const parsed = parseAC(text, 0);
        const classified = classifyAC(parsed);

        expect(classified.automatable).toBe(false);
        expect(classified.testStrategy).toBe('manual');
        expect(classified.manualReason).toBeDefined();
      });
    });

    describe('confidence adjustment', () => {
      it('should boost confidence when metrics match type', () => {
        const withMetric = parseAC('Completes in <500ms', 0);
        const withoutMetric = parseAC('Completes quickly', 0);

        const classifiedWith = classifyAC(withMetric);
        const classifiedWithout = classifyAC(withoutMetric);

        // With explicit metric should have higher confidence
        expect(classifiedWith.confidence).toBeGreaterThan(classifiedWithout.confidence);
      });

      it('should reduce confidence for very short AC', () => {
        const short = parseAC('Visible', 0);
        const normal = parseAC('Button is visible on dashboard', 0);

        const classifiedShort = classifyAC(short);
        const classifiedNormal = classifyAC(normal);

        expect(classifiedShort.confidence).toBeLessThan(classifiedNormal.confidence);
      });
    });
  });

  describe('classifyACList', () => {
    it('should classify multiple AC', () => {
      const criteria = [
        'API returns 200',
        'Button visible',
        'Completes in <500ms',
      ];

      const parsed = parseACList(criteria);
      const classified = classifyACList(parsed);

      expect(classified).toHaveLength(3);
      expect(classified[0].type).toBe('api_response');
      expect(classified[1].type).toBe('ui_presence');
      expect(classified[2].type).toBe('performance');
    });
  });

  describe('getClassificationStats', () => {
    it('should calculate statistics correctly', () => {
      const criteria = [
        'API returns 200',
        'Button visible',
        'Completes in <500ms',
        'Feels smooth', // manual
        'Unit test coverage meets minimum 80%', // boilerplate
      ];

      const parsed = parseACList(criteria);
      const classified = classifyACList(parsed);
      const stats = getClassificationStats(classified);

      expect(stats.automatable).toBe(4);
      expect(stats.manual).toBe(1);
      expect(stats.avgConfidence).toBeGreaterThan(0);
      expect(stats.avgConfidence).toBeLessThanOrEqual(1);
    });

    it('should count types correctly', () => {
      const criteria = [
        'API returns 200',
        'API returns 201',
        'Button visible',
      ];

      const parsed = parseACList(criteria);
      const classified = classifyACList(parsed);
      const stats = getClassificationStats(classified);

      expect(stats.byType['api_response']).toBe(2);
      expect(stats.byType['ui_presence']).toBe(1);
    });

    it('should count strategies correctly', () => {
      const criteria = [
        'API returns 200', // api
        'Button visible', // component
        'Completes in <500ms', // benchmark
      ];

      const parsed = parseACList(criteria);
      const classified = classifyACList(parsed);
      const stats = getClassificationStats(classified);

      expect(stats.byStrategy['api']).toBe(1);
      expect(stats.byStrategy['component']).toBe(1);
      expect(stats.byStrategy['benchmark']).toBe(1);
    });
  });

  describe('isBoilerplate', () => {
    it('should return true for boilerplate AC', () => {
      const parsed = parseAC('Unit test coverage meets minimum 80%', 0);
      const classified = classifyAC(parsed);

      expect(isBoilerplate(classified)).toBe(true);
    });

    it('should return false for non-boilerplate AC', () => {
      const parsed = parseAC('Button is visible', 0);
      const classified = classifyAC(parsed);

      expect(isBoilerplate(classified)).toBe(false);
    });
  });

  describe('requiresManual', () => {
    it('should return true for manual AC', () => {
      const parsed = parseAC('Feels responsive and smooth', 0);
      const classified = classifyAC(parsed);

      expect(requiresManual(classified)).toBe(true);
    });

    it('should return false for automatable AC', () => {
      const parsed = parseAC('API returns 200', 0);
      const classified = classifyAC(parsed);

      expect(requiresManual(classified)).toBe(false);
    });
  });

  describe('getSuggestedTestFile', () => {
    it('should suggest API test file for api strategy', () => {
      const parsed = parseAC('API returns 200', 0);
      const classified = classifyAC(parsed);
      const file = getSuggestedTestFile(classified, 'AI-CAP-001');

      expect(file).toContain('api');
      expect(file).toContain('ai_cap_001');
      expect(file).toMatch(/\.test\.ts$/);
    });

    it('should suggest component test file for component strategy', () => {
      const parsed = parseAC('Button visible', 0);
      const classified = classifyAC(parsed);
      const file = getSuggestedTestFile(classified, 'AI-CAP-001');

      expect(file).toContain('components');
      expect(file).toMatch(/\.test\.tsx$/);
    });

    it('should suggest integration test file for integration strategy', () => {
      const parsed = parseAC('State persists across restarts', 0);
      const classified = classifyAC(parsed);
      const file = getSuggestedTestFile(classified, 'AI-CAP-001');

      expect(file).toContain('integration');
      expect(file).toMatch(/\.test\.ts$/);
    });

    it('should return MANUAL for manual strategy', () => {
      const parsed = parseAC('Feels smooth and responsive', 0);
      const classified = classifyAC(parsed);
      const file = getSuggestedTestFile(classified, 'AI-CAP-001');

      expect(file).toBe('MANUAL_VERIFICATION_REQUIRED');
    });
  });

  describe('real-world AC classification', () => {
    it('should classify AI-CAP-001 criteria correctly', () => {
      const criteria = [
        'Camera opens in <500ms from tap',
        'AI analysis completes in <3 seconds',
        'Pre-filled accuracy >80% for common items',
        'Confirm-to-save is single tap',
        'Total flow: photo to saved <10 seconds',
        'Works offline (queues for AI when online)',
        'Batch mode allows 10+ items in 2 minutes',
      ];

      const parsed = parseACList(criteria);
      const classified = classifyACList(parsed);
      const stats = getClassificationStats(classified);

      // Should have high automatable rate
      expect(stats.automatable).toBeGreaterThanOrEqual(5);

      // Check specific classifications
      expect(classified[0].type).toBe('performance'); // <500ms
      expect(classified[1].type).toBe('performance'); // <3 seconds
      expect(classified[2].type).toBe('accuracy'); // >80%
      expect(classified[5].type).toBe('persistence'); // offline
    });

    it('should classify mixed criteria correctly', () => {
      const criteria = [
        // API
        'API returns 200 with data',
        'Invalid input returns 400',
        // UI
        'Button shows loading state',
        'Modal displays confirmation',
        // Performance
        'Loads in under 1 second',
        // Boilerplate
        'Unit test coverage meets minimum 80%',
        'All code passes TypeScript strict mode',
        // Security
        'User must be authenticated',
        // Error handling
        'Shows error for invalid input',
      ];

      const parsed = parseACList(criteria);
      const classified = classifyACList(parsed);
      const stats = getClassificationStats(classified);

      expect(stats.byType['api_response']).toBeGreaterThanOrEqual(1);
      expect(stats.byType['ui_presence']).toBeGreaterThanOrEqual(1);
      expect(stats.byType['performance']).toBeGreaterThanOrEqual(1);
      expect(stats.byType['boilerplate']).toBeGreaterThanOrEqual(2);
      expect(stats.byType['security']).toBeGreaterThanOrEqual(1);
      expect(stats.byType['error_handling']).toBeGreaterThanOrEqual(1);

      // All should be automatable except possibly some edge cases
      expect(stats.automatable).toBeGreaterThanOrEqual(8);
    });
  });
});
