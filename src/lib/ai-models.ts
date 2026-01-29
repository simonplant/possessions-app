// Centralized AI Model Configuration
// Update when new versions release
// Check: https://docs.anthropic.com/en/docs/about-claude/models
// Last reviewed: 2026-01-28

export const AI_MODELS = {
  // Model versions
  SONNET: 'claude-sonnet-4-20250514',

  // Feature assignments (change these to adjust which model powers each feature)
  VISION: 'claude-sonnet-4-20250514',
  CHAT: 'claude-sonnet-4-20250514',
} as const;

export type ModelId = (typeof AI_MODELS)[keyof typeof AI_MODELS];
