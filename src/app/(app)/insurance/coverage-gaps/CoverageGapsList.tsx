'use client';

import { useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Receipt,
  Camera,
  Hash,
  Shield,
  AlertTriangle,
} from 'lucide-react';
import Link from 'next/link';
import type { CoverageGap, MissingDocType, GapRiskLevel, DocLevel } from '@/services/coverage-gap';

interface CoverageGapsListProps {
  gaps: CoverageGap[];
}

const riskColors: Record<GapRiskLevel, { bg: string; text: string; badge: string }> = {
  critical: {
    bg: 'bg-red-50 dark:bg-red-950/30',
    text: 'text-red-700 dark:text-red-400',
    badge: 'bg-red-100 dark:bg-red-900/50 text-red-700 dark:text-red-300',
  },
  high: {
    bg: 'bg-orange-50 dark:bg-orange-950/30',
    text: 'text-orange-700 dark:text-orange-400',
    badge: 'bg-orange-100 dark:bg-orange-900/50 text-orange-700 dark:text-orange-300',
  },
  medium: {
    bg: 'bg-yellow-50 dark:bg-yellow-950/30',
    text: 'text-yellow-700 dark:text-yellow-400',
    badge: 'bg-yellow-100 dark:bg-yellow-900/50 text-yellow-700 dark:text-yellow-300',
  },
  low: {
    bg: 'bg-green-50 dark:bg-green-950/30',
    text: 'text-green-700 dark:text-green-400',
    badge: 'bg-green-100 dark:bg-green-900/50 text-green-700 dark:text-green-300',
  },
};

const docIcons: Record<MissingDocType, { icon: typeof Receipt; label: string }> = {
  receipt: { icon: Receipt, label: 'Receipt' },
  photo: { icon: Camera, label: 'Photo' },
  serialNumber: { icon: Hash, label: 'Serial #' },
  purchaseDate: { icon: Receipt, label: 'Purchase Date' },
  insurance: { icon: Shield, label: 'Insurance' },
  appraisal: { icon: Shield, label: 'Appraisal' },
};

const docLevelBadges: Record<DocLevel, { bg: string; text: string; label: string }> = {
  complete: {
    bg: 'bg-green-100 dark:bg-green-900/50',
    text: 'text-green-700 dark:text-green-300',
    label: 'Complete',
  },
  basic: {
    bg: 'bg-blue-100 dark:bg-blue-900/50',
    text: 'text-blue-700 dark:text-blue-300',
    label: 'Basic',
  },
  incomplete: {
    bg: 'bg-red-100 dark:bg-red-900/50',
    text: 'text-red-700 dark:text-red-300',
    label: 'Incomplete',
  },
};

export function CoverageGapsList({ gaps }: CoverageGapsListProps) {
  const [expanded, setExpanded] = useState(false);
  const [sortBy, setSortBy] = useState<'value' | 'risk'>('risk');

  const sortedGaps = [...gaps].sort((a, b) => {
    if (sortBy === 'value') {
      return b.currentValue - a.currentValue;
    }
    // Sort by risk level
    const riskOrder = { critical: 0, high: 1, medium: 2, low: 3 };
    return riskOrder[a.riskLevel] - riskOrder[b.riskLevel];
  });

  const displayGaps = expanded ? sortedGaps : sortedGaps.slice(0, 10);

  const formatCurrency = (value: number) => {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
    }).format(value);
  };

  return (
    <div className="bg-card rounded-lg border">
      <div className="p-4 border-b flex items-center justify-between">
        <h2 className="text-lg font-semibold">Items Needing Documentation</h2>
        <div className="flex items-center gap-2">
          <span className="text-sm text-muted-foreground">Sort by:</span>
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as 'value' | 'risk')}
            className="text-sm border rounded px-2 py-1 bg-background"
          >
            <option value="risk">Risk Level</option>
            <option value="value">Value</option>
          </select>
        </div>
      </div>

      <div className="divide-y">
        {displayGaps.map((gap) => {
          const colors = riskColors[gap.riskLevel];

          return (
            <div key={gap.itemId} className={`p-4 ${colors.bg}`}>
              <div className="flex items-start justify-between gap-4">
                {/* Item Info */}
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <Link
                      href={`/items/${gap.itemId}`}
                      className="font-medium hover:underline flex items-center gap-1"
                    >
                      {gap.itemName}
                      <ExternalLink className="w-3 h-3" />
                    </Link>
                    {gap.category && (
                      <span className="text-xs bg-muted px-2 py-0.5 rounded">{gap.category}</span>
                    )}
                    <span className={`text-xs px-2 py-0.5 rounded uppercase font-medium ${colors.badge}`}>
                      {gap.riskLevel}
                    </span>
                    {gap.docLevel && (
                      <span className={`text-xs px-2 py-0.5 rounded font-medium ${docLevelBadges[gap.docLevel].bg} ${docLevelBadges[gap.docLevel].text}`}>
                        {docLevelBadges[gap.docLevel].label}
                      </span>
                    )}
                  </div>
                  <p className="text-sm text-muted-foreground mt-1">{gap.location}</p>

                  {/* Missing Docs */}
                  <div className="flex items-center gap-3 mt-3">
                    {gap.missingDocuments.map((doc) => {
                      const docInfo = docIcons[doc];
                      if (!docInfo) return null;
                      const Icon = docInfo.icon;
                      return (
                        <span
                          key={doc}
                          className="flex items-center gap-1 text-xs text-amber-700 dark:text-amber-400"
                        >
                          <Icon className="w-3 h-3" />
                          {docInfo.label}
                        </span>
                      );
                    })}
                  </div>
                </div>

                {/* Value and Actions */}
                <div className="text-right shrink-0">
                  <p className="text-lg font-bold">{formatCurrency(gap.currentValue)}</p>
                  {gap.riskValue > 0 && (
                    <p className="text-sm text-destructive flex items-center justify-end gap-1">
                      <AlertTriangle className="w-3 h-3" />
                      {formatCurrency(gap.riskValue)} at risk
                    </p>
                  )}
                  <Link
                    href={`/items/${gap.itemId}/edit`}
                    className="inline-block mt-2 text-sm text-primary hover:underline"
                  >
                    Add Documentation
                  </Link>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Expand/Collapse */}
      {gaps.length > 10 && (
        <div className="p-4 border-t">
          <button
            onClick={() => setExpanded(!expanded)}
            className="w-full flex items-center justify-center gap-2 text-sm text-muted-foreground hover:text-foreground"
          >
            {expanded ? (
              <>
                <ChevronUp className="w-4 h-4" />
                Show less
              </>
            ) : (
              <>
                <ChevronDown className="w-4 h-4" />
                Show {gaps.length - 10} more items
              </>
            )}
          </button>
        </div>
      )}
    </div>
  );
}
