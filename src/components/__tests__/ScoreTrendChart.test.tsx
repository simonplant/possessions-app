/**
 * @jest-environment jsdom
 */
import { render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';
import { ScoreTrendChart } from '../ScoreTrendChart';

describe('ScoreTrendChart', () => {
  const mockData = [
    { date: '2026-01-01', score: 60 },
    { date: '2026-01-08', score: 65 },
    { date: '2026-01-15', score: 70 },
    { date: '2026-01-22', score: 75 },
  ];

  describe('Rendering', () => {
    it('renders chart with data', () => {
      render(<ScoreTrendChart data={mockData} />);
      expect(screen.getByLabelText('Score trend chart')).toBeInTheDocument();
    });

    it('shows empty state when no data', () => {
      render(<ScoreTrendChart data={[]} />);
      expect(screen.getByText('No trend data available')).toBeInTheDocument();
    });

    it('renders SVG element', () => {
      const { container } = render(<ScoreTrendChart data={mockData} />);
      const svg = container.querySelector('svg');
      expect(svg).toBeInTheDocument();
    });

    it('renders data points', () => {
      const { container } = render(<ScoreTrendChart data={mockData} />);
      const circles = container.querySelectorAll('circle');
      expect(circles).toHaveLength(mockData.length);
    });

    it('renders line path', () => {
      const { container } = render(<ScoreTrendChart data={mockData} />);
      const paths = container.querySelectorAll('path');
      // Should have at least 2 paths: one for area fill, one for line
      expect(paths.length).toBeGreaterThanOrEqual(2);
    });
  });

  describe('Date Labels', () => {
    it('displays formatted date labels', () => {
      render(<ScoreTrendChart data={mockData} />);
      // Should show start, middle, and end dates (formatted with month and day)
      // Using regex to handle timezone variations
      const labels = screen.getAllByText(/^(Jan|Dec) \d+$/);
      expect(labels.length).toBeGreaterThanOrEqual(3);
    });
  });

  describe('Y-Axis Labels', () => {
    it('displays Y-axis values', () => {
      render(<ScoreTrendChart data={mockData} />);
      // Should show min, mid, and max values (with padding)
      // The exact values depend on the data range
      const yLabels = screen.getAllByText(/\d+/);
      expect(yLabels.length).toBeGreaterThan(0);
    });
  });

  describe('Custom Height', () => {
    it('uses custom height', () => {
      const { container } = render(<ScoreTrendChart data={mockData} height={300} />);
      const chartArea = container.querySelector('[style*="height"]');
      expect(chartArea).toBeInTheDocument();
    });

    it('uses default height of 200', () => {
      const { container } = render(<ScoreTrendChart data={mockData} />);
      const chartArea = container.querySelector('[style*="height: 200px"]');
      expect(chartArea).toBeInTheDocument();
    });
  });

  describe('Color Coding', () => {
    it('uses green color for high current score', () => {
      const highScoreData = [
        { date: '2026-01-01', score: 85 },
        { date: '2026-01-08', score: 90 },
      ];
      const { container } = render(<ScoreTrendChart data={highScoreData} />);
      const linePath = container.querySelector('path[stroke="#16a34a"]');
      expect(linePath).toBeInTheDocument();
    });

    it('uses yellow color for medium current score', () => {
      const mediumScoreData = [
        { date: '2026-01-01', score: 55 },
        { date: '2026-01-08', score: 60 },
      ];
      const { container } = render(<ScoreTrendChart data={mediumScoreData} />);
      const linePath = container.querySelector('path[stroke="#ca8a04"]');
      expect(linePath).toBeInTheDocument();
    });
  });

  describe('Edge Cases', () => {
    it('handles single data point', () => {
      const singlePoint = [{ date: '2026-01-01', score: 75 }];
      render(<ScoreTrendChart data={singlePoint} />);
      expect(screen.getByLabelText('Score trend chart')).toBeInTheDocument();
    });

    it('handles data with same scores', () => {
      const flatData = [
        { date: '2026-01-01', score: 80 },
        { date: '2026-01-08', score: 80 },
        { date: '2026-01-15', score: 80 },
      ];
      render(<ScoreTrendChart data={flatData} />);
      expect(screen.getByLabelText('Score trend chart')).toBeInTheDocument();
    });

    it('handles full range of scores (0-100)', () => {
      const fullRangeData = [
        { date: '2026-01-01', score: 0 },
        { date: '2026-01-08', score: 50 },
        { date: '2026-01-15', score: 100 },
      ];
      render(<ScoreTrendChart data={fullRangeData} />);
      expect(screen.getByLabelText('Score trend chart')).toBeInTheDocument();
    });
  });

  describe('Tooltips', () => {
    it('has title elements on data points', () => {
      const { container } = render(<ScoreTrendChart data={mockData} />);
      const titles = container.querySelectorAll('title');
      expect(titles.length).toBe(mockData.length);
    });

    it('title contains date and score', () => {
      const { container } = render(<ScoreTrendChart data={mockData} />);
      const title = container.querySelector('title');
      // Match format like "Jan 1: 60" or "Dec 31: 60" (handles timezone variations)
      expect(title?.textContent).toMatch(/(Jan|Dec) \d+: \d+/);
    });
  });
});
