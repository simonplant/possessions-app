import { Database } from '@/db/client';
import { aiSuggestionLogs } from '@/db/schema';
import { eq, and, gte, count, avg, sql } from 'drizzle-orm';
import { getConfidenceLevel, type ConfidenceLevel } from '@/lib/confidence';
import { logError } from '@/lib/error-logger';

/**
 * AI Analytics Service
 *
 * AI-001: Tracks and analyzes AI suggestion acceptance rates by confidence level
 *
 * This service:
 * - Logs AI suggestions with their confidence levels
 * - Tracks user acceptance, modification, and rejection rates
 * - Provides analytics for understanding AI reliability
 * - Supports improving AI prompts based on real data
 */

export type SuggestionType = 'item_name' | 'category' | 'value' | 'batch';
export type SourceAction = 'single_capture' | 'batch_capture' | 'vision_analyze' | 'barcode_scan';

export interface LogSuggestionParams {
  userId: string;
  suggestionType: SuggestionType;
  sourceAction: SourceAction;
  confidence: number;
  accepted: boolean;
  modified?: boolean;
  rejected?: boolean;
  suggestedValue?: string;
  finalValue?: string;
  itemId?: string;
  responseTimeMs?: number;
}

export interface ConfidenceAnalytics {
  level: ConfidenceLevel;
  totalSuggestions: number;
  acceptedCount: number;
  modifiedCount: number;
  rejectedCount: number;
  acceptanceRate: number;
  modificationRate: number;
  rejectionRate: number;
}

export interface SuggestionAnalytics {
  totalSuggestions: number;
  byConfidence: ConfidenceAnalytics[];
  overallAcceptanceRate: number;
  averageConfidence: number;
  averageResponseTimeMs: number | null;
}

export class AiAnalyticsService {
  constructor(private db: Database) {}

  /**
   * Log an AI suggestion and user response
   */
  async logSuggestion(params: LogSuggestionParams): Promise<void> {
    try {
      const confidenceLevel = getConfidenceLevel(params.confidence);

      await this.db.insert(aiSuggestionLogs).values({
        userId: params.userId,
        suggestionType: params.suggestionType,
        sourceAction: params.sourceAction,
        confidence: params.confidence,
        confidenceLevel,
        accepted: params.accepted,
        modified: params.modified ?? false,
        rejected: params.rejected ?? false,
        suggestedValue: params.suggestedValue,
        finalValue: params.finalValue,
        itemId: params.itemId,
        responseTimeMs: params.responseTimeMs,
      });
    } catch (error) {
      logError(error, {
        componentName: 'AiAnalyticsService',
        userAction: 'logSuggestion',
        metadata: { suggestionType: params.suggestionType },
      });
      // Don't throw - analytics should not break the main flow
    }
  }

  /**
   * Log batch of suggestions (for batch capture)
   */
  async logBatchSuggestions(
    userId: string,
    suggestions: Array<{
      confidence: number;
      accepted: boolean;
      modified: boolean;
      suggestedValue?: string;
      finalValue?: string;
      itemId?: string;
    }>,
    sourceAction: SourceAction = 'batch_capture'
  ): Promise<void> {
    try {
      const values = suggestions.map((s) => ({
        userId,
        suggestionType: 'batch' as SuggestionType,
        sourceAction,
        confidence: s.confidence,
        confidenceLevel: getConfidenceLevel(s.confidence),
        accepted: s.accepted,
        modified: s.modified,
        rejected: !s.accepted && !s.modified,
        suggestedValue: s.suggestedValue,
        finalValue: s.finalValue,
        itemId: s.itemId,
      }));

      if (values.length > 0) {
        await this.db.insert(aiSuggestionLogs).values(values);
      }
    } catch (error) {
      logError(error, {
        componentName: 'AiAnalyticsService',
        userAction: 'logBatchSuggestions',
        metadata: { count: suggestions.length },
      });
    }
  }

