import { Database } from '@/db/client';
import { valuations, items } from '@/db/schema';
import { eq, desc, and, sql } from 'drizzle-orm';

/**
 * Valuation Service
 * Handles item value tracking, history, and trend analysis
 * PRD Principle: "Compound Value Over Time"
 */
export class ValuationService {
  constructor(private db: Database) {}

  /**
   * Record a new valuation for an item
   */
  async recordValuation(params: {
    itemId: string;
    value: number;
    valuationType: string;
    source?: string;
    confidence?: number;
    notes?: string;
    evidenceUrl?: string;
    valuedAt?: Date;
  }): Promise<typeof valuations.$inferSelect> {
    const [valuation] = await this.db
      .insert(valuations)
      .values({
        itemId: params.itemId,
        value: params.value.toString(),
        valuationType: params.valuationType,
        source: params.source,
        confidence: params.confidence?.toString(),
        notes: params.notes,
        evidenceUrl: params.evidenceUrl,
        valuedAt: params.valuedAt || new Date(),
      })
      .returning();

    // Also update the item's current value
    await this.db
      .update(items)
      .set({
        currentValue: params.value.toString(),
        updatedAt: new Date(),
      })
      .where(eq(items.id, params.itemId));

    return valuation;
  }

  /**
   * Get valuation history for an item
   */
  async getValuationHistory(
    itemId: string
  ): Promise<Array<typeof valuations.$inferSelect>> {
    return await this.db.query.valuations.findMany({
      where: eq(valuations.itemId, itemId),
      orderBy: desc(valuations.valuedAt),
    });
  }

  /**
   * Get the most recent valuation for an item
   */
  async getLatestValuation(
    itemId: string
  ): Promise<typeof valuations.$inferSelect | null> {
    const result = await this.db.query.valuations.findFirst({
      where: eq(valuations.itemId, itemId),
      orderBy: desc(valuations.valuedAt),
    });
    return result || null;
  }

  /**
   * Calculate depreciation rate based on valuation history
   * Returns annual depreciation rate as a decimal (e.g., 0.15 = 15% per year)
   */
  async getDepreciationRate(itemId: string): Promise<{
    rate: number;
    trend: 'appreciating' | 'depreciating' | 'stable';
    dataPoints: number;
  }> {
    const history = await this.getValuationHistory(itemId);

    if (history.length < 2) {
      return { rate: 0, trend: 'stable', dataPoints: history.length };
    }

    // Get oldest and newest valuations
    const oldest = history[history.length - 1];
    const newest = history[0];

    const oldValue = parseFloat(oldest.value);
    const newValue = parseFloat(newest.value);

    // Calculate time difference in years
    const timeDiffMs =
      new Date(newest.valuedAt).getTime() - new Date(oldest.valuedAt).getTime();
    const timeDiffYears = timeDiffMs / (1000 * 60 * 60 * 24 * 365);

    if (timeDiffYears < 0.01) {
      // Less than ~4 days
      return { rate: 0, trend: 'stable', dataPoints: history.length };
    }

    // Calculate annual rate of change
    const totalChange = (newValue - oldValue) / oldValue;
    const annualRate = totalChange / timeDiffYears;

    let trend: 'appreciating' | 'depreciating' | 'stable' = 'stable';
    if (annualRate > 0.02) trend = 'appreciating';
    else if (annualRate < -0.02) trend = 'depreciating';

    return {
      rate: Math.abs(annualRate),
      trend,
      dataPoints: history.length,
    };
  }

