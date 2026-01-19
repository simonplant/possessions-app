'use client';

import { useState, useCallback } from 'react';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { GitMerge, ExternalLink } from 'lucide-react';
import type { DuplicatePair } from '@/services/duplicate-detection';
import type { DismissedPair } from '@/services/duplicate-merge';
import { MergeDuplicatesModal } from './MergeDuplicatesModal';
import { cn } from '@/lib/utils';

// Local storage key for dismissed pairs
const DISMISSED_PAIRS_KEY = 'possessions_dismissed_duplicate_pairs';

interface DuplicatesListProps {
  duplicatePairs: DuplicatePair[];
}

export function DuplicatesList({ duplicatePairs }: DuplicatesListProps) {
  const [dismissedPairs, setDismissedPairs] = useState<DismissedPair[]>(() => {
    // Initialize from localStorage (runs only on client)
    if (typeof window === 'undefined') return [];
    try {
      const stored = localStorage.getItem(DISMISSED_PAIRS_KEY);
      return stored ? JSON.parse(stored) : [];
    } catch {
      return [];
    }
  });
  const [mergedItemIds, setMergedItemIds] = useState<Set<string>>(new Set());
  const [selectedPair, setSelectedPair] = useState<DuplicatePair | null>(null);
  const [modalOpen, setModalOpen] = useState(false);

  // Save dismissed pairs to localStorage
  const saveDismissedPairs = useCallback((pairs: DismissedPair[]) => {
    try {
      localStorage.setItem(DISMISSED_PAIRS_KEY, JSON.stringify(pairs));
      setDismissedPairs(pairs);
    } catch {
      // Ignore localStorage errors
    }
  }, []);

  // Check if a pair is dismissed
  const isPairDismissed = useCallback(
    (pair: DuplicatePair) => {
      const [id1, id2] = [pair.item1.id, pair.item2.id].sort();
      return dismissedPairs.some((dp) => dp.item1Id === id1 && dp.item2Id === id2);
    },
    [dismissedPairs]
  );

  // Check if a pair contains a merged item
  const pairContainsMergedItem = useCallback(
    (pair: DuplicatePair) => {
      return mergedItemIds.has(pair.item1.id) || mergedItemIds.has(pair.item2.id);
    },
    [mergedItemIds]
  );

  // Filter out dismissed and merged pairs
  const visiblePairs = duplicatePairs.filter(
    (pair) => !isPairDismissed(pair) && !pairContainsMergedItem(pair)
  );

  // Handle merge completion
  const handleMerge = useCallback(
    (result: { survivingItemId: string; deletedItemId: string }) => {
      // Add deleted item to merged set so pairs containing it are hidden
      setMergedItemIds((prev) => new Set([...prev, result.deletedItemId]));
    },
    []
  );

  // Handle dismiss
  const handleDismiss = useCallback(
    (item1Id: string, item2Id: string) => {
      const [sortedId1, sortedId2] = [item1Id, item2Id].sort();
      const newPair: DismissedPair = {
        item1Id: sortedId1,
        item2Id: sortedId2,
        dismissedAt: new Date().toISOString(),
      };
      saveDismissedPairs([...dismissedPairs, newPair]);
    },
    [dismissedPairs, saveDismissedPairs]
  );

  // Handle review button click
  const handleReviewClick = useCallback((pair: DuplicatePair) => {
    setSelectedPair(pair);
    setModalOpen(true);
  }, []);

  if (visiblePairs.length === 0 && duplicatePairs.length > 0) {
    return (
      <div className="text-center py-8 text-muted-foreground" role="status" aria-live="polite">
        <p>All duplicate pairs have been reviewed.</p>
        <p className="text-sm mt-1">
          {dismissedPairs.length > 0 &&
            `${dismissedPairs.length} pair(s) dismissed as not duplicates.`}
        </p>
      </div>
    );
  }

  if (visiblePairs.length === 0) {
    return null;
  }

  return (
    <>
      <div className="space-y-4" role="list" aria-label="Potential duplicate items">
        {visiblePairs.map((pair) => (
          <div
            key={`${pair.item1.id}-${pair.item2.id}`}
            className="border border-orange-200 rounded-lg p-4 bg-orange-50"
            role="listitem"
          >
            <div className="flex items-center justify-between mb-3 flex-wrap gap-2">
              <div className="flex items-center gap-2">
                <Badge
                  variant="outline"
                  className={cn(
                    'text-sm',
                    pair.confidence >= 90
                      ? 'bg-red-50 text-red-700 border-red-200'
                      : pair.confidence >= 80
                        ? 'bg-orange-50 text-orange-700 border-orange-200'
                        : 'bg-yellow-50 text-yellow-700 border-yellow-200'
                  )}
                  aria-label={`${pair.confidence} percent confidence match`}
                >
                  {pair.confidence}% match
                </Badge>
                <span className="text-xs text-orange-600 hidden sm:inline">
                  {pair.reasons[0]?.description || 'Similar items'}
                </span>
              </div>
              <Button
                size="sm"
                variant="outline"
                onClick={() => handleReviewClick(pair)}
                className="min-h-[44px] bg-background hover:bg-orange-100"
                aria-label={`Review and merge ${pair.item1.name} and ${pair.item2.name}`}
              >
                <GitMerge className="h-4 w-4 mr-2" aria-hidden="true" />
                Review & Merge
              </Button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {[pair.item1, pair.item2].map((item) => (
                <div
                  key={item.id}
                  className="flex items-center p-3 bg-background rounded-lg border border-orange-100"
                >
                  <div className="flex-shrink-0 w-12 h-12 bg-muted rounded-lg flex items-center justify-center overflow-hidden">
                    {item.images && item.images.length > 0 ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={item.images[0]}
                        alt={item.name}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <span className="text-2xl" aria-hidden="true">
                        📦
                      </span>
                    )}
                  </div>
                  <div className="ml-3 flex-1 min-w-0">
                    <div className="font-medium text-foreground truncate">{item.name}</div>
                    <div className="text-sm text-muted-foreground">
                      {item.category && <span>{item.category}</span>}
                      {item.value && <span className="ml-2">${item.value}</span>}
                    </div>
                  </div>
                  <Link
                    href={`/items/${item.id}`}
                    className="p-2 text-muted-foreground hover:text-foreground transition-colors min-h-[44px] min-w-[44px] flex items-center justify-center"
                    aria-label={`View ${item.name} details`}
                  >
                    <ExternalLink className="h-4 w-4" aria-hidden="true" />
                  </Link>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>

      {/* Merge Modal */}
      <MergeDuplicatesModal
        pair={selectedPair}
        open={modalOpen}
        onOpenChange={setModalOpen}
        onMerge={handleMerge}
        onDismiss={handleDismiss}
      />
    </>
  );
}
