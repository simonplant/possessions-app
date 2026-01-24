'use client';

import Link from 'next/link';
import { Truck, MapPin, Calendar, ArrowRight, Package } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';

type ActiveMove = {
  id: string;
  name: string;
  status: string;
  moveDate?: string;
  fromLocation?: { id: string; name: string };
  toLocation?: { id: string; name: string };
  progress: number;
};

interface ActiveMoveCardProps {
  moves: ActiveMove[];
}

const statusLabels: Record<string, string> = {
  planning: 'Planning',
  packing: 'Packing',
  in_transit: 'In Transit',
  unpacking: 'Unpacking',
};

const statusColors: Record<string, string> = {
  planning: 'bg-blue-100 text-blue-800',
  packing: 'bg-amber-100 text-amber-800',
  in_transit: 'bg-purple-100 text-purple-800',
  unpacking: 'bg-green-100 text-green-800',
};

function daysUntilMove(moveDate: string): number {
  const now = new Date();
  const target = new Date(moveDate);
  const diffTime = target.getTime() - now.getTime();
  return Math.ceil(diffTime / (1000 * 60 * 60 * 24));
}

export function ActiveMoveCard({ moves }: ActiveMoveCardProps) {
  if (moves.length === 0) return null;

  return (
    <Card className="border-primary/20 bg-gradient-to-br from-primary/5 via-background to-primary/10">
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Truck className="h-5 w-5 text-primary" />
            <CardTitle className="text-lg">Active Move{moves.length > 1 ? 's' : ''}</CardTitle>
          </div>
          <Button variant="ghost" size="sm" asChild>
            <Link href="/moves">
              View all
              <ArrowRight className="ml-2 h-4 w-4" />
            </Link>
          </Button>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        {moves.map((move) => {
          const days = move.moveDate ? daysUntilMove(move.moveDate) : null;
          const isUrgent = days !== null && days <= 7 && days >= 0;
          const isPast = days !== null && days < 0;

          return (
            <Link
              key={move.id}
              href={`/moves/${move.id}`}
              className="block p-4 rounded-lg border bg-background hover:border-primary/40 transition-all"
            >
              <div className="flex items-start justify-between gap-4">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-2">
                    <h3 className="font-semibold text-foreground truncate">{move.name}</h3>
                    <Badge
                      variant="secondary"
                      className={statusColors[move.status] || 'bg-muted text-muted-foreground'}
                    >
                      {statusLabels[move.status] || move.status}
                    </Badge>
                  </div>

                  {/* Locations */}
                  {(move.fromLocation || move.toLocation) && (
                    <div className="flex items-center gap-1 text-sm text-muted-foreground mb-2">
                      <MapPin className="h-3 w-3" />
                      {move.fromLocation?.name || 'TBD'}
                      <ArrowRight className="h-3 w-3 mx-1" />
                      {move.toLocation?.name || 'TBD'}
                    </div>
                  )}

                  {/* Move Date */}
                  {move.moveDate && (
                    <div className="flex items-center gap-2 text-sm">
                      <Calendar className="h-3 w-3 text-muted-foreground" />
                      <span className={isUrgent ? 'text-amber-600 font-medium' : ''}>
                        {new Date(move.moveDate).toLocaleDateString()}
                      </span>
                      {days !== null && !isPast && (
                        <Badge
                          variant={isUrgent ? 'destructive' : 'outline'}
                          className="text-xs"
                        >
                          {days === 0 ? 'Today!' : days === 1 ? 'Tomorrow' : `${days} days`}
                        </Badge>
                      )}
                    </div>
                  )}

                  {/* Progress Bar */}
                  <div className="mt-3">
                    <div className="flex items-center justify-between text-xs mb-1">
                      <span className="text-muted-foreground">Progress</span>
                      <span className="font-medium">{move.progress}%</span>
                    </div>
                    <div className="w-full bg-muted rounded-full h-2">
                      <div
                        className="bg-primary h-2 rounded-full transition-all"
                        style={{ width: `${move.progress}%` }}
                      />
                    </div>
                  </div>
                </div>

                <Package className="h-8 w-8 text-muted-foreground/50 shrink-0" />
              </div>
            </Link>
          );
        })}
      </CardContent>
    </Card>
  );
}
