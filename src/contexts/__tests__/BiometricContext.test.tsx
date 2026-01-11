/**
 * @jest-environment jsdom
 */

/**
 * Tests for BiometricContext
 *
 * A1-004: Biometric authentication - Face ID / Touch ID for app access
 *
 * Tests the biometric context provider including:
 * - Provider initialization
 * - Context value exposure
 * - Authentication actions
 * - Settings updates
 */

import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom';
import {
  BiometricProvider,
  useBiometric,
  useProtectedOperation,
} from '../BiometricContext';
import * as biometricService from '@/services/biometric';

// Mock the biometric service
jest.mock('@/services/biometric', () => {
  const mockScanner = {
    checkAvailability: jest.fn(),
    clearAvailabilityCache: jest.fn(),
    authenticate: jest.fn(),
    enableBiometric: jest.fn(),
    disableBiometric: jest.fn(),
    isSessionValid: jest.fn(),
    getSettings: jest.fn(),
    saveSettings: jest.fn(),
    updateSessionTimeout: jest.fn(),
    updateDestructiveProtection: jest.fn(),
    getBiometryDisplayName: jest.fn(),
  };

  return {
    getBiometricScanner: () => mockScanner,
    BiometricScanner: jest.fn(),
  };
});

// Test component that uses the context
function TestConsumer() {
  const {
    isAvailable,
    isEnrolled,
    biometryType,
    isEnabled,
    isLocked,
    isAuthenticating,
    authError,
    isLoading,
    getBiometryDisplayName,
  } = useBiometric();

  return (
    <div>
      <div data-testid="is-available">{String(isAvailable)}</div>
      <div data-testid="is-enrolled">{String(isEnrolled)}</div>
      <div data-testid="biometry-type">{biometryType}</div>
      <div data-testid="is-enabled">{String(isEnabled)}</div>
      <div data-testid="is-locked">{String(isLocked)}</div>
      <div data-testid="is-authenticating">{String(isAuthenticating)}</div>
      <div data-testid="auth-error">{authError || 'null'}</div>
      <div data-testid="is-loading">{String(isLoading)}</div>
      <div data-testid="display-name">{getBiometryDisplayName()}</div>
    </div>
  );
}

// Test component for actions
function TestActions() {
  const {
    authenticate,
    enableBiometric,
    disableBiometric,
    unlock,
    checkAvailability,
    isAuthenticating,
    authError,
  } = useBiometric();

  return (
    <div>
      <button onClick={() => authenticate('Test reason')}>Authenticate</button>
      <button onClick={() => enableBiometric('user-123')}>Enable</button>
      <button onClick={() => disableBiometric()}>Disable</button>
      <button onClick={() => unlock()}>Unlock</button>
      <button onClick={() => checkAvailability()}>Check</button>
      <div data-testid="authenticating">{String(isAuthenticating)}</div>
      <div data-testid="error">{authError || 'none'}</div>
    </div>
  );
}

// Test component for protected operations
function TestProtected() {
  const { protect, isProtecting, isProtectionEnabled } = useProtectedOperation();
  const [result, setResult] = React.useState<string>('none');

  const handleProtectedAction = async () => {
    const allowed = await protect('Delete item?');
    setResult(allowed ? 'allowed' : 'denied');
  };

  return (
    <div>
      <button onClick={handleProtectedAction}>Protected Action</button>
      <div data-testid="protecting">{String(isProtecting)}</div>
      <div data-testid="protection-enabled">{String(isProtectionEnabled)}</div>
      <div data-testid="result">{result}</div>
    </div>
  );
}

