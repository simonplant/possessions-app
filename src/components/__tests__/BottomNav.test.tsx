/**
 * @jest-environment jsdom
 */
import { render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';
import { BottomNav } from '../BottomNav';

// Mock next/navigation
jest.mock('next/navigation', () => ({
  usePathname: jest.fn(),
}));

import { usePathname } from 'next/navigation';

const mockUsePathname = usePathname as jest.Mock;

describe('BottomNav', () => {
  beforeEach(() => {
    mockUsePathname.mockReturnValue('/');
  });

  it('renders without errors', () => {
    render(<BottomNav />);
    expect(screen.getByRole('navigation')).toBeInTheDocument();
  });

  it('has 5 navigation tabs', () => {
    render(<BottomNav />);
    const links = screen.getAllByRole('link');
    expect(links).toHaveLength(5);
  });

  it('displays all navigation labels: Home, Search, Add, Locations, Settings', () => {
    render(<BottomNav />);
    expect(screen.getByLabelText('Home')).toBeInTheDocument();
    expect(screen.getByLabelText('Search')).toBeInTheDocument();
    expect(screen.getByLabelText('Add')).toBeInTheDocument();
    expect(screen.getByLabelText('Locations')).toBeInTheDocument();
    expect(screen.getByLabelText('Settings')).toBeInTheDocument();
  });

  it('highlights Home tab when on root path', () => {
    mockUsePathname.mockReturnValue('/');
    render(<BottomNav />);
    const homeLink = screen.getByLabelText('Home');
    expect(homeLink).toHaveAttribute('aria-current', 'page');
  });

  it('highlights Search tab when on search path', () => {
    mockUsePathname.mockReturnValue('/search');
    render(<BottomNav />);
    const searchLink = screen.getByLabelText('Search');
    expect(searchLink).toHaveAttribute('aria-current', 'page');
  });

  it('highlights Locations tab when on properties path', () => {
    mockUsePathname.mockReturnValue('/properties');
    render(<BottomNav />);
    const locationsLink = screen.getByLabelText('Locations');
    expect(locationsLink).toHaveAttribute('aria-current', 'page');
  });

  it('highlights Settings tab when on settings path', () => {
    mockUsePathname.mockReturnValue('/settings');
    render(<BottomNav />);
    const settingsLink = screen.getByLabelText('Settings');
    expect(settingsLink).toHaveAttribute('aria-current', 'page');
  });

  it('Add button has FAB-style styling (prominent)', () => {
    render(<BottomNav />);
    const addLink = screen.getByLabelText('Add');
    // Uses shadcn/ui Button with bg-primary (themed) instead of raw bg-blue-600
    expect(addLink).toHaveClass('rounded-full', 'bg-primary');
  });

  it('has accessible aria-label on navigation', () => {
    render(<BottomNav />);
    const nav = screen.getByRole('navigation');
    expect(nav).toHaveAttribute('aria-label', 'Main navigation');
  });

  it('all interactive elements have min-h-[44px] for touch targets', () => {
    render(<BottomNav />);
    const links = screen.getAllByRole('link');
    links.forEach((link) => {
      expect(link).toHaveClass('min-h-[44px]');
    });
  });

  it('all interactive elements have min-w-[44px] for touch targets', () => {
    render(<BottomNav />);
    const links = screen.getAllByRole('link');
    links.forEach((link) => {
      expect(link).toHaveClass('min-w-[44px]');
    });
  });

  it('navigation does not have aria-current on inactive tabs', () => {
    mockUsePathname.mockReturnValue('/');
    render(<BottomNav />);
    const searchLink = screen.getByLabelText('Search');
    expect(searchLink).not.toHaveAttribute('aria-current');
  });

  it('highlights nested path correctly (e.g., /properties/123)', () => {
    mockUsePathname.mockReturnValue('/properties/123/locations');
    render(<BottomNav />);
    const locationsLink = screen.getByLabelText('Locations');
    expect(locationsLink).toHaveAttribute('aria-current', 'page');
  });
});
