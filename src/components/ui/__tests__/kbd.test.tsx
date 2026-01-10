import { render, screen } from '@testing-library/react';
import { Kbd } from '../kbd';

describe('Kbd', () => {
  it('renders children text', () => {
    render(<Kbd>Ctrl</Kbd>);

    expect(screen.getByText('Ctrl')).toBeInTheDocument();
  });

  it('renders as kbd element', () => {
    render(<Kbd>K</Kbd>);

    const kbd = screen.getByText('K');
    expect(kbd.tagName).toBe('KBD');
  });

  it('applies default styling classes', () => {
    render(<Kbd>Enter</Kbd>);

    const kbd = screen.getByText('Enter');
    expect(kbd).toHaveClass('inline-flex');
    expect(kbd).toHaveClass('items-center');
    expect(kbd).toHaveClass('justify-center');
    expect(kbd).toHaveClass('rounded');
    expect(kbd).toHaveClass('border');
    expect(kbd).toHaveClass('bg-muted');
    expect(kbd).toHaveClass('font-mono');
  });

  it('merges custom className', () => {
    render(<Kbd className="custom-class">Tab</Kbd>);

    const kbd = screen.getByText('Tab');
    expect(kbd).toHaveClass('custom-class');
    expect(kbd).toHaveClass('inline-flex'); // Still has default classes
  });

  it('passes through additional props', () => {
    render(<Kbd data-testid="test-kbd">Escape</Kbd>);

    expect(screen.getByTestId('test-kbd')).toBeInTheDocument();
  });

  it('renders complex children', () => {
    render(
      <Kbd>
        <span>⌘</span>
      </Kbd>
    );

    expect(screen.getByText('⌘')).toBeInTheDocument();
  });

  it('has minimum dimensions for touch targets', () => {
    render(<Kbd>X</Kbd>);

    const kbd = screen.getByText('X');
    expect(kbd).toHaveClass('h-5');
    expect(kbd).toHaveClass('min-w-5');
  });

  it('renders with shadow for visual depth', () => {
    render(<Kbd>Space</Kbd>);

    const kbd = screen.getByText('Space');
    expect(kbd).toHaveClass('shadow-sm');
  });
});
