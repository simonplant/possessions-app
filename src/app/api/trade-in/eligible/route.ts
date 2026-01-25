import { NextResponse } from 'next/server';
import { db } from '@/db/client';
import { TradeInService } from '@/services/trade-in';
import { withAuth } from '@/lib/api';

const tradeInService = new TradeInService(db);

// GET /api/trade-in/eligible - Get trade-in eligible electronics for the user
export const GET = withAuth(async (request, { userId }) => {
  const eligibleItems = await tradeInService.findEligibleItems(userId);

  return NextResponse.json({
    data: eligibleItems,
    count: eligibleItems.length,
  });
});
