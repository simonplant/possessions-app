/**
 * @jest-environment jsdom
 */
import '@testing-library/jest-dom';
import { render, screen, fireEvent } from '@testing-library/react';
import ErrorPage from '../error';

// Mock next/link
jest.mock('next/link', () => {
  return function Link({ children, href }: { children: React.ReactNode; href: string }) {
    return <a href={href}>{children}</a>;
  };
});

// Mock the error logger
jest.mock('@/lib/error-logger', () => ({
  logError: jest.fn(),
  getCurrentRoute: jest.fn(() => '/test-route'),
}));

describe('Error Boundary Page', () => {
  const mockReset = jest.fn();
  const mockError = new Error('Test error message') as Error & {
    digest?: string;
  };

  beforeEach(() => {
    mockReset.mockClear();
    jest.clearAllMocks();
  });

  it('renders error message', () => {
    render(<ErrorPage error={mockError} reset={mockReset} />);

    expect(screen.getByText('Something went wrong')).toBeInTheDocument();
    expect(screen.getByText(/We encountered an unexpected error/)).toBeInTheDocument();
  });

  it('displays error digest when provided', () => {
    const errorWithDigest = new Error('Test error') as Error & {
      digest?: string;
    };
    errorWithDigest.digest = 'test-digest-123';

    render(<ErrorPage error={errorWithDigest} reset={mockReset} />);

    expect(screen.getByText(/Error ID: test-digest-123/)).toBeInTheDocument();
  });

  it('does not display error digest when not provided', () => {
    render(<ErrorPage error={mockError} reset={mockReset} />);

    expect(screen.queryByText(/Error ID:/)).not.toBeInTheDocument();
  });

  it('calls reset when "Try again" button is clicked', () => {
    render(<ErrorPage error={mockError} reset={mockReset} />);

    const tryAgainButton = screen.getByRole('button', { name: /try again/i });
    fireEvent.click(tryAgainButton);

    expect(mockReset).toHaveBeenCalledTimes(1);
  });

  it('renders "Go home" link', () => {
    render(<ErrorPage error={mockError} reset={mockReset} />);

    const homeLink = screen.getByRole('link', { name: /go home/i });
    expect(homeLink).toHaveAttribute('href', '/');
  });

  it('renders recovery action buttons', () => {
    render(<ErrorPage error={mockError} reset={mockReset} />);

    expect(screen.getByRole('button', { name: /try again/i })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /go home/i })).toBeInTheDocument();
  });

  it('logs error on mount', () => {
    const { logError } = jest.requireMock('@/lib/error-logger');

    render(<ErrorPage error={mockError} reset={mockReset} />);

    expect(logError).toHaveBeenCalledWith(mockError, {
      userAction: 'page_navigation',
      route: '/test-route',
      componentName: 'AppErrorBoundary',
      environment: 'client',
    });
  });

  it('renders with AlertTriangle icon', () => {
    const { container } = render(<ErrorPage error={mockError} reset={mockReset} />);

    // Check for the icon container with the expected styling
    const iconContainer = container.querySelector('.bg-destructive\\/10');
    expect(iconContainer).toBeInTheDocument();
  });
});
