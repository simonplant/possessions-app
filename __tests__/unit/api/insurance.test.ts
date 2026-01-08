/**
 * Insurance API Route Unit Tests
 *
 * Tests API routes with mocked services and authentication.
 */

import { NextRequest } from 'next/server';

// Create mock services
const mockInsuranceService = {
  getUserPolicies: jest.fn(),
  createPolicy: jest.fn(),
  getPolicy: jest.fn(),
  updatePolicy: jest.fn(),
  deletePolicy: jest.fn(),
  assignItemToPolicy: jest.fn(),
  removeItemFromPolicy: jest.fn(),
  generateInventoryReport: jest.fn(),
  getCoverageGaps: jest.fn(),
  calculateReplacementCost: jest.fn(),
};

const mockInventoryService = {
  getItem: jest.fn(),
};

// Mock auth
jest.mock('@/lib/auth/config', () => ({
  auth: jest.fn(),
}));

// Mock service factory - must return the mock inline to avoid hoisting issues
jest.mock('@/lib/service-factory', () => ({
  ServiceFactory: {
    getInstance: jest.fn().mockReturnValue({
      getInsuranceService: jest.fn().mockReturnValue({
        getUserPolicies: jest.fn(),
        createPolicy: jest.fn(),
        getPolicy: jest.fn(),
        updatePolicy: jest.fn(),
        deletePolicy: jest.fn(),
        assignItemToPolicy: jest.fn(),
        removeItemFromPolicy: jest.fn(),
        generateInventoryReport: jest.fn(),
        getCoverageGaps: jest.fn(),
        calculateReplacementCost: jest.fn(),
      }),
      getInventoryService: jest.fn().mockReturnValue({
        getItem: jest.fn(),
      }),
    }),
  },
}));

import { auth } from '@/lib/auth/config';
import { ServiceFactory } from '@/lib/service-factory';
import { GET as getPolicies, POST as createPolicy } from '@/app/api/insurance/policies/route';
import {
  GET as getPolicy,
  PATCH as updatePolicy,
  DELETE as deletePolicy,
} from '@/app/api/insurance/policies/[id]/route';
import {
  POST as assignItem,
  DELETE as removeItem,
} from '@/app/api/insurance/policies/[id]/items/route';
import { GET as getReport } from '@/app/api/insurance/report/route';
import { GET as getCoverageGaps } from '@/app/api/insurance/coverage-gaps/route';

// Get references to the mocked services after import
const mockedServiceFactory = jest.mocked(ServiceFactory);
const getMockedInsuranceService = () => mockedServiceFactory.getInstance().getInsuranceService();
const getMockedInventoryService = () => mockedServiceFactory.getInstance().getInventoryService();

