import { stateRoute } from '@/lib/api/state-route';

// POST /api/items/[id]/dispose - DISPOSED; `reason` or `notes` becomes the state note
export const POST = stateRoute('DISPOSED', (body) => ({
  note: (body.notes ?? body.reason) as string | undefined,
}));
