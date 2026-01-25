/**
 * @jest-environment node
 */

import { NextRequest, NextResponse } from 'next/server';

const TEST_USER_ID = 'test-user-1';

// Mock services - define outside of jest.mock for access
const mockMovingService = {
  getProject: jest.fn(),
};

const mockInsuranceService = {
  calculateCoverageNeeds: jest.fn(),
  getQuoteComparison: jest.fn(),
  fetchQuotes: jest.fn(),
  deleteQuotes: jest.fn(),
};

jest.mock('@/db/client', () => ({
  db: {},
}));

jest.mock('@/services/moving', () => ({
  MovingService: jest.fn(() => mockMovingService),
}));

jest.mock('@/services/moving-insurance', () => ({
  MovingInsuranceService: jest.fn(() => mockInsuranceService),
}));

// Mock the auth middleware
jest.mock('@/lib/api', () => ({
  withAuth: jest.fn(
    (handler) =>
      async (req: NextRequest, context?: { params: Promise<{ id: string }> }) => {
        const params = context?.params ? await context.params : undefined;
        return handler(req, { userId: TEST_USER_ID }, params);
      }
  ),
  verifyOwnershipExplicit: jest.fn((resource, resourceUserId, userId) => {
    if (!resource) {
      return {
        success: false,
        response: NextResponse.json({ error: 'Project not found' }, { status: 404 }),
      };
    }
    if (resourceUserId !== userId) {
      return {
        success: false,
        response: NextResponse.json({ error: 'Forbidden' }, { status: 403 }),
      };
    }
    return { success: true, resource };
  }),
  parseJsonBody: jest.fn(async (req: NextRequest) => {
    try {
      const data = await req.json();
      return { success: true, data };
    } catch {
      return { success: true, data: {} };
    }
  }),
}));

