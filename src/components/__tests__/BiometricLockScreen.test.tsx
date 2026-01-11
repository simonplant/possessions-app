/**
 * @jest-environment jsdom
 */

/**
 * Tests for BiometricLockScreen component
 *
 * A1-004: Biometric authentication - Face ID / Touch ID for app access
 *
 * Tests the lock screen overlay including:
 * - Display when locked
 * - Biometric authentication prompt
 * - Password fallback
 * - Error handling
 */

import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom';
import { BiometricLockScreen } from '../BiometricLockScreen';
import * as biometricContext from '@/contexts/BiometricContext';
import { signIn } from 'next-auth/react';

// Mock the biometric context
jest.mock('@/contexts/BiometricContext', () => ({
  useBiometric: jest.fn(),
}));

// Mock next-auth
jest.mock('next-auth/react', () => ({
  signIn: jest.fn(),
}));

const mockUseBiometric = biometricContext.useBiometric as jest.Mock;
const mockSignIn = signIn as jest.Mock;

describe('BiometricLockScreen', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.useFakeTimers();

    // Default mock implementation
    mockUseBiometric.mockReturnValue({
      isLocked: true,
      isAuthenticating: false,
      authError: null,
      unlock: jest.fn().mockResolvedValue({ success: true }),
      getBiometryDisplayName: () => 'Face ID',
      settings: {
        userId: 'user@example.com',
        sessionTimeoutMinutes: 15,
        requireForDestructive: true,
      },
    });
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  describe('Rendering', () => {
    it('renders nothing when not locked', () => {
      mockUseBiometric.mockReturnValue({
        isLocked: false,
        isAuthenticating: false,
        authError: null,
        unlock: jest.fn(),
        getBiometryDisplayName: () => 'Face ID',
        settings: null,
      });

      const { container } = render(<BiometricLockScreen />);

      expect(container).toBeEmptyDOMElement();
    });

    it('renders lock screen when locked', () => {
      render(<BiometricLockScreen />);

      expect(screen.getByRole('dialog')).toBeInTheDocument();
      expect(screen.getByText('App Locked')).toBeInTheDocument();
      expect(screen.getByText(/Use Face ID to unlock/)).toBeInTheDocument();
    });

    it('shows biometric unlock button', () => {
      render(<BiometricLockScreen />);

      expect(screen.getByRole('button', { name: /Unlock with Face ID/i })).toBeInTheDocument();
    });

    it('shows password fallback link', () => {
      render(<BiometricLockScreen />);

      expect(screen.getByText(/Use password instead/i)).toBeInTheDocument();
    });

    it('uses correct biometry display name', () => {
      mockUseBiometric.mockReturnValue({
        isLocked: true,
        isAuthenticating: false,
        authError: null,
        unlock: jest.fn(),
        getBiometryDisplayName: () => 'Touch ID',
        settings: { userId: 'user@example.com' },
      });

      render(<BiometricLockScreen />);

      expect(screen.getByText(/Use Touch ID to unlock/)).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /Unlock with Touch ID/i })).toBeInTheDocument();
    });
  });

  describe('Biometric Authentication', () => {
    it('auto-prompts for biometric on mount', async () => {
      const mockUnlock = jest.fn().mockResolvedValue({ success: true });
      mockUseBiometric.mockReturnValue({
        isLocked: true,
        isAuthenticating: false,
        authError: null,
        unlock: mockUnlock,
        getBiometryDisplayName: () => 'Face ID',
        settings: { userId: 'user@example.com' },
      });

      render(<BiometricLockScreen />);

      // Advance timer for the auto-prompt delay
      jest.advanceTimersByTime(600);

      await waitFor(() => {
        expect(mockUnlock).toHaveBeenCalled();
      });
    });

    it('calls unlock when button is clicked', async () => {
      const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
      const mockUnlock = jest.fn().mockResolvedValue({ success: true });

      mockUseBiometric.mockReturnValue({
        isLocked: true,
        isAuthenticating: false,
        authError: null,
        unlock: mockUnlock,
        getBiometryDisplayName: () => 'Face ID',
        settings: { userId: 'user@example.com' },
      });

      render(<BiometricLockScreen />);

      // Clear the auto-prompt call
      jest.advanceTimersByTime(600);
      await waitFor(() => {
        expect(mockUnlock).toHaveBeenCalledTimes(1);
      });

      mockUnlock.mockClear();

      await user.click(screen.getByRole('button', { name: /Unlock with Face ID/i }));

      expect(mockUnlock).toHaveBeenCalled();
    });

    it('shows loading state during authentication', () => {
      mockUseBiometric.mockReturnValue({
        isLocked: true,
        isAuthenticating: true,
        authError: null,
        unlock: jest.fn(),
        getBiometryDisplayName: () => 'Face ID',
        settings: { userId: 'user@example.com' },
      });

      render(<BiometricLockScreen />);

      expect(screen.getByText('Authenticating...')).toBeInTheDocument();
    });

    it('displays error message on authentication failure', () => {
      mockUseBiometric.mockReturnValue({
        isLocked: true,
        isAuthenticating: false,
        authError: 'Too many failed attempts',
        unlock: jest.fn(),
        getBiometryDisplayName: () => 'Face ID',
        settings: { userId: 'user@example.com' },
      });

      render(<BiometricLockScreen />);

      expect(screen.getByText('Too many failed attempts')).toBeInTheDocument();
    });

    it('disables button during authentication', () => {
      mockUseBiometric.mockReturnValue({
        isLocked: true,
        isAuthenticating: true,
        authError: null,
        unlock: jest.fn(),
        getBiometryDisplayName: () => 'Face ID',
        settings: { userId: 'user@example.com' },
      });

      render(<BiometricLockScreen />);

      // Button is disabled and shows authenticating text
      const button = screen.getByRole('button', { name: /Unlock with Face ID/i });
      expect(button).toBeDisabled();
      expect(button).toHaveTextContent('Authenticating...');
    });
  });

  describe('Password Fallback', () => {
    it('shows password form when fallback is clicked', async () => {
      const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });

      render(<BiometricLockScreen />);

      await user.click(screen.getByText(/Use password instead/i));

      expect(screen.getByPlaceholderText('Password')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /Unlock$/i })).toBeInTheDocument();
    });

    it('allows returning to biometric from password form', async () => {
      const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });

      render(<BiometricLockScreen />);

      await user.click(screen.getByText(/Use password instead/i));

      expect(screen.getByPlaceholderText('Password')).toBeInTheDocument();

      await user.click(screen.getByText(/Try Face ID again/i));

      expect(screen.queryByPlaceholderText('Password')).not.toBeInTheDocument();
      expect(screen.getByRole('button', { name: /Unlock with Face ID/i })).toBeInTheDocument();
    });

    it('disables unlock button when password is empty', async () => {
      const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });

      render(<BiometricLockScreen />);

      await user.click(screen.getByText(/Use password instead/i));

      expect(screen.getByRole('button', { name: /Unlock$/i })).toBeDisabled();
    });

    it('enables unlock button when password is entered', async () => {
      const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });

      render(<BiometricLockScreen />);

      await user.click(screen.getByText(/Use password instead/i));
      await user.type(screen.getByPlaceholderText('Password'), 'mypassword');

      expect(screen.getByRole('button', { name: /Unlock$/i })).toBeEnabled();
    });

    it('calls signIn when password form is submitted', async () => {
      const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });

      mockSignIn.mockResolvedValue({ ok: true });

      render(<BiometricLockScreen />);

      await user.click(screen.getByText(/Use password instead/i));
      await user.type(screen.getByPlaceholderText('Password'), 'mypassword');
      await user.click(screen.getByRole('button', { name: /Unlock$/i }));

      await waitFor(() => {
        expect(mockSignIn).toHaveBeenCalledWith('credentials', {
          email: 'user@example.com',
          password: 'mypassword',
          redirect: false,
        });
      });
    });

    it('shows error on invalid password', async () => {
      const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });

      mockSignIn.mockResolvedValue({ error: 'Invalid credentials' });

      render(<BiometricLockScreen />);

      await user.click(screen.getByText(/Use password instead/i));
      await user.type(screen.getByPlaceholderText('Password'), 'wrongpassword');
      await user.click(screen.getByRole('button', { name: /Unlock$/i }));

      await waitFor(() => {
        expect(screen.getByText(/Incorrect password/i)).toBeInTheDocument();
      });
    });

    it('shows loading state during password verification', async () => {
      const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });

      // Simulate slow verification
      mockSignIn.mockImplementation(
        () => new Promise((resolve) => setTimeout(() => resolve({ ok: true }), 1000))
      );

      render(<BiometricLockScreen />);

      await user.click(screen.getByText(/Use password instead/i));
      await user.type(screen.getByPlaceholderText('Password'), 'mypassword');
      await user.click(screen.getByRole('button', { name: /Unlock$/i }));

      expect(screen.getByText('Verifying...')).toBeInTheDocument();
    });
  });

  describe('Accessibility', () => {
    it('has dialog role', () => {
      render(<BiometricLockScreen />);

      expect(screen.getByRole('dialog')).toHaveAttribute('aria-modal', 'true');
    });

    it('has accessible label', () => {
      render(<BiometricLockScreen />);

      expect(screen.getByRole('dialog')).toHaveAttribute('aria-label', 'App locked');
    });

    it('announces error to screen readers', () => {
      mockUseBiometric.mockReturnValue({
        isLocked: true,
        isAuthenticating: false,
        authError: 'Authentication failed',
        unlock: jest.fn(),
        getBiometryDisplayName: () => 'Face ID',
        settings: { userId: 'user@example.com' },
      });

      render(<BiometricLockScreen />);

      const errorContainer = screen.getByRole('alert');
      expect(errorContainer).toHaveAttribute('aria-live', 'polite');
    });

    it('has accessible password input', async () => {
      const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });

      render(<BiometricLockScreen />);

      await user.click(screen.getByText(/Use password instead/i));

      expect(screen.getByLabelText('Password')).toBeInTheDocument();
    });
  });

  describe('Fallback suggestion', () => {
    it('shows password form after multiple failures', async () => {
      const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
      const mockUnlock = jest.fn();

      // All calls fail
      mockUnlock.mockResolvedValue({ success: false, errorCode: 'user_cancelled' });

      mockUseBiometric.mockReturnValue({
        isLocked: true,
        isAuthenticating: false,
        authError: 'Authentication failed',
        unlock: mockUnlock,
        getBiometryDisplayName: () => 'Face ID',
        settings: { userId: 'user@example.com' },
      });

      render(<BiometricLockScreen />);

      // Simulate multiple failed attempts (3 failures triggers password fallback)
      jest.advanceTimersByTime(600);
      await waitFor(() => expect(mockUnlock).toHaveBeenCalledTimes(1));

      await user.click(screen.getByRole('button', { name: /Unlock with Face ID/i }));
      await waitFor(() => expect(mockUnlock).toHaveBeenCalledTimes(2));

      await user.click(screen.getByRole('button', { name: /Unlock with Face ID/i }));
      await waitFor(() => expect(mockUnlock).toHaveBeenCalledTimes(3));

      // After 3 failures, should show password form automatically
      await waitFor(() => {
        expect(screen.getByPlaceholderText('Password')).toBeInTheDocument();
      });
    });

    it('shows password form when fallback is requested', async () => {
      const mockUnlock = jest
        .fn()
        .mockResolvedValue({ success: false, errorCode: 'fallback_requested' });

      mockUseBiometric.mockReturnValue({
        isLocked: true,
        isAuthenticating: false,
        authError: null,
        unlock: mockUnlock,
        getBiometryDisplayName: () => 'Face ID',
        settings: { userId: 'user@example.com' },
      });

      render(<BiometricLockScreen />);

      // Wait for auto-prompt with fallback_requested error
      jest.advanceTimersByTime(600);

      await waitFor(() => {
        expect(screen.getByPlaceholderText('Password')).toBeInTheDocument();
      });
    });
  });

  describe('Callback', () => {
    it('calls onPasswordFallback when password succeeds', async () => {
      const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
      const onPasswordFallback = jest.fn();

      mockSignIn.mockResolvedValue({ ok: true });

      // Suppress the "not implemented: navigation" error from jsdom
      const originalError = console.error;
      console.error = jest.fn();

      render(<BiometricLockScreen onPasswordFallback={onPasswordFallback} />);

      await user.click(screen.getByText(/Use password instead/i));
      await user.type(screen.getByPlaceholderText('Password'), 'mypassword');
      await user.click(screen.getByRole('button', { name: /Unlock$/i }));

      await waitFor(() => {
        expect(onPasswordFallback).toHaveBeenCalled();
      });

      // Restore console.error
      console.error = originalError;
    });
  });
});
