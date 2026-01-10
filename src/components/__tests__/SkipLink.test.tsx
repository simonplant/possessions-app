/**
 * @jest-environment jsdom
 */
import { render, screen, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom';
import { SkipLink } from '../SkipLink';

describe('SkipLink', () => {
  beforeEach(() => {
    // Reset any mocked elements
    document.body.innerHTML = '';
    // Mock scrollIntoView which isn't available in jsdom
    Element.prototype.scrollIntoView = jest.fn();
  });

  it('renders with default props', () => {
    render(<SkipLink />);
    const link = screen.getByRole('link', { name: 'Skip to main content' });
    expect(link).toBeInTheDocument();
    expect(link).toHaveAttribute('href', '#main-content');
  });

  it('renders with custom href and children', () => {
    render(<SkipLink href="custom-target">Skip to custom section</SkipLink>);
    const link = screen.getByRole('link', { name: 'Skip to custom section' });
    expect(link).toBeInTheDocument();
    expect(link).toHaveAttribute('href', '#custom-target');
  });

  it('is visually hidden by default with sr-only class', () => {
    render(<SkipLink />);
    const link = screen.getByRole('link', { name: 'Skip to main content' });
    expect(link).toHaveClass('sr-only');
  });

  it('becomes visible on focus with focus:not-sr-only class', () => {
    render(<SkipLink />);
    const link = screen.getByRole('link', { name: 'Skip to main content' });
    expect(link).toHaveClass('focus:not-sr-only');
  });

  it('has proper focus styling for visibility', () => {
    render(<SkipLink />);
    const link = screen.getByRole('link', { name: 'Skip to main content' });
    expect(link).toHaveClass('focus:absolute');
    expect(link).toHaveClass('focus:top-4');
    expect(link).toHaveClass('focus:left-4');
    expect(link).toHaveClass('focus:z-[100]');
  });

  it('has focus ring for keyboard navigation visibility', () => {
    render(<SkipLink />);
    const link = screen.getByRole('link', { name: 'Skip to main content' });
    expect(link).toHaveClass('focus:ring-2');
    expect(link).toHaveClass('focus:ring-ring');
    expect(link).toHaveClass('focus:ring-offset-2');
  });

  it('accepts and applies custom className', () => {
    render(<SkipLink className="custom-class" />);
    const link = screen.getByRole('link', { name: 'Skip to main content' });
    expect(link).toHaveClass('custom-class');
  });

  it('prevents default navigation and focuses target element on click', () => {
    // Create a target element
    const targetElement = document.createElement('main');
    targetElement.id = 'main-content';
    targetElement.tabIndex = -1;
    document.body.appendChild(targetElement);

    const focusSpy = jest.spyOn(targetElement, 'focus');

    render(<SkipLink />);
    const link = screen.getByRole('link', { name: 'Skip to main content' });

    fireEvent.click(link);

    expect(focusSpy).toHaveBeenCalledWith({ preventScroll: false });
    expect(targetElement.scrollIntoView).toHaveBeenCalledWith({
      behavior: 'smooth',
      block: 'start',
    });
  });

  it('handles missing target element gracefully', () => {
    render(<SkipLink href="non-existent" />);
    const link = screen.getByRole('link', { name: 'Skip to main content' });

    // Should not throw when target doesn't exist
    expect(() => fireEvent.click(link)).not.toThrow();
  });

  it('works with custom target element', () => {
    // Create a custom target element
    const targetElement = document.createElement('section');
    targetElement.id = 'search-results';
    targetElement.tabIndex = -1;
    document.body.appendChild(targetElement);

    const focusSpy = jest.spyOn(targetElement, 'focus');

    render(<SkipLink href="search-results">Skip to search results</SkipLink>);
    const link = screen.getByRole('link', { name: 'Skip to search results' });

    fireEvent.click(link);

    expect(focusSpy).toHaveBeenCalled();
  });
});