describe('/api/moves/[id]/insurance-quotes', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('GET', () => {
    it('should return 404 if project not found', async () => {
      mockMovingService.getProject.mockResolvedValue(null);

      const { GET } = await import('../route');
      const request = new NextRequest('http://localhost/api/moves/project-1/insurance-quotes');

      const response = await GET(request, { params: Promise.resolve({ id: 'project-1' }) });

      expect(response.status).toBe(404);
    });

    it('should return coverage needs when no quotes exist', async () => {
      mockMovingService.getProject.mockResolvedValue({
        id: 'project-1',
        userId: TEST_USER_ID,
      });

      mockInsuranceService.getQuoteComparison.mockResolvedValue(null);

      mockInsuranceService.calculateCoverageNeeds.mockResolvedValue({
        totalInventoryValue: 10000,
        itemCount: 20,
        highValueItemCount: 2,
        highValueItems: [],
        recommendedCoverage: 11000,
        minimumCoverage: 10000,
        items: [],
      });

      const { GET } = await import('../route');
      const request = new NextRequest('http://localhost/api/moves/project-1/insurance-quotes');

      const response = await GET(request, { params: Promise.resolve({ id: 'project-1' }) });
      const data = await response.json();

      expect(response.status).toBe(200);
      expect(data.data.hasQuotes).toBe(false);
      expect(data.data.coverageNeeds.totalInventoryValue).toBe(10000);
    });

    it('should return quotes when they exist', async () => {
      mockMovingService.getProject.mockResolvedValue({
        id: 'project-1',
        userId: TEST_USER_ID,
      });

      mockInsuranceService.getQuoteComparison.mockResolvedValue({
        projectId: 'project-1',
        coverageNeeds: {
          totalInventoryValue: 10000,
          itemCount: 20,
          recommendedCoverage: 11000,
        },
        quotes: [
          { id: 'quote-1', provider: 'movinginsurance', premiumAmount: '100' },
          { id: 'quote-2', provider: 'reli', premiumAmount: '90' },
        ],
        cheapestQuote: { id: 'quote-2', provider: 'reli', premiumAmount: '90' },
        bestCoverageQuote: { id: 'quote-1', provider: 'movinginsurance', premiumAmount: '100' },
        hasQuotes: true,
        fetchedAt: new Date(),
      });

      const { GET } = await import('../route');
      const request = new NextRequest('http://localhost/api/moves/project-1/insurance-quotes');

      const response = await GET(request, { params: Promise.resolve({ id: 'project-1' }) });
      const data = await response.json();

      expect(response.status).toBe(200);
      expect(data.data.hasQuotes).toBe(true);
      expect(data.data.quotes).toHaveLength(2);
      expect(data.data.cheapestQuote.id).toBe('quote-2');
    });
  });

  describe('POST', () => {
    it('should fetch new quotes', async () => {
      mockMovingService.getProject.mockResolvedValue({
        id: 'project-1',
        userId: TEST_USER_ID,
      });

      mockInsuranceService.fetchQuotes.mockResolvedValue({
        projectId: 'project-1',
        coverageNeeds: { totalInventoryValue: 10000 },
        quotes: [{ id: 'quote-1', provider: 'movinginsurance' }],
        hasQuotes: true,
      });

      const { POST } = await import('../route');
      const request = new NextRequest('http://localhost/api/moves/project-1/insurance-quotes', {
        method: 'POST',
        body: JSON.stringify({}),
      });

      const response = await POST(request, { params: Promise.resolve({ id: 'project-1' }) });
      const data = await response.json();

      expect(response.status).toBe(200);
      expect(data.data.hasQuotes).toBe(true);
      expect(mockInsuranceService.fetchQuotes).toHaveBeenCalledWith({
        projectId: 'project-1',
        userId: TEST_USER_ID,
        coverageTier: undefined,
        coverageAmount: undefined,
      });
    });

    it('should accept coverage tier parameter', async () => {
      mockMovingService.getProject.mockResolvedValue({
        id: 'project-1',
        userId: TEST_USER_ID,
      });

      mockInsuranceService.fetchQuotes.mockResolvedValue({
        projectId: 'project-1',
        quotes: [],
        hasQuotes: false,
      });

      const { POST } = await import('../route');
      const request = new NextRequest('http://localhost/api/moves/project-1/insurance-quotes', {
        method: 'POST',
        body: JSON.stringify({ coverageTier: 'premium' }),
      });

      await POST(request, { params: Promise.resolve({ id: 'project-1' }) });

      expect(mockInsuranceService.fetchQuotes).toHaveBeenCalledWith(
        expect.objectContaining({
          coverageTier: 'premium',
        })
      );
    });

    it('should accept coverage amount parameter', async () => {
      mockMovingService.getProject.mockResolvedValue({
        id: 'project-1',
        userId: TEST_USER_ID,
      });

      mockInsuranceService.fetchQuotes.mockResolvedValue({
        projectId: 'project-1',
        quotes: [],
        hasQuotes: false,
      });

      const { POST } = await import('../route');
      const request = new NextRequest('http://localhost/api/moves/project-1/insurance-quotes', {
        method: 'POST',
        body: JSON.stringify({ coverageAmount: 50000 }),
      });

      await POST(request, { params: Promise.resolve({ id: 'project-1' }) });

      expect(mockInsuranceService.fetchQuotes).toHaveBeenCalledWith(
        expect.objectContaining({
          coverageAmount: 50000,
        })
      );
    });
  });

  describe('DELETE', () => {
    it('should delete all quotes for a project', async () => {
      mockMovingService.getProject.mockResolvedValue({
        id: 'project-1',
        userId: TEST_USER_ID,
      });

      mockInsuranceService.deleteQuotes.mockResolvedValue(undefined);

      const { DELETE } = await import('../route');
      const request = new NextRequest('http://localhost/api/moves/project-1/insurance-quotes', {
        method: 'DELETE',
      });

      const response = await DELETE(request, { params: Promise.resolve({ id: 'project-1' }) });
      const data = await response.json();

      expect(response.status).toBe(200);
      expect(data.success).toBe(true);
      expect(mockInsuranceService.deleteQuotes).toHaveBeenCalledWith('project-1');
    });
  });
});
