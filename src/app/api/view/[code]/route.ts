import { NextResponse, NextRequest } from 'next/server';
import { ServiceFactory } from '@/lib/service-factory';

const factory = ServiceFactory.getInstance();
const inventoryShareService = factory.getInventoryShareService();

type RouteParams = { params: Promise<{ code: string }> };

// GET /api/view/[code] - Public endpoint to access a shared inventory
export async function GET(
  request: NextRequest,
  { params }: RouteParams
): Promise<NextResponse> {
  const { code } = await params;

  // Extract access info from request
  const ipAddress = request.headers.get('x-forwarded-for')?.split(',')[0].trim() ||
                    request.headers.get('x-real-ip') ||
                    null;
  const userAgent = request.headers.get('user-agent');

  const sharedData = await inventoryShareService.accessShare(code, {
    ipAddress: ipAddress || undefined,
    userAgent: userAgent || undefined,
  });

  if (!sharedData) {
    return NextResponse.json(
      { error: 'Share not found, expired, or has reached its view limit' },
      { status: 404 }
    );
  }

  return NextResponse.json({ data: sharedData });
}