  /**
   * Get value trends for a user's entire portfolio
   */
  async getValueTrends(
    userId: string,
    options?: { months?: number }
  ): Promise<{
    currentTotal: number;
    previousTotal: number;
    change: number;
    changePercent: number;
    byCategory: Record<string, { current: number; previous: number }>;
    timeline: Array<{ date: string; value: number }>;
  }> {
    const months = options?.months || 12;
    const cutoffDate = new Date();
    cutoffDate.setMonth(cutoffDate.getMonth() - months);

    // Get all user items with their current values
    const userItems = await this.db.query.items.findMany({
      where: eq(items.userId, userId),
      with: {
        valuations: true,
      },
    });

    let currentTotal = 0;
    let previousTotal = 0;
    const byCategory: Record<string, { current: number; previous: number }> = {};

    for (const item of userItems) {
      const currentValue = parseFloat(item.currentValue?.toString() || item.value?.toString() || '0');
      currentTotal += currentValue;

      const category = item.category || 'Uncategorized';
      if (!byCategory[category]) {
        byCategory[category] = { current: 0, previous: 0 };
      }
      byCategory[category].current += currentValue;

      // Find the oldest valuation within our timeframe for previous value
      const itemValuations = item.valuations || [];
      if (itemValuations.length > 0) {
        const oldestValuation = itemValuations[itemValuations.length - 1];
        const previousValue = parseFloat(oldestValuation.value);
        previousTotal += previousValue;
        byCategory[category].previous += previousValue;
      } else {
        // No valuations, use current value as previous
        previousTotal += currentValue;
        byCategory[category].previous += currentValue;
      }
    }

    const change = currentTotal - previousTotal;
    const changePercent = previousTotal > 0 ? (change / previousTotal) * 100 : 0;

    // Build timeline (simplified - monthly snapshots)
    const timeline: Array<{ date: string; value: number }> = [];
    const now = new Date();
    for (let i = months; i >= 0; i--) {
      const date = new Date(now);
      date.setMonth(date.getMonth() - i);
      // For now, interpolate between previous and current
      const progress = (months - i) / months;
      const value = previousTotal + (currentTotal - previousTotal) * progress;
      timeline.push({
        date: date.toISOString().slice(0, 7), // YYYY-MM format
        value: Math.round(value * 100) / 100,
      });
    }

    return {
      currentTotal: Math.round(currentTotal * 100) / 100,
      previousTotal: Math.round(previousTotal * 100) / 100,
      change: Math.round(change * 100) / 100,
      changePercent: Math.round(changePercent * 100) / 100,
      byCategory,
      timeline,
    };
  }

  /**
   * Get items that have appreciated the most
   */
  async getTopAppreciating(
    userId: string,
    limit: number = 10
  ): Promise<
    Array<{
      item: typeof items.$inferSelect;
      originalValue: number;
      currentValue: number;
      changePercent: number;
    }>
  > {
    const userItems = await this.db.query.items.findMany({
      where: eq(items.userId, userId),
      with: {
        valuations: {
          orderBy: desc(valuations.valuedAt),
        },
      },
    });

    const itemsWithChange = userItems
      .filter((item) => item.valuations && item.valuations.length >= 2)
      .map((item) => {
        const valuationList = item.valuations || [];
        const oldest = valuationList[valuationList.length - 1];
        const newest = valuationList[0];

        const originalValue = parseFloat(oldest.value);
        const currentValue = parseFloat(newest.value);
        const changePercent =
          originalValue > 0 ? ((currentValue - originalValue) / originalValue) * 100 : 0;

        return {
          item,
          originalValue,
          currentValue,
          changePercent,
        };
      })
      .sort((a, b) => b.changePercent - a.changePercent)
      .slice(0, limit);

    return itemsWithChange;
  }

  /**
   * Get items that have depreciated the most
   */
  async getTopDepreciating(
    userId: string,
    limit: number = 10
  ): Promise<
    Array<{
      item: typeof items.$inferSelect;
      originalValue: number;
      currentValue: number;
      changePercent: number;
    }>
  > {
    const appreciating = await this.getTopAppreciating(userId, 1000);
    return appreciating
      .filter((i) => i.changePercent < 0)
      .sort((a, b) => a.changePercent - b.changePercent)
      .slice(0, limit);
  }

  /**
   * Get total portfolio value for a user
   */
  async getTotalPortfolioValue(userId: string): Promise<{
    total: number;
    itemCount: number;
    averageValue: number;
    highestValue: { item: typeof items.$inferSelect; value: number } | null;
  }> {
    const userItems = await this.db.query.items.findMany({
      where: eq(items.userId, userId),
    });

    let total = 0;
    let highestValue: { item: typeof items.$inferSelect; value: number } | null = null;

    for (const item of userItems) {
      const value = parseFloat(item.currentValue?.toString() || item.value?.toString() || '0');
      total += value;

      if (!highestValue || value > highestValue.value) {
        highestValue = { item, value };
      }
    }

    return {
      total: Math.round(total * 100) / 100,
      itemCount: userItems.length,
      averageValue:
        userItems.length > 0 ? Math.round((total / userItems.length) * 100) / 100 : 0,
      highestValue,
    };
  }
}
