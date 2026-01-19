import { NextResponse } from 'next/server';
import { auth } from '@/lib/auth/config';
import { getPerformanceMonitoringService } from '@/services/performance-monitoring';

/**
 * GET /api/performance
 * Returns performance dashboard data including metrics, alerts, and thresholds
 * Internal use only - for the performance dashboard
 */
export async function GET() {
  const session = await auth();

  if (!session?.user?.id) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const perfService = getPerformanceMonitoringService();
  const dashboard = perfService.getDashboard();

  return NextResponse.json({ data: dashboard });
}

/**
 * POST /api/performance/acknowledge
 * Acknowledge a performance alert
 */
export async function POST(req: Request) {
  const session = await auth();

  if (!session?.user?.id) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const body = await req.json();
    const { alertId } = body;

    if (!alertId) {
      return NextResponse.json({ error: 'Alert ID required' }, { status: 400 });
    }

    const perfService = getPerformanceMonitoringService();
    const acknowledged = perfService.acknowledgeAlert(alertId);

    if (!acknowledged) {
      return NextResponse.json({ error: 'Alert not found' }, { status: 404 });
    }

    return NextResponse.json({ success: true });
  } catch {
    return NextResponse.json({ error: 'Invalid request body' }, { status: 400 });
  }
}
