import { NextResponse } from 'next/server';
import { db } from '@/db/client';
import { DuplicateMergeService, MergeFieldSelection } from '@/services/duplicate-merge';
import { withAuth } from '@/lib/api';
import { logError } from '@/lib/error-logger';
import { z } from 'zod';

const duplicateMergeService = new DuplicateMergeService(db);

// Validation schema for merge request
const mergeRequestSchema = z.object({
  item1Id: z.string().uuid('Invalid item1Id format'),
  item2Id: z.string().uuid('Invalid item2Id format'),
  fieldSelections: z.object({
    name: z.enum(['item1', 'item2']),
    description: z.enum(['item1', 'item2']),
    category: z.enum(['item1', 'item2']),
    value: z.enum(['item1', 'item2']),
    images: z.enum(['item1', 'item2', 'both']),
    location: z.enum(['item1', 'item2']),
    notes: z.enum(['item1', 'item2', 'both']),
  }),
});

// POST /api/data-quality/duplicates/merge - Merge two duplicate items
export const POST = withAuth(async (request, { userId }) => {
  try {
    const body = await request.json();

    // Validate request body
    const parseResult = mergeRequestSchema.safeParse(body);
    if (!parseResult.success) {
      return NextResponse.json(
        {
          error: 'Invalid request body',
          details: parseResult.error.flatten().fieldErrors,
        },
        { status: 400 }
      );
    }

    const { item1Id, item2Id, fieldSelections } = parseResult.data;

    // Prevent merging same item
    if (item1Id === item2Id) {
      return NextResponse.json(
        { error: 'Cannot merge an item with itself' },
        { status: 400 }
      );
    }

    const result = await duplicateMergeService.mergeItems(
      userId,
      item1Id,
      item2Id,
      fieldSelections as MergeFieldSelection,
      userId
    );

    return NextResponse.json({
      data: result,
      message: 'Items merged successfully',
    });
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error);

    // Handle specific error cases
    if (errorMessage.includes('Item not found')) {
      return NextResponse.json({ error: errorMessage }, { status: 404 });
    }

    logError(error instanceof Error ? error : new Error(errorMessage), {
      route: '/api/data-quality/duplicates/merge',
      userAction: 'mergeItems',
      userId,
    });

    return NextResponse.json(
      { error: 'Failed to merge items' },
      { status: 500 }
    );
  }
});
