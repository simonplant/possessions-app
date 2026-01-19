/**
 * AC Classifier
 *
 * Classifies parsed acceptance criteria into types and determines test strategy.
 * Uses pattern matching and heuristics to identify AC category.
 */

import type {
  ParsedAC,
  ClassifiedAC,
  ACType,
  TestStrategy,
  ClassificationRule,
} from './types';
import { hasTiming, hasHttpStatus, hasPercentage } from './parser';

// === Classification Rules ===
// Ordered by specificity - more specific patterns first

const CLASSIFICATION_RULES: ClassificationRule[] = [
  // Boilerplate - Quality gates (most specific, check first)
  {
    type: 'boilerplate',
    patterns: [
      /test\s*coverage\s*(?:meets?|minimum|at least)/i,
      /typescript\s*(?:strict|mode|errors?)/i,
      /(?:passes?|no)\s*(?:type-?check|lint|eslint)/i,
      /code\s*(?:follows?|passes?)\s*(?:project\s*)?conventions?/i,
      /unit\s*tests?\s*(?:for|added|coverage)/i,
      /service\s*methods?\s*have\s*(?:corresponding\s*)?(?:unit\s*)?tests?/i,
    ],
    testStrategy: 'unit',
    automatable: true,
    confidence: 0.99,
  },

  // API Response - HTTP status codes
  {
    type: 'api_response',
    patterns: [
      /returns?\s*\d{3}/i,
      /status\s*(?:code\s*)?\d{3}/i,
      /responds?\s*with\s*\d{3}/i,
      /(?:get|post|put|delete|patch)\s*(?:request\s*)?returns?/i,
      /api\s*returns?/i,
      /endpoint\s*(?:returns?|responds?)/i,
    ],
    testStrategy: 'api',
    automatable: true,
    confidence: 0.95,
  },

  // API Data - Field presence, data structure
  {
    type: 'api_data',
    patterns: [
      /(?:includes?|contains?|has)\s*(?:field|property|attribute)/i,
      /data\s*(?:includes?|contains?|has)/i,
      /response\s*(?:includes?|contains?|has)/i,
      /(?:field|property)\s*(?:added|present|exists?)/i,
      /returns?\s*(?:data|object|array|list)/i,
    ],
    testStrategy: 'api',
    automatable: true,
    confidence: 0.90,
  },

  // Performance - Timing requirements
  {
    type: 'performance',
    patterns: [
      /(?:in|within|under)\s*[<>]?\s*\d+\s*(?:ms|milliseconds?|s|seconds?)/i,
      /(?:completes?|finishes?|loads?)\s*(?:in|within)/i,
      /(?:faster|quicker)\s*than/i,
      /response\s*time/i,
      /latency/i,
      /(?:no\s*more\s*than|maximum)\s*\d+\s*(?:ms|s)/i,
    ],
    testStrategy: 'benchmark',
    automatable: true,
    confidence: 0.90,
  },

  // Security - Auth, permissions
  {
    type: 'security',
    patterns: [
      /authenticated?/i,
      /authorized?/i,
      /permission(?:s)?\s*(?:required|requested|granted|denied)/i,
      /(?:access\s*)?token/i,
      /(?:api\s*)?key(?:s)?\s*(?:stored?|secure)/i,
      /oauth/i,
      /(?:login|logout|sign\s*(?:in|out|up))/i,
      /password/i,
      /(?:user|session)\s*(?:authenticated?|valid)/i,
    ],
    testStrategy: 'api',
    automatable: true,
    confidence: 0.90,
  },

  // Accuracy - ML/search quality
  {
    type: 'accuracy',
    patterns: [
      /accuracy\s*[><=]/i,
      /(?:correctly|accurately)\s*(?:identifies?|detects?|matches?|finds?)/i,
      /(?:pre-?fill(?:ed)?|suggested?)\s*accuracy/i,
      /(?:match(?:ing)?|detection)\s*(?:rate|accuracy)/i,
      /(?:fuzzy|semantic)\s*(?:search|match)/i,
      /synonym(?:s)?\s*(?:mapped|supported)/i,
    ],
    testStrategy: 'unit',
    automatable: true,
    confidence: 0.75,
  },

  // Persistence - State management
  {
    type: 'persistence',
    patterns: [
      /persists?\s*(?:across|after|when)/i,
      /(?:state|data)\s*(?:persists?|survives?|maintained)/i,
      /(?:survives?|after)\s*(?:restart|refresh|reload)/i,
      /(?:saves?|stores?)\s*(?:to|in)\s*(?:database|storage|indexeddb)/i,
      /(?:offline|local)\s*(?:storage|mode|support)/i,
      /queues?\s*(?:for|when)\s*(?:\w+\s+)*(?:online|sync)/i,
      /works?\s*offline/i,
      /workflow\s*state\s*persists?/i,
    ],
    testStrategy: 'integration',
    automatable: true,
    confidence: 0.85,
  },

  // UI Presence - Element visibility
  {
    type: 'ui_presence',
    patterns: [
      /(?:button|field|input|icon|badge|label)\s*(?:visible|shows?|displays?|renders?|appears?|added)/i,
      /(?:shows?|displays?|renders?)\s*(?:button|field|input|icon|badge|label|text|message)/i,
      /(?:visible|hidden)\s*(?:on|in|when)/i,
      /ui\s*(?:shows?|displays?|renders?)/i,
      /(?:section|panel|card|modal|dialog)\s*(?:shows?|displays?|visible)/i,
    ],
    testStrategy: 'component',
    automatable: true,
    confidence: 0.90,
  },

  // Error Handling
  {
    type: 'error_handling',
    patterns: [
      /error\s*(?:message|handling|response)/i,
      /(?:shows?|displays?)\s*error/i,
      /validation\s*(?:error|fails?|message)/i,
      /invalid\s*input\s*returns?/i,
      /(?:graceful(?:ly)?|proper(?:ly)?)\s*(?:handles?|fails?)/i,
      /(?:user-?friendly|helpful)\s*(?:error\s*)?message/i,
      /(?:retry|fallback)\s*(?:and\s*)?(?:fallback|retry)/i,
    ],
    testStrategy: 'unit',
    automatable: true,
    confidence: 0.85,
  },

  // Integration - External APIs
  {
    type: 'integration',
    patterns: [
      /(?:external|third-?party)\s*api/i,
      /(?:integrat(?:ed?|ion)|connect(?:ed|s)?)\s*(?:with|to)/i,
      /sdk\s*(?:integrat(?:ed?|ion))/i,
      /(?:webhook|callback)/i,
      /(?:rate\s*limit|backoff|throttl)/i,
      /deep\s*link/i,
    ],
    testStrategy: 'integration',
    automatable: true,
    confidence: 0.80,
  },

  // Accessibility
  {
    type: 'accessibility',
    patterns: [
      /a11y/i,
      /accessibility/i,
      /(?:keyboard|screen\s*reader)\s*(?:nav|support|accessible)/i,
      /(?:aria|role|alt\s*text)/i,
      /(?:focus|tab)\s*(?:order|management|trap)/i,
      /(?:touch|tap)\s*target/i,
      /(?:contrast|wcag)/i,
    ],
    testStrategy: 'component',
    automatable: true,
    confidence: 0.85,
  },

  // UI Behavior - Interactions (less specific, lower priority)
  {
    type: 'ui_behavior',
    patterns: [
      /(?:single|one)\s*(?:tap|click|press)/i,
      /(?:tap(?:ping)?|click(?:ing)?)\s*(?:opens?|triggers?|starts?)/i,
      /(?:visual|animation)\s*(?:feedback|indicator)/i,
      /(?:drag|swipe|scroll|pinch|zoom)/i,
      /(?:hover|focus)\s*(?:state|effect)/i,
      /(?:dismiss(?:ed)?|cancel(?:led)?)\s*(?:by|with|on)/i,
    ],
    testStrategy: 'component',
    automatable: true,
    confidence: 0.75,
  },

  // Manual fallback - Visual/subjective
  {
    type: 'ui_behavior',
    patterns: [
      /(?:feels?|looks?)\s*(?:responsive|smooth|natural)/i,
      /(?:visual(?:ly)?|clearly)\s*(?:distinct|different|marked)/i,
      /(?:intuitive|user-?friendly|easy\s*to)/i,
      /non-?intrusive/i,
    ],
    testStrategy: 'manual',
    automatable: false,
    manualReason: 'Requires subjective visual/UX evaluation',
    confidence: 0.60,
  },

  // Hardware fallback
  {
    type: 'integration',
    patterns: [
      /(?:degrades?\s*graceful(?:ly)?|fallback)\s*(?:when|if)\s*(?:hardware|device)/i,
      /(?:hardware|device)\s*(?:unavailable|not\s*available|missing)/i,
      /(?:camera|microphone|nfc|bluetooth|gps)\s*(?:permission|unavailable)/i,
    ],
    testStrategy: 'manual',
    automatable: false,
    manualReason: 'Requires hardware testing or device simulation',
    confidence: 0.65,
  },
];

