import { auth } from '@/lib/auth/config';
import { notFound } from 'next/navigation';
import Link from 'next/link';
import { getItem } from '@/domain';
import { DomainError } from '@/domain/errors';
import { DeleteItemButton } from './DeleteItemButton';
import { ItemActions } from './ItemActions';
import { DocumentsSection } from './DocumentsSection';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { ArrowLeft, MapPin, Edit, UserCircle } from 'lucide-react';

const STATE_STYLE: Record<string, string> = {
  SOLD: 'bg-green-100 text-green-800',
  DONATED: 'bg-pink-100 text-pink-800',
  DISPOSED: 'bg-muted text-foreground',
  LOANED: 'bg-amber-100 text-amber-800',
};

async function loadItem(userId: string, id: string) {
  try {
    return await getItem(userId, id);
  } catch (error) {
    if (error instanceof DomainError && error.code === 'NOT_FOUND') notFound();
    throw error;
  }
}

export default async function ItemDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const session = await auth();
  if (!session?.user?.id) return null;
  const { id } = await params;
  const item = await loadItem(session.user.id, id);

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <Button variant="ghost" size="sm" asChild>
        <Link href="/items" className="gap-2">
          <ArrowLeft className="h-4 w-4" />
          Back to items
        </Link>
      </Button>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-4">
          <div>
            <div className="flex items-center gap-3 flex-wrap">
              <CardTitle className="text-2xl">{item.name}</CardTitle>
              {item.state === 'LOANED' && item.counterparty && (
                <Badge variant="secondary" className={STATE_STYLE.LOANED}>
                  <UserCircle className="h-3.5 w-3.5 mr-1" aria-hidden="true" />
                  On loan to {item.counterparty}
                </Badge>
              )}
            </div>
            <p className="mt-1 text-sm text-muted-foreground">
              Added {new Date(item.createdAt).toLocaleDateString()}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" asChild>
              <Link href={`/items/${item.id}/edit`}>
                <Edit className="h-4 w-4 mr-2" />
                Edit
              </Link>
            </Button>
            <DeleteItemButton itemId={item.id} itemName={item.name} />
          </div>
        </CardHeader>

        <CardContent>
          <dl className="grid grid-cols-1 gap-x-4 gap-y-6 sm:grid-cols-2">
            {item.description && (
              <div className="sm:col-span-2">
                <dt className="text-sm font-medium text-muted-foreground">Description</dt>
                <dd className="mt-1 text-sm">{item.description}</dd>
              </div>
            )}
            {item.category && (
              <div>
                <dt className="text-sm font-medium text-muted-foreground">Category</dt>
                <dd className="mt-1 text-sm">{item.category}</dd>
              </div>
            )}
            <div>
              <dt className="text-sm font-medium text-muted-foreground">State</dt>
              <dd className="mt-1">
                <Badge variant="secondary" className={STATE_STYLE[item.state] ?? ''}>
                  {item.state}
                </Badge>
              </dd>
            </div>
            {(item.stateNote || (item.counterparty && item.state !== 'LOANED') || item.dueDate) && (
              <div className="sm:col-span-2 bg-muted/50 rounded-lg p-4 text-sm space-y-1">
                {item.counterparty && item.state !== 'LOANED' && (
                  <p>
                    <span className="font-medium">With:</span> {item.counterparty}
                  </p>
                )}
                {item.dueDate && (
                  <p>
                    <span className="font-medium">Due:</span> {item.dueDate}
                  </p>
                )}
                {item.stateNote && (
                  <p>
                    <span className="font-medium">Note:</span> {item.stateNote}
                  </p>
                )}
              </div>
            )}
            <div>
              <dt className="text-sm font-medium text-muted-foreground">Quantity</dt>
              <dd className="mt-1 text-sm">{item.quantity}</dd>
            </div>
            {item.value !== null && (
              <div>
                <dt className="text-sm font-medium text-muted-foreground">Value</dt>
                <dd className="mt-1 text-sm">${item.value.toLocaleString()}</dd>
              </div>
            )}
            {item.purchaseDate && (
              <div>
                <dt className="text-sm font-medium text-muted-foreground">Purchased</dt>
                <dd className="mt-1 text-sm">{item.purchaseDate}</dd>
              </div>
            )}
            {item.path && (
              <div className="sm:col-span-2">
                <dt className="text-sm font-medium text-muted-foreground">Location</dt>
                <dd className="mt-1 text-sm flex items-center gap-2">
                  <MapPin className="h-4 w-4 text-muted-foreground" />
                  {item.path}
                </dd>
              </div>
            )}
            {item.notes && (
              <div className="sm:col-span-2">
                <dt className="text-sm font-medium text-muted-foreground">Notes</dt>
                <dd className="mt-1 text-sm whitespace-pre-wrap">{item.notes}</dd>
              </div>
            )}
          </dl>
        </CardContent>

        <div className="px-6 py-4 bg-muted/50 border-t">
          <dl className="grid grid-cols-1 gap-x-4 gap-y-2 sm:grid-cols-2 text-xs text-muted-foreground">
            <div>
              <dt className="inline">Created: </dt>
              <dd className="inline">{new Date(item.createdAt).toLocaleString()}</dd>
            </div>
            <div>
              <dt className="inline">Updated: </dt>
              <dd className="inline">{new Date(item.updatedAt).toLocaleString()}</dd>
            </div>
          </dl>
        </div>
      </Card>

      <ItemActions
        itemId={item.id}
        itemName={item.name}
        itemState={item.state}
        counterparty={item.counterparty}
        placeId={item.placeId}
      />

      <DocumentsSection itemId={item.id} initialFiles={item.files} />
    </div>
  );
}
