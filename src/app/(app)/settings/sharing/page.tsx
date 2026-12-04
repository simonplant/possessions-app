'use client';

import { useState, useEffect, useCallback } from 'react';
import { useSession } from 'next-auth/react';
import {
  Users,
  Shield,
  MapPin,
  Package,
  Globe,
  Plus,
  Trash2,
  Loader2,
  AlertCircle,
  CheckCircle,
  Eye,
  Edit,
  ShieldCheck,
} from 'lucide-react';
import Link from 'next/link';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { logError } from '@/lib/error-logger';

/**
 * Permission Level Display Info
 */
const PERMISSION_LEVELS = {
  view: {
    label: 'View',
    description: 'Can view items but not modify',
    icon: Eye,
    color: 'text-blue-600',
    bgColor: 'bg-blue-50 dark:bg-blue-950/30',
  },
  edit: {
    label: 'Edit',
    description: 'Can view and modify items',
    icon: Edit,
    color: 'text-amber-600',
    bgColor: 'bg-amber-50 dark:bg-amber-950/30',
  },
  admin: {
    label: 'Admin',
    description: 'Full access including permissions',
    icon: ShieldCheck,
    color: 'text-green-600',
    bgColor: 'bg-green-50 dark:bg-green-950/30',
  },
} as const;

/**
 * Resource Type Display Info
 */
const RESOURCE_TYPES = {
  all: {
    label: 'All Resources',
    description: 'Access to everything in the household',
    icon: Globe,
  },
  location: {
    label: 'Location',
    description: 'Access to a specific location',
    icon: MapPin,
  },
  container: {
    label: 'Container',
    description: 'Access to a specific container',
    icon: Package,
  },
} as const;

interface Permission {
  id: string;
  householdId: string;
  grantedToUserId: string;
  grantedByUserId: string;
  permissionLevel: 'view' | 'edit' | 'admin';
  resourceType: 'location' | 'container' | 'all';
  resourceId: string | null;
  notes: string | null;
  createdAt: string;
  grantedTo?: {
    id: string;
    name: string | null;
    email: string;
  };
}

interface HouseholdMember {
  id: string;
  userId: string;
  role: 'admin' | 'editor' | 'viewer';
  user: {
    id: string;
    name: string | null;
    email: string;
  } | null;
}

interface Household {
  id: string;
  name: string;
  ownerId: string;
  members: HouseholdMember[];
}

interface Location {
  id: string;
  name: string;
  type: string;
}

interface Container {
  id: string;
  name: string;
  qrCode: string | null;
}

/**
 * Sharing & Permissions Settings Page
 *
 * L3-001: Permission management - Control sharing
 *
 * Provides UI for:
 * - Viewing household members and their roles
 * - Granting permissions on locations/containers/all
 * - Revoking permissions
 * - Viewing permission history
 */
