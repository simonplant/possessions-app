import { NextResponse } from 'next/server';
import { ServiceFactory } from '@/lib/service-factory';
import { withAuth } from '@/lib/api';
import { logError } from '@/lib/error-logger';
import { HomeInsuranceCoverageType, HomeInsuranceCoverageLevel } from '@/db/schema';

const factory = ServiceFactory.getInstance();

// GET /api/insurance/quotes - Get user's insurance quotes with comparison
export const GET = withAuth(async (request, { userId }) => {
  const service = factory.getHomeInsuranceQuoteService();

  const comparison = await service.getQuoteComparison(userId);

  return NextResponse.json({ data: comparison });
});

// POST /api/insurance/quotes - Request new insurance quotes
export const POST = withAuth(async (request, { userId }) => {
  const body = await request.json();

  const { coverageType, zipCode, state, propertyType, coverageLevel, customCoverageAmount } = body;

  // Validate required fields
  if (!coverageType) {
    return NextResponse.json({ error: 'Coverage type is required' }, { status: 400 });
  }

  if (!zipCode) {
    return NextResponse.json({ error: 'Zip code is required' }, { status: 400 });
  }

  // Validate coverage type
  const validCoverageTypes: HomeInsuranceCoverageType[] = ['renters', 'homeowners', 'condo'];
  if (!validCoverageTypes.includes(coverageType)) {
    return NextResponse.json(
      { error: `Invalid coverage type. Must be one of: ${validCoverageTypes.join(', ')}` },
      { status: 400 }
    );
  }

  // Validate coverage level if provided
  if (coverageLevel) {
    const validCoverageLevels: HomeInsuranceCoverageLevel[] = ['basic', 'standard', 'premium'];
    if (!validCoverageLevels.includes(coverageLevel)) {
      return NextResponse.json(
        { error: `Invalid coverage level. Must be one of: ${validCoverageLevels.join(', ')}` },
        { status: 400 }
      );
    }
  }

  // Validate zip code format
  const zipRegex = /^\d{5}(-\d{4})?$/;
  if (!zipRegex.test(zipCode)) {
    return NextResponse.json({ error: 'Invalid zip code format' }, { status: 400 });
  }

  // Validate custom coverage amount if provided
  if (customCoverageAmount !== undefined && customCoverageAmount !== null) {
    const amount = parseFloat(customCoverageAmount);
    if (isNaN(amount) || amount <= 0) {
      return NextResponse.json(
        { error: 'Custom coverage amount must be a positive number' },
        { status: 400 }
      );
    }
  }

  try {
    const service = factory.getHomeInsuranceQuoteService();

    const comparison = await service.fetchQuotes({
      userId,
      coverageType,
      zipCode,
      state,
      propertyType,
      coverageLevel,
      customCoverageAmount: customCoverageAmount ? parseFloat(customCoverageAmount) : undefined,
    });

    return NextResponse.json({ data: comparison });
  } catch (error) {
    logError(error, {
      userId,
      route: '/api/insurance/quotes',
      userAction: 'fetchQuotes',
    });

    return NextResponse.json(
      { error: 'Failed to fetch insurance quotes. Please try again.' },
      { status: 500 }
    );
  }
});

// DELETE /api/insurance/quotes - Delete all user's quotes
export const DELETE = withAuth(async (request, { userId }) => {
  const service = factory.getHomeInsuranceQuoteService();

  await service.deleteQuotes(userId);

  return NextResponse.json({ success: true });
});
