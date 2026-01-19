'use client';

import { useState } from 'react';
import { Trash2, Edit2, Check, X } from 'lucide-react';
import { ConfidenceIndicator } from '@/components/ConfidenceIndicator';

export interface ReviewableItem {
  name: string;
  category?: string;
  subCategory?: string;
  quantity?: number;
  estimatedValue?: number;
  condition?: string;
  features?: string[];
  confidence?: number;
}

interface BatchItemReviewProps {
  items: ReviewableItem[];
  onSave: (items: ReviewableItem[]) => void;
  onCancel: () => void;
  containerName?: string;
}

/**
 * BatchItemReview Component
 *
 * Review and edit AI-detected items before batch creation.
 * PRD: "Capture now, refine later" - allow quick confirmation or detailed editing
 */
export function BatchItemReview({
  items: initialItems,
  onSave,
  onCancel,
  containerName,
}: BatchItemReviewProps) {
  const [items, setItems] = useState<ReviewableItem[]>(initialItems);
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const [editForm, setEditForm] = useState<ReviewableItem | null>(null);

  const handleDelete = (index: number) => {
    setItems(items.filter((_, i) => i !== index));
  };

  const handleEdit = (index: number) => {
    setEditingIndex(index);
    setEditForm({ ...items[index] });
  };

  const handleSaveEdit = () => {
    if (editingIndex !== null && editForm) {
      const newItems = [...items];
      newItems[editingIndex] = editForm;
      setItems(newItems);
      setEditingIndex(null);
      setEditForm(null);
    }
  };

  const handleCancelEdit = () => {
    setEditingIndex(null);
    setEditForm(null);
  };

  const handleSaveAll = () => {
    if (items.length > 0) {
      onSave(items);
    }
  };

  return (
    <div className="w-full space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-lg font-semibold text-foreground">Review Detected Items</h3>
          <p className="text-sm text-muted-foreground mt-1">
            {items.length} item{items.length !== 1 ? 's' : ''} found
            {containerName && ` in ${containerName}`}
          </p>
        </div>
      </div>

      {/* Items List */}
      <div className="space-y-3">
        {items.length === 0 ? (
          <div className="text-center py-12 bg-muted rounded-lg">
            <p className="text-muted-foreground">No items to review. Add items or cancel.</p>
          </div>
        ) : (
          items.map((item, index) => (
            <div
              key={index}
              className="bg-background border border-border rounded-lg p-4 hover:border-border transition-colors"
            >
              {editingIndex === index && editForm ? (
                /* Edit Mode */
                <div className="space-y-3">
                  <input
                    type="text"
                    value={editForm.name}
                    onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
                    className="w-full px-3 py-2 border border-border rounded-md focus:outline-none focus:ring-2 focus:ring-ring"
                    placeholder="Item name"
                  />

                  <div className="grid grid-cols-2 gap-3">
                    <input
                      type="text"
                      value={editForm.category || ''}
                      onChange={(e) => setEditForm({ ...editForm, category: e.target.value })}
                      className="px-3 py-2 border border-border rounded-md focus:outline-none focus:ring-2 focus:ring-ring"
                      placeholder="Category"
                    />

                    <input
                      type="number"
                      value={editForm.quantity || 1}
                      onChange={(e) =>
                        setEditForm({
                          ...editForm,
                          quantity: parseInt(e.target.value) || 1,
                        })
                      }
                      className="px-3 py-2 border border-border rounded-md focus:outline-none focus:ring-2 focus:ring-ring"
                      placeholder="Quantity"
                      min="1"
                    />

                    <input
                      type="number"
                      value={editForm.estimatedValue || ''}
                      onChange={(e) =>
                        setEditForm({
                          ...editForm,
                          estimatedValue: parseFloat(e.target.value) || 0,
                        })
                      }
                      className="px-3 py-2 border border-border rounded-md focus:outline-none focus:ring-2 focus:ring-ring"
                      placeholder="Value ($)"
                      step="0.01"
                      min="0"
                    />

                    <input
                      type="text"
                      value={editForm.condition || ''}
                      onChange={(e) => setEditForm({ ...editForm, condition: e.target.value })}
                      className="px-3 py-2 border border-border rounded-md focus:outline-none focus:ring-2 focus:ring-ring"
                      placeholder="Condition"
                    />
                  </div>

                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={handleCancelEdit}
                      className="flex-1 px-4 py-2 bg-muted text-muted-foreground rounded-md hover:bg-muted transition-colors"
                    >
                      <X className="w-4 h-4 inline mr-1" />
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={handleSaveEdit}
                      className="flex-1 px-4 py-2 bg-primary text-white rounded-md hover:bg-primary/90 transition-colors"
                    >
                      <Check className="w-4 h-4 inline mr-1" />
                      Save
                    </button>
                  </div>
                </div>
              ) : (
                /* View Mode */
                <div className="flex items-start justify-between">
                  <div className="flex-1">
                    <h4 className="font-medium text-foreground">{item.name}</h4>

                    <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
                      {item.category && (
                        <span className="inline-flex items-center">
                          <span className="font-medium">Category:</span>
                          <span className="ml-1">{item.category}</span>
                        </span>
                      )}

                      {item.quantity && item.quantity > 1 && (
                        <span className="inline-flex items-center">
                          <span className="font-medium">Qty:</span>
                          <span className="ml-1">{item.quantity}</span>
                        </span>
                      )}

                      {item.estimatedValue && (
                        <span className="inline-flex items-center">
                          <span className="font-medium">Value:</span>
                          <span className="ml-1">${item.estimatedValue}</span>
                        </span>
                      )}

                      {item.condition && (
                        <span className="inline-flex items-center">
                          <span className="font-medium">Condition:</span>
                          <span className="ml-1 capitalize">{item.condition}</span>
                        </span>
                      )}
                    </div>

                    {item.features && item.features.length > 0 && (
                      <div className="mt-2 flex flex-wrap gap-1">
                        {item.features.slice(0, 5).map((feature, i) => (
                          <span
                            key={i}
                            className="inline-block px-2 py-1 bg-muted text-muted-foreground text-xs rounded"
                          >
                            {feature}
                          </span>
                        ))}
                      </div>
                    )}

                    {/* Confidence indicator - shows for all confidence levels */}
                    {item.confidence !== undefined && (
                      <div className="mt-2">
                        <ConfidenceIndicator confidence={item.confidence} size="sm" />
                      </div>
                    )}
                  </div>

                  <div className="flex gap-2 ml-4">
                    <button
                      type="button"
                      onClick={() => handleEdit(index)}
                      className="p-2 text-primary hover:bg-blue-50 rounded-md transition-colors"
                      title="Edit item"
                    >
                      <Edit2 className="w-4 h-4" />
                    </button>

                    <button
                      type="button"
                      onClick={() => handleDelete(index)}
                      className="p-2 text-destructive hover:bg-red-50 rounded-md transition-colors"
                      title="Delete item"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              )}
            </div>
          ))
        )}
      </div>

      {/* Action Buttons */}
      <div className="flex gap-3 pt-4 border-t border-border">
        <button
          type="button"
          onClick={onCancel}
          className="flex-1 px-6 py-3 bg-muted text-muted-foreground rounded-lg hover:bg-muted transition-colors font-medium"
        >
          Cancel
        </button>

        <button
          type="button"
          onClick={handleSaveAll}
          disabled={items.length === 0}
          className="flex-1 px-6 py-3 bg-primary text-white rounded-lg hover:bg-primary/90 transition-colors font-medium disabled:opacity-50 disabled:cursor-not-allowed"
        >
          Create {items.length} Item{items.length !== 1 ? 's' : ''}
        </button>
      </div>
    </div>
  );
}
