/**
 * @jest-environment jsdom
 */
import { render, screen, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom';
import { QuickCaptureButton } from '../QuickCaptureButton';

describe('QuickCaptureButton', () => {
  it('renders a camera FAB button', () => {
    const onClick = jest.fn();
    render(<QuickCaptureButton onClick={onClick} />);

    const button = screen.getByRole('button', {
      name: /quick capture/i,
    });
    expect(button).toBeInTheDocument();
  });

  it('calls onClick when clicked', () => {
    const onClick = jest.fn();
    render(<QuickCaptureButton onClick={onClick} />);

    const button = screen.getByRole('button');
    fireEvent.click(button);

    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('has correct aria-label for accessibility', () => {
    const onClick = jest.fn();
    render(<QuickCaptureButton onClick={onClick} />);

    const button = screen.getByRole('button');
    expect(button).toHaveAttribute('aria-label', 'Quick capture - take a photo to add item');
  });

  it('applies fixed positioning for FAB placement', () => {
    const onClick = jest.fn();
    render(<QuickCaptureButton onClick={onClick} />);

    const button = screen.getByRole('button');
    expect(button).toHaveClass('fixed');
    expect(button).toHaveClass('bottom-20');
    expect(button).toHaveClass('right-4');
    expect(button).toHaveClass('z-50');
  });

  it('meets minimum touch target size (44px)', () => {
    const onClick = jest.fn();
    render(<QuickCaptureButton onClick={onClick} />);

    const button = screen.getByRole('button');
    // h-14 = 56px which meets the 44px minimum
    expect(button).toHaveClass('h-14');
    expect(button).toHaveClass('w-14');
  });

  it('applies custom className when provided', () => {
    const onClick = jest.fn();
    render(<QuickCaptureButton onClick={onClick} className="custom-class" />);

    const button = screen.getByRole('button');
    expect(button).toHaveClass('custom-class');
  });

  it('has a rounded-full shape for FAB design', () => {
    const onClick = jest.fn();
    render(<QuickCaptureButton onClick={onClick} />);

    const button = screen.getByRole('button');
    expect(button).toHaveClass('rounded-full');
  });
});
