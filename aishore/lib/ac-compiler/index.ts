/**
 * AC Compiler
 *
 * AS-002: Acceptance Criteria Compiler
 * Transforms human-readable AC into executable test specs.
 *
 * Phase 1: Parser & Classifier
 * - Parse AC text into structured data
 * - Classify AC by type (api, ui, performance, etc.)
 * - Determine test strategy (unit, api, component, etc.)
 *
 * Phase 2: Test Generators
 * - Generate executable test code from classified AC
 * - Support for API, UI, performance, boilerplate, and persistence tests
 * - Extensible registry for custom generators
 *
 * Usage:
 *   import { compileAC, generateTests } from '@/lib/ac-compiler';
 *   const results = compileAC({ itemId: 'AI-CAP-001', acceptanceCriteria: [...] });
 *   const tests = generateTests(results.classified, { itemId: 'AI-CAP-001', itemTitle: 'Test' });
 */

// Types
export type {
  ParsedAC,
  ACToken,
  ExtractedMetric,
  MetricUnit,
  ComparisonOperator,
  ACType,
  TestStrategy,
  ClassifiedAC,
  ClassificationRule,
  GeneratedTest,
  Assertion,
  ExecutionResult,
  Evidence,
  ValidationReport,
  ValidationSummary,
  ACResult,
  ACCompilerInput,
} from './types';

// Parser functions
export {
  parseAC,
  parseACList,
  extractMetrics,
  hasPattern,
  hasTiming,
  hasHttpStatus,
  hasPercentage,
  getHttpStatus,
  getTimingThreshold,
  getPercentageThreshold,
} from './parser';

// Classifier functions
export {
  classifyAC,
  classifyACList,
  getClassificationStats,
  isBoilerplate,
  requiresManual,
  getSuggestedTestFile,
} from './classifier';

// Generator types
export type { TestGenerator, GeneratorContext } from './generators';

// Generator classes
export {
  TestGeneratorRegistry,
  ApiResponseGenerator,
  UiPresenceGenerator,
  PerformanceGenerator,
  BoilerplateGenerator,
  PersistenceGenerator,
  createDefaultRegistry,
  generateTests,
  generateTest,
} from './generators';

// === Main Compiler Function ===

import type { ACCompilerInput, ClassifiedAC, ParsedAC, GeneratedTest } from './types';
import { parseACList } from './parser';
import { classifyACList, getClassificationStats } from './classifier';
import { generateTests as generateTestsFromList } from './generators';

export interface ACCompilerResult {
  itemId: string;
  title: string;
  parsed: ParsedAC[];
  classified: ClassifiedAC[];
  stats: {
    total: number;
    automatable: number;
    manual: number;
    avgConfidence: number;
    byType: Record<string, number>;
    byStrategy: Record<string, number>;
  };
}

/**
 * Compile acceptance criteria into structured, classified format
 *
 * @param input - Item ID, title, and acceptance criteria text
 * @returns Parsed and classified AC with statistics
 */
export function compileAC(input: ACCompilerInput): ACCompilerResult {
  const { itemId, title, acceptanceCriteria } = input;

  // Phase 1: Parse
  const parsed = parseACList(acceptanceCriteria);

  // Phase 2: Classify
  const classified = classifyACList(parsed);

  // Phase 3: Stats
  const stats = getClassificationStats(classified);

  return {
    itemId,
    title,
    parsed,
    classified,
    stats: {
      total: classified.length,
      ...stats,
    },
  };
}

/**
 * Quick check if AC list is ready for automated validation
 *
 * @param criteria - List of AC text
 * @returns True if >50% of AC are automatable
 */
export function isAutomatable(criteria: string[]): boolean {
  const parsed = parseACList(criteria);
  const classified = classifyACList(parsed);
  const stats = getClassificationStats(classified);

  return stats.automatable / classified.length > 0.5;
}