// === Classifier Functions ===

/**
 * Classify a parsed acceptance criterion
 */
export function classifyAC(parsed: ParsedAC): ClassifiedAC {
  const text = parsed.raw;

  // Try each rule in order
  for (const rule of CLASSIFICATION_RULES) {
    if (rule.patterns.some((pattern) => pattern.test(text))) {
      return {
        ac: parsed,
        type: rule.type,
        confidence: adjustConfidence(parsed, rule),
        testStrategy: rule.testStrategy,
        automatable: rule.automatable,
        manualReason: rule.manualReason,
      };
    }
  }

  // Default fallback - try to infer from parsed data
  return inferClassification(parsed);
}

/**
 * Classify multiple parsed acceptance criteria
 */
export function classifyACList(parsedList: ParsedAC[]): ClassifiedAC[] {
  return parsedList.map(classifyAC);
}

/**
 * Adjust confidence based on parsed data quality
 */
function adjustConfidence(parsed: ParsedAC, rule: ClassificationRule): number {
  let confidence = rule.confidence;

  // Boost confidence if we found relevant metrics
  if (rule.type === 'performance' && hasTiming(parsed)) {
    confidence = Math.min(0.99, confidence + 0.05);
  }

  if (rule.type === 'api_response' && hasHttpStatus(parsed)) {
    confidence = Math.min(0.99, confidence + 0.05);
  }

  if (rule.type === 'accuracy' && hasPercentage(parsed)) {
    confidence = Math.min(0.99, confidence + 0.05);
  }

  // Reduce confidence if AC is very short (might be incomplete)
  if (parsed.raw.length < 20) {
    confidence = Math.max(0.3, confidence - 0.2);
  }

  // Reduce confidence if no tokens were extracted
  if (parsed.tokens.length === 0) {
    confidence = Math.max(0.3, confidence - 0.15);
  }

  return confidence;
}

