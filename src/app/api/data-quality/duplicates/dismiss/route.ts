import { NextResponse } from 'next/server';
import { DuplicateMergeService } from '@/services/duplicate-merge';
import { db } from '@/db/client';
import { withAuth } from '@/lib/api';
import { z } from 'zod';

const duplicateMergeService = new DuplicateMergeService(db);

// Validation schema for dismiss request
const dismissRequestSchema = z.object({
  item1Id: z.string().uuid('Invalid item1Id format'),
  item2Id: z.string().uuid('Invalid item2Id format'),
});

// POST /api/data-quality/duplicates/dismiss - Mark a pair as "not duplicates"
export const POST = withAuth(async (request) => {
  const body = await request.json();

  // Validate request body
  const parseResult = dismissRequestSchema.safeParse(body);
  if (!parseResult.success) {
    return NextResponse.json(
      {
        error: 'Invalid request body',
        details: parseResult.error.flatten().fieldErrors,
      },
      { status: 400 }
    );
  }

  const { item1Id, item2Id } = parseResult.data;

  // Prevent dismissing same item pair
  if (item1Id === item2Id) {
    return NextResponse.json(
      { error: 'Cannot dismiss a pair of the same item' },
      { status: 400 }
    );
  }

  // Generate dismissed pair data
  // Note: The actual storage of dismissed pairs is handled client-side in localStorage
  // This endpoint returns the pair info for the client to store
  const dismissedPair = duplicateMergeService.dismissDuplicatePair(item1Id, item2Id);

  return NextResponse.json({
    data: dismissedPair,
    message: 'Duplicate pair dismissed',
  });
});
