/**
 * AC Parser
 *
 * Extracts structured data from natural language acceptance criteria text.
 * Identifies metrics, subjects, actions, and conditions.
 */

import type { ParsedAC, ACToken, ExtractedMetric, MetricUnit } from './types';

// === Pattern Definitions ===

const METRIC_PATTERNS = {
  // Timing: "in <500ms", "within 3 seconds", "under 200ms", "< 10 seconds"
  timing: /(?:in|within|under|less than|faster than)?\s*[<>]\s*(\d+(?:\.\d+)?)\s*(ms|milliseconds?|s|seconds?|minutes?|min)/gi,
  // Also match "in 3 seconds", "within 500ms" without < or >
  timingAlt: /(?:in|within|under|less than|faster than)\s+(\d+(?:\.\d+)?)\s*(ms|milliseconds?|s|seconds?|minutes?|min)/gi,

  // Percentage: ">80%", "at least 90%", "minimum 80%"
  percentage: /(?:>|>=|at least|minimum|over|more than)\s*(\d+(?:\.\d+)?)\s*%/gi,

  // Percentage less than: "<20%", "under 5%"
  percentageLess: /(?:<|<=|under|less than|below|maximum)\s*(\d+(?:\.\d+)?)\s*%/gi,

  // Count: "at least 3", "maximum 10"
  countMin: /(?:at least|minimum|more than)\s*(\d+)/gi,
  countMax: /(?:maximum|at most|up to|no more than)\s*(\d+)/gi,
  countExact: /(?:exactly|precisely)\s*(\d+)/gi,

  // HTTP status: "returns 200", "status 404"
  httpStatus: /(?:returns?|status|responds? with|status code)\s*(\d{3})/gi,

  // Pixel/size: "44px", "minimum 44px"
  pixels: /(?:minimum|at least)?\s*(\d+)\s*px/gi,
};

const SUBJECT_PATTERNS = [
  // UI elements
  /\b(button|field|input|label|text|icon|badge|modal|dialog|dropdown|select|checkbox|radio|toggle|switch|slider|progress|spinner|loader|indicator|banner|alert|notification|toast|tooltip|popover|menu|navbar|sidebar|header|footer|card|panel|section|form|table|list|grid|image|photo|avatar|thumbnail)\b/gi,

  // API/Data
  /\b(api|endpoint|route|request|response|data|payload|body|header|parameter|query|mutation|subscription)\b/gi,

  // Features
  /\b(camera|microphone|nfc|bluetooth|gps|location|storage|database|cache|queue|session|token|cookie)\b/gi,

  // Workflows
  /\b(workflow|wizard|flow|step|stage|phase|process|task|action|operation)\b/gi,
];

const ACTION_PATTERNS = [
  // Display/Render
  /\b(shows?|displays?|renders?|appears?|visible|hidden|presents?)\b/gi,

  // CRUD
  /\b(creates?|adds?|inserts?|saves?|stores?|writes?|updates?|modifies?|edits?|changes?|deletes?|removes?|clears?)\b/gi,

  // API
  /\b(returns?|responds?|sends?|receives?|fetches?|requests?|calls?|invokes?)\b/gi,

  // State
  /\b(opens?|closes?|starts?|stops?|begins?|ends?|completes?|finishes?|loads?|initializes?)\b/gi,

  // Validation
  /\b(validates?|verifies?|checks?|confirms?|ensures?|requires?|enforces?)\b/gi,

  // Navigation
  /\b(navigates?|redirects?|routes?|links?|goes?)\b/gi,

  // Persistence
  /\b(persists?|maintains?|preserves?|retains?|survives?|remembers?)\b/gi,
];

const CONDITION_PATTERNS = [
  // Temporal
  /\b(when|after|before|during|while|until|once)\b/gi,

  // Conditional
  /\b(if|unless|provided|given|assuming)\b/gi,

  // State
  /\b(on|upon|at|with|without)\b/gi,

  // Logical
  /\b(and|or|but|except|only)\b/gi,
];

// === Parser Functions ===

/**
 * Parse a single acceptance criterion text into structured data
 */
export function parseAC(text: string, index: number): ParsedAC {
  const id = `AC-${index + 1}`;
  const tokens: ACToken[] = [];
  const metrics = extractMetrics(text);
  const subjects = extractMatches(text, SUBJECT_PATTERNS);
  const actions = extractMatches(text, ACTION_PATTERNS);
  const conditions = extractMatches(text, CONDITION_PATTERNS);

  // Build tokens from all extracted data
  let position = 0;

  for (const metric of metrics) {
    tokens.push({
      type: 'metric',
      value: `${metric.comparison}${metric.value}${metric.unit}`,
      position: position++,
    });
  }

  for (const subject of subjects) {
    tokens.push({
      type: 'subject',
      value: subject.toLowerCase(),
      position: position++,
    });
  }

  for (const action of actions) {
    tokens.push({
      type: 'action',
      value: action.toLowerCase(),
      position: position++,
    });
  }

  for (const condition of conditions) {
    tokens.push({
      type: 'condition',
      value: condition.toLowerCase(),
      position: position++,
    });
  }

  return {
    id,
    raw: text,
    tokens,
    metrics,
    subjects: [...new Set(subjects.map((s) => s.toLowerCase()))],
    actions: [...new Set(actions.map((a) => a.toLowerCase()))],
    conditions: [...new Set(conditions.map((c) => c.toLowerCase()))],
  };
}

/**
 * Parse multiple acceptance criteria
 */
export function parseACList(criteria: string[]): ParsedAC[] {
  return criteria.map((text, index) => parseAC(text, index));
}

/**
 * Extract all metrics from text
 */
