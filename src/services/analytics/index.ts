import { Database } from '@/db/client';
import { locations, items, itemHistory } from '@/db/schema';
import { eq } from 'drizzle-orm';
import { differenceInMonths, differenceInDays, subMonths, startOfMonth } from 'date-fns';

/**
 * Cost threshold for long-term storage alerts (days)
 */
const LONG_TERM_STORAGE_THRESHOLD = 180; // 6 months

/**
 * Time range enum for trend analysis
 */
export type TimeRange = '1M' | '3M' | '6M' | '12M' | 'ALL';

/**
 * Analytics Service
 *
 * Phase 3: Cost tracking and storage analytics
 * Calculates storage costs, item value, and storage duration metrics
 */
export class AnalyticsService {
  constructor(private db: Database) {}

  // ========================================
  // Cost Analytics
  // ========================================

  /**
   * Calculate total monthly costs across all locations
   */
  async getMonthlyStorageCosts(userId: string): Promise<{
    total: number;
    byLocation: Array<{
      locationId: string;
      locationName: string;
      locationType: string;
      monthlyCost: number;
      costStartDate: string | null;
      monthsActive: number;
      cumulativeCost: number;
    }>;
  }> {
    const userLocations = await this.db.query.locations.findMany({
      where: eq(locations.userId, userId),
    });

    const byLocation = userLocations
      .filter((l) => l.monthlyCost && parseFloat(l.monthlyCost) > 0)
      .map((l) => {
        const monthlyCost = parseFloat(l.monthlyCost || '0');
        const monthsActive = l.costStartDate
          ? differenceInMonths(new Date(), new Date(l.costStartDate))
          : 0;
        const cumulativeCost = monthsActive * monthlyCost;

        return {
          locationId: l.id,
          locationName: l.name,
          locationType: l.type,
          monthlyCost,
          costStartDate: l.costStartDate,
          monthsActive,
          cumulativeCost,
        };
      });

    const total = byLocation.reduce((sum, l) => sum + l.monthlyCost, 0);

    return { total, byLocation };
  }

  /**
   * Get cost breakdown by location type
   */
  async getCostsByLocationType(userId: string): Promise<{
    byType: Array<{
      type: string;
      count: number;
      monthlyTotal: number;
      percentage: number;
    }>;
  }> {
    const { total, byLocation } = await this.getMonthlyStorageCosts(userId);

    const typeMap = byLocation.reduce(
      (acc, l) => {
        if (!acc[l.locationType]) {
          acc[l.locationType] = { count: 0, monthlyTotal: 0 };
        }
        acc[l.locationType].count++;
        acc[l.locationType].monthlyTotal += l.monthlyCost;
        return acc;
      },
      {} as Record<string, { count: number; monthlyTotal: number }>
    );

    const byType = Object.entries(typeMap).map(([type, data]) => ({
      type,
      count: data.count,
      monthlyTotal: data.monthlyTotal,
      percentage: total > 0 ? (data.monthlyTotal / total) * 100 : 0,
    }));

    return { byType };
  }

  /**
   * Get cost trends over time
   */
  async getCostTrends(
    userId: string,
    range: TimeRange
  ): Promise<{
    months: Array<{
      month: string;
      totalCost: number;
      locationsWithCost: number;
    }>;
  }> {
    const rangeMonths = range === 'ALL' ? 120 : parseInt(range.replace('M', ''));

    const userLocations = await this.db.query.locations.findMany({
      where: eq(locations.userId, userId),
    });

    // Generate monthly data points
    const months: Array<{ month: string; totalCost: number; locationsWithCost: number }> = [];

    for (let i = 0; i < rangeMonths; i++) {
      const monthDate = subMonths(new Date(), rangeMonths - i - 1);
      const monthStart = startOfMonth(monthDate);
      const monthKey = monthStart.toISOString().slice(0, 7); // "YYYY-MM"

      let totalCost = 0;
      let locationsWithCost = 0;

      userLocations.forEach((l) => {
        if (!l.monthlyCost || !l.costStartDate) return;

        const costStart = new Date(l.costStartDate);
        if (costStart <= monthStart) {
          totalCost += parseFloat(l.monthlyCost);
          locationsWithCost++;
        }
      });

      months.push({
        month: monthKey,
        totalCost,
        locationsWithCost,
      });
    }

    return { months };
  }

