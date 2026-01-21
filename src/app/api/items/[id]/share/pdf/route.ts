import { NextResponse } from 'next/server';
import { ServiceFactory } from '@/lib/service-factory';
import { withAuth, verifyOwnership } from '@/lib/api';

const factory = ServiceFactory.getInstance();
const itemShareService = factory.getItemShareService();
const inventoryService = factory.getInventoryService();

type RouteParams = { id: string };

// GET /api/items/[id]/share/pdf - Generate a PDF for the item
export const GET = withAuth<RouteParams>(async (_request, { userId }, params) => {
  const item = await inventoryService.getItem(params!.id);

  const ownership = verifyOwnership(item, item?.userId, userId, 'Item');
  if (!ownership.success) return ownership.response;

  const pdfBuffer = await itemShareService.generateItemPDF(params!.id, userId);

  // Create filename from item name
  const sanitizedName = item!.name.replace(/[^a-zA-Z0-9]/g, '_').substring(0, 50);
  const filename = `${sanitizedName}_proof.pdf`;

  return new NextResponse(pdfBuffer, {
    status: 200,
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="${filename}"`,
      'Content-Length': pdfBuffer.byteLength.toString(),
    },
  });
});