  /**
   * Get acceptance rate analytics by confidence level for a user
   */
  async getAcceptanceRatesByConfidence(
    userId: string,
    daysBack: number = 30
  ): Promise<SuggestionAnalytics> {
    const startDate = new Date();
    startDate.setDate(startDate.getDate() - daysBack);

    // Get counts by confidence level
    const results = await this.db
      .select({
        confidenceLevel: aiSuggestionLogs.confidenceLevel,
        total: count(),
        acceptedCount: count(
          sql`CASE WHEN ${aiSuggestionLogs.accepted} = true THEN 1 END`
        ),
        modifiedCount: count(
          sql`CASE WHEN ${aiSuggestionLogs.modified} = true THEN 1 END`
        ),
        rejectedCount: count(
          sql`CASE WHEN ${aiSuggestionLogs.rejected} = true THEN 1 END`
        ),
        avgConfidence: avg(aiSuggestionLogs.confidence),
        avgResponseTime: avg(aiSuggestionLogs.responseTimeMs),
      })
      .from(aiSuggestionLogs)
      .where(
        and(
          eq(aiSuggestionLogs.userId, userId),
          gte(aiSuggestionLogs.createdAt, startDate)
        )
      )
      .groupBy(aiSuggestionLogs.confidenceLevel);

    // Calculate overall stats
    let totalSuggestions = 0;
    let totalAccepted = 0;
    let totalConfidence = 0;
    let totalResponseTime = 0;
    let responseTimeCount = 0;

    const byConfidence: ConfidenceAnalytics[] = [];

    for (const row of results) {
      const total = Number(row.total);
      const accepted = Number(row.acceptedCount);
      const modified = Number(row.modifiedCount);
      const rejected = Number(row.rejectedCount);

      totalSuggestions += total;
      totalAccepted += accepted;
      if (row.avgConfidence) {
        totalConfidence += Number(row.avgConfidence) * total;
      }
      if (row.avgResponseTime) {
        totalResponseTime += Number(row.avgResponseTime);
        responseTimeCount++;
      }

      byConfidence.push({
        level: row.confidenceLevel as ConfidenceLevel,
        totalSuggestions: total,
        acceptedCount: accepted,
        modifiedCount: modified,
        rejectedCount: rejected,
        acceptanceRate: total > 0 ? (accepted / total) * 100 : 0,
        modificationRate: total > 0 ? (modified / total) * 100 : 0,
        rejectionRate: total > 0 ? (rejected / total) * 100 : 0,
      });
    }

    // Sort by confidence level (high, medium, low)
    const levelOrder: Record<ConfidenceLevel, number> = {
      high: 0,
      medium: 1,
      low: 2,
    };
    byConfidence.sort((a, b) => levelOrder[a.level] - levelOrder[b.level]);

    return {
      totalSuggestions,
      byConfidence,
      overallAcceptanceRate:
        totalSuggestions > 0 ? (totalAccepted / totalSuggestions) * 100 : 0,
      averageConfidence:
        totalSuggestions > 0 ? totalConfidence / totalSuggestions : 0,
      averageResponseTimeMs:
        responseTimeCount > 0 ? totalResponseTime / responseTimeCount : null,
    };
  }

  /**
   * Get quick stats for dashboard display
   */
  async getQuickStats(userId: string): Promise<{
    highConfidenceAcceptance: number;
    lowConfidenceAcceptance: number;
    totalSuggestionsToday: number;
  }> {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const [highResult, lowResult, todayResult] = await Promise.all([
      // High confidence acceptance rate (last 30 days)
      this.db
        .select({
          total: count(),
          accepted: count(
            sql`CASE WHEN ${aiSuggestionLogs.accepted} = true THEN 1 END`
          ),
        })
        .from(aiSuggestionLogs)
        .where(
          and(
            eq(aiSuggestionLogs.userId, userId),
            eq(aiSuggestionLogs.confidenceLevel, 'high')
          )
        ),

      // Low confidence acceptance rate (last 30 days)
      this.db
        .select({
          total: count(),
          accepted: count(
            sql`CASE WHEN ${aiSuggestionLogs.accepted} = true THEN 1 END`
          ),
        })
        .from(aiSuggestionLogs)
        .where(
          and(
            eq(aiSuggestionLogs.userId, userId),
            eq(aiSuggestionLogs.confidenceLevel, 'low')
          )
        ),

      // Total suggestions today
      this.db
        .select({ count: count() })
        .from(aiSuggestionLogs)
        .where(
          and(
            eq(aiSuggestionLogs.userId, userId),
            gte(aiSuggestionLogs.createdAt, today)
          )
        ),
    ]);

    const highTotal = Number(highResult[0]?.total ?? 0);
    const highAccepted = Number(highResult[0]?.accepted ?? 0);
    const lowTotal = Number(lowResult[0]?.total ?? 0);
    const lowAccepted = Number(lowResult[0]?.accepted ?? 0);

    return {
      highConfidenceAcceptance: highTotal > 0 ? (highAccepted / highTotal) * 100 : 0,
      lowConfidenceAcceptance: lowTotal > 0 ? (lowAccepted / lowTotal) * 100 : 0,
      totalSuggestionsToday: Number(todayResult[0]?.count ?? 0),
    };
  }
}