/**
 * Infer classification from parsed data when no patterns match
 */
function inferClassification(parsed: ParsedAC): ClassifiedAC {
  // Check for specific indicators
  if (hasTiming(parsed)) {
    return {
      ac: parsed,
      type: 'performance',
      confidence: 0.70,
      testStrategy: 'benchmark',
      automatable: true,
    };
  }

  if (hasHttpStatus(parsed)) {
    return {
      ac: parsed,
      type: 'api_response',
      confidence: 0.70,
      testStrategy: 'api',
      automatable: true,
    };
  }

  if (hasPercentage(parsed)) {
    return {
      ac: parsed,
      type: 'accuracy',
      confidence: 0.60,
      testStrategy: 'unit',
      automatable: true,
    };
  }

  // Check subjects for hints
  const subjects = parsed.subjects;
  if (subjects.some((s) => ['button', 'field', 'input', 'icon', 'modal'].includes(s))) {
    return {
      ac: parsed,
      type: 'ui_presence',
      confidence: 0.55,
      testStrategy: 'component',
      automatable: true,
    };
  }

  if (subjects.some((s) => ['api', 'endpoint', 'response', 'request'].includes(s))) {
    return {
      ac: parsed,
      type: 'api_response',
      confidence: 0.55,
      testStrategy: 'api',
      automatable: true,
    };
  }

  // Check actions for hints
  const actions = parsed.actions;
  if (actions.some((a) => ['persists', 'saves', 'stores', 'maintains'].includes(a))) {
    return {
      ac: parsed,
      type: 'persistence',
      confidence: 0.55,
      testStrategy: 'integration',
      automatable: true,
    };
  }

  if (actions.some((a) => ['validates', 'verifies', 'checks'].includes(a))) {
    return {
      ac: parsed,
      type: 'error_handling',
      confidence: 0.50,
      testStrategy: 'unit',
      automatable: true,
    };
  }

  // Default: manual verification needed
  return {
    ac: parsed,
    type: 'ui_behavior',
    confidence: 0.30,
    testStrategy: 'manual',
    automatable: false,
    manualReason: 'Could not classify - requires manual verification',
  };
}