/**
 * Get a summary of AC classification for display
 *
 * @param input - Compiler input
 * @returns Human-readable summary
 */
export function getCompilationSummary(input: ACCompilerInput): string {
  const result = compileAC(input);
  const { stats, classified } = result;

  const lines: string[] = [
    `AC Compilation Summary: ${input.itemId}`,
    '═'.repeat(50),
    '',
    `Total Criteria: ${stats.total}`,
    `Automatable: ${stats.automatable} (${Math.round((stats.automatable / stats.total) * 100)}%)`,
    `Manual: ${stats.manual} (${Math.round((stats.manual / stats.total) * 100)}%)`,
    `Avg Confidence: ${Math.round(stats.avgConfidence * 100)}%`,
    '',
    'By Type:',
  ];

  for (const [type, count] of Object.entries(stats.byType)) {
    lines.push(`  ${type}: ${count}`);
  }

  lines.push('', 'By Strategy:');
  for (const [strategy, count] of Object.entries(stats.byStrategy)) {
    lines.push(`  ${strategy}: ${count}`);
  }

  lines.push('', 'Criteria:');
  for (const c of classified) {
    const status = c.automatable ? '✓' : '⚠';
    const confidence = Math.round(c.confidence * 100);
    lines.push(`  ${status} ${c.ac.id}: ${c.type} (${confidence}%) → ${c.testStrategy}`);
    lines.push(`    "${c.ac.raw.slice(0, 60)}${c.ac.raw.length > 60 ? '...' : ''}"`);
  }

  return lines.join('\n');
}

/**
 * Extended compiler result including generated tests
 */
export interface ACCompilerResultWithTests extends ACCompilerResult {
  tests: GeneratedTest[];
}

/**
 * Compile and generate tests in one step
 *
 * @param input - Item ID, title, and acceptance criteria text
 * @returns Parsed, classified AC with generated tests
 */
export function compileAndGenerateTests(input: ACCompilerInput): ACCompilerResultWithTests {
  const result = compileAC(input);

  const tests = generateTestsFromList(result.classified, {
    itemId: input.itemId,
    itemTitle: input.title,
  });

  return {
    ...result,
    tests,
  };
}

/**
 * Get a summary including generated tests
 *
 * @param input - Compiler input
 * @returns Human-readable summary with test info
 */
export function getFullCompilationSummary(input: ACCompilerInput): string {
  const result = compileAndGenerateTests(input);
  const { stats, classified, tests } = result;

  const lines: string[] = [
    `AC Compilation Summary: ${input.itemId}`,
    '═'.repeat(50),
    '',
    `Total Criteria: ${stats.total}`,
    `Automatable: ${stats.automatable} (${Math.round((stats.automatable / stats.total) * 100)}%)`,
    `Manual: ${stats.manual} (${Math.round((stats.manual / stats.total) * 100)}%)`,
    `Avg Confidence: ${Math.round(stats.avgConfidence * 100)}%`,
    `Tests Generated: ${tests.length}`,
    '',
    'By Type:',
  ];

  for (const [type, count] of Object.entries(stats.byType)) {
    lines.push(`  ${type}: ${count}`);
  }

  lines.push('', 'By Strategy:');
  for (const [strategy, count] of Object.entries(stats.byStrategy)) {
    lines.push(`  ${strategy}: ${count}`);
  }

  lines.push('', 'Criteria & Tests:');
  for (const c of classified) {
    const status = c.automatable ? '✓' : '⚠';
    const confidence = Math.round(c.confidence * 100);
    const test = tests.find((t) => t.ac.ac.id === c.ac.id);
    const testInfo = test ? ` → ${test.testFile}` : ' → [manual]';
    lines.push(`  ${status} ${c.ac.id}: ${c.type} (${confidence}%)${testInfo}`);
    lines.push(`    "${c.ac.raw.slice(0, 60)}${c.ac.raw.length > 60 ? '...' : ''}"`);
  }

  return lines.join('\n');
}
