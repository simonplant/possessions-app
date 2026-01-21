import { notFound } from 'next/navigation';
import Image from 'next/image';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { ServiceFactory } from '@/lib/service-factory';
import { Calendar, MapPin, Tag, Shield, Clock } from 'lucide-react';

const factory = ServiceFactory.getInstance();
const itemShareService = factory.getItemShareService();

export default async function SharedItemPage({
  params,
}: {
  params: Promise<{ code: string }>;
}) {
  const { code } = await params;

  const sharedData = await itemShareService.accessShare(code);

  if (!sharedData) {
    notFound();
  }

  const { item, location, share } = sharedData;

  return (
    <div className="min-h-screen bg-muted/30">
      {/* Header Banner */}
      <div className="bg-primary/5 border-b border-primary/10 py-4">
        <div className="max-w-3xl mx-auto px-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <Shield className="h-4 w-4" />
              <span>Verified Item Proof</span>
            </div>
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <Clock className="h-3 w-3" />
              <span>
                Link expires {new Date(share.expiresAt).toLocaleDateString()}
              </span>
            </div>
          </div>
        </div>
      </div>

      <div className="max-w-3xl mx-auto px-4 py-8 space-y-6">
        {/* Main Card */}
        <Card>
          <CardHeader>
            <div className="flex items-start justify-between gap-4">
              <div>
                <CardTitle className="text-2xl">{item.name}</CardTitle>
                {item.category && (
                  <div className="flex items-center gap-2 mt-2">
                    <Tag className="h-4 w-4 text-muted-foreground" />
                    <span className="text-sm text-muted-foreground">
                      {item.category}
                      {item.subCategory && ` / ${item.subCategory}`}
                    </span>
                  </div>
                )}
              </div>
              {share.purpose && (
                <Badge variant="secondary" className="capitalize">
                  {share.purpose}
                </Badge>
              )}
            </div>
          </CardHeader>

          <CardContent className="space-y-6">
            {/* Description */}
            {item.description && (
              <div>
                <h3 className="text-sm font-medium text-muted-foreground mb-2">
                  Description
                </h3>
                <p className="text-sm">{item.description}</p>
              </div>
            )}

            {/* Details Grid */}
            <div className="grid grid-cols-2 gap-4">
              {item.condition && (
                <div>
                  <h3 className="text-sm font-medium text-muted-foreground mb-1">
                    Condition
                  </h3>
                  <p className="text-sm capitalize">{item.condition}</p>
                </div>
              )}

              {item.quantity && item.quantity !== '1' && (
                <div>
                  <h3 className="text-sm font-medium text-muted-foreground mb-1">
                    Quantity
                  </h3>
                  <p className="text-sm">{item.quantity}</p>
                </div>
              )}

              {item.value && (
                <div>
                  <h3 className="text-sm font-medium text-muted-foreground mb-1">
                    Estimated Value
                  </h3>
                  <p className="text-sm font-medium">
                    ${parseFloat(item.value).toLocaleString()}
                  </p>
                </div>
              )}

              {item.currentValue && (
                <div>
                  <h3 className="text-sm font-medium text-muted-foreground mb-1">
                    Current Value
                  </h3>
                  <p className="text-sm font-medium">
                    ${parseFloat(item.currentValue).toLocaleString()}
                  </p>
                </div>
              )}

              {item.purchaseDate && (
                <div>
                  <h3 className="text-sm font-medium text-muted-foreground mb-1">
                    Purchase Date
                  </h3>
                  <p className="text-sm flex items-center gap-1">
                    <Calendar className="h-3 w-3" />
                    {new Date(item.purchaseDate).toLocaleDateString()}
                  </p>
                </div>
              )}

              {item.purchasePrice && (
                <div>
                  <h3 className="text-sm font-medium text-muted-foreground mb-1">
                    Purchase Price
                  </h3>
                  <p className="text-sm">
                    ${parseFloat(item.purchasePrice).toLocaleString()}
                  </p>
                </div>
              )}
            </div>

            {/* Location */}
            {location && (
              <div>
                <h3 className="text-sm font-medium text-muted-foreground mb-2">
                  Location
                </h3>
                <div className="flex items-center gap-2 text-sm">
                  <MapPin className="h-4 w-4 text-muted-foreground" />
                  <span>
                    {location.name}
                    {location.area && ` > ${location.area}`}
                    {location.container && ` > [${location.container}]`}
                  </span>
                </div>
              </div>
            )}

            {/* Photos */}
            {item.images && item.images.length > 0 && (
              <div>
                <h3 className="text-sm font-medium text-muted-foreground mb-3">
                  Photos
                </h3>
                <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
                  {item.images.map((imageUrl, idx) => (
                    <a
                      key={idx}
                      href={imageUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="group relative aspect-square"
                    >
                      <Image
                        src={imageUrl}
                        alt={`${item.name} - Photo ${idx + 1}`}
                        fill
                        sizes="(max-width: 640px) 50vw, 33vw"
                        className="object-cover rounded-lg border group-hover:opacity-90 transition-opacity"
                      />
                    </a>
                  ))}
                </div>
              </div>
            )}

            {/* Verification */}
            {item.lastVerifiedAt && (
              <div className="pt-4 border-t">
                <p className="text-xs text-muted-foreground">
                  Last verified:{' '}
                  {new Date(item.lastVerifiedAt).toLocaleDateString()}
                </p>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Footer */}
        <div className="text-center text-xs text-muted-foreground space-y-1">
          <p>
            This item proof was shared on{' '}
            {new Date(share.createdAt).toLocaleDateString()}
          </p>
          <p>Item added to inventory on {new Date(item.createdAt).toLocaleDateString()}</p>
          <p className="pt-2">
            Powered by{' '}
            <span className="font-medium text-foreground">Possessions App</span>
          </p>
        </div>
      </div>
    </div>
  );
}
