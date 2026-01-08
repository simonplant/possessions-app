import { Database } from '@/db/client';
import { insurancePolicies, itemInsurance, items, properties } from '@/db/schema';
import { eq, and, gt, isNull, or } from 'drizzle-orm';

/**
 * Insurance Service
 * Handles insurance policy management and documentation generation
 * PRD Feature: FR-4.3 Insurance Documentation Workflow
 */
export class InsuranceService {
  constructor(private db: Database) {}

  // ========================================
  // Policy Management
  // ========================================

  /**
   * Create a new insurance policy
   */
  async createPolicy(
    userId: string,
    data: {
      name: string;
      provider?: string;
      policyNumber?: string;
      coverageAmount?: number;
      deductible?: number;
      premiumMonthly?: number;
      startDate?: string;
      renewalDate?: string;
      notes?: string;
    }
  ): Promise<typeof insurancePolicies.$inferSelect> {
    const [policy] = await this.db
      .insert(insurancePolicies)
      .values({
        userId,
        name: data.name,
        provider: data.provider,
        policyNumber: data.policyNumber,
        coverageAmount: data.coverageAmount?.toString(),
        deductible: data.deductible?.toString(),
        premiumMonthly: data.premiumMonthly?.toString(),
        startDate: data.startDate,
        renewalDate: data.renewalDate,
        notes: data.notes,
      })
      .returning();

    return policy;
  }

  /**
   * Get all policies for a user
   */
  async getUserPolicies(
    userId: string
  ): Promise<Array<typeof insurancePolicies.$inferSelect>> {
    return await this.db.query.insurancePolicies.findMany({
      where: eq(insurancePolicies.userId, userId),
    });
  }

  /**
   * Get a specific policy with its covered items
   */
  async getPolicy(
    policyId: string,
    userId: string
  ): Promise<
    | (typeof insurancePolicies.$inferSelect & {
        coveredItems: Array<{
          itemInsurance: typeof itemInsurance.$inferSelect;
          item: typeof items.$inferSelect;
        }>;
      })
    | null
  > {
    const policy = await this.db.query.insurancePolicies.findFirst({
      where: and(
        eq(insurancePolicies.id, policyId),
        eq(insurancePolicies.userId, userId)
      ),
      with: {
        itemInsurance: {
          with: {
            item: true,
          },
        },
      },
    });

    if (!policy) return null;

    return {
      ...policy,
      coveredItems: (policy.itemInsurance || []).map((ii) => ({
        itemInsurance: ii,
        item: ii.item,
      })),
    };
  }

  /**
   * Update a policy
   */
  async updatePolicy(
    policyId: string,
    userId: string,
    data: Partial<{
      name: string;
      provider: string;
      policyNumber: string;
      coverageAmount: number;
      deductible: number;
      premiumMonthly: number;
      startDate: string;
      renewalDate: string;
      notes: string;
    }>
  ): Promise<typeof insurancePolicies.$inferSelect | null> {
    const [updated] = await this.db
      .update(insurancePolicies)
      .set({
        ...data,
        coverageAmount: data.coverageAmount?.toString(),
        deductible: data.deductible?.toString(),
        premiumMonthly: data.premiumMonthly?.toString(),
        updatedAt: new Date(),
      })
      .where(
        and(eq(insurancePolicies.id, policyId), eq(insurancePolicies.userId, userId))
      )
      .returning();

    return updated || null;
  }

  /**
   * Delete a policy
   */
  async deletePolicy(policyId: string, userId: string): Promise<boolean> {
    const result = await this.db
      .delete(insurancePolicies)
      .where(
        and(eq(insurancePolicies.id, policyId), eq(insurancePolicies.userId, userId))
      );

    return true;
  }

  // ========================================
  // Item-Policy Assignment
  // ========================================

