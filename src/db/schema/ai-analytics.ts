import {
  pgTable,
  uuid,
  text,
  varchar,
  timestamp,
  doublePrecision,
  boolean,
  index,
} from 'drizzle-orm/pg-core';
import { users } from './users';

/**
 * AI Analytics Schema
 *
 * AI-001: Tracks AI suggestion acceptance rates by confidence level
 *
 * Records each AI suggestion along with the confidence level and
 * whether the user accepted, modified, or rejected the suggestion.
 * Used for analytics and improving AI prompt engineering.
 */
export const aiSuggestionLogs = pgTable(
  'ai_suggestion_logs',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),

    // Suggestion context
    suggestionType: varchar('suggestion_type', { length: 50 }).notNull(), // 'item_name', 'category', 'value', 'batch'
    sourceAction: varchar('source_action', { length: 50 }).notNull(), // 'single_capture', 'batch_capture', 'vision_analyze'

    // Confidence data
    confidence: doublePrecision('confidence').notNull(), // 0.0-1.0
    confidenceLevel: varchar('confidence_level', { length: 20 }).notNull(), // 'high', 'medium', 'low'

    // User response
    accepted: boolean('accepted').notNull(), // true = accepted as-is
    modified: boolean('modified').notNull().default(false), // true = user edited the suggestion
    rejected: boolean('rejected').notNull().default(false), // true = user rejected/deleted

    // Suggestion content (for debugging and analysis)
    suggestedValue: text('suggested_value'), // What AI suggested
    finalValue: text('final_value'), // What user ultimately used (if accepted/modified)

    // Metadata
    itemId: uuid('item_id'), // Optional reference to created item
    responseTimeMs: doublePrecision('response_time_ms'), // Time from suggestion to user action

    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => ({
    userIdIdx: index('ai_suggestion_logs_user_id_idx').on(table.userId),
    confidenceLevelIdx: index('ai_suggestion_logs_confidence_level_idx').on(table.confidenceLevel),
    suggestionTypeIdx: index('ai_suggestion_logs_suggestion_type_idx').on(table.suggestionType),
    createdAtIdx: index('ai_suggestion_logs_created_at_idx').on(table.createdAt),
    // Composite index for analytics queries
    userConfidenceIdx: index('ai_suggestion_logs_user_confidence_idx').on(
      table.userId,
      table.confidenceLevel,
      table.accepted
    ),
  })
);

/**
 * Type for AI suggestion log insert
 */
export type AiSuggestionLogInsert = typeof aiSuggestionLogs.$inferInsert;
export type AiSuggestionLog = typeof aiSuggestionLogs.$inferSelect;
