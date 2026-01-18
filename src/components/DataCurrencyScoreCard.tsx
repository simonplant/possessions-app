import Link from 'next/link';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Activity } from 'lucide-react';

interface DataCurrencyScoreCardProps {
  score: number;
  totalItems: number;
  staleItems: number;
  verifiedRecently: number;
}

/**
 * Get color class for score value
 * AC thresholds: green (>80), yellow (50-80), red (<50)
 */
export function getScoreColor(score: number): string {
  if (score > 80) return 'text-green-600';
  if (score >= 50) return 'text-yellow-600';
  return 'text-red-600';
}

/**
 * Get background color class for score value
 * AC thresholds: green (>80), yellow (50-80), red (<50)
 */
export function getScoreBgColor(score: number): string {
  if (score > 80) return 'bg-green-600';
  if (score >= 50) return 'bg-yellow-600';
  return 'bg-red-600';
}

/**
 * Get label for score value
 */
export function getScoreLabel(score: number): string {
  if (score > 80) return 'Excellent';
  if (score >= 50) return 'Good';
  return 'Needs Attention';
}

/**
 * Data Currency Score Card for dashboard display
 * Shows overall inventory freshness score with color-coding
 */
export function DataCurrencyScoreCard({
  score,
  totalItems,
  staleItems,
  verifiedRecently,
}: DataCurrencyScoreCardProps) {
  const colorClass = getScoreColor(score);
  const bgColorClass = getScoreBgColor(score);
  const label = getScoreLabel(score);

  return (
    <Link
      href="/analytics/data-quality"
      aria-label={`Data Currency Score: ${score}. ${label}. ${staleItems} items need verification. View data quality details`}
    >
      <Card className="hover:bg-accent/50 transition-colors cursor-pointer">
        <CardHeader className="flex flex-row items-center justify-between pb-2">
          <CardTitle className="text-sm font-medium text-muted-foreground">
            Data Currency
          </CardTitle>
          <Activity className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
        </CardHeader>
        <CardContent>
          <div className="flex items-baseline gap-2">
            <div className={`text-3xl font-bold ${colorClass}`}>{score}</div>
            <span className={`text-sm font-medium ${colorClass}`}>{label}</span>
          </div>
          <div className="mt-2 w-full bg-secondary rounded-full h-2">
            <div
              className={`h-2 rounded-full transition-all ${bgColorClass}`}
              style={{ width: `${Math.min(100, Math.max(0, score))}%` }}
            />
          </div>
          <p className="text-xs text-muted-foreground mt-2">
            {verifiedRecently} of {totalItems} verified recently
            {staleItems > 0 && ` · ${staleItems} stale`}
          </p>
        </CardContent>
      </Card>
    </Link>
  );
}
