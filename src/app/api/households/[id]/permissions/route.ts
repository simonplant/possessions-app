import { NextRequest, NextResponse } from 'next/server';
import { ServiceFactory } from '@/lib/service-factory';
import { withAuth, parseJsonBody, ApiError, validateUUIDParam } from '@/lib/api';
import { HouseholdRole } from '@/db/schema/households';
import { PermissionLevel, SharedResourceType } from '@/db/schema/resource-permissions';

const factory = ServiceFactory.getInstance();
const householdService = factory.getHouseholdService();
const permissionService = factory.getPermissionService();

type RouteParams = { id: string };

/**
 * GET /api/households/[id]/permissions - List all permissions for a household
 *
 * L3-001: Permission management - Control sharing
 */
export const GET = withAuth<RouteParams>(async (request: NextRequest, { userId }, params) => {
  const idValidation = validateUUIDParam(params?.id, 'id');
  if (!idValidation.success) return idValidation.response;
  const householdId = idValidation.id;

  // Check if user is a member of the household
  const canAccess = await householdService.canAccessHousehold(householdId, userId);
  if (!canAccess) {
    return ApiError.notFound('Household');
  }

  // Get optional filter params
  const url = new URL(request.url);
  const filterUserId = url.searchParams.get('userId');
  const filterResourceType = url.searchParams.get('resourceType') as SharedResourceType | null;
  const filterResourceId = url.searchParams.get('resourceId');

  let result;

  if (filterUserId) {
    // Get permissions for specific user
    result = await permissionService.getUserPermissions(householdId, filterUserId);
  } else if (filterResourceType) {
    // Get permissions for specific resource
    result = await permissionService.getResourcePermissions(
      householdId,
      filterResourceType,
      filterResourceId || undefined
    );
  } else {
    // Get all household permissions
    result = await permissionService.getHouseholdPermissions(householdId);
  }

  if (!result.success) {
    return ApiError.internal(result.error);
  }

  return NextResponse.json({ data: result.data });
});

/**
 * POST /api/households/[id]/permissions - Grant a new permission
 *
 * L3-001: Permission management - Control sharing
 *
 * Request body:
 * {
 *   grantedToUserId: string,
 *   permissionLevel: 'view' | 'edit' | 'admin',
 *   resourceType: 'location' | 'container' | 'all',
 *   resourceId?: string,
 *   notes?: string
 * }
 */
export const POST = withAuth<RouteParams>(async (request: NextRequest, { userId }, params) => {
  const idValidation = validateUUIDParam(params?.id, 'id');
  if (!idValidation.success) return idValidation.response;
  const householdId = idValidation.id;

  // Only admins can grant permissions
  const hasPermission = await householdService.hasPermission(householdId, userId, HouseholdRole.ADMIN);
  if (!hasPermission) {
    return ApiError.forbidden('Only admins can grant permissions');
  }

  const parsed = await parseJsonBody<{
    grantedToUserId: string;
    permissionLevel: PermissionLevel;
    resourceType: SharedResourceType;
    resourceId?: string;
    notes?: string;
  }>(request);
  if (!parsed.success) return parsed.response;

  const { grantedToUserId, permissionLevel, resourceType, resourceId, notes } = parsed.data;

  // Validate required fields
  if (!grantedToUserId) {
    return ApiError.badRequest('grantedToUserId is required');
  }

  if (!permissionLevel) {
    return ApiError.badRequest('permissionLevel is required');
  }

  if (!resourceType) {
    return ApiError.badRequest('resourceType is required');
  }

  const result = await permissionService.grantPermission({
    householdId,
    grantedToUserId,
    grantedByUserId: userId,
    permissionLevel,
    resourceType,
    resourceId,
    notes,
  });

  if (!result.success) {
    if (result.validationErrors) {
      return NextResponse.json(
        { error: 'Validation failed', details: result.validationErrors },
        { status: 400 }
      );
    }
    if (
      result.error === 'Target user is not a member of this household' ||
      result.error === 'Location not found' ||
      result.error === 'Container not found'
    ) {
      return ApiError.badRequest(result.error);
    }
    if (result.error === 'Only admins can grant permissions') {
      return ApiError.forbidden(result.error);
    }
    return ApiError.internal(result.error);
  }

  return NextResponse.json({ data: result.data }, { status: 201 });
});

/**
 * DELETE /api/households/[id]/permissions - Revoke a permission
 *
 * L3-001: Permission management - Control sharing
 *
 * Query params:
 * - permissionId: The ID of the permission to revoke
 */
export const DELETE = withAuth<RouteParams>(async (request: NextRequest, { userId }, params) => {
  const idValidation = validateUUIDParam(params?.id, 'id');
  if (!idValidation.success) return idValidation.response;
  const householdId = idValidation.id;

  // Get permissionId from query
  const url = new URL(request.url);
  const permissionId = url.searchParams.get('permissionId');

  if (!permissionId) {
    return ApiError.badRequest('permissionId query parameter is required');
  }

  const permissionIdValidation = validateUUIDParam(permissionId, 'permissionId');
  if (!permissionIdValidation.success) return permissionIdValidation.response;

  // Only admins can revoke permissions
  const hasPermission = await householdService.hasPermission(householdId, userId, HouseholdRole.ADMIN);
  if (!hasPermission) {
    return ApiError.forbidden('Only admins can revoke permissions');
  }

  const result = await permissionService.revokePermission({
    permissionId: permissionIdValidation.id,
    householdId,
    revokedByUserId: userId,
  });

  if (!result.success) {
    if (result.error === 'Permission not found') {
      return ApiError.notFound('Permission');
    }
    if (result.error === 'Only admins can revoke permissions') {
      return ApiError.forbidden(result.error);
    }
    return ApiError.internal(result.error);
  }

  return NextResponse.json({ success: true });
});
