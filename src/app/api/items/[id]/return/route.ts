import { stateRoute } from '@/lib/api/state-route';

// POST /api/items/[id]/return - back to ACTIVE
export const POST = stateRoute('ACTIVE');
