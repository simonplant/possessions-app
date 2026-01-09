/**
 * InsuranceService Integration Tests
 *
 * Tests real database interactions for insurance policy management.
 * Requires test database to be set up: npm run test:db:setup
 */

import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import { InsuranceService } from '@/services/insurance';
import * as schema from '@/db/schema';
import { users, items, properties, insurancePolicies, itemInsurance } from '@/db/schema';
import { eq } from 'drizzle-orm';

describe('InsuranceService', () => {
  let db: ReturnType<typeof drizzle<typeof schema>>;
  let connection: ReturnType<typeof postgres>;
  let insuranceService: InsuranceService;
  let testUserId: string;
  let testPropertyId: string;
  let testItemId: string;
  let testItem2Id: string;

  beforeAll(async () => {
    connection = postgres(process.env.DATABASE_URL!, { max: 1 });
    db = drizzle(connection, { schema });
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    insuranceService = new InsuranceService(db as any);
  });

  afterAll(async () => {
    await connection.end();
  });

  beforeEach(async () => {
    // Clean up test data in order (respecting foreign keys)
    await db.delete(itemInsurance);
    await db.delete(insurancePolicies);
    await db.delete(items);
    await db.delete(properties);
    await db.delete(users);

    // Create test user
    testUserId = `test-user-${Date.now()}`;
    await db.insert(users).values({
      id: testUserId,
      email: `test-${Date.now()}@example.com`,
      name: 'Test User',
    });

    // Create test property
    const [property] = await db
      .insert(properties)
      .values({
        userId: testUserId,
        name: 'Test Home',
        type: 'home',
      })
      .returning();
    testPropertyId = property.id;

    // Create test items
    const [item1] = await db
      .insert(items)
      .values({
        userId: testUserId,
        name: 'Expensive Watch',
        category: 'Jewelry',
        currentPropertyId: testPropertyId,
        currentValue: '5000.00',
        state: 'ACTIVE',
      })
      .returning();
    testItemId = item1.id;

    const [item2] = await db
      .insert(items)
      .values({
        userId: testUserId,
        name: 'Laptop',
        category: 'Electronics',
        currentPropertyId: testPropertyId,
        currentValue: '2000.00',
        state: 'ACTIVE',
      })
      .returning();
    testItem2Id = item2.id;
  });

  describe('Policy CRUD Operations', () => {
    describe('createPolicy', () => {
      it('should create a basic policy', async () => {
        const policy = await insuranceService.createPolicy(testUserId, {
          name: 'Home Insurance',
        });

        expect(policy).toBeDefined();
        expect(policy.name).toBe('Home Insurance');
        expect(policy.userId).toBe(testUserId);
      });

      it('should create a policy with full details', async () => {
        const policy = await insuranceService.createPolicy(testUserId, {
          name: 'Homeowners Policy',
          provider: 'State Farm',
          policyNumber: 'HO-12345',
          coverageAmount: 500000,
          deductible: 1000,
          premiumMonthly: 150,
          startDate: '2024-01-01',
          renewalDate: '2025-01-01',
          notes: 'Annual policy',
        });

        expect(policy.provider).toBe('State Farm');
        expect(policy.policyNumber).toBe('HO-12345');
        expect(policy.coverageAmount).toBe('500000.00');
        expect(policy.deductible).toBe('1000.00');
        expect(policy.premiumMonthly).toBe('150.00');
      });
    });

    describe('getUserPolicies', () => {
      it('should return empty array when user has no policies', async () => {
        const policies = await insuranceService.getUserPolicies(testUserId);
        expect(policies).toEqual([]);
      });

      it('should return all user policies', async () => {
        await insuranceService.createPolicy(testUserId, { name: 'Policy 1' });
        await insuranceService.createPolicy(testUserId, { name: 'Policy 2' });

        const policies = await insuranceService.getUserPolicies(testUserId);

        expect(policies.length).toBe(2);
        expect(policies.map((p) => p.name).sort()).toEqual(['Policy 1', 'Policy 2']);
      });

      it('should not return other users policies', async () => {
        // Create another user
        const otherUserId = `other-user-${Date.now()}`;
        await db.insert(users).values({
          id: otherUserId,
          email: `other-${Date.now()}@example.com`,
          name: 'Other User',
        });

        await insuranceService.createPolicy(testUserId, { name: 'My Policy' });
        await insuranceService.createPolicy(otherUserId, { name: 'Other Policy' });

        const policies = await insuranceService.getUserPolicies(testUserId);

        expect(policies.length).toBe(1);
        expect(policies[0].name).toBe('My Policy');
      });
    });

    describe('getPolicy', () => {
      it('should return null for non-existent policy', async () => {
        const policy = await insuranceService.getPolicy(
          '00000000-0000-0000-0000-000000000000',
          testUserId
        );
        expect(policy).toBeNull();
      });

      it('should return policy with covered items', async () => {
        const created = await insuranceService.createPolicy(testUserId, {
          name: 'Full Coverage',
        });

        await insuranceService.assignItemToPolicy({
          itemId: testItemId,
          policyId: created.id,
          coveredValue: 4500,
        });

        const policy = await insuranceService.getPolicy(created.id, testUserId);

        expect(policy).toBeDefined();
        expect(policy!.name).toBe('Full Coverage');
        expect(policy!.coveredItems.length).toBe(1);
        expect(policy!.coveredItems[0].item.name).toBe('Expensive Watch');
      });
    });

    describe('updatePolicy', () => {
      it('should update policy fields', async () => {
        const created = await insuranceService.createPolicy(testUserId, {
          name: 'Original Name',
          provider: 'Original Provider',
        });

        const updated = await insuranceService.updatePolicy(created.id, testUserId, {
          name: 'Updated Name',
          provider: 'New Provider',
          coverageAmount: 100000,
        });

        expect(updated).toBeDefined();
        expect(updated!.name).toBe('Updated Name');
        expect(updated!.provider).toBe('New Provider');
        expect(updated!.coverageAmount).toBe('100000.00');
      });

      it('should return null when updating non-existent policy', async () => {
        const result = await insuranceService.updatePolicy(
          '00000000-0000-0000-0000-000000000000',
          testUserId,
          { name: 'Test' }
        );
        expect(result).toBeNull();
      });
    });

    describe('deletePolicy', () => {
      it('should delete a policy', async () => {
        const policy = await insuranceService.createPolicy(testUserId, {
          name: 'To Delete',
        });

        const result = await insuranceService.deletePolicy(policy.id, testUserId);

        expect(result).toBe(true);

        const policies = await insuranceService.getUserPolicies(testUserId);
        expect(policies.length).toBe(0);
      });
    });
  });

  describe('Item-Policy Assignment', () => {
    let testPolicyId: string;

    beforeEach(async () => {
      const policy = await insuranceService.createPolicy(testUserId, {
        name: 'Test Policy',
      });
      testPolicyId = policy.id;
    });

    describe('assignItemToPolicy', () => {
      it('should assign an item to a policy', async () => {
        const assignment = await insuranceService.assignItemToPolicy({
          itemId: testItemId,
          policyId: testPolicyId,
        });

        expect(assignment).toBeDefined();
        expect(assignment.itemId).toBe(testItemId);
        expect(assignment.policyId).toBe(testPolicyId);
      });

      it('should assign with covered value and rider flag', async () => {
        const assignment = await insuranceService.assignItemToPolicy({
          itemId: testItemId,
          policyId: testPolicyId,
          coveredValue: 4500,
          riderRequired: true,
          notes: 'Requires scheduled rider',
        });

        expect(assignment.coveredValue).toBe('4500.00');
        expect(assignment.riderRequired).toBe(true);
        expect(assignment.notes).toBe('Requires scheduled rider');
      });

      it('should update existing assignment instead of creating duplicate', async () => {
        // First assignment
        await insuranceService.assignItemToPolicy({
          itemId: testItemId,
          policyId: testPolicyId,
          coveredValue: 4000,
        });

        // Second assignment should update
        const updated = await insuranceService.assignItemToPolicy({
          itemId: testItemId,
          policyId: testPolicyId,
          coveredValue: 5000,
          riderRequired: true,
        });

        expect(updated.coveredValue).toBe('5000.00');
        expect(updated.riderRequired).toBe(true);

        // Verify only one assignment exists
        const policy = await insuranceService.getPolicy(testPolicyId, testUserId);
        expect(policy!.coveredItems.length).toBe(1);
      });
    });

    describe('removeItemFromPolicy', () => {
      it('should remove item from policy', async () => {
        await insuranceService.assignItemToPolicy({
          itemId: testItemId,
          policyId: testPolicyId,
        });

        const result = await insuranceService.removeItemFromPolicy(testItemId, testPolicyId);

        expect(result).toBe(true);

        const policy = await insuranceService.getPolicy(testPolicyId, testUserId);
        expect(policy!.coveredItems.length).toBe(0);
      });
    });

    describe('getItemPolicies', () => {
      it('should return all policies covering an item', async () => {
        const policy2 = await insuranceService.createPolicy(testUserId, {
          name: 'Policy 2',
        });

        await insuranceService.assignItemToPolicy({
          itemId: testItemId,
          policyId: testPolicyId,
          coveredValue: 4000,
        });
        await insuranceService.assignItemToPolicy({
          itemId: testItemId,
          policyId: policy2.id,
          coveredValue: 1000,
        });

        const policies = await insuranceService.getItemPolicies(testItemId);

        expect(policies.length).toBe(2);
        expect(policies.map((p) => p.policy.name).sort()).toEqual(['Policy 2', 'Test Policy']);
      });
    });
  });

  describe('Coverage Analysis', () => {
    describe('getCoverageGaps', () => {
      it('should return items without insurance coverage', async () => {
        const gaps = await insuranceService.getCoverageGaps(testUserId, { minValue: 100 });

        expect(gaps.length).toBe(2); // Both test items are uncovered
        expect(gaps.map((i) => i.name).sort()).toEqual(['Expensive Watch', 'Laptop']);
      });

      it('should filter by minimum value', async () => {
        // Update one item to have low value
        await db.update(items).set({ currentValue: '50.00' }).where(eq(items.id, testItem2Id));

        const gaps = await insuranceService.getCoverageGaps(testUserId, { minValue: 100 });

        expect(gaps.length).toBe(1);
        expect(gaps[0].name).toBe('Expensive Watch');
      });

      it('should exclude covered items', async () => {
        const policy = await insuranceService.createPolicy(testUserId, {
          name: 'Coverage Policy',
        });

        await insuranceService.assignItemToPolicy({
          itemId: testItemId,
          policyId: policy.id,
        });

        const gaps = await insuranceService.getCoverageGaps(testUserId, { minValue: 100 });

        expect(gaps.length).toBe(1);
        expect(gaps[0].name).toBe('Laptop');
      });
    });

    describe('calculateReplacementCost', () => {
      it('should calculate total replacement cost', async () => {
        const result = await insuranceService.calculateReplacementCost(testUserId);

        expect(result.total).toBe(7000); // 5000 + 2000
        expect(result.covered).toBe(0);
        expect(result.uncovered).toBe(7000);
        expect(result.coveragePercent).toBe(0);
      });

      it('should calculate coverage percentage', async () => {
        const policy = await insuranceService.createPolicy(testUserId, {
          name: 'Coverage Policy',
        });

        await insuranceService.assignItemToPolicy({
          itemId: testItemId,
          policyId: policy.id,
          coveredValue: 5000,
        });

        const result = await insuranceService.calculateReplacementCost(testUserId);

        expect(result.total).toBe(7000);
        expect(result.covered).toBe(5000);
        expect(result.uncovered).toBe(2000);
        expect(result.coveragePercent).toBe(71); // 5000/7000 ≈ 71%
      });

      it('should calculate breakdown by property', async () => {
        const result = await insuranceService.calculateReplacementCost(testUserId);

        expect(result.byProperty).toBeDefined();
        expect(result.byProperty['Test Home']).toBeDefined();
        expect(result.byProperty['Test Home'].total).toBe(7000);
      });
    });
  });

  describe('Report Generation', () => {
    describe('generateInventoryReport', () => {
      it('should generate basic inventory report', async () => {
        const report = await insuranceService.generateInventoryReport(testUserId);

        expect(report.generatedAt).toBeDefined();
        expect(report.totalItems).toBe(2);
        expect(report.totalValue).toBe(7000);
        expect(report.items.length).toBe(2);
      });

      it('should include item details in report', async () => {
        const report = await insuranceService.generateInventoryReport(testUserId);

        const watch = report.items.find((i) => i.name === 'Expensive Watch');
        expect(watch).toBeDefined();
        expect(watch!.category).toBe('Jewelry');
        expect(watch!.value).toBe(5000);
        expect(watch!.insuranceStatus).toBe('uncovered');
      });

      it('should filter by property', async () => {
        // Create another property with an item
        const [otherProperty] = await db
          .insert(properties)
          .values({
            userId: testUserId,
            name: 'Other Property',
            type: 'storage_unit',
          })
          .returning();

        await db.insert(items).values({
          userId: testUserId,
          name: 'Stored Item',
          currentPropertyId: otherProperty.id,
          currentValue: '100.00',
          state: 'STORED',
        });

        const report = await insuranceService.generateInventoryReport(testUserId, {
          propertyId: testPropertyId,
        });

        expect(report.totalItems).toBe(2); // Only items in Test Home
      });

      it('should filter by category', async () => {
        const report = await insuranceService.generateInventoryReport(testUserId, {
          categoryFilter: 'Electronics',
        });

        expect(report.totalItems).toBe(1);
        expect(report.items[0].name).toBe('Laptop');
      });

      it('should filter by minimum value', async () => {
        const report = await insuranceService.generateInventoryReport(testUserId, {
          minValue: 3000,
        });

        expect(report.totalItems).toBe(1);
        expect(report.items[0].name).toBe('Expensive Watch');
      });

      it('should include summary by category', async () => {
        const report = await insuranceService.generateInventoryReport(testUserId);

        expect(report.summary.byCategory['Jewelry']).toBeDefined();
        expect(report.summary.byCategory['Jewelry'].count).toBe(1);
        expect(report.summary.byCategory['Jewelry'].value).toBe(5000);

        expect(report.summary.byCategory['Electronics']).toBeDefined();
        expect(report.summary.byCategory['Electronics'].count).toBe(1);
        expect(report.summary.byCategory['Electronics'].value).toBe(2000);
      });

      it('should show covered status for insured items', async () => {
        const policy = await insuranceService.createPolicy(testUserId, {
          name: 'Coverage',
        });
        await insuranceService.assignItemToPolicy({
          itemId: testItemId,
          policyId: policy.id,
        });

        const report = await insuranceService.generateInventoryReport(testUserId);

        const watch = report.items.find((i) => i.name === 'Expensive Watch');
        const laptop = report.items.find((i) => i.name === 'Laptop');

        expect(watch!.insuranceStatus).toBe('covered');
        expect(laptop!.insuranceStatus).toBe('uncovered');
      });
    });
  });
});
