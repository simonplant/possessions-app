import { NextResponse } from 'next/server';
import { ServiceFactory } from '@/lib/service-factory';
import { withAuth } from '@/lib/api/middleware';

/**
 * Integration Partners API
 * INTEG-001: Integration framework - Base architecture for partner connections
 *
 * GET /api/integrations/partners - List active partners
 */

const factory = ServiceFactory.getInstance();
const integrationService = factory.getIntegrationService();

// GET /api/integrations/partners - List active partners
export const GET = withAuth(async (_request, { userId }) => {
  const activePartners = await integrationService.getActivePartners();

  // Get user preferences to determine enabled state
  const preferences = await integrationService.getUserPreferences(userId);
  const prefMap = new Map(preferences.map((p) => [p.partnerId, p.enabled]));

  // Transform partners for client, excluding sensitive fields
  const partners = activePartners.map((partner) => ({
    id: partner.id,
    name: partner.name,
    slug: partner.slug,
    description: partner.description,
    logoUrl: partner.logoUrl,
    websiteUrl: partner.websiteUrl,
    type: partner.type,
    status: partner.status,
    features: partner.features,
    // Include user's enabled state (default true if no preference)
    userEnabled: prefMap.get(partner.id) ?? true,
  }));

  return NextResponse.json({ data: partners });
});
