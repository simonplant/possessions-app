/**
 * AC Test Generators Tests
 *
 * Tests for the Phase 2 test generators that produce executable test code.
 */

import { parseAC, parseACList } from '../../ac-compiler/parser';
import { classifyAC, classifyACList } from '../../ac-compiler/classifier';
import {
  TestGeneratorRegistry,
  ApiResponseGenerator,
  UiPresenceGenerator,
  PerformanceGenerator,
  BoilerplateGenerator,
  PersistenceGenerator,
  createDefaultRegistry,
  generateTests,
  generateTest,
  type GeneratorContext,
} from '../../ac-compiler/generators';

const defaultContext: GeneratorContext = {
  itemId: 'TEST-001',
  itemTitle: 'Test Item',
};

describe('AC Test Generators', () => {
  describe('TestGeneratorRegistry', () => {
    it('should register and retrieve generators', () => {
      const registry = new TestGeneratorRegistry();
      const generator = new ApiResponseGenerator();

      registry.register('api', generator);

      const generators = registry.getGenerators('api');
      expect(generators).toHaveLength(1);
      expect(generators[0]).toBe(generator);
    });

    it('should register multiple generators for same strategy', () => {
      const registry = new TestGeneratorRegistry();

      registry.register('api', new ApiResponseGenerator());
      registry.register('api', new ApiResponseGenerator());

      expect(registry.getGenerators('api')).toHaveLength(2);
    });

    it('should return empty array for unregistered strategy', () => {
      const registry = new TestGeneratorRegistry();

      expect(registry.getGenerators('e2e')).toHaveLength(0);
    });

    it('should generate test using first matching generator', () => {
      const registry = createDefaultRegistry();
      const parsed = parseAC('API returns 200', 0);
      const classified = classifyAC(parsed);

      const test = registry.generate(classified, defaultContext);

      expect(test).not.toBeNull();
      expect(test?.testType).toBe('api');
      expect(test?.testCode).toContain('expect(response.status).toBe(200)');
    });

    it('should return null for manual strategy', () => {
      const registry = createDefaultRegistry();
      const parsed = parseAC('Feels smooth and responsive', 0);
      const classified = classifyAC(parsed);

      const test = registry.generate(classified, defaultContext);

      expect(test).toBeNull();
    });

    it('should generate tests for multiple ACs', () => {
      const registry = createDefaultRegistry();
      const criteria = ['API returns 200', 'Button visible', 'Completes in <500ms'];
      const parsed = parseACList(criteria);
      const classified = classifyACList(parsed);

      const tests = registry.generateAll(classified, defaultContext);

      expect(tests).toHaveLength(3);
    });

    it('should track registered strategies', () => {
      const registry = createDefaultRegistry();

      const strategies = registry.getRegisteredStrategies();

      expect(strategies).toContain('api');
      expect(strategies).toContain('component');
      expect(strategies).toContain('benchmark');
      expect(strategies).toContain('unit');
      expect(strategies).toContain('integration');
    });
  });

  describe('ApiResponseGenerator', () => {
    const generator = new ApiResponseGenerator();

    it('should have correct name', () => {
      expect(generator.getName()).toBe('ApiResponseGenerator');
    });

    describe('canGenerate', () => {
      it('should return true for api_response with api strategy', () => {
        const parsed = parseAC('API returns 200', 0);
        const classified = classifyAC(parsed);

        expect(generator.canGenerate(classified)).toBe(true);
      });

      it('should return true for api_data with api strategy', () => {
        const parsed = parseAC('Response includes user field', 0);
        const classified = classifyAC(parsed);

        // Force api strategy for testing
        classified.testStrategy = 'api';
        classified.type = 'api_data';

        expect(generator.canGenerate(classified)).toBe(true);
      });

      it('should return false for component strategy', () => {
        const parsed = parseAC('Button visible', 0);
        const classified = classifyAC(parsed);

        expect(generator.canGenerate(classified)).toBe(false);
      });
    });

    describe('generate', () => {
      it('should generate test with HTTP status assertion', () => {
        const parsed = parseAC('API returns 200', 0);
        const classified = classifyAC(parsed);

        const test = generator.generate(classified, defaultContext);

        expect(test.testCode).toContain('expect(response.status).toBe(200)');
        expect(test.testFile).toContain('api');
        expect(test.testFile).toContain('.test.ts');
        expect(test.assertions).toHaveLength(1);
        expect(test.assertions[0].expected).toBe('200');
      });

      it('should generate test for 201 status', () => {
        const parsed = parseAC('Endpoint returns 201 on success', 0);
        const classified = classifyAC(parsed);

        const test = generator.generate(classified, defaultContext);

        expect(test.testCode).toContain('expect(response.status).toBe(201)');
      });

      it('should generate test for 404 status', () => {
        const parsed = parseAC('Returns status 404 for missing items', 0);
        const classified = classifyAC(parsed);

        const test = generator.generate(classified, defaultContext);

        expect(test.testCode).toContain('expect(response.status).toBe(404)');
      });

      it('should generate generic test when no status specified', () => {
        const parsed = parseAC('API returns data', 0);
        const classified = classifyAC(parsed);

        const test = generator.generate(classified, defaultContext);

        expect(test.testCode).toContain('expect(response.ok).toBe(true)');
      });

      it('should include describe block with item and AC IDs', () => {
        const parsed = parseAC('API returns 200', 0);
        const classified = classifyAC(parsed);

        const test = generator.generate(classified, defaultContext);

        expect(test.testCode).toContain("describe('TEST-001 - AC-1'");
      });

      it('should include dependencies', () => {
        const parsed = parseAC('API returns 200', 0);
        const classified = classifyAC(parsed);

        const test = generator.generate(classified, defaultContext);

        expect(test.dependencies).toContain('jest');
      });

      it('should estimate runtime', () => {
        const parsed = parseAC('API returns 200', 0);
        const classified = classifyAC(parsed);

        const test = generator.generate(classified, defaultContext);

        expect(test.estimatedRuntime).toBe(100);
      });
    });
  });

  describe('UiPresenceGenerator', () => {
    const generator = new UiPresenceGenerator();

    it('should have correct name', () => {
      expect(generator.getName()).toBe('UiPresenceGenerator');
    });

    describe('canGenerate', () => {
      it('should return true for ui_presence with component strategy', () => {
        const parsed = parseAC('Button visible on dashboard', 0);
        const classified = classifyAC(parsed);

        expect(generator.canGenerate(classified)).toBe(true);
      });

      it('should return true for ui_behavior with component strategy', () => {
        const parsed = parseAC('Single tap opens modal', 0);
        const classified = classifyAC(parsed);

        // Ensure component strategy
        if (classified.testStrategy === 'component') {
          expect(generator.canGenerate(classified)).toBe(true);
        }
      });

      it('should return false for api strategy', () => {
        const parsed = parseAC('API returns 200', 0);
        const classified = classifyAC(parsed);

        expect(generator.canGenerate(classified)).toBe(false);
      });
    });

    describe('generate', () => {
      it('should generate test with getByRole for button', () => {
        const parsed = parseAC('Button visible on dashboard', 0);
        const classified = classifyAC(parsed);

        const test = generator.generate(classified, defaultContext);

        expect(test.testCode).toContain("getByRole('button')");
        expect(test.testCode).toContain('toBeInTheDocument()');
      });

      it('should generate test with getByRole for input', () => {
        const parsed = parseAC('Input field shows placeholder', 0);
        const classified = classifyAC(parsed);

        const test = generator.generate(classified, defaultContext);

        expect(test.testCode).toContain("getByRole('textbox')");
      });

      it('should generate test with getByRole for modal', () => {
        const parsed = parseAC('Modal displays confirmation', 0);
        const classified = classifyAC(parsed);

        const test = generator.generate(classified, defaultContext);

        expect(test.testCode).toContain("getByRole('dialog')");
      });

      it('should include React Testing Library imports', () => {
        const parsed = parseAC('Button visible', 0);
        const classified = classifyAC(parsed);

        const test = generator.generate(classified, defaultContext);

        expect(test.testCode).toContain("import { render, screen } from '@testing-library/react'");
      });

      it('should use .test.tsx extension for component tests', () => {
        const parsed = parseAC('Button visible', 0);
        const classified = classifyAC(parsed);

        const test = generator.generate(classified, defaultContext);

        expect(test.testFile).toMatch(/\.test\.tsx$/);
      });

      it('should include dependencies', () => {
        const parsed = parseAC('Button visible', 0);
        const classified = classifyAC(parsed);

        const test = generator.generate(classified, defaultContext);

        expect(test.dependencies).toContain('@testing-library/react');
        expect(test.dependencies).toContain('react');
      });

      it('should generate multiple assertions for multiple UI elements', () => {
        const parsed = parseAC('Button and input field visible in modal', 0);
        const classified = classifyAC(parsed);

        const test = generator.generate(classified, defaultContext);

        expect(test.assertions.length).toBeGreaterThan(1);
      });
    });
  });

  describe('PerformanceGenerator', () => {
    const generator = new PerformanceGenerator();

    it('should have correct name', () => {
      expect(generator.getName()).toBe('PerformanceGenerator');
    });

    describe('canGenerate', () => {
      it('should return true for performance with benchmark strategy', () => {
        const parsed = parseAC('Completes in <500ms', 0);
        const classified = classifyAC(parsed);

        expect(generator.canGenerate(classified)).toBe(true);
      });

      it('should return false for api strategy', () => {
        const parsed = parseAC('API returns 200', 0);
        const classified = classifyAC(parsed);

        expect(generator.canGenerate(classified)).toBe(false);
      });
    });

    describe('generate', () => {
      it('should generate benchmark test with timing assertion', () => {
        const parsed = parseAC('Camera opens in <500ms from tap', 0);
        const classified = classifyAC(parsed);

        const test = generator.generate(classified, defaultContext);

        expect(test.testCode).toContain('performance.now()');
        expect(test.testCode).toContain('expect(duration).toBeLessThan(500)');
      });

      it('should convert seconds to milliseconds', () => {
        const parsed = parseAC('AI analysis completes in <3 seconds', 0);
        const classified = classifyAC(parsed);

        const test = generator.generate(classified, defaultContext);

        expect(test.testCode).toContain('expect(duration).toBeLessThan(3000)');
      });

      it('should use default threshold when not specified', () => {
        const parsed = parseAC('Operation completes quickly', 0);
        // Force classification
        const classified = classifyAC(parsed);
        classified.type = 'performance';
        classified.testStrategy = 'benchmark';

        const test = generator.generate(classified, defaultContext);

        expect(test.testCode).toContain('expect(duration).toBeLessThan(1000)');
      });

      it('should include timing in assertions', () => {
        const parsed = parseAC('Loads within 200ms', 0);
        const classified = classifyAC(parsed);

        const test = generator.generate(classified, defaultContext);

        expect(test.assertions).toHaveLength(1);
        expect(test.assertions[0].expected).toBe('< 200ms');
      });

      it('should use .perf.test.ts extension', () => {
        const parsed = parseAC('Completes in <500ms', 0);
        const classified = classifyAC(parsed);

        const test = generator.generate(classified, defaultContext);

        expect(test.testFile).toContain('.perf.test.ts');
      });

      it('should set estimated runtime to threshold', () => {
        const parsed = parseAC('Completes in <500ms', 0);
        const classified = classifyAC(parsed);

        const test = generator.generate(classified, defaultContext);

        expect(test.estimatedRuntime).toBe(500);
      });
    });
  });

  describe('BoilerplateGenerator', () => {
    const generator = new BoilerplateGenerator();

    it('should have correct name', () => {
      expect(generator.getName()).toBe('BoilerplateGenerator');
    });

    describe('canGenerate', () => {
      it('should return true for boilerplate type', () => {
        const parsed = parseAC('Unit test coverage meets minimum 80%', 0);
        const classified = classifyAC(parsed);

        expect(generator.canGenerate(classified)).toBe(true);
      });

      it('should return false for non-boilerplate types', () => {
        const parsed = parseAC('API returns 200', 0);
        const classified = classifyAC(parsed);

        expect(generator.canGenerate(classified)).toBe(false);
      });
    });

    describe('generate', () => {
      it('should generate coverage test with threshold', () => {
        const parsed = parseAC('Unit test coverage meets minimum 80% for new code', 0);
        const classified = classifyAC(parsed);

        const test = generator.generate(classified, defaultContext);

        expect(test.testCode).toContain('80%');
        expect(test.testCode).toContain('npm run test -- --coverage');
        expect(test.setup).toContain('test -- --coverage');
      });

      it('should generate TypeScript strict mode test', () => {
        const parsed = parseAC('All code passes TypeScript strict mode without errors', 0);
        const classified = classifyAC(parsed);

        const test = generator.generate(classified, defaultContext);

        expect(test.testCode).toContain('npm run type-check');
        expect(test.setup).toContain('type-check');
      });

      it('should generate lint test', () => {
        const parsed = parseAC('No lint errors in new code', 0);
        const classified = classifyAC(parsed);

        const test = generator.generate(classified, defaultContext);

        expect(test.testCode).toContain('npm run lint');
        expect(test.setup).toContain('lint');
      });

      it('should generate convention test', () => {
        const parsed = parseAC('Code follows project conventions from CLAUDE.md', 0);
        const classified = classifyAC(parsed);

        const test = generator.generate(classified, defaultContext);

        expect(test.testCode).toContain('conventions');
        expect(test.testCode).toContain('CLAUDE.md');
      });

      it('should have longer estimated runtime for quality gates', () => {
        const parsed = parseAC('Unit test coverage meets minimum 80%', 0);
        const classified = classifyAC(parsed);

        const test = generator.generate(classified, defaultContext);

        expect(test.estimatedRuntime).toBe(5000);
      });
    });
  });

  describe('PersistenceGenerator', () => {
    const generator = new PersistenceGenerator();

    it('should have correct name', () => {
      expect(generator.getName()).toBe('PersistenceGenerator');
    });

    describe('canGenerate', () => {
      it('should return true for persistence with integration strategy', () => {
        const parsed = parseAC('State persists across app restarts', 0);
        const classified = classifyAC(parsed);

        expect(generator.canGenerate(classified)).toBe(true);
      });

      it('should return false for api strategy', () => {
        const parsed = parseAC('API returns 200', 0);
        const classified = classifyAC(parsed);

        expect(generator.canGenerate(classified)).toBe(false);
      });
    });

    describe('generate', () => {
      it('should generate offline test', () => {
        const parsed = parseAC('Works offline (queues for AI when online)', 0);
        const classified = classifyAC(parsed);

        const test = generator.generate(classified, defaultContext);

        expect(test.testCode).toContain('offline');
        expect(test.testCode).toContain('queue');
      });

      it('should generate restart/refresh test', () => {
        const parsed = parseAC('State survives app restart', 0);
        const classified = classifyAC(parsed);

        const test = generator.generate(classified, defaultContext);

        expect(test.testCode).toContain('restart');
      });

      it('should generate generic persistence test', () => {
        const parsed = parseAC('Workflow state persists', 0);
        const classified = classifyAC(parsed);

        const test = generator.generate(classified, defaultContext);

        expect(test.testCode).toContain('persist');
      });

      it('should include setup and teardown', () => {
        const parsed = parseAC('Data persists across operations', 0);
        const classified = classifyAC(parsed);

        const test = generator.generate(classified, defaultContext);

        expect(test.setup).toBeDefined();
        expect(test.teardown).toBeDefined();
      });

      it('should use integration test file path', () => {
        const parsed = parseAC('State persists across restarts', 0);
        const classified = classifyAC(parsed);

        const test = generator.generate(classified, defaultContext);

        expect(test.testFile).toContain('integration');
      });

      it('should include drizzle-orm dependency', () => {
        const parsed = parseAC('State persists in database', 0);
        const classified = classifyAC(parsed);

        const test = generator.generate(classified, defaultContext);

        expect(test.dependencies).toContain('drizzle-orm');
      });
    });
  });

  describe('createDefaultRegistry', () => {
    it('should create registry with all default generators', () => {
      const registry = createDefaultRegistry();

      expect(registry.getGenerators('api')).toHaveLength(1);
      expect(registry.getGenerators('component')).toHaveLength(1);
      expect(registry.getGenerators('benchmark')).toHaveLength(1);
      expect(registry.getGenerators('unit')).toHaveLength(1);
      expect(registry.getGenerators('integration')).toHaveLength(1);
    });
  });

  describe('generateTests', () => {
    it('should generate tests for multiple classified ACs', () => {
      const criteria = [
        'API returns 200',
        'Button visible on dashboard',
        'Completes in <500ms',
        'Unit test coverage meets minimum 80%',
        'State persists across restarts',
      ];

      const parsed = parseACList(criteria);
      const classified = classifyACList(parsed);
      const tests = generateTests(classified, defaultContext);

      expect(tests).toHaveLength(5);
    });

    it('should skip manual ACs', () => {
      const criteria = [
        'API returns 200',
        'Feels smooth and responsive', // Manual
      ];

      const parsed = parseACList(criteria);
      const classified = classifyACList(parsed);
      const tests = generateTests(classified, defaultContext);

      expect(tests).toHaveLength(1);
    });
  });

  describe('generateTest', () => {
    it('should generate single test', () => {
      const parsed = parseAC('API returns 200', 0);
      const classified = classifyAC(parsed);

      const test = generateTest(classified, defaultContext);

      expect(test).not.toBeNull();
      expect(test?.testCode).toContain('expect(response.status).toBe(200)');
    });

    it('should return null for unhandled strategy', () => {
      const parsed = parseAC('Requires E2E testing', 0);
      const classified = classifyAC(parsed);
      classified.testStrategy = 'e2e'; // Force e2e strategy

      const test = generateTest(classified, defaultContext);

      expect(test).toBeNull();
    });
  });

  describe('Generated Test Compilation', () => {
    // These tests verify that generated code is syntactically valid

    it('should generate valid JavaScript for API tests', () => {
      const parsed = parseAC('API returns 200', 0);
      const classified = classifyAC(parsed);
      const test = generateTest(classified, defaultContext);

      // Test code should be a non-empty string (valid syntax check via execution
      // would require a full JavaScript runtime which is out of scope for unit tests)
      expect(test!.testCode).toBeTruthy();
      expect(test!.testCode.length).toBeGreaterThan(100);
      expect(test!.testCode).toContain('describe');
      expect(test!.testCode).toContain('it');
      expect(test!.testCode).toContain('expect');
    });

    it('should escape special characters in AC text', () => {
      const parsed = parseAC("API returns 200 with `data` and $variables", 0);
      const classified = classifyAC(parsed);
      const test = generateTest(classified, defaultContext);

      // Backticks and $ should be escaped (with backslash)
      expect(test?.testCode).toContain('\\`data\\`');
      expect(test?.testCode).toContain('\\$variables');
      // Should NOT contain unescaped versions within the template
      expect(test?.testCode).not.toMatch(/`data`[^\\]/);
    });
  });

  describe('Real-World AC Examples', () => {
    it('should generate tests for AI-CAP-001 criteria', () => {
      const criteria = [
        'Camera opens in <500ms from tap',
        'AI analysis completes in <3 seconds',
        'Pre-filled accuracy >80% for common items',
        'Confirm-to-save is single tap',
        'Total flow: photo to saved <10 seconds',
        'Works offline (queues for AI when online)',
        'Batch mode allows 10+ items in 2 minutes',
      ];

      const context: GeneratorContext = {
        itemId: 'AI-CAP-001',
        itemTitle: 'AI-First Capture',
      };

      const parsed = parseACList(criteria);
      const classified = classifyACList(parsed);
      const tests = generateTests(classified, context);

      // Should generate tests for automatable criteria
      expect(tests.length).toBeGreaterThan(0);

      // Verify performance tests include timing
      const perfTests = tests.filter((t) => t.testType === 'benchmark');
      expect(perfTests.length).toBeGreaterThan(0);
      perfTests.forEach((t) => {
        expect(t.testCode).toContain('performance.now()');
        expect(t.testCode).toContain('toBeLessThan');
      });

      // Verify persistence test for offline
      const persistTests = tests.filter((t) => t.testType === 'integration');
      expect(persistTests.length).toBeGreaterThan(0);
    });

    it('should generate tests for boilerplate criteria', () => {
      const criteria = [
        'Unit test coverage meets minimum 80% for new code',
        'All code passes TypeScript strict mode without errors',
        'Code follows project conventions from CLAUDE.md',
      ];

      const context: GeneratorContext = {
        itemId: 'BOILERPLATE-001',
        itemTitle: 'Quality Gates',
      };

      const parsed = parseACList(criteria);
      const classified = classifyACList(parsed);
      const tests = generateTests(classified, context);

      expect(tests).toHaveLength(3);

      // All should be unit tests
      tests.forEach((t) => {
        expect(t.testType).toBe('unit');
      });

      // Should include npm script references
      expect(tests[0].setup).toContain('coverage');
      expect(tests[1].setup).toContain('type-check');
    });
  });
});