describe('Insurance API', () => {
  const mockUserId = 'test-user-123';
  const mockPolicyId = 'test-policy-456';
  const mockItemId = 'test-item-789';

  beforeEach(() => {
    jest.clearAllMocks();
    (auth as jest.Mock).mockResolvedValue({
      user: { id: mockUserId },
    });
  });

  describe('GET /api/insurance/policies', () => {
    it('should return 401 when not authenticated', async () => {
      (auth as jest.Mock).mockResolvedValue(null);

      const request = new NextRequest('http://localhost/api/insurance/policies');
      const response = await getPolicies(request);

      expect(response.status).toBe(401);
    });

    it('should return user policies', async () => {
      (getMockedInsuranceService().getUserPolicies as jest.Mock).mockResolvedValue([
        { id: 'policy-1', name: 'Home Insurance' },
        { id: 'policy-2', name: 'Renters Insurance' },
      ]);

      const request = new NextRequest('http://localhost/api/insurance/policies');
      const response = await getPolicies(request);

      expect(response.status).toBe(200);
      const data = await response.json();
      expect(data.policies).toHaveLength(2);
    });
  });

  describe('POST /api/insurance/policies', () => {
    it('should return 400 when name is missing', async () => {
      const request = new NextRequest('http://localhost/api/insurance/policies', {
        method: 'POST',
        body: JSON.stringify({ provider: 'Test Provider' }),
      });

      const response = await createPolicy(request);

      expect(response.status).toBe(400);
      const data = await response.json();
      expect(data.error).toContain('name');
    });

    it('should create policy successfully', async () => {
      (getMockedInsuranceService().createPolicy as jest.Mock).mockResolvedValue({
        id: 'new-policy-id',
        name: 'New Policy',
        provider: 'State Farm',
      });

      const request = new NextRequest('http://localhost/api/insurance/policies', {
        method: 'POST',
        body: JSON.stringify({
          name: 'New Policy',
          provider: 'State Farm',
          coverageAmount: '500000',
        }),
      });

      const response = await createPolicy(request);

      expect(response.status).toBe(201);
      const data = await response.json();
      expect(data.policy.name).toBe('New Policy');
    });
  });

  describe('GET /api/insurance/policies/[id]', () => {
    it('should return 404 when policy not found', async () => {
      (getMockedInsuranceService().getPolicy as jest.Mock).mockResolvedValue(null);

      const request = new NextRequest('http://localhost/api/insurance/policies/test-id');
      const response = await getPolicy(request, { params: Promise.resolve({ id: mockPolicyId }) });

      expect(response.status).toBe(404);
    });

    it('should return policy with covered items', async () => {
      (getMockedInsuranceService().getPolicy as jest.Mock).mockResolvedValue({
        id: mockPolicyId,
        name: 'Home Insurance',
        coveredItems: [
          { item: { id: 'item-1', name: 'Watch' }, itemInsurance: { coveredValue: '5000.00' } },
        ],
      });

      const request = new NextRequest('http://localhost/api/insurance/policies/test-id');
      const response = await getPolicy(request, { params: Promise.resolve({ id: mockPolicyId }) });

      expect(response.status).toBe(200);
      const data = await response.json();
      expect(data.policy.coveredItems).toHaveLength(1);
    });
  });

  describe('PATCH /api/insurance/policies/[id]', () => {
    it('should return 404 when updating non-existent policy', async () => {
      (getMockedInsuranceService().updatePolicy as jest.Mock).mockResolvedValue(null);

      const request = new NextRequest('http://localhost/api/insurance/policies/test-id', {
        method: 'PATCH',
        body: JSON.stringify({ name: 'Updated Name' }),
      });
      const response = await updatePolicy(request, { params: Promise.resolve({ id: mockPolicyId }) });

      expect(response.status).toBe(404);
    });

    it('should update policy successfully', async () => {
      (getMockedInsuranceService().updatePolicy as jest.Mock).mockResolvedValue({
        id: mockPolicyId,
        name: 'Updated Name',
        coverageAmount: '600000.00',
      });

      const request = new NextRequest('http://localhost/api/insurance/policies/test-id', {
        method: 'PATCH',
        body: JSON.stringify({ name: 'Updated Name', coverageAmount: '600000' }),
      });
      const response = await updatePolicy(request, { params: Promise.resolve({ id: mockPolicyId }) });

      expect(response.status).toBe(200);
      const data = await response.json();
      expect(data.policy.name).toBe('Updated Name');
    });
  });

  describe('DELETE /api/insurance/policies/[id]', () => {
    it('should delete policy successfully', async () => {
      (getMockedInsuranceService().deletePolicy as jest.Mock).mockResolvedValue(true);

      const request = new NextRequest('http://localhost/api/insurance/policies/test-id', {
        method: 'DELETE',
      });
      const response = await deletePolicy(request, { params: Promise.resolve({ id: mockPolicyId }) });

      expect(response.status).toBe(200);
      const data = await response.json();
      expect(data.success).toBe(true);
    });
  });

  describe('POST /api/insurance/policies/[id]/items', () => {
    it('should return 400 when itemId is missing', async () => {
      (getMockedInsuranceService().getPolicy as jest.Mock).mockResolvedValue({ id: mockPolicyId });

      const request = new NextRequest('http://localhost/api/insurance/policies/test-id/items', {
        method: 'POST',
        body: JSON.stringify({ coveredValue: '5000' }),
      });
      const response = await assignItem(request, { params: Promise.resolve({ id: mockPolicyId }) });

      expect(response.status).toBe(400);
    });

    it('should return 404 when policy not found', async () => {
      (getMockedInsuranceService().getPolicy as jest.Mock).mockResolvedValue(null);

      const request = new NextRequest('http://localhost/api/insurance/policies/test-id/items', {
        method: 'POST',
        body: JSON.stringify({ itemId: mockItemId }),
      });
      const response = await assignItem(request, { params: Promise.resolve({ id: mockPolicyId }) });

      expect(response.status).toBe(404);
    });

    it('should return 404 when item not found', async () => {
      (getMockedInsuranceService().getPolicy as jest.Mock).mockResolvedValue({ id: mockPolicyId });
      (getMockedInventoryService().getItem as jest.Mock).mockResolvedValue(null);

      const request = new NextRequest('http://localhost/api/insurance/policies/test-id/items', {
        method: 'POST',
        body: JSON.stringify({ itemId: mockItemId }),
      });
      const response = await assignItem(request, { params: Promise.resolve({ id: mockPolicyId }) });

      expect(response.status).toBe(404);
    });

    it('should assign item to policy', async () => {
      (getMockedInsuranceService().getPolicy as jest.Mock).mockResolvedValue({ id: mockPolicyId });
      (getMockedInventoryService().getItem as jest.Mock).mockResolvedValue({ id: mockItemId, userId: mockUserId });
      (getMockedInsuranceService().assignItemToPolicy as jest.Mock).mockResolvedValue({
        id: 'assignment-id',
        itemId: mockItemId,
        policyId: mockPolicyId,
        coveredValue: '5000.00',
      });

      const request = new NextRequest('http://localhost/api/insurance/policies/test-id/items', {
        method: 'POST',
        body: JSON.stringify({
          itemId: mockItemId,
          coveredValue: '5000',
          riderRequired: true,
        }),
      });
      const response = await assignItem(request, { params: Promise.resolve({ id: mockPolicyId }) });

      expect(response.status).toBe(201);
      const data = await response.json();
      expect(data.assignment.coveredValue).toBe('5000.00');
    });
  });

  describe('DELETE /api/insurance/policies/[id]/items', () => {
    it('should return 400 when itemId query param is missing', async () => {
      (getMockedInsuranceService().getPolicy as jest.Mock).mockResolvedValue({ id: mockPolicyId });

      const request = new NextRequest('http://localhost/api/insurance/policies/test-id/items', {
        method: 'DELETE',
      });
      const response = await removeItem(request, { params: Promise.resolve({ id: mockPolicyId }) });

      expect(response.status).toBe(400);
    });

    it('should remove item from policy', async () => {
      (getMockedInsuranceService().getPolicy as jest.Mock).mockResolvedValue({ id: mockPolicyId });
      (getMockedInsuranceService().removeItemFromPolicy as jest.Mock).mockResolvedValue(true);

      const request = new NextRequest(
        `http://localhost/api/insurance/policies/test-id/items?itemId=${mockItemId}`,
        { method: 'DELETE' }
      );
      const response = await removeItem(request, { params: Promise.resolve({ id: mockPolicyId }) });

      expect(response.status).toBe(200);
      const data = await response.json();
      expect(data.success).toBe(true);
    });
  });

  describe('GET /api/insurance/report', () => {
    it('should generate inventory report', async () => {
      (getMockedInsuranceService().generateInventoryReport as jest.Mock).mockResolvedValue({
        generatedAt: '2024-01-15T00:00:00Z',
        totalItems: 10,
        totalValue: 50000,
        items: [],
        summary: { byCategory: {}, byLocation: {} },
      });

      const request = new NextRequest('http://localhost/api/insurance/report');
      const response = await getReport(request);

      expect(response.status).toBe(200);
      const data = await response.json();
      expect(data.report.totalItems).toBe(10);
      expect(data.report.totalValue).toBe(50000);
    });

    it('should pass filter parameters', async () => {
      (getMockedInsuranceService().generateInventoryReport as jest.Mock).mockResolvedValue({
        generatedAt: '2024-01-15T00:00:00Z',
        totalItems: 5,
        totalValue: 25000,
        items: [],
        summary: { byCategory: {}, byLocation: {} },
      });

      const request = new NextRequest(
        'http://localhost/api/insurance/report?propertyId=prop-123&category=Electronics&minValue=1000'
      );
      await getReport(request);

      expect(getMockedInsuranceService().generateInventoryReport).toHaveBeenCalledWith(mockUserId, {
        propertyId: 'prop-123',
        categoryFilter: 'Electronics',
        minValue: 1000,
        policyId: undefined,
      });
    });
  });

  describe('GET /api/insurance/coverage-gaps', () => {
    it('should return uncovered items and replacement cost', async () => {
      (getMockedInsuranceService().getCoverageGaps as jest.Mock).mockResolvedValue([
        { id: 'item-1', name: 'Uncovered Watch', currentValue: '5000.00' },
      ]);
      (getMockedInsuranceService().calculateReplacementCost as jest.Mock).mockResolvedValue({
        total: 10000,
        covered: 5000,
        uncovered: 5000,
        coveragePercent: 50,
        byProperty: {},
      });

      const request = new NextRequest('http://localhost/api/insurance/coverage-gaps');
      const response = await getCoverageGaps(request);

      expect(response.status).toBe(200);
      const data = await response.json();
      expect(data.uncoveredItems).toHaveLength(1);
      expect(data.replacementCost.coveragePercent).toBe(50);
    });

    it('should use custom minValue', async () => {
      (getMockedInsuranceService().getCoverageGaps as jest.Mock).mockResolvedValue([]);
      (getMockedInsuranceService().calculateReplacementCost as jest.Mock).mockResolvedValue({
        total: 0,
        covered: 0,
        uncovered: 0,
        coveragePercent: 0,
        byProperty: {},
      });

      const request = new NextRequest('http://localhost/api/insurance/coverage-gaps?minValue=500');
      await getCoverageGaps(request);

      expect(getMockedInsuranceService().getCoverageGaps).toHaveBeenCalledWith(mockUserId, {
        minValue: 500,
      });
    });
  });
});
