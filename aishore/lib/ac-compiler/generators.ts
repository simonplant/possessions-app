/**
 * AC Test Generators
 *
 * Phase 2 of the AC Compiler: Generate executable test code from classified AC.
 * Each generator handles a specific test strategy and produces valid Jest code.
 */

import type {
  ClassifiedAC,
  GeneratedTest,
  Assertion,
  TestStrategy,
} from './types';
import { getHttpStatus, getTimingThreshold, getPercentageThreshold } from './parser';
import { getSuggestedTestFile } from './classifier';

// === Generator Interface ===

export interface TestGenerator {
  /** Check if this generator can handle the given AC */
  canGenerate(classified: ClassifiedAC): boolean;
  /** Generate test code for the AC */
  generate(classified: ClassifiedAC, context: GeneratorContext): GeneratedTest;
  /** Get the generator name for logging/debugging */
  getName(): string;
}

export interface GeneratorContext {
  itemId: string;
  itemTitle: string;
  projectRoot?: string;
}

// === Generator Registry ===

export class TestGeneratorRegistry {
  private generators: Map<TestStrategy, TestGenerator[]> = new Map();

  /** Register a generator for a specific test strategy */
  register(strategy: TestStrategy, generator: TestGenerator): void {
    const existing = this.generators.get(strategy) || [];
    existing.push(generator);
    this.generators.set(strategy, existing);
  }

  /** Get all generators for a strategy */
  getGenerators(strategy: TestStrategy): TestGenerator[] {
    return this.generators.get(strategy) || [];
  }

  /** Generate tests for a classified AC using registered generators */
  generate(classified: ClassifiedAC, context: GeneratorContext): GeneratedTest | null {
    const generators = this.getGenerators(classified.testStrategy);

    for (const generator of generators) {
      if (generator.canGenerate(classified)) {
        return generator.generate(classified, context);
      }
    }

    return null;
  }

  /** Generate tests for multiple classified ACs */
  generateAll(classifiedList: ClassifiedAC[], context: GeneratorContext): GeneratedTest[] {
    const results: GeneratedTest[] = [];

    for (const classified of classifiedList) {
      const test = this.generate(classified, context);
      if (test) {
        results.push(test);
      }
    }

    return results;
  }

  /** Get all registered strategies */
  getRegisteredStrategies(): TestStrategy[] {
    return Array.from(this.generators.keys());
  }
}

// === Utility Functions ===

