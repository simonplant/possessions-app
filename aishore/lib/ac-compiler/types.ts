/**
 * AC Compiler Type Definitions
 *
 * AS-002: Acceptance Criteria Compiler
 * Transforms human-readable AC into executable test specs
 */

// === Parser Types ===

export interface ParsedAC {
  id: string; // AC-1, AC-2, etc.
  raw: string; // Original text
  tokens: ACToken[]; // Extracted tokens
  metrics: ExtractedMetric[]; // Numbers, thresholds
  subjects: string[]; // Nouns (button, field, API)
  actions: string[]; // Verbs (returns, shows, opens)
  conditions: string[]; // Constraints (when, if, after)
}

export interface ACToken {
  type: 'metric' | 'subject' | 'action' | 'condition' | 'qualifier';
  value: string;
  position: number;
}

export interface ExtractedMetric {
  value: number;
  unit: MetricUnit;
  comparison: ComparisonOperator;
  context: string; // "response time", "accuracy", "count"
}

export type MetricUnit = 'ms' | 's' | '%' | 'count' | 'px' | 'items' | 'unknown';
export type ComparisonOperator = '<' | '>' | '=' | '<=' | '>=' | '~';

// === Classifier Types ===

export type ACType =
  | 'api_response' // HTTP status, response structure
  | 'api_data' // Field presence, data types
  | 'ui_presence' // Element exists, renders
  | 'ui_behavior' // Click handlers, interactions
  | 'performance' // Timing, speed
  | 'accuracy' // ML/search quality metrics
  | 'persistence' // State survives restart/refresh
  | 'error_handling' // Error messages, validation
  | 'security' // Auth, permissions
  | 'accessibility' // A11y requirements
  | 'integration' // External API calls
  | 'boilerplate'; // Quality gates (test coverage, TypeScript)

export type TestStrategy =
  | 'unit' // Jest unit test
  | 'api' // HTTP request test
  | 'component' // React Testing Library
  | 'integration' // Database + service
  | 'e2e' // Full browser test
  | 'benchmark' // Performance measurement
  | 'manual'; // Human verification needed

export interface ClassifiedAC {
  ac: ParsedAC;
  type: ACType;
  confidence: number; // 0-1
  testStrategy: TestStrategy;
  automatable: boolean;
  manualReason?: string; // Why not automatable
}

export interface ClassificationRule {
  type: ACType;
  patterns: RegExp[];
  testStrategy: TestStrategy;
  automatable: boolean;
  confidence: number;
  manualReason?: string;
}

// === Generator Types ===

export interface GeneratedTest {
  ac: ClassifiedAC;
  testType: TestStrategy;
  testCode: string; // Actual test code
  testFile: string; // Where to write/run
  assertions: Assertion[];
  setup?: string; // Setup code needed
  teardown?: string; // Cleanup code
  dependencies: string[]; // npm packages needed
  estimatedRuntime: number; // ms
}

export interface Assertion {
  description: string;
  code: string;
  expected: string;
  actual: string; // How to get actual value
}

// === Executor Types ===

export interface ExecutionResult {
  ac: ClassifiedAC;
  test: GeneratedTest;
  status: 'passed' | 'failed' | 'skipped' | 'error';
  duration: number;
  evidence: Evidence;
  error?: string;
}

export interface Evidence {
  type: 'test_output' | 'screenshot' | 'api_response' | 'coverage_report';
  content: string;
  timestamp: string;
}

// === Report Types ===

export interface ValidationReport {
  itemId: string;
  itemTitle: string;
  timestamp: string;
  summary: ValidationSummary;
  criteria: ACResult[];
  verdict: 'PASS' | 'FAIL' | 'PARTIAL';
  recommendations: string[];
}

export interface ValidationSummary {
  total: number;
  passed: number;
  failed: number;
  skipped: number;
  automatable: number;
  manual: number;
}

export interface ACResult {
  id: string;
  text: string;
  type: ACType;
  status: 'MET' | 'NOT_MET' | 'PARTIAL' | 'MANUAL';
  confidence: number;
  evidence: string;
  testFile?: string;
  suggestion?: string;
}

// === Input Types ===

export interface ACCompilerInput {
  itemId: string;
  title: string;
  acceptanceCriteria: string[];
  steps?: string[];
  context?: {
    sourceBacklog?: string;
    category?: string;
  };
}
