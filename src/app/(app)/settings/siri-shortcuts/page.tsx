'use client';

/**
 * Siri Shortcuts Settings Page
 *
 * Allows users to:
 * - View available Siri Shortcuts
 * - Add shortcuts to Siri
 * - Test shortcuts
 *
 * AGENT-004: Siri Shortcuts - iOS automation integration
 */

import { useState } from 'react';
import Link from 'next/link';
import {
  Settings,
  Mic,
  Plus,
  Check,
  AlertCircle,
  Loader2,
  Search,
  Package,
  Camera,
  Clock,
  MapPin,
  ExternalLink,
} from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { useSiriShortcuts } from '@/hooks/useSiriShortcuts';
import type { ShortcutType } from '@/services/siri-shortcuts';

// Icon mapping for shortcut types
const shortcutIcons: Record<ShortcutType, React.ElementType> = {
  find_item: Search,
  storage_summary: Package,
  location_summary: MapPin,
  quick_capture: Camera,
  recent_items: Clock,
};

// User-friendly descriptions for each shortcut type
const shortcutDescriptions: Record<ShortcutType, string> = {
  find_item: 'Ask Siri "Where is my passport?" to quickly locate any item',
  storage_summary: 'Ask Siri "What\'s in my storage?" for a quick inventory overview',
  location_summary: 'Ask Siri about items in a specific location',
  quick_capture: 'Tell Siri "Add to my inventory" to quickly photograph new items',
  recent_items: 'Ask Siri "Show my recent items" to see recently updated items',
};

