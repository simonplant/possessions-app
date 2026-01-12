import { NextResponse } from 'next/server';
import { ServiceFactory } from '@/lib/service-factory';
import { withAuth } from '@/lib/api';

const factory = ServiceFactory.getInstance();
const seedService = factory.getSeedService();

// GET /api/seed - Check if user has seed data
export const GET = withAuth(async (_request, { userId }) => {
  const hasSeed = await seedService.hasSeedData(userId);
  return NextResponse.json({ data: { hasSeedData: hasSeed } });
});

// POST /api/seed - Seed demo data for the user
export const POST = withAuth(async (_request, { userId }) => {
  const result = await seedService.seedDemoData(userId);
  return NextResponse.json({ data: result }, { status: 201 });
});

// DELETE /api/seed - Reset to seed state (clears all data and re-seeds)
export const DELETE = withAuth(async (_request, { userId }) => {
  const result = await seedService.resetToSeed(userId);
  return NextResponse.json({ data: result });
});