export default function SharingSettingsPage() {
  const { data: session, status } = useSession();
  const [households, setHouseholds] = useState<Household[]>([]);
  const [selectedHousehold, setSelectedHousehold] = useState<Household | null>(null);
  const [permissions, setPermissions] = useState<Permission[]>([]);
  const [locations, setLocations] = useState<Location[]>([]);
  const [containers, setContainers] = useState<Container[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isLoadingPermissions, setIsLoadingPermissions] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Grant permission dialog state
  const [showGrantDialog, setShowGrantDialog] = useState(false);
  const [grantUserId, setGrantUserId] = useState('');
  const [grantLevel, setGrantLevel] = useState<'view' | 'edit' | 'admin'>('view');
  const [grantType, setGrantType] = useState<'location' | 'container' | 'all'>('all');
  const [grantResourceId, setGrantResourceId] = useState<string>('');
  const [isGranting, setIsGranting] = useState(false);
  const [grantError, setGrantError] = useState<string | null>(null);

  // Revoke confirmation dialog state
  const [showRevokeDialog, setShowRevokeDialog] = useState(false);
  const [permissionToRevoke, setPermissionToRevoke] = useState<Permission | null>(null);
  const [isRevoking, setIsRevoking] = useState(false);

  // Load user's households
  useEffect(() => {
    async function loadHouseholds() {
      if (status !== 'authenticated') return;

      try {
        const response = await fetch('/api/households');
        if (!response.ok) {
          throw new Error('Failed to load households');
        }
        const data = await response.json();
        setHouseholds(data.data || []);

        // Auto-select first household if available
        if (data.data?.length > 0) {
          setSelectedHousehold(data.data[0]);
        }
      } catch (err) {
        logError(err, { route: '/settings/sharing', userAction: 'loadHouseholds' });
        setError('Failed to load households');
      } finally {
        setIsLoading(false);
      }
    }

    loadHouseholds();
  }, [status]);

  // Load permissions when household changes
  useEffect(() => {
    async function loadPermissions() {
      if (!selectedHousehold) return;

      setIsLoadingPermissions(true);
      try {
        const response = await fetch(`/api/households/${selectedHousehold.id}/permissions`);
        if (!response.ok) {
          throw new Error('Failed to load permissions');
        }
        const data = await response.json();
        setPermissions(data.data || []);
      } catch (err) {
        logError(err, { route: '/settings/sharing', userAction: 'loadPermissions' });
        setError('Failed to load permissions');
      } finally {
        setIsLoadingPermissions(false);
      }
    }

    loadPermissions();
  }, [selectedHousehold]);

  // Load locations and containers for permission scope selection
  useEffect(() => {
    async function loadResources() {
      if (status !== 'authenticated') return;

      try {
        const [locationsRes, containersRes] = await Promise.all([
          fetch('/api/locations'),
          fetch('/api/containers'),
        ]);

        if (locationsRes.ok) {
          const data = await locationsRes.json();
          setLocations(data.data || []);
        }

        if (containersRes.ok) {
          const data = await containersRes.json();
          setContainers(data.data || []);
        }
      } catch (err) {
        logError(err, { route: '/settings/sharing', userAction: 'loadResources' });
      }
    }

    loadResources();
  }, [status]);

  // Reset grant form
  const resetGrantForm = () => {
    setGrantUserId('');
    setGrantLevel('view');
    setGrantType('all');
    setGrantResourceId('');
    setGrantError(null);
  };

  // Handle granting permission
  const handleGrantPermission = useCallback(async () => {
    if (!selectedHousehold || !grantUserId) return;

    setIsGranting(true);
    setGrantError(null);

    try {
      const body: Record<string, unknown> = {
        grantedToUserId: grantUserId,
        permissionLevel: grantLevel,
        resourceType: grantType,
      };

      if (grantType !== 'all' && grantResourceId) {
        body.resourceId = grantResourceId;
      }

      const response = await fetch(`/api/households/${selectedHousehold.id}/permissions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });

      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.error || 'Failed to grant permission');
      }

      const data = await response.json();

      // Add the new permission to the list
      setPermissions((prev) => [data.data, ...prev]);
      setShowGrantDialog(false);
      resetGrantForm();
    } catch (err) {
      setGrantError((err as Error).message);
    } finally {
      setIsGranting(false);
    }
  }, [selectedHousehold, grantUserId, grantLevel, grantType, grantResourceId]);

  // Handle revoking permission
  const handleRevokePermission = useCallback(async () => {
    if (!selectedHousehold || !permissionToRevoke) return;

    setIsRevoking(true);

    try {
      const response = await fetch(
        `/api/households/${selectedHousehold.id}/permissions?permissionId=${permissionToRevoke.id}`,
        { method: 'DELETE' }
      );

      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.error || 'Failed to revoke permission');
      }

      // Remove the permission from the list
      setPermissions((prev) => prev.filter((p) => p.id !== permissionToRevoke.id));
      setShowRevokeDialog(false);
      setPermissionToRevoke(null);
    } catch (err) {
      logError(err, { route: '/settings/sharing', userAction: 'revokePermission' });
      setError((err as Error).message);
    } finally {
      setIsRevoking(false);
    }
  }, [selectedHousehold, permissionToRevoke]);

  // Check if current user is admin of selected household
  const isAdmin = selectedHousehold?.members.some(
    (m) => m.userId === session?.user?.id && m.role === 'admin'
  );

  // Loading state
  if (status === 'loading' || isLoading) {
    return (
      <div className="space-y-6">
        <div className="flex items-center gap-3">
          <Skeleton className="h-8 w-8" />
          <Skeleton className="h-8 w-48" />
        </div>
        <Skeleton className="h-48 w-full" />
        <Skeleton className="h-48 w-full" />
      </div>
    );
  }

  // No households
  if (households.length === 0) {
    return (
      <div className="space-y-6">
        <div className="flex items-center gap-3">
          <Users className="h-8 w-8 text-muted-foreground" />
          <h1 className="page-title">Sharing & Permissions</h1>
        </div>

        <Card>
          <CardContent className="py-12 text-center">
            <Users className="h-12 w-12 mx-auto text-muted-foreground mb-4" />
            <h2 className="text-lg font-semibold mb-2">No Household Found</h2>
            <p className="text-muted-foreground mb-4">
              Create a household to start sharing your inventory with family members.
            </p>
            <Button asChild className="min-h-[44px]">
              <Link href="/settings">Go to Settings</Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex items-center gap-3">
        <Users className="h-8 w-8 text-muted-foreground" />
        <h1 className="page-title">Sharing & Permissions</h1>
      </div>

      {/* Error Banner */}
      {error && (
        <div className="p-4 bg-destructive/10 text-destructive rounded-lg flex items-center gap-3">
          <AlertCircle className="h-5 w-5 shrink-0" />
          <p>{error}</p>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setError(null)}
            className="ml-auto min-h-[44px]"
          >
            Dismiss
          </Button>
        </div>
      )}

      {/* Household Selector */}
      {households.length > 1 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Select Household</CardTitle>
          </CardHeader>
          <CardContent>
            <Select
              value={selectedHousehold?.id}
              onValueChange={(id) => {
                const household = households.find((h) => h.id === id);
                setSelectedHousehold(household || null);
              }}
            >
              <SelectTrigger className="min-h-[44px]">
                <SelectValue placeholder="Select a household" />
              </SelectTrigger>
              <SelectContent>
                {households.map((h) => (
                  <SelectItem key={h.id} value={h.id}>
                    {h.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </CardContent>
        </Card>
      )}

      {selectedHousehold && (
        <>
          {/* Household Members */}
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <Users className="h-5 w-5 text-primary" />
                  <div>
                    <CardTitle>Members</CardTitle>
                    <CardDescription>
                      {selectedHousehold.members.length} member
                      {selectedHousehold.members.length !== 1 ? 's' : ''} in{' '}
                      {selectedHousehold.name}
                    </CardDescription>
                  </div>
                </div>
                {isAdmin && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setShowGrantDialog(true)}
                    className="min-h-[44px]"
                  >
                    <Plus className="h-4 w-4 mr-2" />
                    Grant Access
                  </Button>
                )}
              </div>
            </CardHeader>
            <CardContent>
              <div className="space-y-3">
                {selectedHousehold.members.map((member) => (
                  <div
                    key={member.id}
                    className="flex items-center justify-between p-3 bg-muted rounded-lg"
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center">
                        <Users className="h-5 w-5 text-primary" />
                      </div>
                      <div>
                        <p className="font-medium">{member.user?.name || 'Unknown'}</p>
                        <p className="text-sm text-muted-foreground">{member.user?.email}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge
                        variant={member.role === 'admin' ? 'default' : 'secondary'}
                        className="capitalize"
                      >
                        {member.role}
                      </Badge>
                      {member.userId === selectedHousehold.ownerId && (
                        <Badge variant="outline">Owner</Badge>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>

          {/* Permissions List */}
          <Card>
            <CardHeader>
              <div className="flex items-center gap-3">
                <Shield className="h-5 w-5 text-primary" />
                <div>
                  <CardTitle>Scoped Permissions</CardTitle>
                  <CardDescription>
                    Fine-grained access control for specific locations or containers
                  </CardDescription>
                </div>
              </div>
            </CardHeader>
            <CardContent>
              {isLoadingPermissions ? (
                <div className="space-y-3">
                  <Skeleton className="h-16 w-full" />
                  <Skeleton className="h-16 w-full" />
                </div>
              ) : permissions.length === 0 ? (
                <div className="text-center py-8 text-muted-foreground">
                  <Shield className="h-12 w-12 mx-auto mb-4 opacity-50" />
                  <p>No scoped permissions granted yet.</p>
                  <p className="text-sm mt-1">
                    Members have access based on their role. Use scoped permissions for fine-grained
                    control.
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {permissions.map((permission) => {
                    const levelInfo = PERMISSION_LEVELS[permission.permissionLevel];
                    const typeInfo = RESOURCE_TYPES[permission.resourceType];
                    const LevelIcon = levelInfo.icon;
                    const TypeIcon = typeInfo.icon;

                    return (
                      <div
                        key={permission.id}
                        className={`flex items-center justify-between p-3 rounded-lg ${levelInfo.bgColor}`}
                      >
                        <div className="flex items-center gap-3">
                          <div className="flex items-center gap-2">
                            <TypeIcon className="h-5 w-5 text-muted-foreground" />
                            <LevelIcon className={`h-5 w-5 ${levelInfo.color}`} />
                          </div>
                          <div>
                            <p className="font-medium">
                              {permission.grantedTo?.name ||
                                permission.grantedTo?.email ||
                                'Unknown'}
                            </p>
                            <p className="text-sm text-muted-foreground">
                              {levelInfo.label} access to {typeInfo.label.toLowerCase()}
                              {permission.resourceId && (
                                <span className="text-xs ml-1">
                                  ({permission.resourceId.slice(0, 8)}...)
                                </span>
                              )}
                            </p>
                          </div>
                        </div>
                        {isAdmin && (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => {
                              setPermissionToRevoke(permission);
                              setShowRevokeDialog(true);
                            }}
                            className="min-h-[44px] text-destructive hover:text-destructive"
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Permission Explanation */}
          <Card className="border-dashed">
            <CardContent className="py-6">
              <h3 className="font-medium mb-3">How Permissions Work</h3>
              <div className="space-y-2 text-sm text-muted-foreground">
                <p>
                  <strong>Role-based access:</strong> Members have base permissions from their role
                  (Admin, Editor, Viewer).
                </p>
                <p>
                  <strong>Scoped permissions:</strong> Grant additional access to specific locations
                  or containers.
                </p>
                <p>
                  <strong>Permission levels:</strong>
                </p>
                <ul className="list-disc list-inside ml-2 space-y-1">
                  <li>
                    <strong>View</strong> - Can see items but not modify
                  </li>
                  <li>
                    <strong>Edit</strong> - Can view and modify items
                  </li>
                  <li>
                    <strong>Admin</strong> - Full access including permissions management
                  </li>
                </ul>
              </div>
            </CardContent>
          </Card>
        </>
      )}

      {/* Grant Permission Dialog */}
      <Dialog
        open={showGrantDialog}
        onOpenChange={(open) => {
          setShowGrantDialog(open);
          if (!open) resetGrantForm();
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Grant Permission</DialogTitle>
            <DialogDescription>
              Give a household member access to specific resources.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            {/* User selection */}
            <div className="space-y-2">
              <label className="text-sm font-medium">Member</label>
              <Select value={grantUserId} onValueChange={setGrantUserId}>
                <SelectTrigger className="min-h-[44px]">
                  <SelectValue placeholder="Select a member" />
                </SelectTrigger>
                <SelectContent>
                  {selectedHousehold?.members
                    .filter((m) => m.userId !== session?.user?.id)
                    .map((m) => (
                      <SelectItem key={m.userId} value={m.userId}>
                        {m.user?.name || m.user?.email || 'Unknown'}
                      </SelectItem>
                    ))}
                </SelectContent>
              </Select>
            </div>

            {/* Permission level */}
            <div className="space-y-2">
              <label className="text-sm font-medium">Permission Level</label>
              <Select
                value={grantLevel}
                onValueChange={(v) => setGrantLevel(v as typeof grantLevel)}
              >
                <SelectTrigger className="min-h-[44px]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="view">
                    <div className="flex items-center gap-2">
                      <Eye className="h-4 w-4" />
                      View - Can view but not modify
                    </div>
                  </SelectItem>
                  <SelectItem value="edit">
                    <div className="flex items-center gap-2">
                      <Edit className="h-4 w-4" />
                      Edit - Can view and modify
                    </div>
                  </SelectItem>
                  <SelectItem value="admin">
                    <div className="flex items-center gap-2">
                      <ShieldCheck className="h-4 w-4" />
                      Admin - Full access
                    </div>
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>

            {/* Resource type */}
            <div className="space-y-2">
              <label className="text-sm font-medium">Scope</label>
              <Select value={grantType} onValueChange={(v) => setGrantType(v as typeof grantType)}>
                <SelectTrigger className="min-h-[44px]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">
                    <div className="flex items-center gap-2">
                      <Globe className="h-4 w-4" />
                      All Resources
                    </div>
                  </SelectItem>
                  <SelectItem value="location">
                    <div className="flex items-center gap-2">
                      <MapPin className="h-4 w-4" />
                      Specific Location
                    </div>
                  </SelectItem>
                  <SelectItem value="container">
                    <div className="flex items-center gap-2">
                      <Package className="h-4 w-4" />
                      Specific Container
                    </div>
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>

            {/* Resource selection (if not 'all') */}
            {grantType === 'location' && (
              <div className="space-y-2">
                <label className="text-sm font-medium">Location</label>
                <Select value={grantResourceId} onValueChange={setGrantResourceId}>
                  <SelectTrigger className="min-h-[44px]">
                    <SelectValue placeholder="Select a location" />
                  </SelectTrigger>
                  <SelectContent>
                    {locations.map((loc) => (
                      <SelectItem key={loc.id} value={loc.id}>
                        {loc.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}

            {grantType === 'container' && (
              <div className="space-y-2">
                <label className="text-sm font-medium">Container</label>
                <Select value={grantResourceId} onValueChange={setGrantResourceId}>
                  <SelectTrigger className="min-h-[44px]">
                    <SelectValue placeholder="Select a container" />
                  </SelectTrigger>
                  <SelectContent>
                    {containers.map((container) => (
                      <SelectItem key={container.id} value={container.id}>
                        {container.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}

            {/* Error display */}
            {grantError && (
              <div className="p-3 bg-destructive/10 text-destructive text-sm rounded-lg">
                {grantError}
              </div>
            )}
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setShowGrantDialog(false)}
              className="min-h-[44px]"
            >
              Cancel
            </Button>
            <Button
              onClick={handleGrantPermission}
              disabled={isGranting || !grantUserId || (grantType !== 'all' && !grantResourceId)}
              className="min-h-[44px]"
            >
              {isGranting ? (
                <>
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  Granting...
                </>
              ) : (
                <>
                  <CheckCircle className="h-4 w-4 mr-2" />
                  Grant Permission
                </>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Revoke Permission Dialog */}
      <Dialog open={showRevokeDialog} onOpenChange={setShowRevokeDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Revoke Permission?</DialogTitle>
            <DialogDescription>
              Are you sure you want to revoke this permission? The user will lose access to the
              specified resources.
            </DialogDescription>
          </DialogHeader>
          {permissionToRevoke && (
            <div className="py-4">
              <div className="p-3 bg-muted rounded-lg">
                <p className="font-medium">
                  {permissionToRevoke.grantedTo?.name ||
                    permissionToRevoke.grantedTo?.email ||
                    'Unknown'}
                </p>
                <p className="text-sm text-muted-foreground">
                  {PERMISSION_LEVELS[permissionToRevoke.permissionLevel].label} access to{' '}
                  {RESOURCE_TYPES[permissionToRevoke.resourceType].label.toLowerCase()}
                </p>
              </div>
            </div>
          )}
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setShowRevokeDialog(false)}
              className="min-h-[44px]"
            >
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={handleRevokePermission}
              disabled={isRevoking}
              className="min-h-[44px]"
            >
              {isRevoking ? (
                <>
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  Revoking...
                </>
              ) : (
                <>
                  <Trash2 className="h-4 w-4 mr-2" />
                  Revoke
                </>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
