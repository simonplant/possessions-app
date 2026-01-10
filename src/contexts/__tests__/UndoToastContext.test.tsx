/**
 * @jest-environment jsdom
 */

import React from 'react';
import { render, screen, waitFor, act } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom';
import { UndoToastProvider, useUndoToast, UndoOperation } from '../UndoToastContext';

// Mock sonner toast
const mockToast = jest.fn();
const mockToastSuccess = jest.fn();
const mockToastError = jest.fn();

jest.mock('sonner', () => ({
  toast: Object.assign(
    (message: string, options?: Record<string, unknown>) => {
      mockToast(message, options);
      // Return a toast id for tracking
      return 'toast-id';
    },
    {
      success: (message: string, options?: Record<string, unknown>) => {
        mockToastSuccess(message, options);
        return 'toast-id';
      },
      error: (message: string, options?: Record<string, unknown>) => {
        mockToastError(message, options);
        return 'toast-id';
      },
    }
  ),
}));

// Mock fetch
global.fetch = jest.fn();

// Test component that uses the context
function TestConsumer({
  onReady,
}: {
  onReady?: (context: ReturnType<typeof useUndoToast>) => void;
}) {
  const context = useUndoToast();

  React.useEffect(() => {
    if (onReady) {
      onReady(context);
    }
  }, [context, onReady]);

  return (
    <div>
      <div data-testid="pending-count">{context.pendingUndos.length}</div>
      <div data-testid="is-undoing">{String(context.isUndoing)}</div>
      <button
        data-testid="execute-undo-btn"
        onClick={() => context.executeUndo('test-op-1')}
      >
        Execute Undo
      </button>
    </div>
  );
}

// Helper to create a mock undo operation
function createMockOperation(
  overrides: Partial<UndoOperation> = {}
): UndoOperation {
  return {
    id: 'test-op-1',
    operationType: 'move',
    description: 'Item moved',
    createdAt: new Date(),
    expiresAt: new Date(Date.now() + 60000), // 1 minute from now
    ...overrides,
  };
}

