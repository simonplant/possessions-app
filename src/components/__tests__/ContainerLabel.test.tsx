/**
 * @jest-environment jsdom
 */
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import { ContainerLabel, ContainerLabelData } from '../ContainerLabel';
import QRCode from 'qrcode';

// Mock qrcode library
jest.mock('qrcode');
const mockToDataURL = QRCode.toDataURL as jest.Mock;

// Mock jspdf library
const mockSave = jest.fn();
const mockText = jest.fn();
const mockAddImage = jest.fn();
const mockSetFontSize = jest.fn();
const mockSetFont = jest.fn();
const mockSetTextColor = jest.fn();
const mockSplitTextToSize = jest.fn().mockReturnValue(['Test Name']);

jest.mock('jspdf', () => ({
  jsPDF: jest.fn().mockImplementation(() => ({
    save: mockSave,
    text: mockText,
    addImage: mockAddImage,
    setFontSize: mockSetFontSize,
    setFont: mockSetFont,
    setTextColor: mockSetTextColor,
    splitTextToSize: mockSplitTextToSize,
  })),
}));

// Mock window.print
const mockPrint = jest.fn();
Object.defineProperty(window, 'print', {
  value: mockPrint,
  writable: true,
});

const mockContainer: ContainerLabelData = {
  id: 'container-123',
  name: 'Kitchen Box 1',
  location: 'Kitchen',
  property: 'Home',
  itemCount: 15,
  description: 'Kitchen items for moving',
};

