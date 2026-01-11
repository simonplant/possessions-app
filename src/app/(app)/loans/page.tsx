'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { ArrowUpDown, Calendar, User, Package, Undo2 } from 'lucide-react';

interface LoanedItem {
  id: string;
  name: string;
  category: string | null;
  images: string[] | null;
  loanedTo: string | null;
  loanedDate: string | null;
  expectedReturnDate: string | null;
  currentBuilding: { id: string; name: string } | null;
  currentLocation: { id: string; name: string } | null;
}

type SortField = 'loanedDate' | 'expectedReturnDate' | 'name' | 'loanedTo';
type SortDirection = 'asc' | 'desc';

export default function LoansPage() {
  const [loanedItems, setLoanedItems] = useState<LoanedItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [returning, setReturning] = useState<string | null>(null);
  const [sortField, setSortField] = useState<SortField>('loanedDate');
  const [sortDirection, setSortDirection] = useState<SortDirection>('desc');

  // Fetch loaned items
  useEffect(() => {
    const fetchLoans = async () => {
      try {
        const response = await fetch('/api/items?state=LOANED');
        if (response.ok) {
          const data = await response.json();
          setLoanedItems(data.data || []);
        }
      } catch {
        // Error handled silently, empty list shown
      } finally {
        setLoading(false);
      }
    };
    fetchLoans();
  }, []);

  // Sort items
  const sortedItems = [...loanedItems].sort((a, b) => {
    let aValue: string | null = null;
    let bValue: string | null = null;

    switch (sortField) {
      case 'loanedDate':
        aValue = a.loanedDate;
        bValue = b.loanedDate;
        break;
      case 'expectedReturnDate':
        aValue = a.expectedReturnDate;
        bValue = b.expectedReturnDate;
        break;
      case 'name':
        aValue = a.name;
        bValue = b.name;
        break;
      case 'loanedTo':
        aValue = a.loanedTo;
        bValue = b.loanedTo;
        break;
    }

    // Null values go to the end
    if (aValue === null && bValue === null) return 0;
    if (aValue === null) return 1;
    if (bValue === null) return -1;

    const comparison = aValue.localeCompare(bValue);
    return sortDirection === 'asc' ? comparison : -comparison;
  });

  // Check for overdue items
  const today = new Date().toISOString().split('T')[0];

  const handleReturn = async (itemId: string) => {
    setReturning(itemId);
    try {
      const response = await fetch(`/api/items/${itemId}/return`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      });

      if (response.ok) {
        // Remove item from list
        setLoanedItems((prev) => prev.filter((item) => item.id !== itemId));
      } else {
        const error = await response.json();
        alert(error.error || 'Failed to return item');
      }
    } catch {
      alert('Failed to return item');
    } finally {
      setReturning(null);
    }
  };

  const toggleSortDirection = () => {
    setSortDirection((prev) => (prev === 'asc' ? 'desc' : 'asc'));
  };

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <Skeleton className="h-9 w-48" />
            <Skeleton className="h-5 w-32 mt-2" />
          </div>
          <Skeleton className="h-10 w-32" />
        </div>
        <div className="space-y-4">
          {[1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-24 w-full" />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Loaned Items</h1>
          <p className="mt-2 text-muted-foreground">
            {loanedItems.length} item{loanedItems.length !== 1 ? 's' : ''} currently on loan
          </p>
        </div>
        <Button variant="outline" asChild>
          <Link href="/items">View All Items</Link>
        </Button>
      </div>

      {loanedItems.length > 0 && (
        <div className="flex flex-wrap items-center gap-4">
          <div className="flex items-center gap-2">
            <span className="text-sm text-muted-foreground">Sort by:</span>
            <Select
              value={sortField}
              onValueChange={(value) => setSortField(value as SortField)}
            >
              <SelectTrigger
                className="w-[180px] min-h-[44px]"
                aria-label="Sort field"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="loanedDate">Loan Date</SelectItem>
                <SelectItem value="expectedReturnDate">Expected Return</SelectItem>
                <SelectItem value="name">Item Name</SelectItem>
                <SelectItem value="loanedTo">Borrower</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <Button
            variant="ghost"
            size="sm"
            onClick={toggleSortDirection}
            className="min-h-[44px] min-w-[44px]"
            aria-label={`Sort ${sortDirection === 'asc' ? 'descending' : 'ascending'}`}
          >
            <ArrowUpDown className="h-4 w-4 mr-2" />
            {sortDirection === 'asc' ? 'Ascending' : 'Descending'}
          </Button>
        </div>
      )}

      {sortedItems.length > 0 ? (
        <div className="grid gap-4" role="list" aria-label="Loaned items list">
          {sortedItems.map((item) => {
            const isOverdue = item.expectedReturnDate && item.expectedReturnDate < today;
            const isReturning = returning === item.id;

            return (
              <Card
                key={item.id}
                className={isOverdue ? 'border-destructive bg-destructive/5' : ''}
                role="listitem"
              >
                <CardContent className="p-4">
                  <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex items-start gap-4">
                      {/* Thumbnail */}
                      <div
                        className="h-16 w-16 flex-shrink-0 rounded-lg overflow-hidden bg-muted"
                        aria-hidden="true"
                      >
                        {item.images && item.images.length > 0 ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={item.images[0]}
                            alt=""
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <div className="h-full w-full flex items-center justify-center">
                            <Package className="h-6 w-6 text-muted-foreground" />
                          </div>
                        )}
                      </div>

                      {/* Item details */}
                      <div className="min-w-0 flex-1">
                        <Link
                          href={`/items/${item.id}`}
                          className="text-lg font-medium hover:text-primary transition-colors focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-2 rounded"
                        >
                          {item.name}
                        </Link>
                        {item.category && (
                          <p className="text-sm text-muted-foreground">{item.category}</p>
                        )}
                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 mt-2 text-sm text-muted-foreground">
                          <span className="flex items-center gap-1">
                            <User className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>
                              <span className="sr-only">Loaned to: </span>
                              {item.loanedTo}
                            </span>
                          </span>
                          {item.loanedDate && (
                            <span className="flex items-center gap-1">
                              <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>
                                <span className="sr-only">Loaned on: </span>
                                {item.loanedDate}
                              </span>
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-col items-start gap-2 sm:items-end sm:flex-shrink-0">
                      {/* Status and return date */}
                      <div className="flex items-center gap-2">
                        {isOverdue ? (
                          <Badge variant="destructive">Overdue</Badge>
                        ) : (
                          <Badge variant="secondary">On Loan</Badge>
                        )}
                        {item.expectedReturnDate && (
                          <span className="text-sm text-muted-foreground">
                            Due: {item.expectedReturnDate}
                          </span>
                        )}
                      </div>

                      {/* Actions */}
                      <div className="flex gap-2">
                        <Button
                          variant="outline"
                          size="sm"
                          asChild
                          className="min-h-[44px] min-w-[44px]"
                        >
                          <Link href={`/items/${item.id}`}>View</Link>
                        </Button>
                        <Button
                          variant="default"
                          size="sm"
                          onClick={() => handleReturn(item.id)}
                          disabled={isReturning}
                          className="min-h-[44px] min-w-[44px]"
                          aria-label={`Mark ${item.name} as returned`}
                        >
                          <Undo2 className="h-4 w-4 mr-2" aria-hidden="true" />
                          {isReturning ? 'Returning...' : 'Return'}
                        </Button>
                      </div>
                    </div>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      ) : (
        <Card>
          <CardContent className="p-12 text-center">
            <span className="text-6xl mb-4 block" aria-hidden="true">
              🤝
            </span>
            <h3 className="text-lg font-medium mb-2">No items on loan</h3>
            <p className="text-muted-foreground mb-6">
              When you loan items to friends or family, they&apos;ll appear here for easy tracking.
            </p>
            <Button asChild>
              <Link href="/items">Browse Items</Link>
            </Button>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
