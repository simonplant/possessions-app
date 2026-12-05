import { stateRoute } from '@/lib/api/state-route';

// POST /api/items/[id]/loan - LOANED to `loanedTo`, due `expectedReturnDate`
export const POST = stateRoute('LOANED', (body) => ({
  counterparty: body.loanedTo as string | undefined,
  dueDate: body.expectedReturnDate as string | undefined,
  note: body.notes as string | undefined,
}));