/**
 * Get classification statistics for a list of AC
 */
export function getClassificationStats(classified: ClassifiedAC[]): {
  byType: Record<ACType, number>;
  byStrategy: Record<TestStrategy, number>;
  automatable: number;
  manual: number;
  avgConfidence: number;
} {
  const byType: Record<string, number> = {};
  const byStrategy: Record<string, number> = {};
  let automatable = 0;
  let manual = 0;
  let totalConfidence = 0;

  for (const c of classified) {
    byType[c.type] = (byType[c.type] || 0) + 1;
    byStrategy[c.testStrategy] = (byStrategy[c.testStrategy] || 0) + 1;

    if (c.automatable) {
      automatable++;
    } else {
      manual++;
    }

    totalConfidence += c.confidence;
  }

  return {
    byType: byType as Record<ACType, number>,
    byStrategy: byStrategy as Record<TestStrategy, number>,
    automatable,
    manual,
    avgConfidence: classified.length > 0 ? totalConfidence / classified.length : 0,
  };
}

/**
 * Check if AC is likely a boilerplate/quality gate criterion
 */
export function isBoilerplate(classified: ClassifiedAC): boolean {
  return classified.type === 'boilerplate';
}

/**
 * Check if AC requires manual verification
 */
export function requiresManual(classified: ClassifiedAC): boolean {
  return !classified.automatable || classified.testStrategy === 'manual';
}

/**
 * Get suggested test file location for a classified AC
 */
export function getSuggestedTestFile(
  classified: ClassifiedAC,
  itemId: string
): string {
  const acId = classified.ac.id.toLowerCase().replace('-', '_');
  const baseId = itemId.toLowerCase().replace(/-/g, '_');

  switch (classified.testStrategy) {
    case 'api':
      return `src/app/api/__tests__/${baseId}_${acId}.test.ts`;
    case 'component':
      return `src/components/__tests__/${baseId}_${acId}.test.tsx`;
    case 'integration':
      return `src/services/__tests__/integration/${baseId}_${acId}.test.ts`;
    case 'benchmark':
      return `src/lib/__tests__/${baseId}_${acId}.perf.test.ts`;
    case 'unit':
      return `src/lib/__tests__/${baseId}_${acId}.test.ts`;
    case 'e2e':
      return `e2e/${baseId}_${acId}.spec.ts`;
    case 'manual':
      return 'MANUAL_VERIFICATION_REQUIRED';
    default:
      return `src/__tests__/${baseId}_${acId}.test.ts`;
  }
}