  /**
   * Assign an item to a policy
   */
  async assignItemToPolicy(params: {
    itemId: string;
    policyId: string;
    coveredValue?: number;
    riderRequired?: boolean;
    notes?: string;
  }): Promise<typeof itemInsurance.$inferSelect> {
    // Check if already assigned
    const existing = await this.db.query.itemInsurance.findFirst({
      where: and(
        eq(itemInsurance.itemId, params.itemId),
        eq(itemInsurance.policyId, params.policyId)
      ),
    });

    if (existing) {
      // Update existing assignment
      const [updated] = await this.db
        .update(itemInsurance)
        .set({
          coveredValue: params.coveredValue?.toString(),
          riderRequired: params.riderRequired,
          notes: params.notes,
        })
        .where(eq(itemInsurance.id, existing.id))
        .returning();

      return updated;
    }

    // Create new assignment
    const [assignment] = await this.db
      .insert(itemInsurance)
      .values({
        itemId: params.itemId,
        policyId: params.policyId,
        coveredValue: params.coveredValue?.toString(),
        riderRequired: params.riderRequired,
        notes: params.notes,
      })
      .returning();

    return assignment;
  }

  /**
   * Remove an item from a policy
   */
  async removeItemFromPolicy(itemId: string, policyId: string): Promise<boolean> {
    await this.db
      .delete(itemInsurance)
      .where(
        and(eq(itemInsurance.itemId, itemId), eq(itemInsurance.policyId, policyId))
      );

    return true;
  }

  /**
   * Get all policies covering a specific item
   */
  async getItemPolicies(
    itemId: string
  ): Promise<
    Array<{
      policy: typeof insurancePolicies.$inferSelect;
      coverage: typeof itemInsurance.$inferSelect;
    }>
  > {
    const coverages = await this.db.query.itemInsurance.findMany({
      where: eq(itemInsurance.itemId, itemId),
      with: {
        policy: true,
      },
    });

    return coverages.map((c) => ({
      policy: c.policy,
      coverage: c,
    }));
  }

  // ========================================
  // Coverage Analysis
  // ========================================

  /**
   * Get items that are not covered by any insurance
   */
  async getCoverageGaps(
    userId: string,
    options?: { minValue?: number }
  ): Promise<Array<typeof items.$inferSelect>> {
    const minValue = options?.minValue || 100;

    // Get all user items
    const userItems = await this.db.query.items.findMany({
      where: eq(items.userId, userId),
      with: {
        insurance: true,
      },
    });

    // Filter to items without insurance coverage and above min value
    return userItems.filter((item) => {
      const value = parseFloat(item.currentValue?.toString() || item.value?.toString() || '0');
      const hasCoverage = item.insurance && item.insurance.length > 0;
      return !hasCoverage && value >= minValue;
    });
  }

  /**
   * Calculate total replacement cost for all items
   */
  async calculateReplacementCost(userId: string): Promise<{
    total: number;
    covered: number;
    uncovered: number;
    coveragePercent: number;
    byProperty: Record<string, { total: number; covered: number }>;
  }> {
    const userItems = await this.db.query.items.findMany({
      where: eq(items.userId, userId),
      with: {
        insurance: true,
        currentProperty: true,
      },
    });

    let total = 0;
    let covered = 0;
    const byProperty: Record<string, { total: number; covered: number }> = {};

    for (const item of userItems) {
      const value = parseFloat(item.currentValue?.toString() || item.value?.toString() || '0');
      total += value;

      const propertyName = item.currentProperty?.name || 'No Property';
      if (!byProperty[propertyName]) {
        byProperty[propertyName] = { total: 0, covered: 0 };
      }
      byProperty[propertyName].total += value;

      if (item.insurance && item.insurance.length > 0) {
        // Use the covered value from insurance, or fall back to item value
        const coveredValue = item.insurance.reduce((sum, ins) => {
          return sum + parseFloat(ins.coveredValue?.toString() || value.toString());
        }, 0);
        covered += coveredValue;
        byProperty[propertyName].covered += coveredValue;
      }
    }

    return {
      total: Math.round(total * 100) / 100,
      covered: Math.round(covered * 100) / 100,
      uncovered: Math.round((total - covered) * 100) / 100,
      coveragePercent: total > 0 ? Math.round((covered / total) * 100) : 0,
      byProperty,
    };
  }

