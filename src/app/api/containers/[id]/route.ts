import { placeRoutes } from '@/lib/api/place-routes';

const routes = placeRoutes(['description', 'label']);

// GET, PUT, DELETE /api/containers/[id]
export const GET = routes.GET;
export const PUT = routes.PUT;
export const DELETE = routes.DELETE;
