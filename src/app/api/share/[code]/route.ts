import { NextResponse, NextRequest } from 'next/server';
import { ServiceFactory } from '@/lib/service-factory';

const factory = ServiceFactory.getInstance();
const itemShareService = factory.getItemShareService();

type RouteParams = { params: Promise<{ code: string }> };

// GET /api/share/[code] - Public endpoint to access a shared item
export async function GET(
  _request: NextRequest,
  { params }: RouteParams
): Promise<NextResponse> {
  const { code } = await params;

  const sharedData = await itemShareService.accessShare(code);

  if (!sharedData) {
    return NextResponse.json(
      { error: 'Share not found, expired, or has reached its view limit' },
      { status: 404 }
    );
  }

  return NextResponse.json({ data: sharedData });
}
