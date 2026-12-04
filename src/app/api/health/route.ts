import { NextResponse } from 'next/server';
import { sql } from 'drizzle-orm';
import { db } from '@/db/client';
import { auth } from '@/lib/auth/config';

interface HealthCheck {
  name: string;
  status: 'healthy' | 'unhealthy';
  latencyMs?: number;
  error?: string;
}

// Public response - minimal info for monitoring
interface PublicHealthResponse {
  status: 'healthy' | 'unhealthy';
  timestamp: string;
}

// Authenticated response - detailed info for admins
interface DetailedHealthResponse extends PublicHealthResponse {
  version: string;
  uptime: number;
  checks: HealthCheck[];
}

const startTime = Date.now();

async function checkDatabase(): Promise<HealthCheck> {
  const start = Date.now();
  try {
    await db.execute(sql`SELECT 1`);
    return {
      name: 'database',
      status: 'healthy',
      latencyMs: Date.now() - start,
    };
  } catch (error) {
    return {
      name: 'database',
      status: 'unhealthy',
      latencyMs: Date.now() - start,
      error: error instanceof Error ? error.message : 'Unknown error',
    };
  }
}

export async function GET() {
  const checks = [await checkDatabase()];
  const status: 'healthy' | 'unhealthy' = checks.every((c) => c.status === 'healthy')
    ? 'healthy'
    : 'unhealthy';
  const timestamp = new Date().toISOString();
  const httpStatus = status === 'healthy' ? 200 : 503;

  // Check if user is authenticated - detailed info only for authenticated users
  let session = null;
  try {
    session = await auth();
  } catch {
    // Auth may fail (e.g. UntrustedHost) - don't let it crash the health endpoint
  }

  if (session?.user?.id) {
    // Authenticated: return detailed response with version, uptime, and checks
    const detailedResponse: DetailedHealthResponse = {
      status,
      timestamp,
      version: process.env.npm_package_version ?? '0.1.0',
      uptime: Math.floor((Date.now() - startTime) / 1000),
      checks,
    };
    return NextResponse.json(detailedResponse, { status: httpStatus });
  }

  // Unauthenticated: include check statuses (no error details) for debugging
  const publicResponse = {
    status,
    timestamp,
    checks: checks.map((c) => ({ name: c.name, status: c.status })),
  };

  return NextResponse.json(publicResponse, { status: httpStatus });
}
