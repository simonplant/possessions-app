/**
 * @jest-environment jsdom
 */
import '@testing-library/jest-dom';
import { render, screen, fireEvent } from '@testing-library/react';
import GlobalErrorPage from '../global-error';

// Mock the error logger
jest.mock('@/lib/error-logger', () => ({
  logCritical: jest.fn(),
  getCurrentRoute: jest.fn(() => '/test-route'),
}));

describe('Global Error Page', () => {
  const mockReset = jest.fn();
  const mockError = new Error('Critical error message') as Error & {
    digest?: string;
  };

  beforeEach(() => {
    mockReset.mockClear();
    jest.clearAllMocks();
  });

  it('renders error message', () => {
    render(<GlobalErrorPage error={mockError} reset={mockReset} />);

    expect(screen.getByText('Application Error')).toBeInTheDocument();
    expect(screen.getByText(/A critical error occurred/)).toBeInTheDocument();
  });

  it('displays error digest when provided', () => {
    const errorWithDigest = new Error('Test error') as Error & {
      digest?: string;
    };
    errorWithDigest.digest = 'global-digest-456';

    render(<GlobalErrorPage error={errorWithDigest} reset={mockReset} />);

    expect(screen.getByText(/Error ID: global-digest-456/)).toBeInTheDocument();
  });

  it('does not display error digest when not provided', () => {
    render(<GlobalErrorPage error={mockError} reset={mockReset} />);

    expect(screen.queryByText(/Error ID:/)).not.toBeInTheDocument();
  });

  it('calls reset when "Try again" button is clicked', () => {
    render(<GlobalErrorPage error={mockError} reset={mockReset} />);

    const tryAgainButton = screen.getByRole('button', { name: /try again/i });
    fireEvent.click(tryAgainButton);

    expect(mockReset).toHaveBeenCalledTimes(1);
  });

  it('logs critical error on mount', () => {
    const { logCritical } = jest.requireMock('@/lib/error-logger');

    render(<GlobalErrorPage error={mockError} reset={mockReset} />);

    expect(logCritical).toHaveBeenCalledWith(mockError, {
      userAction: 'app_crash',
      route: '/test-route',
      componentName: 'GlobalErrorBoundary',
      environment: 'client',
    });
  });

  it('renders card container with border', () => {
    const { container } = render(<GlobalErrorPage error={mockError} reset={mockReset} />);

    // Check for the card container that has border styling
    const cardContainer = container.querySelector('[style*="border"]');
    expect(cardContainer).toBeInTheDocument();
  });

  it('renders centered error content', () => {
    const { container } = render(<GlobalErrorPage error={mockError} reset={mockReset} />);

    // Check that the container has flex centering styles
    const flexContainer = container.querySelector('[style*="display: flex"]');
    expect(flexContainer).toBeInTheDocument();
  });
});
