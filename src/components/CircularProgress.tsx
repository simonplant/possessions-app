import { getScoreColor, getScoreLabel } from './DataCurrencyScoreCard';

interface CircularProgressProps {
  /** Score value from 0-100 */
  score: number;
  /** Size of the circle in pixels */
  size?: number;
  /** Stroke width in pixels */
  strokeWidth?: number;
  /** Whether to show the score label text */
  showLabel?: boolean;
}

/**
 * Circular progress indicator for displaying data currency scores
 * AC: Dashboard shows circular progress indicator with score (0-100)
 */
export function CircularProgress({
  score,
  size = 160,
  strokeWidth = 12,
  showLabel = true,
}: CircularProgressProps) {
  const radius = (size - strokeWidth) / 2;
  const circumference = radius * 2 * Math.PI;
  const progress = Math.max(0, Math.min(100, score));
  const offset = circumference - (progress / 100) * circumference;

  const colorClass = getScoreColor(score);
  const label = getScoreLabel(score);

  // Map text color class to stroke color
  const strokeColor =
    score > 80 ? '#16a34a' : score >= 50 ? '#ca8a04' : 'hsl(var(--destructive))';

  return (
    <div className="relative inline-flex items-center justify-center">
      <svg
        width={size}
        height={size}
        className="transform -rotate-90"
        aria-hidden="true"
      >
        {/* Background circle */}
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="currentColor"
          strokeWidth={strokeWidth}
          className="text-muted"
        />
        {/* Progress circle */}
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={strokeColor}
          strokeWidth={strokeWidth}
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          strokeLinecap="round"
          className="transition-all duration-500 ease-out"
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className={`text-4xl font-bold ${colorClass}`} aria-label={`Score: ${score}`}>
          {score}
        </span>
        {showLabel && (
          <span className={`text-sm font-medium ${colorClass}`}>{label}</span>
        )}
      </div>
    </div>
  );
}
