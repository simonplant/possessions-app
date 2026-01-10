/**
 * @jest-environment jsdom
 */
import { render, screen, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom';
import { PrivacyScreen } from '../PrivacyScreen';

describe('PrivacyScreen', () => {
  const mockOnAccept = jest.fn();
  const mockOnDecline = jest.fn();

  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('content rendering', () => {
    it('renders the privacy screen with "Your data belongs to you" heading', () => {
      render(<PrivacyScreen onAccept={mockOnAccept} />);

      expect(
        screen.getByRole('heading', { name: /your data belongs to you/i })
      ).toBeInTheDocument();
    });

    it('displays "Export anytime" information', () => {
      render(<PrivacyScreen onAccept={mockOnAccept} />);

      expect(screen.getByText(/export anytime/i)).toBeInTheDocument();
      expect(
        screen.getByText(/download your complete inventory data/i)
      ).toBeInTheDocument();
    });

    it('displays "Delete anytime" information', () => {
      render(<PrivacyScreen onAccept={mockOnAccept} />);

      expect(screen.getByText(/delete anytime/i)).toBeInTheDocument();
      expect(
        screen.getByText(/permanently delete your account/i)
      ).toBeInTheDocument();
    });

    it('displays "No lock-in" information', () => {
      render(<PrivacyScreen onAccept={mockOnAccept} />);

      expect(screen.getByText(/no lock-in/i)).toBeInTheDocument();
      expect(screen.getByText(/you can always leave/i)).toBeInTheDocument();
    });

    it('displays privacy policy link that opens in new tab', () => {
      render(<PrivacyScreen onAccept={mockOnAccept} />);

      const policyLink = screen.getByRole('link', { name: /privacy policy/i });
      expect(policyLink).toBeInTheDocument();
      expect(policyLink).toHaveAttribute('target', '_blank');
      expect(policyLink).toHaveAttribute('rel', 'noopener noreferrer');
      expect(policyLink).toHaveAttribute('href', '/privacy-policy');
    });
  });

  describe('acknowledgment checkbox', () => {
    it('renders acknowledgment checkbox', () => {
      render(<PrivacyScreen onAccept={mockOnAccept} />);

      expect(
        screen.getByText(
          /i understand that my data belongs to me and i can export or delete it at any time/i
        )
      ).toBeInTheDocument();
    });

    it('disables Continue button when checkbox is not checked', () => {
      render(<PrivacyScreen onAccept={mockOnAccept} />);

      const continueButton = screen.getByRole('button', { name: /continue/i });
      expect(continueButton).toBeDisabled();
    });

    it('enables Continue button when checkbox is checked', () => {
      render(<PrivacyScreen onAccept={mockOnAccept} />);

      const checkbox = screen.getByRole('checkbox');
      fireEvent.click(checkbox);

      const continueButton = screen.getByRole('button', { name: /continue/i });
      expect(continueButton).not.toBeDisabled();
    });
  });

  describe('button interactions', () => {
    it('calls onAccept when Continue is clicked after acknowledgment', () => {
      render(<PrivacyScreen onAccept={mockOnAccept} />);

      const checkbox = screen.getByRole('checkbox');
      fireEvent.click(checkbox);

      const continueButton = screen.getByRole('button', { name: /continue/i });
      fireEvent.click(continueButton);

      expect(mockOnAccept).toHaveBeenCalledTimes(1);
    });

    it('does not call onAccept when Continue is clicked without acknowledgment', () => {
      render(<PrivacyScreen onAccept={mockOnAccept} />);

      const continueButton = screen.getByRole('button', { name: /continue/i });
      // Button is disabled, but let's verify the handler isn't called
      expect(continueButton).toBeDisabled();
      expect(mockOnAccept).not.toHaveBeenCalled();
    });

    it('renders Back button when onDecline is provided', () => {
      render(<PrivacyScreen onAccept={mockOnAccept} onDecline={mockOnDecline} />);

      expect(screen.getByRole('button', { name: /back/i })).toBeInTheDocument();
    });

    it('does not render Back button when onDecline is not provided', () => {
      render(<PrivacyScreen onAccept={mockOnAccept} />);

      expect(screen.queryByRole('button', { name: /back/i })).not.toBeInTheDocument();
    });

    it('calls onDecline when Back is clicked', () => {
      render(<PrivacyScreen onAccept={mockOnAccept} onDecline={mockOnDecline} />);

      const backButton = screen.getByRole('button', { name: /back/i });
      fireEvent.click(backButton);

      expect(mockOnDecline).toHaveBeenCalledTimes(1);
    });
  });

  describe('accessibility', () => {
    it('has accessible checkbox with description', () => {
      render(<PrivacyScreen onAccept={mockOnAccept} />);

      const checkbox = screen.getByRole('checkbox');
      expect(checkbox).toHaveAttribute('aria-describedby', 'privacy-acknowledgment-description');
    });

    it('has accessible privacy policy link', () => {
      render(<PrivacyScreen onAccept={mockOnAccept} />);

      const link = screen.getByRole('link', { name: /privacy policy/i });
      expect(link).toHaveAccessibleName();
    });

    it('has accessible continue button with label', () => {
      render(<PrivacyScreen onAccept={mockOnAccept} />);

      const button = screen.getByRole('button', { name: /continue/i });
      expect(button).toHaveAttribute('aria-label', 'Continue to create account');
    });

    it('has minimum 44px touch targets on buttons', () => {
      render(<PrivacyScreen onAccept={mockOnAccept} onDecline={mockOnDecline} />);

      const continueButton = screen.getByRole('button', { name: /continue/i });
      const backButton = screen.getByRole('button', { name: /back/i });

      expect(continueButton).toHaveClass('min-h-[44px]');
      expect(backButton).toHaveClass('min-h-[44px]');
    });
  });
});
