import { stateRoute } from '@/lib/api/state-route';

// POST /api/items/[id]/sold - SOLD; the buyer is `soldTo`
export const POST = stateRoute('SOLD', (body) => ({
  counterparty: body.soldTo as string | undefined,
  note: body.notes as string | undefined,
}));
