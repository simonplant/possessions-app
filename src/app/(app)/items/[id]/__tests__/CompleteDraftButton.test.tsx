/**
 * @jest-environment jsdom
 *
 * CompleteDraftButton Tests
 * DRAFT-001: Draft item state - Support incomplete items saved with minimal data
 */

import React from 'react';
import { render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';
import { CompleteDraftButton } from '../CompleteDraftButton';

// Mock next/navigation
const mockRefresh = jest.fn();
jest.mock('next/navigation', () => ({
  useRouter: () => ({
    refresh: mockRefresh,
  }),
}));

// Mock error-logger
jest.mock('@/lib/error-logger', () => ({
  logError: jest.fn(),
}));

// Mock lucide-react icons
jest.mock('lucide-react', () => ({
  CheckCircle: () => <span data-testid="check-icon" />,
  Loader2: () => <span data-testid="loader-icon" />,
}));

describe('CompleteDraftButton', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    global.fetch = jest.fn();
  });

  it('renders the complete draft button', () => {
    render(<CompleteDraftButton itemId="item-1" itemName="Test Item" />);

    expect(screen.getByRole('button', { name: /complete draft/i })).toBeInTheDocument();
  });

  it('disables button and shows warning for unlabeled items', () => {
    render(<CompleteDraftButton itemId="item-1" itemName="Unlabeled item" />);

    const button = screen.getByRole('button', { name: /complete draft/i });
    expect(button).toBeDisabled();
    expect(screen.getByText(/add a name to this item/i)).toBeInTheDocument();
  });

  it('disables button for empty name', () => {
    render(<CompleteDraftButton itemId="item-1" itemName="" />);

    const button = screen.getByRole('button', { name: /complete draft/i });
    expect(button).toBeDisabled();
  });

  it('enables button for properly named items', () => {
    render(<CompleteDraftButton itemId="item-1" itemName="My Custom Name" />);

    const button = screen.getByRole('button', { name: /complete draft/i });
    expect(button).not.toBeDisabled();
  });
});
