'use client';

/**
 * Undo Toast Context
 *
 * Manages undo operation toasts with a queue system.
 * Shows toast notifications after bulk/destructive operations with undo action.
 * Supports queueing multiple undo operations if user acts quickly.
 *
 * PRD Requirement: L1-002 - Surface undo functionality to users via toast notifications
 */

import React, { createContext, useContext, useCallback, useRef, useState } from 'react';
import { toast } from 'sonner';
import { Undo2, CheckCircle, XCircle, AlertCircle } from 'lucide-react';

/**
 * Represents a pending undo operation
 */
export interface UndoOperation {
  id: string;
  operationType: string;
  description: string;
  createdAt: Date;
  expiresAt: Date;
}

interface UndoToastContextValue {
  /**
   * Show an undo toast for an operation
   * @param operation - The undo operation from the API
   * @param onUndo - Optional callback after successful undo
   */
  showUndoToast: (operation: UndoOperation, onUndo?: () => void) => void;

  /**
   * Queue of pending undo operations (FIFO)
   */
  pendingUndos: UndoOperation[];

  /**
   * Whether an undo is currently executing
   */
  isUndoing: boolean;

  /**
   * Execute undo for a specific operation by ID
   */
  executeUndo: (operationId: string) => Promise<boolean>;
}

const UndoToastContext = createContext<UndoToastContextValue | null>(null);

/**
 * Custom hook to access undo toast functionality
 */
export function useUndoToast() {
  const context = useContext(UndoToastContext);
  if (!context) {
    throw new Error('useUndoToast must be used within an UndoToastProvider');
  }
  return context;
}

/**
 * Calculate time remaining until expiration
 */
function getTimeRemaining(expiresAt: Date): number {
  return Math.max(0, new Date(expiresAt).getTime() - Date.now());
}

/**
 * Format operation type for display
 */
function formatOperationType(type: string): string {
  const typeMap: Record<string, string> = {
    move: 'Move',
    unpack: 'Unpack',
    delete: 'Delete',
    merge: 'Merge',
    bulk_update: 'Bulk update',
    bulk_move: 'Bulk move',
    bulk_delete: 'Bulk delete',
  };
  return typeMap[type] || type;
}

interface UndoToastProviderProps {
  children: React.ReactNode;
}

export function UndoToastProvider({ children }: UndoToastProviderProps) {
  const [pendingUndos, setPendingUndos] = useState<UndoOperation[]>([]);
  const [isUndoing, setIsUndoing] = useState(false);

  // Track callbacks for undo operations
  const undoCallbacks = useRef<Map<string, () => void>>(new Map());

  /**
   * Execute an undo operation via API
   */
  const executeUndo = useCallback(async (operationId: string): Promise<boolean> => {
    setIsUndoing(true);

    try {
      const response = await fetch('/api/undo/execute', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ operationId }),
      });

      if (!response.ok) {
        const data = await response.json();

        // Check if undo is no longer available
        if (data.code === 'UNDO_NOT_AVAILABLE') {
          toast.error('Undo no longer available', {
            description: data.error || 'This operation has expired or was already undone',
            icon: <AlertCircle className="h-5 w-5" aria-hidden="true" />,
          });
          return false;
        }

        throw new Error(data.error || 'Failed to undo operation');
      }

      const data = await response.json();

      // Show success toast
      toast.success('Operation undone', {
        description: data.description || 'Successfully restored previous state',
        icon: <CheckCircle className="h-5 w-5" aria-hidden="true" />,
      });

      // Remove from pending queue
      setPendingUndos((prev) => prev.filter((op) => op.id !== operationId));

      // Execute callback if registered
      const callback = undoCallbacks.current.get(operationId);
      if (callback) {
        callback();
        undoCallbacks.current.delete(operationId);
      }

      return true;
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      toast.error('Failed to undo', {
        description: message,
        icon: <XCircle className="h-5 w-5" aria-hidden="true" />,
      });
      return false;
    } finally {
      setIsUndoing(false);
    }
  }, []);

  /**
   * Show an undo toast for an operation
   */
  const showUndoToast = useCallback(
    (operation: UndoOperation, onUndo?: () => void) => {
      // Add to pending queue
      setPendingUndos((prev) => {
        // Check if already in queue
        if (prev.some((op) => op.id === operation.id)) {
          return prev;
        }
        return [...prev, operation];
      });

      // Register callback if provided
      if (onUndo) {
        undoCallbacks.current.set(operation.id, onUndo);
      }

      // Calculate duration based on expiration (max 10 seconds per AC)
      const timeRemaining = getTimeRemaining(operation.expiresAt);
      const duration = Math.min(10000, timeRemaining);

      // Show toast with undo action
      toast(operation.description || formatOperationType(operation.operationType), {
        id: `undo-${operation.id}`,
        duration,
        action: {
          label: 'Undo',
          onClick: () => {
            executeUndo(operation.id);
          },
        },
        icon: <Undo2 className="h-5 w-5" aria-hidden="true" />,
        description: 'Click undo to restore',
        onDismiss: () => {
          // Clean up from pending queue when toast is dismissed
          setPendingUndos((prev) => prev.filter((op) => op.id !== operation.id));
          undoCallbacks.current.delete(operation.id);
        },
        // 44px touch target for undo button via CSS
        classNames: {
          actionButton: 'min-h-[44px] min-w-[44px] px-4 font-medium',
        },
      });
    },
    [executeUndo]
  );

  const value: UndoToastContextValue = {
    showUndoToast,
    pendingUndos,
    isUndoing,
    executeUndo,
  };

  return <UndoToastContext.Provider value={value}>{children}</UndoToastContext.Provider>;
}