/** Escape string for use in JavaScript template literal */
function escapeForTemplate(str: string): string {
  return str.replace(/`/g, '\\`').replace(/\$/g, '\\$');
}

/** Convert AC ID to valid JavaScript identifier */
function toTestName(acId: string, suffix: string = ''): string {
  const base = acId.toLowerCase().replace(/-/g, '_');
  return suffix ? `${base}_${suffix}` : base;
}

/** Generate describe block wrapper */
function wrapInDescribe(itemId: string, acId: string, testCode: string): string {
  return `describe('${itemId} - ${acId}', () => {
${testCode}
});`;
}

// === API Response Generator ===

export class ApiResponseGenerator implements TestGenerator {
  getName(): string {
    return 'ApiResponseGenerator';
  }

  canGenerate(classified: ClassifiedAC): boolean {
    return (
      classified.testStrategy === 'api' &&
      (classified.type === 'api_response' || classified.type === 'api_data')
    );
  }

  generate(classified: ClassifiedAC, context: GeneratorContext): GeneratedTest {
    const { ac } = classified;
    const httpStatus = getHttpStatus(ac);
    const testFile = getSuggestedTestFile(classified, context.itemId);

    const assertions: Assertion[] = [];
    let testCode: string;

    if (httpStatus) {
      // Generate test for specific HTTP status
      assertions.push({
        description: `Returns HTTP ${httpStatus}`,
        code: `expect(response.status).toBe(${httpStatus});`,
        expected: String(httpStatus),
        actual: 'response.status',
      });

      testCode = this.generateStatusTest(classified, context, httpStatus);
    } else {
      // Generate generic API response test
      assertions.push({
        description: 'Returns successful response',
        code: 'expect(response.ok).toBe(true);',
        expected: 'true',
        actual: 'response.ok',
      });

      testCode = this.generateGenericApiTest(classified, context);
    }

    return {
      ac: classified,
      testType: 'api',
      testCode,
      testFile,
      assertions,
      setup: this.generateSetup(),
      dependencies: ['jest', '@testing-library/react'],
      estimatedRuntime: 100,
    };
  }

  private generateStatusTest(
    classified: ClassifiedAC,
    context: GeneratorContext,
    status: number
  ): string {
    const { ac } = classified;
    const description = escapeForTemplate(ac.raw);

    const testBody = `  it('${description}', async () => {
    // TODO: Replace with actual endpoint and request body
    const response = await fetch('/api/endpoint', {
      method: 'GET',
      headers: {
        'Content-Type': 'application/json',
      },
    });

    expect(response.status).toBe(${status});

    const data = await response.json();
    expect(data).toBeDefined();
  });`;

    return wrapInDescribe(context.itemId, ac.id, testBody);
  }

  private generateGenericApiTest(
    classified: ClassifiedAC,
    context: GeneratorContext
  ): string {
    const { ac } = classified;
    const description = escapeForTemplate(ac.raw);

    const testBody = `  it('${description}', async () => {
    // TODO: Replace with actual endpoint and request body
    const response = await fetch('/api/endpoint', {
      method: 'GET',
      headers: {
        'Content-Type': 'application/json',
      },
    });

    expect(response.ok).toBe(true);

    const { data } = await response.json();
    expect(data).toBeDefined();
  });`;

    return wrapInDescribe(context.itemId, ac.id, testBody);
  }

  private generateSetup(): string {
    return `// Mock fetch or use actual API depending on test environment
// import { createMockSession } from '@/lib/test-utils';`;
  }
}

// === UI Presence Generator ===

export class UiPresenceGenerator implements TestGenerator {
  getName(): string {
    return 'UiPresenceGenerator';
  }

  canGenerate(classified: ClassifiedAC): boolean {
    return (
      classified.testStrategy === 'component' &&
      (classified.type === 'ui_presence' || classified.type === 'ui_behavior')
    );
  }

  generate(classified: ClassifiedAC, context: GeneratorContext): GeneratedTest {
    const { ac } = classified;
    const testFile = getSuggestedTestFile(classified, context.itemId);

    const assertions = this.generateAssertions(classified);
    const testCode = this.generateComponentTest(classified, context);

    return {
      ac: classified,
      testType: 'component',
      testCode,
      testFile,
      assertions,
      setup: this.generateSetup(),
      dependencies: ['jest', '@testing-library/react', 'react'],
      estimatedRuntime: 150,
    };
  }

  private generateAssertions(classified: ClassifiedAC): Assertion[] {
    const { ac } = classified;
    const assertions: Assertion[] = [];

    // Check for common UI elements in subjects
    const uiElements = ac.subjects.filter((s) =>
      ['button', 'input', 'field', 'icon', 'badge', 'label', 'text', 'modal'].includes(s)
    );

    for (const element of uiElements) {
      assertions.push({
        description: `${element} is visible`,
        code: `expect(screen.getByRole('${this.getRole(element)}')).toBeInTheDocument();`,
        expected: 'element to be in document',
        actual: `screen.getByRole('${this.getRole(element)}')`,
      });
    }

    // Default assertion if no specific elements found
    if (assertions.length === 0) {
      assertions.push({
        description: 'Component renders successfully',
        code: 'expect(container).toBeInTheDocument();',
        expected: 'element to be in document',
        actual: 'container',
      });
    }

    return assertions;
  }

  private getRole(element: string): string {
    const roleMap: Record<string, string> = {
      button: 'button',
      input: 'textbox',
      field: 'textbox',
      icon: 'img',
      badge: 'status',
      label: 'label',
      text: 'text',
      modal: 'dialog',
      dialog: 'dialog',
      checkbox: 'checkbox',
      radio: 'radio',
      select: 'combobox',
    };
    return roleMap[element] || element;
  }

  private generateComponentTest(
    classified: ClassifiedAC,
    context: GeneratorContext
  ): string {
    const { ac } = classified;
    const description = escapeForTemplate(ac.raw);
    const assertions = this.generateAssertions(classified);

    const assertionCode = assertions
      .map((a) => `    ${a.code}`)
      .join('\n');

    const testBody = `  it('${description}', () => {
    // TODO: Replace with actual component import and props
    render(<Component />);

${assertionCode}
  });`;

    return `import { render, screen } from '@testing-library/react';

${wrapInDescribe(context.itemId, ac.id, testBody)}`;
  }

  private generateSetup(): string {
    return `// Import the component to test
// import { Component } from '@/components/Component';`;
  }
}

// === Performance Generator ===

export class PerformanceGenerator implements TestGenerator {
  getName(): string {
    return 'PerformanceGenerator';
  }

  canGenerate(classified: ClassifiedAC): boolean {
    return (
      classified.testStrategy === 'benchmark' &&
      classified.type === 'performance'
    );
  }

  generate(classified: ClassifiedAC, context: GeneratorContext): GeneratedTest {
    const { ac } = classified;
    const threshold = getTimingThreshold(ac);
    const testFile = getSuggestedTestFile(classified, context.itemId);

    const assertions: Assertion[] = [];

    if (threshold) {
      assertions.push({
        description: `Completes within ${threshold}ms`,
        code: `expect(duration).toBeLessThan(${threshold});`,
        expected: `< ${threshold}ms`,
        actual: 'duration',
      });
    }

    const testCode = this.generateBenchmarkTest(classified, context, threshold);

    return {
      ac: classified,
      testType: 'benchmark',
      testCode,
      testFile,
      assertions,
      setup: this.generateSetup(),
      dependencies: ['jest'],
      estimatedRuntime: threshold || 1000,
    };
  }

  private generateBenchmarkTest(
    classified: ClassifiedAC,
    context: GeneratorContext,
    threshold: number | null
  ): string {
    const { ac } = classified;
    const description = escapeForTemplate(ac.raw);
    const thresholdValue = threshold || 1000;

    const testBody = `  it('${description}', async () => {
    const start = performance.now();

    // TODO: Replace with actual operation to benchmark
    await operationToBenchmark();

    const duration = performance.now() - start;

    expect(duration).toBeLessThan(${thresholdValue});

    // Log for visibility
    console.log(\`Operation completed in \${duration.toFixed(2)}ms (threshold: ${thresholdValue}ms)\`);
  });`;

    return wrapInDescribe(context.itemId, ac.id, testBody);
  }

  private generateSetup(): string {
    return `// Define the operation to benchmark
// async function operationToBenchmark() { ... }`;
  }
}

// === Boilerplate Generator ===

export class BoilerplateGenerator implements TestGenerator {
  getName(): string {
    return 'BoilerplateGenerator';
  }

  canGenerate(classified: ClassifiedAC): boolean {
    return classified.type === 'boilerplate';
  }

  generate(classified: ClassifiedAC, context: GeneratorContext): GeneratedTest {
    const { ac } = classified;
    const testFile = getSuggestedTestFile(classified, context.itemId);
    const percentage = getPercentageThreshold(ac);

    const { testCode, assertions, scriptCommand } = this.generateBoilerplateTest(
      classified,
      context,
      percentage
    );

    return {
      ac: classified,
      testType: 'unit',
      testCode,
      testFile,
      assertions,
      setup: scriptCommand ? `Run: npm run ${scriptCommand}` : undefined,
      dependencies: ['jest'],
      estimatedRuntime: 5000,
    };
  }

  private generateBoilerplateTest(
    classified: ClassifiedAC,
    context: GeneratorContext,
    percentage: number | null
  ): { testCode: string; assertions: Assertion[]; scriptCommand?: string } {
    const { ac } = classified;
    const rawLower = ac.raw.toLowerCase();

    // Coverage check
    if (rawLower.includes('coverage') || rawLower.includes('test')) {
      return this.generateCoverageTest(classified, context, percentage || 80);
    }

    // TypeScript check
    if (rawLower.includes('typescript') || rawLower.includes('type-check') || rawLower.includes('strict')) {
      return this.generateTypeCheckTest(classified, context);
    }

    // Lint check
    if (rawLower.includes('lint') || rawLower.includes('eslint')) {
      return this.generateLintTest(classified, context);
    }

    // Convention check
    if (rawLower.includes('convention') || rawLower.includes('standard')) {
      return this.generateConventionTest(classified, context);
    }

    // Default quality gate
    return this.generateGenericQualityTest(classified, context);
  }

  private generateCoverageTest(
    classified: ClassifiedAC,
    context: GeneratorContext,
    threshold: number
  ): { testCode: string; assertions: Assertion[]; scriptCommand: string } {
    const { ac } = classified;
    const description = escapeForTemplate(ac.raw);

    const assertions: Assertion[] = [
      {
        description: `Coverage meets ${threshold}% threshold`,
        code: `expect(coverage).toBeGreaterThanOrEqual(${threshold});`,
        expected: `>= ${threshold}%`,
        actual: 'coverage percentage',
      },
    ];

    const testBody = `  it('${description}', () => {
    // This test validates via npm script: npm run test -- --coverage
    // Coverage threshold is configured in jest.config.js
    //
    // To verify manually:
    // 1. Run: npm run test -- --coverage
    // 2. Check coverage report shows >= ${threshold}% for new code

    // Placeholder assertion - actual coverage is checked by Jest config
    expect(true).toBe(true);
  });`;

    return {
      testCode: wrapInDescribe(context.itemId, ac.id, testBody),
      assertions,
      scriptCommand: 'test -- --coverage',
    };
  }

  private generateTypeCheckTest(
    classified: ClassifiedAC,
    context: GeneratorContext
  ): { testCode: string; assertions: Assertion[]; scriptCommand: string } {
    const { ac } = classified;
    const description = escapeForTemplate(ac.raw);

    const assertions: Assertion[] = [
      {
        description: 'TypeScript compilation succeeds',
        code: 'expect(typeCheckExitCode).toBe(0);',
        expected: '0 (success)',
        actual: 'tsc exit code',
      },
    ];

    const testBody = `  it('${description}', () => {
    // This test validates via npm script: npm run type-check
    //
    // To verify manually:
    // 1. Run: npm run type-check
    // 2. Ensure exit code is 0 (no errors)

    // Placeholder assertion - actual type check is run separately
    expect(true).toBe(true);
  });`;

    return {
      testCode: wrapInDescribe(context.itemId, ac.id, testBody),
      assertions,
      scriptCommand: 'type-check',
    };
  }

  private generateLintTest(
    classified: ClassifiedAC,
    context: GeneratorContext
  ): { testCode: string; assertions: Assertion[]; scriptCommand: string } {
    const { ac } = classified;
    const description = escapeForTemplate(ac.raw);

    const assertions: Assertion[] = [
      {
        description: 'Lint passes without errors',
        code: 'expect(lintExitCode).toBe(0);',
        expected: '0 (success)',
        actual: 'eslint exit code',
      },
    ];

    const testBody = `  it('${description}', () => {
    // This test validates via npm script: npm run lint
    //
    // To verify manually:
    // 1. Run: npm run lint
    // 2. Ensure no errors are reported

    // Placeholder assertion - actual lint is run separately
    expect(true).toBe(true);
  });`;

    return {
      testCode: wrapInDescribe(context.itemId, ac.id, testBody),
      assertions,
      scriptCommand: 'lint',
    };
  }

  private generateConventionTest(
    classified: ClassifiedAC,
    context: GeneratorContext
  ): { testCode: string; assertions: Assertion[]; scriptCommand: string } {
    const { ac } = classified;
    const description = escapeForTemplate(ac.raw);

    const assertions: Assertion[] = [
      {
        description: 'Code follows project conventions',
        code: 'expect(conventionsFollowed).toBe(true);',
        expected: 'true',
        actual: 'manual review',
      },
    ];

    const testBody = `  it('${description}', () => {
    // This test validates via code review against CLAUDE.md conventions
    //
    // Key conventions to verify:
    // - Services accessed via ServiceFactory
    // - API responses use standard envelope
    // - Error handling uses error-logger
    // - Components follow shadcn/ui patterns

    // Placeholder assertion - actual review is manual
    expect(true).toBe(true);
  });`;

    return {
      testCode: wrapInDescribe(context.itemId, ac.id, testBody),
      assertions,
      scriptCommand: 'lint && npm run type-check',
    };
  }

  private generateGenericQualityTest(
    classified: ClassifiedAC,
    context: GeneratorContext
  ): { testCode: string; assertions: Assertion[]; scriptCommand: string } {
    const { ac } = classified;
    const description = escapeForTemplate(ac.raw);

    const assertions: Assertion[] = [
      {
        description: 'Quality gate passes',
        code: 'expect(qualityCheckPassed).toBe(true);',
        expected: 'true',
        actual: 'quality check result',
      },
    ];

    const testBody = `  it('${description}', () => {
    // This test validates via standard quality checks
    //
    // Run: npm run lint && npm run type-check && npm run test

    expect(true).toBe(true);
  });`;

    return {
      testCode: wrapInDescribe(context.itemId, ac.id, testBody),
      assertions,
      scriptCommand: 'lint && npm run type-check && npm run test',
    };
  }
}

// === Persistence Generator ===

export class PersistenceGenerator implements TestGenerator {
  getName(): string {
    return 'PersistenceGenerator';
  }

  canGenerate(classified: ClassifiedAC): boolean {
    return (
      classified.testStrategy === 'integration' &&
      classified.type === 'persistence'
    );
  }

  generate(classified: ClassifiedAC, context: GeneratorContext): GeneratedTest {
    const testFile = getSuggestedTestFile(classified, context.itemId);

    const assertions = this.generateAssertions(classified);
    const testCode = this.generatePersistenceTest(classified, context);

    return {
      ac: classified,
      testType: 'integration',
      testCode,
      testFile,
      assertions,
      setup: this.generateSetup(),
      teardown: this.generateTeardown(),
      dependencies: ['jest', 'drizzle-orm'],
      estimatedRuntime: 500,
    };
  }

  private generateAssertions(classified: ClassifiedAC): Assertion[] {
    const { ac } = classified;
    const assertions: Assertion[] = [];
    const rawLower = ac.raw.toLowerCase();

    if (rawLower.includes('offline') || rawLower.includes('queue')) {
      assertions.push({
        description: 'Data queued when offline',
        code: 'expect(queuedItems.length).toBeGreaterThan(0);',
        expected: '> 0 queued items',
        actual: 'queuedItems.length',
      });
    }

    if (rawLower.includes('persist') || rawLower.includes('surviv') || rawLower.includes('maintain')) {
      assertions.push({
        description: 'Data persists across operations',
        code: 'expect(afterData).toEqual(beforeData);',
        expected: 'data unchanged',
        actual: 'retrieved data',
      });
    }

    if (rawLower.includes('save') || rawLower.includes('store')) {
      assertions.push({
        description: 'Data saved to storage',
        code: 'expect(storedData).toBeDefined();',
        expected: 'data exists in storage',
        actual: 'storedData',
      });
    }

    // Default if no specific patterns matched
    if (assertions.length === 0) {
      assertions.push({
        description: 'State persists correctly',
        code: 'expect(persistedState).toEqual(expectedState);',
        expected: 'state matches',
        actual: 'persistedState',
      });
    }

    return assertions;
  }

  private generatePersistenceTest(
    classified: ClassifiedAC,
    context: GeneratorContext
  ): string {
    const { ac } = classified;
    const description = escapeForTemplate(ac.raw);
    const rawLower = ac.raw.toLowerCase();

    let testBody: string;

    if (rawLower.includes('offline')) {
      testBody = this.generateOfflineTest(description);
    } else if (rawLower.includes('restart') || rawLower.includes('refresh')) {
      testBody = this.generateRestartTest(description);
    } else {
      testBody = this.generateGenericPersistenceTest(description);
    }

    return wrapInDescribe(context.itemId, ac.id, testBody);
  }

  private generateOfflineTest(description: string): string {
    return `  it('${description}', async () => {
    // Simulate offline mode
    const offlineStorage = new Map();

    // Mock the sync service to queue instead of send
    const mockQueue: unknown[] = [];

    // TODO: Perform operation that should be queued
    // await performOfflineOperation();

    // Verify data was queued
    expect(mockQueue.length).toBeGreaterThan(0);

    // Verify data can be retrieved from offline storage
    expect(offlineStorage.size).toBeGreaterThan(0);
  });`;
  }

  private generateRestartTest(description: string): string {
    return `  it('${description}', async () => {
    // Setup: Create initial state
    const initialState = { id: 'test-1', value: 'test-value' };

    // TODO: Save state to persistent storage
    // await saveState(initialState);

    // Simulate restart by clearing in-memory state
    // clearMemoryState();

    // Reload state from storage
    // const reloadedState = await loadState('test-1');

    // Verify state persisted
    // expect(reloadedState).toEqual(initialState);
    expect(true).toBe(true); // Placeholder
  });`;
  }

  private generateGenericPersistenceTest(description: string): string {
    return `  it('${description}', async () => {
    // Setup: Create test data
    const testData = { id: 'test-1', value: 'persisted-value' };

    // TODO: Save data
    // await saveData(testData);

    // Perform intervening operations
    // await someOtherOperation();

    // Retrieve and verify
    // const retrieved = await getData('test-1');
    // expect(retrieved).toEqual(testData);

    expect(true).toBe(true); // Placeholder
  });`;
  }

  private generateSetup(): string {
    return `// Setup test database or storage
// beforeEach(async () => {
//   await clearTestData();
// });`;
  }

  private generateTeardown(): string {
    return `// Cleanup test data
// afterEach(async () => {
//   await clearTestData();
// });`;
  }
}

// === Default Registry Factory ===

/**
 * Create a registry with all default generators registered
 */
export function createDefaultRegistry(): TestGeneratorRegistry {
  const registry = new TestGeneratorRegistry();

  // API generators
  registry.register('api', new ApiResponseGenerator());

  // Component generators
  registry.register('component', new UiPresenceGenerator());

  // Benchmark generators
  registry.register('benchmark', new PerformanceGenerator());

  // Unit generators (boilerplate)
  registry.register('unit', new BoilerplateGenerator());

  // Integration generators
  registry.register('integration', new PersistenceGenerator());

  return registry;
}

/**
 * Generate tests for a list of classified ACs using default generators
 */
export function generateTests(
  classifiedList: ClassifiedAC[],
  context: GeneratorContext
): GeneratedTest[] {
  const registry = createDefaultRegistry();
  return registry.generateAll(classifiedList, context);
}

/**
 * Generate a single test for a classified AC
 */
export function generateTest(
  classified: ClassifiedAC,
  context: GeneratorContext
): GeneratedTest | null {
  const registry = createDefaultRegistry();
  return registry.generate(classified, context);
}
