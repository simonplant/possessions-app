'use client';

import { useState, useCallback } from 'react';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import {
  AlertTriangle,
  Check,
  Trash2,
  Pencil,
  X,
  Sparkles,
  Clock,
  MapPin,
  Package,
} from 'lucide-react';
import { CategoryPicker, CategoryPickerTrigger } from '@/components/CategoryPicker';
import { toast } from 'sonner';
import { logError } from '@/lib/error-logger';

interface Draft {
  id: string;
  name: string;
  category: string | null;
  description: string | null;
  photoUrl: string | null;
  aiSuggestedName: string | null;
  aiSuggestedCategory: string | null;
  createdAt: string;
  isOld: boolean;
  daysOld: number;
  currentBuilding: { id: string; name: string } | null;
  currentLocation: { id: string; name: string } | null;
  currentContainer: { id: string; name: string } | null;
}

interface DraftsListProps {
  initialDrafts: Draft[];
}

export function DraftsList({ initialDrafts }: DraftsListProps) {
  const router = useRouter();
  const [drafts, setDrafts] = useState<Draft[]>(initialDrafts);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editCategory, setEditCategory] = useState<string | null>(null);
  const [categoryPickerOpen, setCategoryPickerOpen] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [completingId, setCompletingId] = useState<string | null>(null);

  const handleSelectAll = useCallback(() => {
    if (selectedIds.size === drafts.length) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(drafts.map((d) => d.id)));
    }
  }, [drafts, selectedIds.size]);

  const handleSelectOne = useCallback((id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  }, []);

  const handleBulkDelete = async () => {
    if (selectedIds.size === 0) return;

    const confirmed = window.confirm(
      `Delete ${selectedIds.size} draft${selectedIds.size === 1 ? '' : 's'}? This cannot be undone.`
    );
    if (!confirmed) return;

    setIsDeleting(true);
    try {
      const response = await fetch('/api/items/drafts/bulk-delete', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ itemIds: Array.from(selectedIds) }),
      });

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.error || 'Failed to delete drafts');
      }

      const result = await response.json();
      toast.success(result.message);

      // Remove deleted items from state
      setDrafts((prev) => prev.filter((d) => !selectedIds.has(d.id)));
      setSelectedIds(new Set());
      router.refresh();
    } catch (error) {
      logError(error, { componentName: 'DraftsList', userAction: 'bulkDelete' });
      toast.error('Failed to delete drafts');
    } finally {
      setIsDeleting(false);
    }
  };

  const handleDeleteOne = async (id: string) => {
    const confirmed = window.confirm('Delete this draft? This cannot be undone.');
    if (!confirmed) return;

    try {
      const response = await fetch('/api/items/drafts/bulk-delete', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ itemIds: [id] }),
      });

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.error || 'Failed to delete draft');
      }

      toast.success('Draft deleted');
      setDrafts((prev) => prev.filter((d) => d.id !== id));
      router.refresh();
    } catch (error) {
      logError(error, { componentName: 'DraftsList', userAction: 'deleteOne' });
      toast.error('Failed to delete draft');
    }
  };

  const startEditing = (draft: Draft) => {
    setEditingId(draft.id);
    setEditName(draft.name === 'Unlabeled item' ? '' : draft.name);
    setEditCategory(draft.category);
  };

  const cancelEditing = () => {
    setEditingId(null);
    setEditName('');
    setEditCategory(null);
  };

  const saveEditing = async () => {
    if (!editingId) return;

    const trimmedName = editName.trim();
    if (!trimmedName) {
      toast.error('Name is required');
      return;
    }

    try {
      const response = await fetch(`/api/items/${editingId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: trimmedName,
          category: editCategory,
        }),
      });

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.error || 'Failed to update draft');
      }

      toast.success('Draft updated');
      setDrafts((prev) =>
        prev.map((d) => (d.id === editingId ? { ...d, name: trimmedName, category: editCategory } : d))
      );
      cancelEditing();
    } catch (error) {
      logError(error, { componentName: 'DraftsList', userAction: 'saveEditing' });
      toast.error('Failed to update draft');
    }
  };

  const handleComplete = async (id: string) => {
    const draft = drafts.find((d) => d.id === id);
    if (!draft) return;

    if (draft.name === 'Unlabeled item') {
      toast.error('Please add a name before completing');
      startEditing(draft);
      return;
    }

    setCompletingId(id);
    try {
      const response = await fetch(`/api/items/${id}/complete-draft`, {
        method: 'POST',
      });

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.error || 'Failed to complete draft');
      }

      toast.success('Item completed and added to inventory');
      setDrafts((prev) => prev.filter((d) => d.id !== id));
      router.refresh();
    } catch (error) {
      logError(error, { componentName: 'DraftsList', userAction: 'completeDraft' });
      toast.error('Failed to complete draft');
    } finally {
      setCompletingId(null);
    }
  };

  const applyAiSuggestion = (draft: Draft, field: 'name' | 'category') => {
    if (field === 'name' && draft.aiSuggestedName) {
      setEditName(draft.aiSuggestedName);
    } else if (field === 'category' && draft.aiSuggestedCategory) {
      setEditCategory(draft.aiSuggestedCategory);
    }
  };

  if (drafts.length === 0) {
    return (
      <Card className="p-12">
        <div className="text-center" role="status" aria-label="No drafts">
          <Check className="h-12 w-12 mx-auto text-green-500 mb-4" aria-hidden="true" />
          <h3 className="text-lg font-semibold mb-2">All caught up!</h3>
          <p className="text-muted-foreground">No draft items need your attention.</p>
        </div>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      {/* Bulk Actions Bar */}
      <div className="flex items-center justify-between p-4 bg-muted/50 rounded-lg">
        <div className="flex items-center gap-4">
          <Checkbox
            id="select-all"
            checked={selectedIds.size === drafts.length && drafts.length > 0}
            onCheckedChange={handleSelectAll}
            aria-label="Select all drafts"
          />
          <label htmlFor="select-all" className="text-sm text-muted-foreground cursor-pointer">
            {selectedIds.size > 0
              ? `${selectedIds.size} selected`
              : `Select all (${drafts.length})`}
          </label>
        </div>
        {selectedIds.size > 0 && (
          <Button
            variant="destructive"
            size="sm"
            onClick={handleBulkDelete}
            disabled={isDeleting}
          >
            <Trash2 className="h-4 w-4 mr-2" aria-hidden="true" />
            {isDeleting ? 'Deleting...' : `Delete ${selectedIds.size}`}
          </Button>
        )}
      </div>

      {/* Drafts List */}
      <div className="space-y-3">
        {drafts.map((draft) => {
          const isEditing = editingId === draft.id;
          const isCompleting = completingId === draft.id;

          return (
            <Card
              key={draft.id}
              className={draft.isOld ? 'border-yellow-500' : undefined}
              aria-label={`Draft: ${draft.name}`}
            >
              <CardContent className="p-4">
                <div className="flex gap-4">
                  {/* Checkbox */}
                  <div className="flex items-start pt-1">
                    <Checkbox
                      checked={selectedIds.has(draft.id)}
                      onCheckedChange={() => handleSelectOne(draft.id)}
                      aria-label={`Select ${draft.name}`}
                    />
                  </div>

                  {/* Photo */}
                  <div className="shrink-0">
                    {draft.photoUrl ? (
                      <div className="relative w-20 h-20 rounded-md overflow-hidden bg-muted">
                        <Image
                          src={draft.photoUrl}
                          alt={draft.name}
                          fill
                          className="object-cover"
                          sizes="80px"
                        />
                      </div>
                    ) : (
                      <div className="w-20 h-20 rounded-md bg-muted flex items-center justify-center">
                        <Package className="h-8 w-8 text-muted-foreground" />
                      </div>
                    )}
                  </div>

                  {/* Content */}
                  <div className="flex-1 min-w-0 space-y-2">
                    {isEditing ? (
                      /* Edit Mode */
                      <div className="space-y-3">
                        <div>
                          <label className="text-sm text-muted-foreground mb-1 block">Name</label>
                          <div className="flex gap-2">
                            <Input
                              value={editName}
                              onChange={(e) => setEditName(e.target.value)}
                              placeholder="Enter item name..."
                              className="flex-1"
                              autoFocus
                            />
                            {draft.aiSuggestedName && editName !== draft.aiSuggestedName && (
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => applyAiSuggestion(draft, 'name')}
                                title={`Use AI suggestion: ${draft.aiSuggestedName}`}
                              >
                                <Sparkles className="h-4 w-4 text-blue-500" />
                              </Button>
                            )}
                          </div>
                        </div>
                        <div>
                          <label className="text-sm text-muted-foreground mb-1 block">Category</label>
                          <div className="flex gap-2">
                            <div className="flex-1">
                              <CategoryPickerTrigger
                                value={editCategory}
                                onClick={() => setCategoryPickerOpen(true)}
                              />
                            </div>
                            {draft.aiSuggestedCategory && editCategory !== draft.aiSuggestedCategory && (
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => applyAiSuggestion(draft, 'category')}
                                title={`Use AI suggestion: ${draft.aiSuggestedCategory}`}
                              >
                                <Sparkles className="h-4 w-4 text-blue-500" />
                              </Button>
                            )}
                          </div>
                          <CategoryPicker
                            value={editCategory}
                            onChange={setEditCategory}
                            open={categoryPickerOpen}
                            onOpenChange={setCategoryPickerOpen}
                          />
                        </div>
                        <div className="flex gap-2">
                          <Button size="sm" onClick={saveEditing}>
                            <Check className="h-4 w-4 mr-1" />
                            Save
                          </Button>
                          <Button variant="outline" size="sm" onClick={cancelEditing}>
                            <X className="h-4 w-4 mr-1" />
                            Cancel
                          </Button>
                        </div>
                      </div>
                    ) : (
                      /* View Mode */
                      <>
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <p
                              className={`font-medium ${draft.name === 'Unlabeled item' ? 'text-muted-foreground italic' : ''}`}
                            >
                              {draft.name}
                              {draft.aiSuggestedName && draft.name === 'Unlabeled item' && (
                                <span className="ml-2 text-sm text-blue-600 font-normal not-italic">
                                  <Sparkles className="h-3 w-3 inline mr-1" />
                                  {draft.aiSuggestedName}
                                </span>
                              )}
                            </p>
                            {draft.category && (
                              <Badge variant="secondary" className="mt-1">
                                {draft.category}
                              </Badge>
                            )}
                            {!draft.category && draft.aiSuggestedCategory && (
                              <span className="text-sm text-blue-600 mt-1 inline-flex items-center">
                                <Sparkles className="h-3 w-3 mr-1" />
                                {draft.aiSuggestedCategory}
                              </span>
                            )}
                          </div>
                          {draft.isOld && (
                            <Badge variant="outline" className="border-yellow-500 text-yellow-600 shrink-0">
                              <AlertTriangle className="h-3 w-3 mr-1" />
                              {draft.daysOld} days old
                            </Badge>
                          )}
                        </div>

                        {/* Location info */}
                        {(draft.currentBuilding || draft.currentLocation) && (
                          <div className="flex items-center gap-1 text-sm text-muted-foreground">
                            <MapPin className="h-3 w-3" />
                            {[draft.currentBuilding?.name, draft.currentLocation?.name]
                              .filter(Boolean)
                              .join(' → ')}
                          </div>
                        )}

                        {/* Created date */}
                        <div className="flex items-center gap-1 text-sm text-muted-foreground">
                          <Clock className="h-3 w-3" />
                          Created {new Date(draft.createdAt).toLocaleDateString()}
                        </div>
                      </>
                    )}
                  </div>

                  {/* Actions */}
                  {!isEditing && (
                    <div className="flex flex-col gap-2 shrink-0">
                      <Button
                        size="sm"
                        onClick={() => handleComplete(draft.id)}
                        disabled={isCompleting}
                      >
                        <Check className="h-4 w-4 mr-1" />
                        {isCompleting ? 'Completing...' : 'Complete'}
                      </Button>
                      <Button variant="outline" size="sm" onClick={() => startEditing(draft)}>
                        <Pencil className="h-4 w-4 mr-1" />
                        Edit
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        className="text-destructive hover:text-destructive"
                        onClick={() => handleDeleteOne(draft.id)}
                      >
                        <Trash2 className="h-4 w-4 mr-1" />
                        Delete
                      </Button>
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
