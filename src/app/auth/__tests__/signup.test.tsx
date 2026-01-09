/**
 * @jest-environment jsdom
 */
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import { useRouter } from 'next/navigation';
import SignUpPage from '../signup/page';

// Mock next-auth/react
jest.mock('next-auth/react', () => ({
  signIn: jest.fn(),
}));

// Mock next/navigation
jest.mock('next/navigation', () => ({
  useRouter: jest.fn(),
}));

// Mock fetch
global.fetch = jest.fn();

import { signIn } from 'next-auth/react';

describe('SignUpPage', () => {
  const mockPush = jest.fn();
  const mockRefresh = jest.fn();

  beforeEach(() => {
    jest.clearAllMocks();
    (useRouter as jest.Mock).mockReturnValue({
      push: mockPush,
      refresh: mockRefresh,
    });
    (global.fetch as jest.Mock).mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({ user: { id: '1', email: 'test@example.com' } }),
    });
    (signIn as jest.Mock).mockResolvedValue({ error: null });
  });

  it('renders sign up form with all required fields', () => {
    render(<SignUpPage />);

    expect(screen.getByRole('heading', { name: /create account/i })).toBeInTheDocument();
    expect(screen.getByLabelText(/^name$/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/^email$/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/^password$/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/confirm password/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /create account/i })).toBeInTheDocument();
  });

  it('renders Google and Apple SSO buttons', () => {
    render(<SignUpPage />);

    expect(screen.getByRole('button', { name: /sign up with google/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /sign up with apple/i })).toBeInTheDocument();
  });

  it('renders sign in link', () => {
    render(<SignUpPage />);

    expect(screen.getByRole('link', { name: /sign in/i })).toBeInTheDocument();
  });

  it('shows password requirements hint', () => {
    render(<SignUpPage />);

    expect(screen.getByText(/must be at least 8 characters/i)).toBeInTheDocument();
  });

  it('shows error when passwords do not match', async () => {
    render(<SignUpPage />);

    fireEvent.change(screen.getByLabelText(/^email$/i), {
      target: { value: 'test@example.com' },
    });
    fireEvent.change(screen.getByLabelText(/^password$/i), {
      target: { value: 'password123' },
    });
    fireEvent.change(screen.getByLabelText(/confirm password/i), {
      target: { value: 'password456' },
    });
    fireEvent.click(screen.getByRole('button', { name: /create account/i }));

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(/passwords do not match/i);
    });

    expect(global.fetch).not.toHaveBeenCalled();
  });

  it('creates account and auto signs in on success', async () => {
    render(<SignUpPage />);

    fireEvent.change(screen.getByLabelText(/^name$/i), {
      target: { value: 'Test User' },
    });
    fireEvent.change(screen.getByLabelText(/^email$/i), {
      target: { value: 'test@example.com' },
    });
    fireEvent.change(screen.getByLabelText(/^password$/i), {
      target: { value: 'password123' },
    });
    fireEvent.change(screen.getByLabelText(/confirm password/i), {
      target: { value: 'password123' },
    });
    fireEvent.click(screen.getByRole('button', { name: /create account/i }));

    await waitFor(() => {
      expect(global.fetch).toHaveBeenCalledWith('/api/auth/signup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: 'test@example.com',
          password: 'password123',
          name: 'Test User',
        }),
      });
    });

    await waitFor(() => {
      expect(signIn).toHaveBeenCalledWith('credentials', {
        email: 'test@example.com',
        password: 'password123',
        redirect: false,
      });
    });

    await waitFor(() => {
      expect(mockPush).toHaveBeenCalledWith('/');
    });
  });

  it('shows error when signup fails', async () => {
    (global.fetch as jest.Mock).mockResolvedValue({
      ok: false,
      json: () => Promise.resolve({ error: 'User already exists' }),
    });

    render(<SignUpPage />);

    fireEvent.change(screen.getByLabelText(/^email$/i), {
      target: { value: 'existing@example.com' },
    });
    fireEvent.change(screen.getByLabelText(/^password$/i), {
      target: { value: 'password123' },
    });
    fireEvent.change(screen.getByLabelText(/confirm password/i), {
      target: { value: 'password123' },
    });
    fireEvent.click(screen.getByRole('button', { name: /create account/i }));

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(/user already exists/i);
    });
  });

  it('calls Google signIn when Google button is clicked', async () => {
    (signIn as jest.Mock).mockResolvedValue(undefined);

    render(<SignUpPage />);

    fireEvent.click(screen.getByRole('button', { name: /sign up with google/i }));

    await waitFor(() => {
      expect(signIn).toHaveBeenCalledWith('google', { callbackUrl: '/' });
    });
  });

  it('calls Apple signIn when Apple button is clicked', async () => {
    (signIn as jest.Mock).mockResolvedValue(undefined);

    render(<SignUpPage />);

    fireEvent.click(screen.getByRole('button', { name: /sign up with apple/i }));

    await waitFor(() => {
      expect(signIn).toHaveBeenCalledWith('apple', { callbackUrl: '/' });
    });
  });

  it('has accessible form elements with minimum touch targets', () => {
    render(<SignUpPage />);

    const emailInput = screen.getByLabelText(/^email$/i);
    const passwordInput = screen.getByLabelText(/^password$/i);
    const confirmInput = screen.getByLabelText(/confirm password/i);
    const submitButton = screen.getByRole('button', { name: /create account/i });
    const googleButton = screen.getByRole('button', { name: /sign up with google/i });
    const appleButton = screen.getByRole('button', { name: /sign up with apple/i });

    expect(emailInput).toHaveClass('min-h-[44px]');
    expect(passwordInput).toHaveClass('min-h-[44px]');
    expect(confirmInput).toHaveClass('min-h-[44px]');
    expect(submitButton).toHaveClass('min-h-[44px]');
    expect(googleButton).toHaveClass('min-h-[44px]');
    expect(appleButton).toHaveClass('min-h-[44px]');
  });

  it('disables buttons while loading', async () => {
    (global.fetch as jest.Mock).mockImplementation(
      () =>
        new Promise((resolve) =>
          setTimeout(
            () => resolve({ ok: true, json: () => Promise.resolve({ user: {} }) }),
            100
          )
        )
    );

    render(<SignUpPage />);

    fireEvent.change(screen.getByLabelText(/^email$/i), {
      target: { value: 'test@example.com' },
    });
    fireEvent.change(screen.getByLabelText(/^password$/i), {
      target: { value: 'password123' },
    });
    fireEvent.change(screen.getByLabelText(/confirm password/i), {
      target: { value: 'password123' },
    });
    fireEvent.click(screen.getByRole('button', { name: /create account/i }));

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /creating account/i })).toBeDisabled();
    });
  });
});
