'use client';

import Link from 'next/link';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { FileEdit, ArrowRight } from 'lucide-react';

interface DraftsAttentionCardProps {
  draftCount: number;
  oldDraftCount: number;
}

export function DraftsAttentionCard({ draftCount, oldDraftCount }: DraftsAttentionCardProps) {
  if (draftCount === 0) {
    return null;
  }

  const hasOldDrafts = oldDraftCount > 0;

  return (
    <Card
      className={hasOldDrafts ? 'border-yellow-500 bg-yellow-50' : 'border-blue-500 bg-blue-50'}
      aria-label={`${draftCount} ${draftCount === 1 ? 'draft needs' : 'drafts need'} attention`}
    >
      <CardContent className="pt-6">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <div
              className={`p-2 rounded-full ${hasOldDrafts ? 'bg-yellow-100' : 'bg-blue-100'}`}
              aria-hidden="true"
            >
              <FileEdit
                className={`h-5 w-5 ${hasOldDrafts ? 'text-yellow-600' : 'text-blue-600'}`}
              />
            </div>
            <div>
              <p className="font-medium text-foreground">
                {draftCount} {draftCount === 1 ? 'draft needs' : 'drafts need'} attention
              </p>
              <p className="text-sm text-muted-foreground mt-0.5">
                {hasOldDrafts
                  ? `${oldDraftCount} ${oldDraftCount === 1 ? 'draft is' : 'drafts are'} over 7 days old`
                  : 'Complete your incomplete items'}
              </p>
            </div>
          </div>
          <Button asChild size="sm" variant={hasOldDrafts ? 'default' : 'outline'}>
            <Link href="/drafts">
              Review
              <ArrowRight className="ml-2 h-4 w-4" aria-hidden="true" />
            </Link>
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
