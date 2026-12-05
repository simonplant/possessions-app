import { stateRoute } from '@/lib/api/state-route';

// POST /api/items/[id]/donate - DONATED to `recipient`
export const POST = stateRoute('DONATED', (body) => ({
  counterparty: body.recipient as string | undefined,
  note: body.notes as string | undefined,
}));
