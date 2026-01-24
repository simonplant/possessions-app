import { NextResponse } from 'next/server';
import { ServiceFactory } from '@/lib/service-factory';
import { withAuth, verifyOwnershipExplicit } from '@/lib/api';

const factory = ServiceFactory.getInstance();
const packingPlanService = factory.getPackingPlanService();
const movingService = factory.getMovingService();

type RouteParams = { id: string };

// GET /api/moves/[id]/packing-plan/pdf - Generate printable PDF checklist
export const GET = withAuth<RouteParams>(async (_request, { userId }, params) => {
  const project = await movingService.getProject(params!.id);

  const ownership = verifyOwnershipExplicit(project, project?.userId, userId, 'Project');
  if (!ownership.success) return ownership.response;

  const pdfBuffer = await packingPlanService.generatePDFChecklist(params!.id);

  const filename = `packing-checklist-${ownership.resource.name.replace(/[^a-zA-Z0-9]/g, '-')}.pdf`;

  return new NextResponse(pdfBuffer, {
    status: 200,
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="${filename}"`,
      'Content-Length': pdfBuffer.byteLength.toString(),
    },
  });
});
