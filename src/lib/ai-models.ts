// Centralized AI Model Configuration
// Update when new versions release
// Check: https://docs.anthropic.com/en/docs/about-claude/models
// Sonnet 5.5 runs with thinking off (`between_tools`) so max_tokens budgets stay output-only

export const AI_MODELS = {
  // Model versions
  SONNET: 'claude-sonnet-5-5',

  // Feature assignments (change these to adjust which model powers each feature)
  VISION: 'claude-sonnet-5-5',
  CHAT: 'claude-sonnet-5-5',
} as const;

export type ModelId = (typeof AI_MODELS)[keyof typeof AI_MODELS];
