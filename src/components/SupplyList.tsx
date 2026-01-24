'use client';

import { useState, useEffect } from 'react';
import { logError } from '@/lib/error-logger';
import { Package, Boxes, Scissors, Wrench, ChevronDown, ChevronUp } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';

type SupplyItem = {
  name: string;
  quantity: number;
  category: 'boxes' | 'packing' | 'tools' | 'miscellaneous';
  notes?: string;
};

type SupplyListData = {
  projectId: string;
  projectName: string;
  totalItems: number;
  supplies: SupplyItem[];
  estimatedBoxes: {
    small: number;
    medium: number;
    large: number;
  };
};

interface SupplyListProps {
  projectId: string;
}

const categoryIcons = {
  boxes: Boxes,
  packing: Package,
  tools: Wrench,
  miscellaneous: Scissors,
};

const categoryLabels = {
  boxes: 'Boxes',
  packing: 'Packing Materials',
  tools: 'Tools',
  miscellaneous: 'Miscellaneous',
};

export function SupplyList({ projectId }: SupplyListProps) {
  const [data, setData] = useState<SupplyListData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [expanded, setExpanded] = useState(true);

  useEffect(() => {
    async function loadSupplyList() {
      try {
        const response = await fetch(`/api/moves/${projectId}/supplies`);
        if (!response.ok) throw new Error('Failed to load supply list');
        const result = await response.json();
        setData(result.data);
      } catch (err) {
        setError('Failed to load supply list');
        logError(err, { componentName: 'SupplyList', userAction: 'loadSupplyList' });
      } finally {
        setLoading(false);
      }
    }

    loadSupplyList();
  }, [projectId]);

  if (loading) {
    return (
      <Card>
        <CardHeader>
          <Skeleton className="h-6 w-48" />
        </CardHeader>
        <CardContent>
          <Skeleton className="h-24 w-full" />
        </CardContent>
      </Card>
    );
  }

  if (error || !data) {
    return null;
  }

  const suppliesByCategory = data.supplies.reduce(
    (acc, supply) => {
      if (!acc[supply.category]) acc[supply.category] = [];
      acc[supply.category].push(supply);
      return acc;
    },
    {} as Record<string, SupplyItem[]>
  );

  const totalBoxes =
    data.estimatedBoxes.small + data.estimatedBoxes.medium + data.estimatedBoxes.large;

  return (
    <Card>
      <CardHeader className="pb-3">
        <button
          onClick={() => setExpanded(!expanded)}
          className="flex items-center justify-between w-full text-left"
        >
          <div className="flex items-center gap-2">
            <Boxes className="h-5 w-5 text-primary" />
            <CardTitle className="text-lg">Moving Supplies</CardTitle>
          </div>
          <div className="flex items-center gap-2">
            <Badge variant="secondary">
              {totalBoxes} boxes for {data.totalItems} items
            </Badge>
            {expanded ? (
              <ChevronUp className="h-4 w-4 text-muted-foreground" />
            ) : (
              <ChevronDown className="h-4 w-4 text-muted-foreground" />
            )}
          </div>
        </button>
      </CardHeader>

      {expanded && (
        <CardContent className="space-y-6">
          {/* Box Summary */}
          <div className="grid grid-cols-3 gap-4">
            <div className="text-center p-3 bg-muted rounded-lg">
              <div className="text-2xl font-bold text-primary">{data.estimatedBoxes.small}</div>
              <div className="text-xs text-muted-foreground">Small</div>
            </div>
            <div className="text-center p-3 bg-muted rounded-lg">
              <div className="text-2xl font-bold text-primary">{data.estimatedBoxes.medium}</div>
              <div className="text-xs text-muted-foreground">Medium</div>
            </div>
            <div className="text-center p-3 bg-muted rounded-lg">
              <div className="text-2xl font-bold text-primary">{data.estimatedBoxes.large}</div>
              <div className="text-xs text-muted-foreground">Large</div>
            </div>
          </div>

          {/* Supply Categories */}
          {Object.entries(suppliesByCategory).map(([category, supplies]) => {
            const Icon = categoryIcons[category as keyof typeof categoryIcons];
            return (
              <div key={category}>
                <div className="flex items-center gap-2 mb-3">
                  <Icon className="h-4 w-4 text-muted-foreground" />
                  <h3 className="text-sm font-semibold text-muted-foreground uppercase">
                    {categoryLabels[category as keyof typeof categoryLabels]}
                  </h3>
                </div>
                <div className="space-y-2">
                  {supplies.map((supply, idx) => (
                    <div
                      key={idx}
                      className="flex items-start justify-between p-2 rounded-lg hover:bg-muted/50"
                    >
                      <div>
                        <div className="font-medium text-sm">{supply.name}</div>
                        {supply.notes && (
                          <div className="text-xs text-muted-foreground">{supply.notes}</div>
                        )}
                      </div>
                      <Badge variant="outline" className="ml-2 shrink-0">
                        {supply.quantity}
                      </Badge>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}

          <div className="text-xs text-muted-foreground pt-2 border-t">
            Estimates based on {data.totalItems} tracked items. Adjust quantities based on item
            sizes and fragility.
          </div>
        </CardContent>
      )}
    </Card>
  );
}