  // ========================================
  // Report Generation
  // ========================================

  /**
   * Generate inventory report data for insurance purposes
   */
  async generateInventoryReport(
    userId: string,
    options?: {
      propertyId?: string;
      categoryFilter?: string;
      minValue?: number;
      policyId?: string;
    }
  ): Promise<{
    generatedAt: string;
    totalItems: number;
    totalValue: number;
    items: Array<{
      name: string;
      description: string | null;
      category: string | null;
      value: number;
      purchaseDate: string | null;
      purchasePrice: number | null;
      condition: string | null;
      location: string;
      images: string[];
      serialNumber: string | null;
      insuranceStatus: 'covered' | 'uncovered';
    }>;
    summary: {
      byCategory: Record<string, { count: number; value: number }>;
      byLocation: Record<string, { count: number; value: number }>;
    };
  }> {
    // Build query conditions
    const whereConditions = [eq(items.userId, userId)];

    const userItems = await this.db.query.items.findMany({
      where: and(...whereConditions),
      with: {
        currentProperty: true,
        currentLocation: true,
        currentContainer: true,
        insurance: true,
      },
    });

    // Apply filters
    let filteredItems = userItems;

    if (options?.propertyId) {
      filteredItems = filteredItems.filter(
        (i) => i.currentPropertyId === options.propertyId
      );
    }

    if (options?.categoryFilter) {
      filteredItems = filteredItems.filter((i) => i.category === options.categoryFilter);
    }

    if (options?.minValue) {
      filteredItems = filteredItems.filter((i) => {
        const value = parseFloat(i.currentValue?.toString() || i.value?.toString() || '0');
        return value >= options.minValue!;
      });
    }

    if (options?.policyId) {
      filteredItems = filteredItems.filter((i) =>
        i.insurance?.some((ins) => ins.policyId === options.policyId)
      );
    }

    // Build report data
    let totalValue = 0;
    const byCategory: Record<string, { count: number; value: number }> = {};
    const byLocation: Record<string, { count: number; value: number }> = {};

    const reportItems = filteredItems.map((item) => {
      const value = parseFloat(item.currentValue?.toString() || item.value?.toString() || '0');
      totalValue += value;

      // Category summary
      const category = item.category || 'Uncategorized';
      if (!byCategory[category]) {
        byCategory[category] = { count: 0, value: 0 };
      }
      byCategory[category].count++;
      byCategory[category].value += value;

      // Location summary
      const location = [
        item.currentProperty?.name,
        item.currentLocation?.name,
        item.currentContainer?.name,
      ]
        .filter(Boolean)
        .join(' > ') || 'Unknown';

      if (!byLocation[location]) {
        byLocation[location] = { count: 0, value: 0 };
      }
      byLocation[location].count++;
      byLocation[location].value += value;

      return {
        name: item.name,
        description: item.description,
        category: item.category,
        value,
        purchaseDate: item.purchaseDate,
        purchasePrice: item.purchasePrice ? parseFloat(item.purchasePrice) : null,
        condition: (item.aiExtractedData?.condition as string) || null,
        location,
        images: (item.images as string[]) || [],
        serialNumber: (item.aiExtractedData?.serialNumber as string) || null,
        insuranceStatus:
          item.insurance && item.insurance.length > 0
            ? ('covered' as const)
            : ('uncovered' as const),
      };
    });

    return {
      generatedAt: new Date().toISOString(),
      totalItems: reportItems.length,
      totalValue: Math.round(totalValue * 100) / 100,
      items: reportItems,
      summary: {
        byCategory,
        byLocation,
      },
    };
  }
}
