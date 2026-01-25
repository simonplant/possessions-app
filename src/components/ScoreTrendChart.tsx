'use client';

import { useMemo } from 'react';

interface TrendPoint {
  date: string;
  score: number;
}

interface ScoreTrendChartProps {
  /** Array of date/score pairs */
  data: TrendPoint[];
  /** Height of the chart in pixels */
  height?: number;
}

/**
 * Simple line chart showing score trend over time
 * AC: Trend line shows score history over past 90 days
 */
export function ScoreTrendChart({ data, height = 200 }: ScoreTrendChartProps) {
  const chartData = useMemo(() => {
    if (data.length === 0) return null;

    const minScore = Math.min(...data.map((d) => d.score));
    const maxScore = Math.max(...data.map((d) => d.score));

    // Add padding to the range
    const paddedMin = Math.max(0, minScore - 5);
    const paddedMax = Math.min(100, maxScore + 5);
    const paddedRange = paddedMax - paddedMin || 1;

    return {
      points: data,
      minScore: paddedMin,
      maxScore: paddedMax,
      range: paddedRange,
    };
  }, [data]);

  if (!chartData || data.length === 0) {
    return (
      <div
        className="flex items-center justify-center bg-muted rounded-lg"
        style={{ height }}
      >
        <p className="text-sm text-muted-foreground">No trend data available</p>
      </div>
    );
  }

  // Create SVG path for the line
  const pathPoints = chartData.points.map((point, index) => {
    const x = (index / (chartData.points.length - 1)) * 100;
    const y = 100 - ((point.score - chartData.minScore) / chartData.range) * 100;
    return `${x},${y}`;
  });

  const linePath = `M ${pathPoints.join(' L ')}`;

  // Create area path (filled below the line)
  const areaPath = `M 0,100 L ${pathPoints.join(' L ')} L 100,100 Z`;

  // Format date for display
  const formatDate = (dateStr: string) => {
    const date = new Date(dateStr);
    return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  };

  // Get current score color for the line
  const currentScore = data[data.length - 1]?.score || 0;
  const lineColor =
    currentScore > 80 ? '#16a34a' : currentScore >= 50 ? '#ca8a04' : 'hsl(var(--destructive))';

  return (
    <div className="w-full">
      {/* Y-axis labels */}
      <div className="flex">
        <div className="w-8 flex flex-col justify-between text-xs text-muted-foreground pr-2" style={{ height }}>
          <span>{chartData.maxScore}</span>
          <span>{Math.round((chartData.maxScore + chartData.minScore) / 2)}</span>
          <span>{chartData.minScore}</span>
        </div>

        {/* Chart area */}
        <div className="flex-1 relative" style={{ height }}>
          <svg
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            className="w-full h-full"
            aria-label="Score trend chart"
          >
            {/* Grid lines */}
            <line x1="0" y1="0" x2="100" y2="0" stroke="currentColor" strokeWidth="0.5" className="text-border" />
            <line x1="0" y1="50" x2="100" y2="50" stroke="currentColor" strokeWidth="0.5" className="text-border" strokeDasharray="2,2" />
            <line x1="0" y1="100" x2="100" y2="100" stroke="currentColor" strokeWidth="0.5" className="text-border" />

            {/* Area fill */}
            <path
              d={areaPath}
              fill={lineColor}
              opacity="0.1"
            />

            {/* Line */}
            <path
              d={linePath}
              fill="none"
              stroke={lineColor}
              strokeWidth="2"
              vectorEffect="non-scaling-stroke"
            />

            {/* Data points */}
            {chartData.points.map((point, index) => {
              const x = (index / (chartData.points.length - 1)) * 100;
              const y = 100 - ((point.score - chartData.minScore) / chartData.range) * 100;
              return (
                <circle
                  key={point.date}
                  cx={x}
                  cy={y}
                  r="1.5"
                  fill={lineColor}
                  className="hover:r-3 transition-all"
                >
                  <title>{`${formatDate(point.date)}: ${point.score}`}</title>
                </circle>
              );
            })}
          </svg>
        </div>
      </div>

      {/* X-axis labels */}
      <div className="flex justify-between text-xs text-muted-foreground mt-2 ml-8">
        <span>{formatDate(data[0]?.date || '')}</span>
        <span>{formatDate(data[Math.floor(data.length / 2)]?.date || '')}</span>
        <span>{formatDate(data[data.length - 1]?.date || '')}</span>
      </div>
    </div>
  );
}
