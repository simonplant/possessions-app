import Link from 'next/link';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Activity } from 'lucide-react';

interface DataCurrencyScoreCardProps {
  score: number;
  totalItems: number;
  staleItems: number;
  verifiedRecently: number;
  /** Compact variant for dashboard grid */
  compact?: boolean;
}

/**
 * Get color class for score value
 * AC thresholds: green (>80), yellow (50-80), red (<50)
 */
export function getScoreColor(score: number): string {
  if (score > 80) return 'text-green-600';
  if (score >= 50) return 'text-yellow-600';
  return 'text-destructive';
}

/**
 * Get background color class for score value
 * AC thresholds: green (>80), yellow (50-80), red (<50)
 */
export function getScoreBgColor(score: number): string {
  if (score > 80) return 'bg-green-600';
  if (score >= 50) return 'bg-yellow-600';
  return 'bg-destructive';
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
  compact = false,
}: DataCurrencyScoreCardProps) {
  const colorClass = getScoreColor(score);
  const bgColorClass = getScoreBgColor(score);
  const label = getScoreLabel(score);

  // Compact variant for dashboard grid
  if (compact) {
    return (
      <Link
        href="/analytics/data-quality"
        aria-label={`Data Currency Score: ${score}. ${label}. View data quality details`}
      >
        <Card className="shadow-sm hover:shadow-md hover:border-primary/20 cursor-pointer h-full transition-all">
          <CardContent className="pt-4 pb-4">
            <div className="flex items-center gap-3">
              <div className={`h-10 w-10 rounded-xl flex items-center justify-center shrink-0 ${score > 80 ? 'bg-green-100 dark:bg-green-900/30' : score >= 50 ? 'bg-yellow-100 dark:bg-yellow-900/30' : 'bg-red-100 dark:bg-red-900/30'}`}>
                <Activity className={`h-5 w-5 ${colorClass}`} aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <div className={`text-2xl font-bold ${colorClass}`}>{score}</div>
                <p className="text-xs text-muted-foreground truncate">Data Score</p>
              </div>
            </div>
          </CardContent>
        </Card>
      </Link>
    );
  }

  // Default full variant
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
