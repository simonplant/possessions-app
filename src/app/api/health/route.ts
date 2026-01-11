import { NextResponse } from 'next/server';
import { sql } from 'drizzle-orm';
import { db } from '@/db/client';
import Redis from 'ioredis';

interface HealthCheck {
  name: string;
  status: 'healthy' | 'unhealthy';
  latencyMs?: number;
  error?: string;
}

interface HealthResponse {
  status: 'healthy' | 'degraded' | 'unhealthy';
  timestamp: string;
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

async function checkRedis(): Promise<HealthCheck> {
  const start = Date.now();

  // Skip Redis check if REDIS_URL not configured
  if (!process.env.REDIS_URL) {
    return {
      name: 'redis',
      status: 'unhealthy',
      error: 'REDIS_URL not configured',
    };
  }

  const redis = new Redis(process.env.REDIS_URL, {
    connectTimeout: 5000,
    lazyConnect: true,
  });

  try {
    await redis.connect();
    await redis.ping();
    await redis.quit();
    return {
      name: 'redis',
      status: 'healthy',
      latencyMs: Date.now() - start,
    };
  } catch (error) {
    try {
      await redis.quit();
    } catch {
      // Ignore cleanup errors
    }
    return {
      name: 'redis',
      status: 'unhealthy',
      latencyMs: Date.now() - start,
      error: error instanceof Error ? error.message : 'Unknown error',
    };
  }
}

export async function GET() {
  const checks = await Promise.all([checkDatabase(), checkRedis()]);

  const unhealthyCount = checks.filter((c) => c.status === 'unhealthy').length;

  let status: 'healthy' | 'degraded' | 'unhealthy';
  if (unhealthyCount === 0) {
    status = 'healthy';
  } else if (unhealthyCount < checks.length) {
    status = 'degraded';
  } else {
    status = 'unhealthy';
  }

  const response: HealthResponse = {
    status,
    timestamp: new Date().toISOString(),
    version: process.env.npm_package_version ?? '0.1.0',
    uptime: Math.floor((Date.now() - startTime) / 1000),
    checks,
  };

  // Return 503 if any check is unhealthy (load balancers use this)
  const httpStatus = status === 'healthy' ? 200 : 503;

  return NextResponse.json(response, { status: httpStatus });
}