describe('BiometricContext', () => {
  let mockScanner: {
    checkAvailability: jest.Mock;
    clearAvailabilityCache: jest.Mock;
    authenticate: jest.Mock;
    enableBiometric: jest.Mock;
    disableBiometric: jest.Mock;
    isSessionValid: jest.Mock;
    getSettings: jest.Mock;
    saveSettings: jest.Mock;
    updateSessionTimeout: jest.Mock;
    updateDestructiveProtection: jest.Mock;
    getBiometryDisplayName: jest.Mock;
  };

  beforeEach(() => {
    jest.clearAllMocks();
    mockScanner = biometricService.getBiometricScanner() as unknown as typeof mockScanner;

    // Default mock implementations
    mockScanner.checkAvailability.mockResolvedValue({
      isAvailable: false,
      isEnrolled: false,
      biometryType: 'none',
    });
    mockScanner.getSettings.mockResolvedValue(null);
    mockScanner.isSessionValid.mockResolvedValue(true);
    mockScanner.getBiometryDisplayName.mockReturnValue('Biometric');
    mockScanner.authenticate.mockResolvedValue({ success: true });
    mockScanner.enableBiometric.mockResolvedValue({ success: true });
    mockScanner.disableBiometric.mockResolvedValue(true);
    mockScanner.updateSessionTimeout.mockResolvedValue(true);
    mockScanner.updateDestructiveProtection.mockResolvedValue(true);
  });

  describe('BiometricProvider', () => {
    it('renders children', async () => {
      render(
        <BiometricProvider>
          <div data-testid="child">Child content</div>
        </BiometricProvider>
      );

      expect(screen.getByTestId('child')).toBeInTheDocument();
    });

    it('provides context values after initialization', async () => {
      render(
        <BiometricProvider>
          <TestConsumer />
        </BiometricProvider>
      );

      // Wait for initialization
      await waitFor(() => {
        expect(screen.getByTestId('is-loading').textContent).toBe('false');
      });

      expect(screen.getByTestId('is-available').textContent).toBe('false');
      expect(screen.getByTestId('is-enrolled').textContent).toBe('false');
      expect(screen.getByTestId('biometry-type').textContent).toBe('none');
      expect(screen.getByTestId('is-enabled').textContent).toBe('false');
      expect(screen.getByTestId('is-locked').textContent).toBe('false');
    });

    it('handles available biometrics', async () => {
      mockScanner.checkAvailability.mockResolvedValue({
        isAvailable: true,
        isEnrolled: true,
        biometryType: 'faceId',
      });
      mockScanner.getBiometryDisplayName.mockReturnValue('Face ID');

      render(
        <BiometricProvider>
          <TestConsumer />
        </BiometricProvider>
      );

      await waitFor(() => {
        expect(screen.getByTestId('is-loading').textContent).toBe('false');
      });

      expect(screen.getByTestId('is-available').textContent).toBe('true');
      expect(screen.getByTestId('is-enrolled').textContent).toBe('true');
      expect(screen.getByTestId('biometry-type').textContent).toBe('faceId');
      expect(screen.getByTestId('display-name').textContent).toBe('Face ID');
    });

    it('loads saved settings', async () => {
      mockScanner.checkAvailability.mockResolvedValue({
        isAvailable: true,
        isEnrolled: true,
        biometryType: 'touchId',
      });
      mockScanner.getSettings.mockResolvedValue({
        enabled: true,
        userId: 'user-123',
        sessionTimeoutMinutes: 15,
        requireForDestructive: true,
        updatedAt: '2026-01-11T12:00:00Z',
      });

      render(
        <BiometricProvider userId="user-123">
          <TestConsumer />
        </BiometricProvider>
      );

      await waitFor(() => {
        expect(screen.getByTestId('is-enabled').textContent).toBe('true');
      });
    });

    it('sets locked state when session is invalid', async () => {
      mockScanner.checkAvailability.mockResolvedValue({
        isAvailable: true,
        isEnrolled: true,
        biometryType: 'faceId',
      });
      mockScanner.getSettings.mockResolvedValue({
        enabled: true,
        userId: 'user-123',
        sessionTimeoutMinutes: 15,
        requireForDestructive: true,
        updatedAt: '2026-01-11T12:00:00Z',
      });
      mockScanner.isSessionValid.mockResolvedValue(false);

      render(
        <BiometricProvider userId="user-123">
          <TestConsumer />
        </BiometricProvider>
      );

      await waitFor(() => {
        expect(screen.getByTestId('is-locked').textContent).toBe('true');
      });
    });

    it('disables biometric for different user', async () => {
      mockScanner.checkAvailability.mockResolvedValue({
        isAvailable: true,
        isEnrolled: true,
        biometryType: 'faceId',
      });
      mockScanner.getSettings.mockResolvedValue({
        enabled: true,
        userId: 'different-user',
        sessionTimeoutMinutes: 15,
        requireForDestructive: true,
        updatedAt: '2026-01-11T12:00:00Z',
      });

      render(
        <BiometricProvider userId="user-123">
          <TestConsumer />
        </BiometricProvider>
      );

      await waitFor(() => {
        expect(screen.getByTestId('is-enabled').textContent).toBe('false');
      });
    });
  });

  describe('useBiometric hook', () => {
    it('throws error when used outside provider', () => {
      const consoleError = jest.spyOn(console, 'error').mockImplementation(() => {});

      expect(() => {
        render(<TestConsumer />);
      }).toThrow('useBiometric must be used within a BiometricProvider');

      consoleError.mockRestore();
    });
  });

  describe('Actions', () => {
    it('handles authenticate action', async () => {
      const user = userEvent.setup();

      mockScanner.authenticate.mockResolvedValue({
        success: true,
        authenticatedAt: new Date(),
      });

      render(
        <BiometricProvider>
          <TestActions />
        </BiometricProvider>
      );

      await waitFor(() => {
        expect(screen.getByText('Authenticate')).toBeInTheDocument();
      });

      await user.click(screen.getByText('Authenticate'));

      expect(mockScanner.authenticate).toHaveBeenCalledWith('Test reason');
    });

    it('handles failed authentication', async () => {
      const user = userEvent.setup();

      mockScanner.authenticate.mockResolvedValue({
        success: false,
        error: 'Authentication failed',
        errorCode: 'lockout',
      });

      render(
        <BiometricProvider>
          <TestActions />
        </BiometricProvider>
      );

      await waitFor(() => {
        expect(screen.getByText('Authenticate')).toBeInTheDocument();
      });

      await user.click(screen.getByText('Authenticate'));

      await waitFor(() => {
        expect(screen.getByTestId('error').textContent).toBe('Authentication failed');
      });
    });

    it('handles enable biometric', async () => {
      const user = userEvent.setup();

      mockScanner.enableBiometric.mockResolvedValue({
        success: true,
        authenticatedAt: new Date(),
      });
      mockScanner.getSettings.mockResolvedValue({
        enabled: true,
        userId: 'user-123',
        sessionTimeoutMinutes: 15,
        requireForDestructive: true,
        updatedAt: new Date().toISOString(),
      });

      render(
        <BiometricProvider>
          <TestActions />
        </BiometricProvider>
      );

      await waitFor(() => {
        expect(screen.getByText('Enable')).toBeInTheDocument();
      });

      await user.click(screen.getByText('Enable'));

      expect(mockScanner.enableBiometric).toHaveBeenCalledWith('user-123');
    });

    it('handles disable biometric', async () => {
      const user = userEvent.setup();

      render(
        <BiometricProvider>
          <TestActions />
        </BiometricProvider>
      );

      await waitFor(() => {
        expect(screen.getByText('Disable')).toBeInTheDocument();
      });

      await user.click(screen.getByText('Disable'));

      expect(mockScanner.disableBiometric).toHaveBeenCalled();
    });

    it('handles unlock action', async () => {
      const user = userEvent.setup();

      mockScanner.authenticate.mockResolvedValue({
        success: true,
        authenticatedAt: new Date(),
      });

      render(
        <BiometricProvider>
          <TestActions />
        </BiometricProvider>
      );

      await waitFor(() => {
        expect(screen.getByText('Unlock')).toBeInTheDocument();
      });

      await user.click(screen.getByText('Unlock'));

      expect(mockScanner.authenticate).toHaveBeenCalledWith('Unlock Possessions');
    });

    it('handles check availability', async () => {
      const user = userEvent.setup();

      render(
        <BiometricProvider>
          <TestActions />
        </BiometricProvider>
      );

      await waitFor(() => {
        expect(screen.getByText('Check')).toBeInTheDocument();
      });

      await user.click(screen.getByText('Check'));

      expect(mockScanner.clearAvailabilityCache).toHaveBeenCalled();
      expect(mockScanner.checkAvailability).toHaveBeenCalled();
    });
  });

  describe('useProtectedOperation hook', () => {
    it('allows operation when biometric is disabled', async () => {
      const user = userEvent.setup();

      render(
        <BiometricProvider>
          <TestProtected />
        </BiometricProvider>
      );

      await waitFor(() => {
        expect(screen.getByText('Protected Action')).toBeInTheDocument();
      });

      await user.click(screen.getByText('Protected Action'));

      await waitFor(() => {
        expect(screen.getByTestId('result').textContent).toBe('allowed');
      });
    });

    it('requires authentication when enabled and protection is on', async () => {
      const user = userEvent.setup();

      mockScanner.checkAvailability.mockResolvedValue({
        isAvailable: true,
        isEnrolled: true,
        biometryType: 'faceId',
      });
      mockScanner.getSettings.mockResolvedValue({
        enabled: true,
        userId: 'user-123',
        sessionTimeoutMinutes: 15,
        requireForDestructive: true,
        updatedAt: new Date().toISOString(),
      });
      mockScanner.authenticate.mockResolvedValue({
        success: true,
        authenticatedAt: new Date(),
      });

      render(
        <BiometricProvider userId="user-123">
          <TestProtected />
        </BiometricProvider>
      );

      await waitFor(() => {
        expect(screen.getByTestId('protection-enabled').textContent).toBe('true');
      });

      await user.click(screen.getByText('Protected Action'));

      await waitFor(() => {
        expect(screen.getByTestId('result').textContent).toBe('allowed');
      });

      expect(mockScanner.authenticate).toHaveBeenCalledWith('Delete item?');
    });

    it('denies operation when authentication fails', async () => {
      const user = userEvent.setup();

      mockScanner.checkAvailability.mockResolvedValue({
        isAvailable: true,
        isEnrolled: true,
        biometryType: 'faceId',
      });
      mockScanner.getSettings.mockResolvedValue({
        enabled: true,
        userId: 'user-123',
        sessionTimeoutMinutes: 15,
        requireForDestructive: true,
        updatedAt: new Date().toISOString(),
      });
      mockScanner.authenticate.mockResolvedValue({
        success: false,
        error: 'User cancelled',
        errorCode: 'user_cancelled',
      });

      render(
        <BiometricProvider userId="user-123">
          <TestProtected />
        </BiometricProvider>
      );

      await waitFor(() => {
        expect(screen.getByTestId('protection-enabled').textContent).toBe('true');
      });

      await user.click(screen.getByText('Protected Action'));

      await waitFor(() => {
        expect(screen.getByTestId('result').textContent).toBe('denied');
      });
    });
  });
});