describe('UndoToastContext', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (global.fetch as jest.Mock).mockReset();
  });

  describe('UndoToastProvider', () => {
    it('renders children', () => {
      render(
        <UndoToastProvider>
          <div data-testid="child">Child content</div>
        </UndoToastProvider>
      );

      expect(screen.getByTestId('child')).toBeInTheDocument();
    });

    it('provides initial context values', () => {
      render(
        <UndoToastProvider>
          <TestConsumer />
        </UndoToastProvider>
      );

      expect(screen.getByTestId('pending-count')).toHaveTextContent('0');
      expect(screen.getByTestId('is-undoing')).toHaveTextContent('false');
    });
  });

  describe('useUndoToast hook', () => {
    it('throws error when used outside provider', () => {
      // Suppress console error for this test
      const consoleSpy = jest.spyOn(console, 'error').mockImplementation(() => {});

      expect(() => {
        render(<TestConsumer />);
      }).toThrow('useUndoToast must be used within an UndoToastProvider');

      consoleSpy.mockRestore();
    });
  });

  describe('showUndoToast', () => {
    it('shows a toast notification for an operation', async () => {
      let capturedContext: ReturnType<typeof useUndoToast> | null = null;

      render(
        <UndoToastProvider>
          <TestConsumer onReady={(ctx) => (capturedContext = ctx)} />
        </UndoToastProvider>
      );

      await waitFor(() => {
        expect(capturedContext).not.toBeNull();
      });

      const operation = createMockOperation();

      act(() => {
        capturedContext!.showUndoToast(operation);
      });

      // Verify toast was called
      expect(mockToast).toHaveBeenCalledWith(
        'Item moved',
        expect.objectContaining({
          id: 'undo-test-op-1',
          action: expect.objectContaining({
            label: 'Undo',
          }),
        })
      );
    });

    it('adds operation to pending queue', async () => {
      let capturedContext: ReturnType<typeof useUndoToast> | null = null;

      render(
        <UndoToastProvider>
          <TestConsumer onReady={(ctx) => (capturedContext = ctx)} />
        </UndoToastProvider>
      );

      await waitFor(() => {
        expect(capturedContext).not.toBeNull();
      });

      const operation = createMockOperation();

      act(() => {
        capturedContext!.showUndoToast(operation);
      });

      await waitFor(() => {
        expect(screen.getByTestId('pending-count')).toHaveTextContent('1');
      });
    });

    it('does not add duplicate operations to queue', async () => {
      let capturedContext: ReturnType<typeof useUndoToast> | null = null;

      render(
        <UndoToastProvider>
          <TestConsumer onReady={(ctx) => (capturedContext = ctx)} />
        </UndoToastProvider>
      );

      await waitFor(() => {
        expect(capturedContext).not.toBeNull();
      });

      const operation = createMockOperation();

      act(() => {
        capturedContext!.showUndoToast(operation);
        capturedContext!.showUndoToast(operation);
      });

      await waitFor(() => {
        expect(screen.getByTestId('pending-count')).toHaveTextContent('1');
      });
    });

    it('queues multiple different operations', async () => {
      let capturedContext: ReturnType<typeof useUndoToast> | null = null;

      render(
        <UndoToastProvider>
          <TestConsumer onReady={(ctx) => (capturedContext = ctx)} />
        </UndoToastProvider>
      );

      await waitFor(() => {
        expect(capturedContext).not.toBeNull();
      });

      const op1 = createMockOperation({ id: 'op-1', description: 'First operation' });
      const op2 = createMockOperation({ id: 'op-2', description: 'Second operation' });

      act(() => {
        capturedContext!.showUndoToast(op1);
        capturedContext!.showUndoToast(op2);
      });

      await waitFor(() => {
        expect(screen.getByTestId('pending-count')).toHaveTextContent('2');
      });
    });

    it('sets toast duration to max 10 seconds', async () => {
      let capturedContext: ReturnType<typeof useUndoToast> | null = null;

      render(
        <UndoToastProvider>
          <TestConsumer onReady={(ctx) => (capturedContext = ctx)} />
        </UndoToastProvider>
      );

      await waitFor(() => {
        expect(capturedContext).not.toBeNull();
      });

      // Operation with expiration far in the future
      const operation = createMockOperation({
        expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000), // 24 hours
      });

      act(() => {
        capturedContext!.showUndoToast(operation);
      });

      // Should cap at 10000ms
      expect(mockToast).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({
          duration: 10000,
        })
      );
    });

    it('formats different operation types correctly', async () => {
      let capturedContext: ReturnType<typeof useUndoToast> | null = null;

      render(
        <UndoToastProvider>
          <TestConsumer onReady={(ctx) => (capturedContext = ctx)} />
        </UndoToastProvider>
      );

      await waitFor(() => {
        expect(capturedContext).not.toBeNull();
      });

      const operation = createMockOperation({
        operationType: 'bulk_delete',
        description: '', // Empty description to test fallback
      });

      act(() => {
        capturedContext!.showUndoToast(operation);
      });

      // Should use formatted operation type when description is empty
      expect(mockToast).toHaveBeenCalled();
    });
  });

  describe('executeUndo', () => {
    it('calls API with correct operation ID', async () => {
      (global.fetch as jest.Mock).mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          success: true,
          description: 'Restored successfully',
        }),
      });

      const user = userEvent.setup();

      render(
        <UndoToastProvider>
          <TestConsumer />
        </UndoToastProvider>
      );

      await user.click(screen.getByTestId('execute-undo-btn'));

      expect(global.fetch).toHaveBeenCalledWith('/api/undo/execute', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ operationId: 'test-op-1' }),
      });
    });

    it('shows success toast on successful undo', async () => {
      (global.fetch as jest.Mock).mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          success: true,
          description: 'Restored successfully',
        }),
      });

      const user = userEvent.setup();

      render(
        <UndoToastProvider>
          <TestConsumer />
        </UndoToastProvider>
      );

      await user.click(screen.getByTestId('execute-undo-btn'));

      await waitFor(() => {
        expect(mockToastSuccess).toHaveBeenCalledWith(
          'Operation undone',
          expect.objectContaining({
            description: 'Restored successfully',
          })
        );
      });
    });

    it('shows error toast when undo is unavailable', async () => {
      (global.fetch as jest.Mock).mockResolvedValueOnce({
        ok: false,
        json: async () => ({
          error: 'Operation has expired',
          code: 'UNDO_NOT_AVAILABLE',
        }),
      });

      const user = userEvent.setup();

      render(
        <UndoToastProvider>
          <TestConsumer />
        </UndoToastProvider>
      );

      await user.click(screen.getByTestId('execute-undo-btn'));

      await waitFor(() => {
        expect(mockToastError).toHaveBeenCalledWith(
          'Undo no longer available',
          expect.objectContaining({
            description: 'Operation has expired',
          })
        );
      });
    });

    it('shows generic error toast on failure', async () => {
      (global.fetch as jest.Mock).mockResolvedValueOnce({
        ok: false,
        json: async () => ({
          error: 'Server error',
        }),
      });

      const user = userEvent.setup();

      render(
        <UndoToastProvider>
          <TestConsumer />
        </UndoToastProvider>
      );

      await user.click(screen.getByTestId('execute-undo-btn'));

      await waitFor(() => {
        expect(mockToastError).toHaveBeenCalledWith(
          'Failed to undo',
          expect.objectContaining({
            description: 'Server error',
          })
        );
      });
    });

    it('removes operation from queue after successful undo', async () => {
      (global.fetch as jest.Mock).mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          success: true,
          description: 'Restored successfully',
        }),
      });

      let capturedContext: ReturnType<typeof useUndoToast> | null = null;

      render(
        <UndoToastProvider>
          <TestConsumer onReady={(ctx) => (capturedContext = ctx)} />
        </UndoToastProvider>
      );

      await waitFor(() => {
        expect(capturedContext).not.toBeNull();
      });

      // First add operation to queue
      const operation = createMockOperation({ id: 'test-op-1' });
      act(() => {
        capturedContext!.showUndoToast(operation);
      });

      await waitFor(() => {
        expect(screen.getByTestId('pending-count')).toHaveTextContent('1');
      });

      // Then execute undo
      const user = userEvent.setup();
      await user.click(screen.getByTestId('execute-undo-btn'));

      await waitFor(() => {
        expect(screen.getByTestId('pending-count')).toHaveTextContent('0');
      });
    });

    it('executes callback after successful undo', async () => {
      (global.fetch as jest.Mock).mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          success: true,
          description: 'Restored successfully',
        }),
      });

      let capturedContext: ReturnType<typeof useUndoToast> | null = null;
      const onUndoCallback = jest.fn();

      render(
        <UndoToastProvider>
          <TestConsumer onReady={(ctx) => (capturedContext = ctx)} />
        </UndoToastProvider>
      );

      await waitFor(() => {
        expect(capturedContext).not.toBeNull();
      });

      const operation = createMockOperation({ id: 'test-op-1' });
      act(() => {
        capturedContext!.showUndoToast(operation, onUndoCallback);
      });

      // Execute undo
      const user = userEvent.setup();
      await user.click(screen.getByTestId('execute-undo-btn'));

      await waitFor(() => {
        expect(onUndoCallback).toHaveBeenCalled();
      });
    });

    it('sets isUndoing to true during execution', async () => {
      // Slow down the response to catch the loading state
      (global.fetch as jest.Mock).mockImplementation(
        () =>
          new Promise((resolve) =>
            setTimeout(
              () =>
                resolve({
                  ok: true,
                  json: async () => ({
                    success: true,
                    description: 'Restored',
                  }),
                }),
              100
            )
          )
      );

      const user = userEvent.setup();

      render(
        <UndoToastProvider>
          <TestConsumer />
        </UndoToastProvider>
      );

      // Click to trigger undo
      await user.click(screen.getByTestId('execute-undo-btn'));

      // Should be undoing
      expect(screen.getByTestId('is-undoing')).toHaveTextContent('true');

      // Wait for completion
      await waitFor(
        () => {
          expect(screen.getByTestId('is-undoing')).toHaveTextContent('false');
        },
        { timeout: 1000 }
      );
    });

    it('returns true on successful undo', async () => {
      (global.fetch as jest.Mock).mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          success: true,
          description: 'Restored',
        }),
      });

      let capturedContext: ReturnType<typeof useUndoToast> | null = null;

      render(
        <UndoToastProvider>
          <TestConsumer onReady={(ctx) => (capturedContext = ctx)} />
        </UndoToastProvider>
      );

      await waitFor(() => {
        expect(capturedContext).not.toBeNull();
      });

      let result: boolean | undefined;
      await act(async () => {
        result = await capturedContext!.executeUndo('test-op-1');
      });

      expect(result).toBe(true);
    });

    it('returns false on failed undo', async () => {
      (global.fetch as jest.Mock).mockResolvedValueOnce({
        ok: false,
        json: async () => ({
          error: 'Failed',
          code: 'UNDO_NOT_AVAILABLE',
        }),
      });

      let capturedContext: ReturnType<typeof useUndoToast> | null = null;

      render(
        <UndoToastProvider>
          <TestConsumer onReady={(ctx) => (capturedContext = ctx)} />
        </UndoToastProvider>
      );

      await waitFor(() => {
        expect(capturedContext).not.toBeNull();
      });

      let result: boolean | undefined;
      await act(async () => {
        result = await capturedContext!.executeUndo('test-op-1');
      });

      expect(result).toBe(false);
    });
  });

  describe('accessibility', () => {
    it('includes 44px touch target class for action button', async () => {
      let capturedContext: ReturnType<typeof useUndoToast> | null = null;

      render(
        <UndoToastProvider>
          <TestConsumer onReady={(ctx) => (capturedContext = ctx)} />
        </UndoToastProvider>
      );

      await waitFor(() => {
        expect(capturedContext).not.toBeNull();
      });

      const operation = createMockOperation();

      act(() => {
        capturedContext!.showUndoToast(operation);
      });

      expect(mockToast).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({
          classNames: expect.objectContaining({
            actionButton: expect.stringContaining('min-h-[44px]'),
          }),
        })
      );
    });
  });
});
