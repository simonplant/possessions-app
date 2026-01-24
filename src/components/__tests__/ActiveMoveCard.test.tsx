/**
 * @jest-environment jsdom
 */
import { render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';
import { ActiveMoveCard } from '../ActiveMoveCard';

// Mock next/link
jest.mock('next/link', () => {
  return function MockLink({
    children,
    href,
  }: {
    children: React.ReactNode;
    href: string;
  }) {
    return <a href={href}>{children}</a>;
  };
});

const mockMoves = [
  {
    id: 'move-1',
    name: 'House to Apartment',
    status: 'packing',
    moveDate: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString().split('T')[0], // 7 days from now
    fromLocation: { id: 'loc-1', name: 'Main House' },
    toLocation: { id: 'loc-2', name: 'Downtown Apartment' },
    progress: 45,
  },
  {
    id: 'move-2',
    name: 'Office Relocation',
    status: 'planning',
    moveDate: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0], // 30 days from now
    fromLocation: { id: 'loc-3', name: 'Old Office' },
    toLocation: { id: 'loc-4', name: 'New Office' },
    progress: 10,
  },
];

describe('ActiveMoveCard', () => {
  describe('rendering', () => {
    it('renders nothing when no moves provided', () => {
      const { container } = render(<ActiveMoveCard moves={[]} />);
      expect(container.firstChild).toBeNull();
    });

    it('renders card when moves are provided', () => {
      render(<ActiveMoveCard moves={mockMoves} />);
      expect(screen.getByText('Active Moves')).toBeInTheDocument();
    });

    it('shows singular title for single move', () => {
      render(<ActiveMoveCard moves={[mockMoves[0]]} />);
      expect(screen.getByText('Active Move')).toBeInTheDocument();
    });

    it('shows plural title for multiple moves', () => {
      render(<ActiveMoveCard moves={mockMoves} />);
      expect(screen.getByText('Active Moves')).toBeInTheDocument();
    });

    it('displays move names', () => {
      render(<ActiveMoveCard moves={mockMoves} />);
      expect(screen.getByText('House to Apartment')).toBeInTheDocument();
      expect(screen.getByText('Office Relocation')).toBeInTheDocument();
    });

    it('displays status badges', () => {
      render(<ActiveMoveCard moves={mockMoves} />);
      expect(screen.getByText('Packing')).toBeInTheDocument();
      expect(screen.getByText('Planning')).toBeInTheDocument();
    });

    it('displays location information', () => {
      render(<ActiveMoveCard moves={mockMoves} />);
      // Locations are rendered as children in the same div - multiple elements may contain the text
      const elementsWithLocation = screen.getAllByText((_, element) => {
        return element?.textContent?.includes('Main House') ?? false;
      });
      expect(elementsWithLocation.length).toBeGreaterThan(0);
    });

    it('displays progress bar with percentage', () => {
      render(<ActiveMoveCard moves={mockMoves} />);
      expect(screen.getByText('45%')).toBeInTheDocument();
      expect(screen.getByText('10%')).toBeInTheDocument();
    });
  });

  describe('move date display', () => {
    it('shows days until move', () => {
      const moveSoon = [
        {
          ...mockMoves[0],
          moveDate: new Date(Date.now() + 5 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
        },
      ];
      render(<ActiveMoveCard moves={moveSoon} />);
      expect(screen.getByText('5 days')).toBeInTheDocument();
    });

    it('shows "Tomorrow" for next day move', () => {
      const moveTomorrow = [
        {
          ...mockMoves[0],
          moveDate: new Date(Date.now() + 1 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
        },
      ];
      render(<ActiveMoveCard moves={moveTomorrow} />);
      expect(screen.getByText('Tomorrow')).toBeInTheDocument();
    });

    it('shows "Today!" for same day move', () => {
      const moveToday = [
        {
          ...mockMoves[0],
          moveDate: new Date().toISOString().split('T')[0],
        },
      ];
      render(<ActiveMoveCard moves={moveToday} />);
      expect(screen.getByText('Today!')).toBeInTheDocument();
    });
  });

  describe('links', () => {
    it('links to individual move pages', () => {
      render(<ActiveMoveCard moves={mockMoves} />);
      const links = screen.getAllByRole('link');
      expect(links.some((link) => link.getAttribute('href') === '/moves/move-1')).toBe(true);
      expect(links.some((link) => link.getAttribute('href') === '/moves/move-2')).toBe(true);
    });

    it('has view all link to moves page', () => {
      render(<ActiveMoveCard moves={mockMoves} />);
      expect(screen.getByText('View all')).toBeInTheDocument();
      const viewAllLink = screen.getByText('View all').closest('a');
      expect(viewAllLink).toHaveAttribute('href', '/moves');
    });
  });

  describe('handling edge cases', () => {
    it('handles moves without move date', () => {
      const moveWithoutDate = [
        {
          id: 'move-1',
          name: 'Move No Date',
          status: 'planning',
          moveDate: undefined,
          fromLocation: undefined,
          toLocation: undefined,
          progress: 30,
        },
      ];
      render(<ActiveMoveCard moves={moveWithoutDate} />);
      // Should still render the card
      expect(screen.getByText('Move No Date')).toBeInTheDocument();
      expect(screen.getByText('30%')).toBeInTheDocument();
    });

    it('handles moves with zero progress', () => {
      const zeroProgressMove = [
        {
          id: 'move-1',
          name: 'New Move',
          status: 'planning',
          moveDate: undefined,
          fromLocation: undefined,
          toLocation: undefined,
          progress: 0,
        },
      ];
      render(<ActiveMoveCard moves={zeroProgressMove} />);
      expect(screen.getByText('New Move')).toBeInTheDocument();
      expect(screen.getByText('0%')).toBeInTheDocument();
    });
  });
});