  // ========================================
  // Storage Duration Analytics
  // ========================================

  /**
   * Get items stored for extended periods with cost alerts
   */
  async getLongTermStorageItems(userId: string): Promise<{
    items: Array<{
      itemId: string;
      itemName: string;
      locationId: string | null;
      locationName: string | null;
      daysInStorage: number;
      estimatedCost: number;
      state: string;
    }>;
    totalItemsInStorage: number;
    alertCount: number;
  }> {
    const userItems = await this.db.query.items.findMany({
      where: eq(items.userId, userId),
      with: {
        currentLocation: true,
      },
    });

    const longTermItems = [];
    let alertCount = 0;

    for (const item of userItems) {
      // Calculate storage duration from history
      const history = await this.db.query.itemHistory.findMany({
        where: eq(itemHistory.itemId, item.id),
        orderBy: (history, { asc }) => [asc(history.createdAt)],
      });

      // Find when item entered storage (STORED state or moved to storage_unit)
      const storageEvent = history.find(
        (h) =>
          h.newState === 'STORED' ||
          (h.eventType === 'moved' && item.currentLocation?.type === 'storage_unit')
      );

      if (!storageEvent) continue;

      const daysInStorage = differenceInDays(new Date(), new Date(storageEvent.createdAt));

      // Calculate estimated storage cost
      const monthlyCost = item.currentLocation?.monthlyCost
        ? parseFloat(item.currentLocation.monthlyCost)
        : 0;
      const estimatedCost = (daysInStorage / 30) * monthlyCost;

      if (daysInStorage >= LONG_TERM_STORAGE_THRESHOLD) {
        alertCount++;
      }

      longTermItems.push({
        itemId: item.id,
        itemName: item.name,
        locationId: item.currentLocationId,
        locationName: item.currentLocation?.name || null,
        daysInStorage,
        estimatedCost,
        state: item.state || 'UNKNOWN',
      });
    }

    // Sort by days in storage (descending)
    longTermItems.sort((a, b) => b.daysInStorage - a.daysInStorage);

    return {
      items: longTermItems,
      totalItemsInStorage: longTermItems.length,
      alertCount,
    };
  }

  /**
   * Get average storage duration by category
   */
  async getStorageDurationByCategory(userId: string): Promise<{
    categories: Array<{
      category: string;
      itemCount: number;
      avgDaysInStorage: number;
    }>;
  }> {
    const userItems = await this.db.query.items.findMany({
      where: eq(items.userId, userId),
      with: {
        currentLocation: true,
      },
    });

    const categoryMap = new Map<string, { totalDays: number; count: number }>();

    for (const item of userItems) {
      if (item.state !== 'STORED' && item.currentLocation?.type !== 'storage_unit') {
        continue;
      }

      const history = await this.db.query.itemHistory.findMany({
        where: eq(itemHistory.itemId, item.id),
        orderBy: (history, { asc }) => [asc(history.createdAt)],
      });

      const storageEvent = history.find(
        (h) =>
          h.newState === 'STORED' ||
          (h.eventType === 'moved' && item.currentLocation?.type === 'storage_unit')
      );

      if (!storageEvent) continue;

      const daysInStorage = differenceInDays(new Date(), new Date(storageEvent.createdAt));
      const category = item.category || 'Uncategorized';

      const existing = categoryMap.get(category) || { totalDays: 0, count: 0 };
      categoryMap.set(category, {
        totalDays: existing.totalDays + daysInStorage,
        count: existing.count + 1,
      });
    }

    const categories = Array.from(categoryMap.entries()).map(([category, data]) => ({
      category,
      itemCount: data.count,
      avgDaysInStorage: Math.round(data.totalDays / data.count),
    }));

    categories.sort((a, b) => b.avgDaysInStorage - a.avgDaysInStorage);

    return { categories };
  }

