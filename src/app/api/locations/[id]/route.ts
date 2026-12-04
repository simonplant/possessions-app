import { placeRoutes } from '@/lib/api/place-routes';

const routes = placeRoutes(['description', 'address']);

// GET, PUT, DELETE /api/locations/[id]
export const GET = routes.GET;
export const PUT = routes.PUT;
export const DELETE = routes.DELETE;
