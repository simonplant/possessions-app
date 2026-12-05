import { placeRoutes } from '@/lib/api/place-routes';

const routes = placeRoutes(['description']);

// GET, PUT, DELETE /api/areas/[id]
export const GET = routes.GET;
export const PUT = routes.PUT;
export const DELETE = routes.DELETE;