export default function SiriShortcutsPage() {
  const {
    isAvailable,
    isReady,
    isLoading,
    error,
    templates,
    donateShortcut,
    getSuggestedShortcuts,
  } = useSiriShortcuts();

  const [donatedShortcuts, setDonatedShortcuts] = useState<Set<ShortcutType>>(new Set());
  const [donatingShortcut, setDonatingShortcut] = useState<ShortcutType | null>(null);
  const [donationError, setDonationError] = useState<string | null>(null);

  const suggestedShortcuts = getSuggestedShortcuts();

  const handleAddToSiri = async (
    type: ShortcutType,
    title: string,
    phrase: string
  ) => {
    setDonatingShortcut(type);
    setDonationError(null);

    const success = await donateShortcut(type, title, phrase);

    if (success) {
      setDonatedShortcuts((prev) => new Set([...prev, type]));
    } else {
      setDonationError(`Failed to add "${title}" to Siri`);
    }

    setDonatingShortcut(null);
  };

  // Loading state
  if (!isReady) {
    return (
      <div className="space-y-6">
        <div className="flex items-center gap-3">
          <Mic className="h-8 w-8 text-muted-foreground" />
          <h1 className="page-title">Siri Shortcuts</h1>
        </div>
        <div className="flex items-center justify-center p-12">
          <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
        </div>
      </div>
    );
  }

  // Not available (non-iOS)
  if (!isAvailable) {
    return (
      <div className="space-y-6">
        <div className="flex items-center gap-3">
          <Mic className="h-8 w-8 text-muted-foreground" />
          <div>
            <h1 className="page-title">Siri Shortcuts</h1>
            <p className="text-muted-foreground">
              Use voice commands to manage your inventory
            </p>
          </div>
        </div>

        <div>
          <Button variant="ghost" asChild className="min-h-[44px]">
            <Link href="/settings">
              <Settings className="h-4 w-4 mr-2" />
              Back to Settings
            </Link>
          </Button>
        </div>

        <Card>
          <CardContent className="py-12 text-center">
            <Mic className="h-12 w-12 mx-auto text-muted-foreground mb-4" />
            <h3 className="text-lg font-medium">iOS Only Feature</h3>
            <p className="text-muted-foreground mt-2 max-w-md mx-auto">
              Siri Shortcuts are only available on iOS devices. Use the Possessions
              app on your iPhone or iPad to set up voice commands.
            </p>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex items-center gap-3">
        <Mic className="h-8 w-8 text-muted-foreground" />
        <div>
          <h1 className="page-title">Siri Shortcuts</h1>
          <p className="text-muted-foreground">
            Use voice commands to manage your inventory
          </p>
        </div>
      </div>

      {/* Back to Settings */}
      <div>
        <Button variant="ghost" asChild className="min-h-[44px]">
          <Link href="/settings">
            <Settings className="h-4 w-4 mr-2" />
            Back to Settings
          </Link>
        </Button>
      </div>

      {/* Error State */}
      {(error || donationError) && (
        <Card className="border-destructive">
          <CardContent className="pt-6">
            <div className="flex items-start gap-3">
              <AlertCircle className="h-5 w-5 text-destructive shrink-0 mt-0.5" />
              <div>
                <p className="font-medium text-destructive">Error</p>
                <p className="text-sm text-muted-foreground mt-1">
                  {error || donationError}
                </p>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Quick Tip */}
      <Card className="bg-primary/5 border-primary/20">
        <CardContent className="py-4">
          <div className="flex items-start gap-3">
            <Mic className="h-5 w-5 text-primary shrink-0 mt-0.5" />
            <div>
              <p className="font-medium text-sm">Quick Tip</p>
              <p className="text-sm text-muted-foreground mt-1">
                After adding a shortcut, say &ldquo;Hey Siri&rdquo; followed by your
                phrase. You can also find your shortcuts in the iOS Shortcuts app.
              </p>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Available Shortcuts */}
      <Card>
        <CardHeader>
          <CardTitle>Available Shortcuts</CardTitle>
          <CardDescription>
            Add these voice commands to Siri for quick access
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {suggestedShortcuts.map((shortcut) => {
            const Icon = shortcutIcons[shortcut.type] || Mic;
            const description = shortcutDescriptions[shortcut.type];
            const isDonated = donatedShortcuts.has(shortcut.type);
            const isDonating = donatingShortcut === shortcut.type;

            return (
              <div
                key={shortcut.type}
                className="flex items-start justify-between p-4 border rounded-lg"
              >
                <div className="flex items-start gap-4">
                  <div className="w-10 h-10 bg-primary/10 rounded-lg flex items-center justify-center shrink-0">
                    <Icon className="h-5 w-5 text-primary" />
                  </div>
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <h4 className="font-medium">{shortcut.title}</h4>
                      {isDonated && (
                        <Badge variant="default" className="text-xs flex items-center gap-1">
                          <Check className="h-3 w-3" />
                          Added
                        </Badge>
                      )}
                    </div>
                    <p className="text-sm text-muted-foreground">{description}</p>
                    <p className="text-xs text-muted-foreground italic">
                      &ldquo;{shortcut.suggestedPhrase}&rdquo;
                    </p>
                  </div>
                </div>

                <Button
                  variant={isDonated ? 'outline' : 'default'}
                  size="sm"
                  className="min-h-[44px] min-w-[44px]"
                  disabled={isDonating || isLoading}
                  onClick={() =>
                    handleAddToSiri(
                      shortcut.type,
                      shortcut.title,
                      shortcut.suggestedPhrase
                    )
                  }
                >
                  {isDonating ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : isDonated ? (
                    <Check className="h-4 w-4" />
                  ) : (
                    <>
                      <Plus className="h-4 w-4 mr-1" />
                      Add
                    </>
                  )}
                </Button>
              </div>
            );
          })}
        </CardContent>
      </Card>

      {/* All Shortcut Templates */}
      {templates.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>All Shortcut Types</CardTitle>
            <CardDescription>
              Complete list of available Siri Shortcuts
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              {templates.map((template) => {
                const Icon = shortcutIcons[template.type] || Mic;
                return (
                  <div
                    key={template.type}
                    className="flex items-center gap-3 p-3 bg-muted/50 rounded-lg"
                  >
                    <Icon className="h-5 w-5 text-muted-foreground" />
                    <div className="flex-1">
                      <p className="font-medium text-sm">{template.title}</p>
                      <p className="text-xs text-muted-foreground">{template.description}</p>
                    </div>
                    <Badge variant="outline" className="text-xs">
                      {template.requiredParameters.length > 0 ? 'Requires input' : 'No input needed'}
                    </Badge>
                  </div>
                );
              })}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Open Shortcuts App */}
      <Card className="border-dashed">
        <CardContent className="py-6">
          <div className="flex items-center justify-between">
            <div className="flex items-start gap-3">
              <ExternalLink className="h-5 w-5 text-muted-foreground shrink-0 mt-0.5" />
              <div>
                <p className="font-medium text-sm">Customize in Shortcuts App</p>
                <p className="text-sm text-muted-foreground mt-1">
                  Create custom automations using Possessions in the iOS Shortcuts app.
                </p>
              </div>
            </div>
            <Button
              variant="outline"
              size="sm"
              className="min-h-[44px]"
              onClick={() => {
                // Open iOS Shortcuts app
                window.location.href = 'shortcuts://';
              }}
            >
              Open Shortcuts
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
