import { NextResponse } from 'next/server';
import { db } from '@/db/client';
import { TradeInService } from '@/services/trade-in';
import { withAuth, parseJsonBody } from '@/lib/api';

const tradeInService = new TradeInService(db);

// POST /api/trade-in/offers - Actions on trade-in offers (click, accept, complete, decline)
export const POST = withAuth(async (request, { userId }) => {
  const parsed = await parseJsonBody<Record<string, unknown>>(request);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid request body' }, { status: 400 });
  }

  const { action, offerId, actualValueReceived, notes, deviceType, userAgent } = parsed.data as {
    action: string;
    offerId: string;
    actualValueReceived?: number;
    notes?: string;
    deviceType?: 'mobile' | 'tablet' | 'desktop';
    userAgent?: string;
  };

  if (!action || !offerId) {
    return NextResponse.json(
      { error: 'action and offerId are required' },
      { status: 400 }
    );
  }

  switch (action) {
    case 'click': {
      const result = await tradeInService.trackTradeInClick(offerId, userId, {
        deviceType,
        userAgent,
      });
      if (!result) {
        return NextResponse.json({ error: 'Offer not found' }, { status: 404 });
      }
      return NextResponse.json({
        data: { offer: result.offer, trackingId: result.trackingId },
        message: 'Click tracked',
      });
    }

    case 'accept': {
      const offer = await tradeInService.acceptOffer(offerId, userId);
      if (!offer) {
        return NextResponse.json(
          { error: 'Offer not found or cannot be accepted' },
          { status: 404 }
        );
      }
      return NextResponse.json({
        data: offer,
        message: 'Offer accepted',
      });
    }

    case 'complete': {
      const result = await tradeInService.completeTradeIn({
        offerId,
        userId,
        actualValueReceived: actualValueReceived as number | undefined,
        notes: notes as string | undefined,
      });
      if (!result) {
        return NextResponse.json(
          { error: 'Offer not found or cannot be completed' },
          { status: 404 }
        );
      }
      return NextResponse.json({
        data: result,
        message: 'Trade-in completed',
      });
    }

    case 'decline': {
      const offer = await tradeInService.declineOffer(offerId, userId);
      if (!offer) {
        return NextResponse.json(
          { error: 'Offer not found or cannot be declined' },
          { status: 404 }
        );
      }
      return NextResponse.json({
        data: offer,
        message: 'Offer declined',
      });
    }

    default:
      return NextResponse.json(
        { error: `Unknown action: ${action}. Valid actions are: click, accept, complete, decline` },
        { status: 400 }
      );
  }
});
