import { NextRequest, NextResponse } from 'next/server';
import { ServiceFactory } from '@/lib/service-factory';
import { withAuth } from '@/lib/api';

/**
 * GET /api/search/index/stats
 * Get search index statistics
 *
 * DATA-008: Search indexing - Fast full-text search
 */
export const GET = withAuth(async (_request: NextRequest, { userId }) => {
  const factory = ServiceFactory.getInstance();
  const searchIndexService = factory.getSearchIndexService();

  const stats = await searchIndexService.getIndexStats(userId);

  return NextResponse.json(stats);
});
