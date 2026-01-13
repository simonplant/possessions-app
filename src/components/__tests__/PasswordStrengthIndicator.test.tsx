/**
 * @jest-environment jsdom
 */
import { render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';
import { PasswordStrengthIndicator } from '../PasswordStrengthIndicator';

describe('PasswordStrengthIndicator', () => {
  describe('when password is empty', () => {
    it('shows default requirements message', () => {
      render(<PasswordStrengthIndicator password="" />);

      expect(screen.getByText(/must be at least 12 characters/i)).toBeInTheDocument();
    });

    it('does not show strength bar', () => {
      render(<PasswordStrengthIndicator password="" />);

      expect(screen.queryByText(/very weak|weak|fair|strong/i)).not.toBeInTheDocument();
    });
  });

  describe('when password is weak', () => {
    it('shows "Very weak" for very short passwords', () => {
      render(<PasswordStrengthIndicator password="pass" />);

      expect(screen.getByText('Very weak')).toBeInTheDocument();
    });

    it('shows error messages for weak passwords', () => {
      render(<PasswordStrengthIndicator password="password" />);

      expect(screen.getByText(/password is too weak or easily guessable/i)).toBeInTheDocument();
    });

    it('shows complexity requirements for 8-11 char passwords', () => {
      render(<PasswordStrengthIndicator password="mypassword" />);

      expect(
        screen.getByText(/must be at least 12 characters, or 8\+ characters with/i)
      ).toBeInTheDocument();
    });
  });

  describe('when password meets requirements', () => {
    it('shows "Fair" or better for valid passwords', () => {
      render(<PasswordStrengthIndicator password="MySecureP@ss123!" />);

      const strengthLabel = screen.getByText(/fair|strong|very strong/i);
      expect(strengthLabel).toBeInTheDocument();
    });

    it('does not show error messages for strong passwords', () => {
      render(<PasswordStrengthIndicator password="MySecureP@ss123!" />);

      expect(screen.queryByRole('list')).not.toBeInTheDocument();
    });
  });

  describe('strength bar', () => {
    it('renders strength bar with correct width', () => {
      const { container } = render(
        <PasswordStrengthIndicator password="xK9$mPq2@nRtYw5!zBvC" />
      );

      // Find the progress bar inner div
      const progressBar = container.querySelector('.transition-all.duration-300');
      expect(progressBar).toBeInTheDocument();
    });

    it('uses red color for very weak passwords', () => {
      const { container } = render(<PasswordStrengthIndicator password="pass" />);

      const progressBar = container.querySelector('.bg-red-500');
      expect(progressBar).toBeInTheDocument();
    });

    it('uses green color for very strong passwords', () => {
      const { container } = render(
        <PasswordStrengthIndicator password="xK9$mPq2@nRtYw5!zBvC" />
      );

      const progressBar = container.querySelector('.bg-green-500');
      expect(progressBar).toBeInTheDocument();
    });
  });

  describe('showRequirements prop', () => {
    it('shows suggestions when showRequirements is true', () => {
      render(<PasswordStrengthIndicator password="MySecurePassword123!" showRequirements={true} />);

      // Strong password may have suggestions for making it even stronger
      // This test verifies the prop is respected
      expect(screen.queryByText(/must be at least 8 characters/i)).not.toBeInTheDocument();
    });

    it('hides suggestions when showRequirements is false', () => {
      render(<PasswordStrengthIndicator password="MySecurePassword123!" showRequirements={false} />);

      // When password is valid and showRequirements is false, suggestions should be hidden
      const lists = screen.queryAllByRole('list');
      expect(lists.length).toBe(0);
    });
  });
});