export function extractMetrics(text: string): ExtractedMetric[] {
  const metrics: ExtractedMetric[] = [];

  // Timing metrics (with < or >)
  const timingValues = new Set<number>();
  for (const match of text.matchAll(METRIC_PATTERNS.timing)) {
    const value = parseFloat(match[1]);
    const unitRaw = match[2].toLowerCase();
    const unit = normalizeTimeUnit(unitRaw);
    const valueInMs = convertToMs(value, unit);

    if (!timingValues.has(valueInMs)) {
      timingValues.add(valueInMs);
      metrics.push({
        value: valueInMs,
        unit: 'ms',
        comparison: '<',
        context: 'timing',
      });
    }
  }

  // Timing metrics (without < or >, like "within 3 seconds")
  for (const match of text.matchAll(METRIC_PATTERNS.timingAlt)) {
    const value = parseFloat(match[1]);
    const unitRaw = match[2].toLowerCase();
    const unit = normalizeTimeUnit(unitRaw);
    const valueInMs = convertToMs(value, unit);

    if (!timingValues.has(valueInMs)) {
      timingValues.add(valueInMs);
      metrics.push({
        value: valueInMs,
        unit: 'ms',
        comparison: '<',
        context: 'timing',
      });
    }
  }

  // Percentage (greater than)
  for (const match of text.matchAll(METRIC_PATTERNS.percentage)) {
    metrics.push({
      value: parseFloat(match[1]),
      unit: '%',
      comparison: '>=',
      context: 'threshold',
    });
  }

  // Percentage (less than)
  for (const match of text.matchAll(METRIC_PATTERNS.percentageLess)) {
    metrics.push({
      value: parseFloat(match[1]),
      unit: '%',
      comparison: '<=',
      context: 'threshold',
    });
  }

  // Count (minimum) - skip if it's part of a percentage (e.g., "at least 90%")
  for (const match of text.matchAll(METRIC_PATTERNS.countMin)) {
    // Check if this number is followed by % (skip percentage contexts)
    const matchEnd = match.index! + match[0].length;
    const afterMatch = text.slice(matchEnd).trimStart();
    if (afterMatch.startsWith('%')) {
      continue; // Skip, this is a percentage not a count
    }
    metrics.push({
      value: parseInt(match[1]),
      unit: 'count',
      comparison: '>=',
      context: 'count',
    });
  }

  // Count (maximum) - skip if it's part of a percentage
  for (const match of text.matchAll(METRIC_PATTERNS.countMax)) {
    const matchEnd = match.index! + match[0].length;
    const afterMatch = text.slice(matchEnd).trimStart();
    if (afterMatch.startsWith('%')) {
      continue; // Skip, this is a percentage not a count
    }
    metrics.push({
      value: parseInt(match[1]),
      unit: 'count',
      comparison: '<=',
      context: 'count',
    });
  }

  // HTTP status
  for (const match of text.matchAll(METRIC_PATTERNS.httpStatus)) {
    metrics.push({
      value: parseInt(match[1]),
      unit: 'count',
      comparison: '=',
      context: 'http_status',
    });
  }

  // Pixels
  for (const match of text.matchAll(METRIC_PATTERNS.pixels)) {
    metrics.push({
      value: parseInt(match[1]),
      unit: 'px',
      comparison: '>=',
      context: 'size',
    });
  }

  return metrics;
}

/**
 * Extract all matches from text using multiple patterns
 */
function extractMatches(text: string, patterns: RegExp[]): string[] {
  const matches: string[] = [];

  for (const pattern of patterns) {
    // Reset lastIndex for global patterns
    pattern.lastIndex = 0;
    let match;
    while ((match = pattern.exec(text)) !== null) {
      matches.push(match[1] || match[0]);
    }
  }

  return matches;
}

/**
 * Normalize time unit strings
 */
function normalizeTimeUnit(unit: string): MetricUnit {
  const normalized = unit.toLowerCase();
  if (normalized.startsWith('ms') || normalized.startsWith('milli')) {
    return 'ms';
  }
  if (normalized.startsWith('s') || normalized.startsWith('sec')) {
    return 's';
  }
  if (normalized.startsWith('min')) {
    return 's'; // Will convert to ms
  }
  return 'ms';
}

/**
 * Convert time value to milliseconds
 */
function convertToMs(value: number, unit: MetricUnit): number {
  switch (unit) {
    case 's':
      return value * 1000;
    case 'ms':
      return value;
    default:
      return value;
  }
}

/**
 * Check if AC contains specific patterns
 */
export function hasPattern(ac: ParsedAC, pattern: RegExp): boolean {
  return pattern.test(ac.raw);
}

/**
 * Check if AC mentions timing/performance
 */
export function hasTiming(ac: ParsedAC): boolean {
  return ac.metrics.some((m) => m.context === 'timing');
}

/**
 * Check if AC mentions HTTP status
 */
export function hasHttpStatus(ac: ParsedAC): boolean {
  return ac.metrics.some((m) => m.context === 'http_status');
}

/**
 * Check if AC mentions percentage threshold
 */
export function hasPercentage(ac: ParsedAC): boolean {
  return ac.metrics.some((m) => m.unit === '%');
}

/**
 * Get HTTP status from AC if present
 */
export function getHttpStatus(ac: ParsedAC): number | null {
  const metric = ac.metrics.find((m) => m.context === 'http_status');
  return metric ? metric.value : null;
}

/**
 * Get timing threshold from AC if present (in ms)
 */
export function getTimingThreshold(ac: ParsedAC): number | null {
  const metric = ac.metrics.find((m) => m.context === 'timing');
  return metric ? metric.value : null;
}

/**
 * Get percentage threshold from AC if present
 */
export function getPercentageThreshold(ac: ParsedAC): number | null {
  const metric = ac.metrics.find((m) => m.unit === '%');
  return metric ? metric.value : null;
}