  // ========================================
  // Net Worth / Total Value
  // ========================================

  /**
   * Calculate total value of all items
   */
  async getTotalValue(userId: string): Promise<{
    totalValue: number;
    totalPurchasePrice: number;
    totalCurrentValue: number;
    itemCount: number;
    byLocation: Array<{
      locationId: string | null;
      locationName: string | null;
      itemCount: number;
      totalValue: number;
    }>;
    byCategory: Array<{
      category: string;
      itemCount: number;
      totalValue: number;
      percentage: number;
    }>;
  }> {
    const userItems = await this.db.query.items.findMany({
      where: eq(items.userId, userId),
      with: {
        currentLocation: true,
      },
    });

    let totalValue = 0;
    let totalPurchasePrice = 0;
    let totalCurrentValue = 0;

    const locationMap = new Map<
      string | null,
      { name: string | null; value: number; count: number }
    >();
    const categoryMap = new Map<string, { value: number; count: number }>();

    userItems.forEach((item) => {
      const itemValue = parseFloat(item.value || '0');
      const purchasePrice = parseFloat(item.purchasePrice || '0');
      const currentValue = parseFloat(item.currentValue || '0');

      totalValue += itemValue;
      totalPurchasePrice += purchasePrice;
      totalCurrentValue += currentValue;

      // By location
      const locationKey = item.currentLocationId || null;
      const locationData = locationMap.get(locationKey) || {
        name: item.currentLocation?.name || null,
        value: 0,
        count: 0,
      };
      locationMap.set(locationKey, {
        ...locationData,
        value: locationData.value + itemValue,
        count: locationData.count + 1,
      });

      // By category
      const category = item.category || 'Uncategorized';
      const catData = categoryMap.get(category) || { value: 0, count: 0 };
      categoryMap.set(category, {
        value: catData.value + itemValue,
        count: catData.count + 1,
      });
    });

    const byLocation = Array.from(locationMap.entries()).map(([locationId, data]) => ({
      locationId,
      locationName: data.name,
      itemCount: data.count,
      totalValue: data.value,
    }));

    const byCategory = Array.from(categoryMap.entries())
      .map(([category, data]) => ({
        category,
        itemCount: data.count,
        totalValue: data.value,
        percentage: totalValue > 0 ? (data.value / totalValue) * 100 : 0,
      }))
      .sort((a, b) => b.totalValue - a.totalValue);

    return {
      totalValue,
      totalPurchasePrice,
      totalCurrentValue,
      itemCount: userItems.length,
      byLocation,
      byCategory,
    };
  }

  /**
   * Cost efficiency: Total value vs cumulative storage costs
   */
  async getCostEfficiency(userId: string): Promise<{
    totalItemValue: number;
    totalCumulativeCost: number;
    efficiencyRatio: number;
    recommendation: string;
  }> {
    const { totalValue } = await this.getTotalValue(userId);
    const { byLocation } = await this.getMonthlyStorageCosts(userId);

    const totalCumulativeCost = byLocation.reduce((sum, l) => sum + l.cumulativeCost, 0);
    const efficiencyRatio = totalValue > 0 ? (totalCumulativeCost / totalValue) * 100 : 0;

    let recommendation = '';
    if (efficiencyRatio > 50) {
      recommendation = 'High cost-to-value ratio. Consider selling or donating low-value items.';
    } else if (efficiencyRatio > 25) {
      recommendation = 'Moderate storage costs. Review items stored for 6+ months.';
    } else {
      recommendation = 'Efficient storage usage relative to item value.';
    }

    return {
      totalItemValue: totalValue,
      totalCumulativeCost,
      efficiencyRatio,
      recommendation,
    };
  }
}