describe('ContainerLabel', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.useFakeTimers();
    // Reset mock to default resolved value
    mockToDataURL.mockResolvedValue('data:image/png;base64,mockQRCode');
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  describe('Rendering', () => {
    it('renders the dialog when open', async () => {
      render(<ContainerLabel container={mockContainer} isOpen={true} onClose={() => {}} />);

      expect(screen.getByText('Print Container Label')).toBeInTheDocument();
      // Container name appears in multiple places (dialog description and preview)
      expect(screen.getAllByText(/Kitchen Box 1/).length).toBeGreaterThan(0);
    });

    it('does not render when closed', () => {
      render(<ContainerLabel container={mockContainer} isOpen={false} onClose={() => {}} />);

      expect(screen.queryByText('Print Container Label')).not.toBeInTheDocument();
    });

    it('displays container name in preview', async () => {
      render(<ContainerLabel container={mockContainer} isOpen={true} onClose={() => {}} />);

      await waitFor(() => {
        expect(screen.getByRole('heading', { name: 'Kitchen Box 1' })).toBeInTheDocument();
      });
    });

    it('displays location path in preview', async () => {
      render(<ContainerLabel container={mockContainer} isOpen={true} onClose={() => {}} />);

      await waitFor(() => {
        expect(screen.getByText('Home > Kitchen')).toBeInTheDocument();
      });
    });

    it('displays item count in preview', async () => {
      render(<ContainerLabel container={mockContainer} isOpen={true} onClose={() => {}} />);

      await waitFor(() => {
        expect(screen.getByText('15 items')).toBeInTheDocument();
      });
    });

    it('handles singular item count', async () => {
      const singleItemContainer = { ...mockContainer, itemCount: 1 };
      render(<ContainerLabel container={singleItemContainer} isOpen={true} onClose={() => {}} />);

      await waitFor(() => {
        expect(screen.getByText('1 item')).toBeInTheDocument();
      });
    });

    it('displays container ID in preview', async () => {
      render(<ContainerLabel container={mockContainer} isOpen={true} onClose={() => {}} />);

      await waitFor(() => {
        expect(screen.getByText('ID: container-123')).toBeInTheDocument();
      });
    });

    it('displays description for 4x6 labels', async () => {
      render(<ContainerLabel container={mockContainer} isOpen={true} onClose={() => {}} />);

      await waitFor(() => {
        expect(screen.getByText('Kitchen items for moving')).toBeInTheDocument();
      });
    });

    it('generates QR code on open', async () => {
      render(<ContainerLabel container={mockContainer} isOpen={true} onClose={() => {}} />);

      await waitFor(() => {
        expect(mockToDataURL).toHaveBeenCalledWith('possessions://container/container-123', {
          width: 200,
          margin: 2,
          errorCorrectionLevel: 'M',
        });
      });
    });

    it('displays QR code image after generation', async () => {
      render(<ContainerLabel container={mockContainer} isOpen={true} onClose={() => {}} />);

      await waitFor(() => {
        const qrImage = screen.getByAltText('QR code for container Kitchen Box 1');
        expect(qrImage).toBeInTheDocument();
        expect(qrImage).toHaveAttribute('src', 'data:image/png;base64,mockQRCode');
      });
    });
  });

  describe('Label Size Selection', () => {
    it('renders label size buttons', async () => {
      render(<ContainerLabel container={mockContainer} isOpen={true} onClose={() => {}} />);

      expect(screen.getByRole('button', { name: /4" × 6" \(Shipping\)/i })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /2" × 4" \(Standard\)/i })).toBeInTheDocument();
    });

    it('defaults to 4x6 label size', async () => {
      render(<ContainerLabel container={mockContainer} isOpen={true} onClose={() => {}} />);

      const button4x6 = screen.getByRole('button', { name: /4" × 6" \(Shipping\)/i });
      expect(button4x6).toHaveAttribute('aria-pressed', 'true');
    });

    it('switches to 2x4 label size when clicked', async () => {
      render(<ContainerLabel container={mockContainer} isOpen={true} onClose={() => {}} />);

      const button2x4 = screen.getByRole('button', { name: /2" × 4" \(Standard\)/i });
      fireEvent.click(button2x4);

      expect(button2x4).toHaveAttribute('aria-pressed', 'true');
    });

    it('updates label preview data attribute when size changes', async () => {
      render(<ContainerLabel container={mockContainer} isOpen={true} onClose={() => {}} />);

      await waitFor(() => {
        const labelPreview = screen.getByLabelText(`Label preview for ${mockContainer.name}`);
        expect(labelPreview).toHaveAttribute('data-label-size', '4x6');
      });

      const button2x4 = screen.getByRole('button', { name: /2" × 4" \(Standard\)/i });
      fireEvent.click(button2x4);

      await waitFor(() => {
        const labelPreview = screen.getByLabelText(`Label preview for ${mockContainer.name}`);
        expect(labelPreview).toHaveAttribute('data-label-size', '2x4');
      });
    });

    it('label size buttons have minimum 44px touch targets', async () => {
      render(<ContainerLabel container={mockContainer} isOpen={true} onClose={() => {}} />);

      const button4x6 = screen.getByRole('button', { name: /4" × 6" \(Shipping\)/i });
      const button2x4 = screen.getByRole('button', { name: /2" × 4" \(Standard\)/i });

      expect(button4x6).toHaveClass('min-h-[44px]');
      expect(button2x4).toHaveClass('min-h-[44px]');
    });
  });

  describe('Print Functionality', () => {
    it('renders print button', async () => {
      render(<ContainerLabel container={mockContainer} isOpen={true} onClose={() => {}} />);

      await waitFor(() => {
        expect(screen.getByRole('button', { name: /Print label to network printer/i })).toBeInTheDocument();
      });
    });

    it('opens browser print dialog when print button clicked', async () => {
      render(<ContainerLabel container={mockContainer} isOpen={true} onClose={() => {}} />);

      await waitFor(() => {
        expect(screen.getByRole('button', { name: /Print label to network printer/i })).not.toBeDisabled();
      });

      const printButton = screen.getByRole('button', { name: /Print label to network printer/i });
      fireEvent.click(printButton);

      // Advance timers to trigger the print
      jest.advanceTimersByTime(100);

      await waitFor(() => {
        expect(mockPrint).toHaveBeenCalled();
      });
    });

    it('shows success message after print', async () => {
      render(<ContainerLabel container={mockContainer} isOpen={true} onClose={() => {}} />);

      await waitFor(() => {
        expect(screen.getByRole('button', { name: /Print label to network printer/i })).not.toBeDisabled();
      });

      const printButton = screen.getByRole('button', { name: /Print label to network printer/i });
      fireEvent.click(printButton);

      jest.advanceTimersByTime(100);

      await waitFor(() => {
        expect(screen.getByText(/Label ready! Check your printer or downloads./)).toBeInTheDocument();
      });
    });

    it('print button has minimum 44px touch target', async () => {
      render(<ContainerLabel container={mockContainer} isOpen={true} onClose={() => {}} />);

      await waitFor(() => {
        const printButton = screen.getByRole('button', { name: /Print label to network printer/i });
        expect(printButton).toHaveClass('min-h-[44px]');
      });
    });

    it('print button is disabled while QR code is loading', async () => {
      mockToDataURL.mockImplementation(() => new Promise(() => {})); // Never resolves

      render(<ContainerLabel container={mockContainer} isOpen={true} onClose={() => {}} />);

      const printButton = screen.getByRole('button', { name: /Print label to network printer/i });
      expect(printButton).toBeDisabled();
    });
  });

  describe('PDF Download Fallback', () => {
    it('renders PDF download button', async () => {
      render(<ContainerLabel container={mockContainer} isOpen={true} onClose={() => {}} />);

      expect(screen.getByRole('button', { name: /Download label as PDF file/i })).toBeInTheDocument();
    });

    it('generates PDF when download button clicked', async () => {
      render(<ContainerLabel container={mockContainer} isOpen={true} onClose={() => {}} />);

      await waitFor(() => {
        expect(screen.getByRole('button', { name: /Download label as PDF file/i })).not.toBeDisabled();
      });

      const pdfButton = screen.getByRole('button', { name: /Download label as PDF file/i });
      fireEvent.click(pdfButton);

      await waitFor(() => {
        expect(mockSave).toHaveBeenCalledWith('label-Kitchen-Box-1.pdf');
      });
    });

    it('PDF includes container name', async () => {
      render(<ContainerLabel container={mockContainer} isOpen={true} onClose={() => {}} />);

      await waitFor(() => {
        expect(screen.getByRole('button', { name: /Download label as PDF file/i })).not.toBeDisabled();
      });

      const pdfButton = screen.getByRole('button', { name: /Download label as PDF file/i });
      fireEvent.click(pdfButton);

      await waitFor(() => {
        expect(mockSplitTextToSize).toHaveBeenCalledWith('Kitchen Box 1', expect.any(Number));
      });
    });

    it('PDF includes QR code', async () => {
      render(<ContainerLabel container={mockContainer} isOpen={true} onClose={() => {}} />);

      await waitFor(() => {
        expect(screen.getByRole('button', { name: /Download label as PDF file/i })).not.toBeDisabled();
      });

      const pdfButton = screen.getByRole('button', { name: /Download label as PDF file/i });
      fireEvent.click(pdfButton);

      await waitFor(() => {
        expect(mockAddImage).toHaveBeenCalledWith(
          'data:image/png;base64,mockQRCode',
          'PNG',
          expect.any(Number),
          expect.any(Number),
          expect.any(Number),
          expect.any(Number)
        );
      });
    });

    it('shows success message after PDF download', async () => {
      render(<ContainerLabel container={mockContainer} isOpen={true} onClose={() => {}} />);

      await waitFor(() => {
        expect(screen.getByRole('button', { name: /Download label as PDF file/i })).not.toBeDisabled();
      });

      const pdfButton = screen.getByRole('button', { name: /Download label as PDF file/i });
      fireEvent.click(pdfButton);

      await waitFor(() => {
        expect(screen.getByText(/Label ready! Check your printer or downloads./)).toBeInTheDocument();
      });
    });

    it('PDF button is disabled while QR code is loading', async () => {
      mockToDataURL.mockImplementation(() => new Promise(() => {})); // Never resolves

      render(<ContainerLabel container={mockContainer} isOpen={true} onClose={() => {}} />);

      const pdfButton = screen.getByRole('button', { name: /Download label as PDF file/i });
      expect(pdfButton).toBeDisabled();
    });

    it('PDF button has minimum 44px touch target', async () => {
      render(<ContainerLabel container={mockContainer} isOpen={true} onClose={() => {}} />);

      const pdfButton = screen.getByRole('button', { name: /Download label as PDF file/i });
      expect(pdfButton).toHaveClass('min-h-[44px]');
    });
  });

  describe('Dialog Controls', () => {
    it('calls onClose when close button clicked', async () => {
      const onClose = jest.fn();
      render(<ContainerLabel container={mockContainer} isOpen={true} onClose={onClose} />);

      const closeButton = screen.getByRole('button', { name: /Close print dialog/i });
      fireEvent.click(closeButton);

      expect(onClose).toHaveBeenCalled();
    });

    it('close button has minimum 44px touch target', async () => {
      render(<ContainerLabel container={mockContainer} isOpen={true} onClose={() => {}} />);

      const closeButton = screen.getByRole('button', { name: /Close print dialog/i });
      expect(closeButton).toHaveClass('min-h-[44px]');
    });

    it('displays helpful instructions', async () => {
      render(<ContainerLabel container={mockContainer} isOpen={true} onClose={() => {}} />);

      expect(
        screen.getByText(/Click "Print" to open your browser's print dialog/)
      ).toBeInTheDocument();
    });
  });

  describe('Error Handling', () => {
    it('shows error when QR code generation fails', async () => {
      mockToDataURL.mockRejectedValue(new Error('QR generation failed'));

      render(<ContainerLabel container={mockContainer} isOpen={true} onClose={() => {}} />);

      await waitFor(() => {
        expect(screen.getByText('Failed to generate QR code')).toBeInTheDocument();
      });
    });

    it('error message has alert role for accessibility', async () => {
      mockToDataURL.mockRejectedValue(new Error('QR generation failed'));

      render(<ContainerLabel container={mockContainer} isOpen={true} onClose={() => {}} />);

      await waitFor(() => {
        expect(screen.getByRole('alert')).toBeInTheDocument();
      });
    });
  });

  describe('Edge Cases', () => {
    it('handles container without location', async () => {
      const noLocationContainer = { ...mockContainer, location: undefined };
      render(<ContainerLabel container={noLocationContainer} isOpen={true} onClose={() => {}} />);

      await waitFor(() => {
        expect(screen.getByText('Home')).toBeInTheDocument();
        expect(screen.queryByText('Home >')).not.toBeInTheDocument();
      });
    });

    it('handles container without property', async () => {
      const noPropertyContainer = { ...mockContainer, property: undefined };
      render(<ContainerLabel container={noPropertyContainer} isOpen={true} onClose={() => {}} />);

      await waitFor(() => {
        expect(screen.getByText('Kitchen')).toBeInTheDocument();
      });
    });

    it('handles container without description', async () => {
      const noDescContainer = { ...mockContainer, description: undefined };
      render(<ContainerLabel container={noDescContainer} isOpen={true} onClose={() => {}} />);

      await waitFor(() => {
        expect(screen.queryByText('Kitchen items for moving')).not.toBeInTheDocument();
      });
    });

    it('handles zero items', async () => {
      const emptyContainer = { ...mockContainer, itemCount: 0 };
      render(<ContainerLabel container={emptyContainer} isOpen={true} onClose={() => {}} />);

      await waitFor(() => {
        expect(screen.getByText('0 items')).toBeInTheDocument();
      });
    });

    it('handles special characters in container name for PDF filename', async () => {
      const specialNameContainer = { ...mockContainer, name: 'Box #1 (Kitchen)' };
      render(<ContainerLabel container={specialNameContainer} isOpen={true} onClose={() => {}} />);

      await waitFor(() => {
        expect(screen.getByRole('button', { name: /Download label as PDF file/i })).not.toBeDisabled();
      });

      const pdfButton = screen.getByRole('button', { name: /Download label as PDF file/i });
      fireEvent.click(pdfButton);

      await waitFor(() => {
        expect(mockSave).toHaveBeenCalledWith('label-Box--1--Kitchen-.pdf');
      });
    });
  });

  describe('Accessibility', () => {
    it('has accessible dialog description', async () => {
      render(<ContainerLabel container={mockContainer} isOpen={true} onClose={() => {}} />);

      expect(
        screen.getByText(/Print a label for "Kitchen Box 1" to attach to your container/)
      ).toBeInTheDocument();
    });

    it('label preview has accessible label', async () => {
      render(<ContainerLabel container={mockContainer} isOpen={true} onClose={() => {}} />);

      await waitFor(() => {
        expect(screen.getByLabelText('Label preview for Kitchen Box 1')).toBeInTheDocument();
      });
    });

    it('QR code image has alt text', async () => {
      render(<ContainerLabel container={mockContainer} isOpen={true} onClose={() => {}} />);

      await waitFor(() => {
        expect(screen.getByAltText('QR code for container Kitchen Box 1')).toBeInTheDocument();
      });
    });

    it('success message has status role', async () => {
      render(<ContainerLabel container={mockContainer} isOpen={true} onClose={() => {}} />);

      await waitFor(() => {
        expect(screen.getByRole('button', { name: /Print label to network printer/i })).not.toBeDisabled();
      });

      const printButton = screen.getByRole('button', { name: /Print label to network printer/i });
      fireEvent.click(printButton);

      jest.advanceTimersByTime(100);

      await waitFor(() => {
        expect(screen.getByRole('status')).toBeInTheDocument();
      });
    });
  });

  describe('Cross-browser Compatibility', () => {
    it('works when window.print is available', async () => {
      render(<ContainerLabel container={mockContainer} isOpen={true} onClose={() => {}} />);

      await waitFor(() => {
        expect(screen.getByRole('button', { name: /Print label to network printer/i })).not.toBeDisabled();
      });

      const printButton = screen.getByRole('button', { name: /Print label to network printer/i });
      fireEvent.click(printButton);

      jest.advanceTimersByTime(100);

      await waitFor(() => {
        expect(mockPrint).toHaveBeenCalled();
      });
    });

    it('shows error when print throws', async () => {
      mockPrint.mockImplementation(() => {
        throw new Error('Print failed');
      });

      render(<ContainerLabel container={mockContainer} isOpen={true} onClose={() => {}} />);

      await waitFor(() => {
        expect(screen.getByRole('button', { name: /Print label to network printer/i })).not.toBeDisabled();
      });

      const printButton = screen.getByRole('button', { name: /Print label to network printer/i });
      fireEvent.click(printButton);

      jest.advanceTimersByTime(100);

      await waitFor(() => {
        expect(screen.getByText(/Print failed. Please try the PDF download option./)).toBeInTheDocument();
      });
    });
  });
});
