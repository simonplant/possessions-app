'use client';

import { useState, useCallback, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Camera, Sparkles, ArrowDown, Zap } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { QuickCaptureFlow } from '@/components/QuickCaptureFlow';
import { markStepStart, markOnboardingCompleted } from '@/lib/onboarding-performance';

interface FirstItemCaptureCardProps {
  /** Called when first item is successfully captured */
  onFirstItemCaptured?: (itemId: string) => void;
}

/**
 * FirstItemCaptureCard - Prominent Quick Capture CTA for empty dashboard
 *
 * UX-024: Homepage Quick Capture prominence - Guide new users to AI capture
 *
 * Features:
 * - Prominent, engaging CTA with "Snap Your First Item" copy
 * - Visual guide animation pointing to Quick Capture
 * - Tracks first capture completion for onboarding progress
 * - Integrated success celebration
 *
 * Acceptance Criteria:
 * - Empty dashboard prominently features Quick Capture CTA
 * - CTA uses engaging copy ('Snap Your First Item')
 * - Visual guidance draws attention to capture button
 * - First capture triggers celebration feedback
 * - New users guided to AI flow, not manual form
 */
export function FirstItemCaptureCard({ onFirstItemCaptured }: FirstItemCaptureCardProps) {
  const router = useRouter();
  const [isFlowOpen, setIsFlowOpen] = useState(false);
  const [showPulse, setShowPulse] = useState(true);

  // Track that the user has started the item flow
  useEffect(() => {
    markStepStart('item_started');
  }, []);

  const handleOpenCapture = useCallback(() => {
    setIsFlowOpen(true);
    setShowPulse(false); // Stop pulsing once they've clicked
  }, []);

  const handleCloseCapture = useCallback(() => {
    setIsFlowOpen(false);
  }, []);

  const handleCaptureSuccess = useCallback(
    (itemId: string) => {
      // Mark onboarding as completed - this is their first item!
      markOnboardingCompleted();

      // Notify parent
      onFirstItemCaptured?.(itemId);

      // Refresh to show the new item
      router.refresh();
    },
    [onFirstItemCaptured, router]
  );

  return (
    <>
      <Card className="relative overflow-hidden bg-gradient-to-br from-primary/10 via-background to-primary/5 border-primary/30 shadow-lg animate-fade-slide-up">
        {/* Animated background sparkles */}
        <div className="absolute inset-0 overflow-hidden pointer-events-none" aria-hidden="true">
          <Sparkles className="absolute top-4 right-8 h-5 w-5 text-primary/30 animate-pulse" />
          <Sparkles
            className="absolute top-12 right-20 h-3 w-3 text-primary/20 animate-pulse"
            style={{ animationDelay: '500ms' }}
          />
          <Sparkles
            className="absolute bottom-8 left-12 h-4 w-4 text-primary/25 animate-pulse"
            style={{ animationDelay: '1000ms' }}
          />
        </div>

        <CardContent className="relative pt-8 pb-8">
          <div className="flex flex-col items-center text-center space-y-6 max-w-md mx-auto">
            {/* Icon with animated ring */}
            <div className="relative">
              <div
                className={`h-20 w-20 rounded-full bg-primary/10 flex items-center justify-center ${showPulse ? 'animate-pulse' : ''}`}
              >
                <Camera className="h-10 w-10 text-primary" />
              </div>
              {/* Decorative rings */}
              {showPulse && (
                <>
                  <div
                    className="absolute inset-0 h-20 w-20 rounded-full border-2 border-primary/30 animate-ping opacity-60"
                    style={{ animationDuration: '2s' }}
                    aria-hidden="true"
                  />
                  <div
                    className="absolute -inset-2 h-24 w-24 rounded-full border border-primary/20 animate-ping opacity-40"
                    style={{ animationDuration: '2.5s', animationDelay: '500ms' }}
                    aria-hidden="true"
                  />
                </>
              )}
            </div>

            {/* Heading and description */}
            <div className="space-y-2">
              <h2 className="text-2xl font-bold tracking-tight">
                Ready to track your first item?
              </h2>
              <p className="text-muted-foreground">
                Just snap a photo and our AI will do the rest. It takes less than 10 seconds!
              </p>
            </div>

            {/* Primary CTA - Big, bold button */}
            <Button
              size="lg"
              onClick={handleOpenCapture}
              className="relative min-h-[52px] px-8 text-lg font-semibold shadow-md hover:shadow-lg transition-all"
            >
              <Camera className="h-5 w-5 mr-2" />
              Snap Your First Item
              <Zap className="h-4 w-4 ml-2 text-primary-foreground/80" />
            </Button>

            {/* Secondary option - manual entry escape hatch */}
            <button
              type="button"
              onClick={() => router.push('/items/new?mode=manual')}
              className="text-sm text-muted-foreground hover:text-foreground underline-offset-4 hover:underline transition-colors"
            >
              or add manually without photo
            </button>
          </div>
        </CardContent>
      </Card>

      {/* Visual guide pointing to FAB - shows on mobile */}
      <QuickCaptureGuide />

      <QuickCaptureFlow
        isOpen={isFlowOpen}
        onClose={handleCloseCapture}
        onSuccess={handleCaptureSuccess}
        isFirstItem
      />
    </>
  );
}

/**
 * QuickCaptureGuide - Visual animation pointing to the Quick Capture FAB
 *
 * Shows a subtle bouncing arrow pointing to the bottom-right corner
 * where the Quick Capture FAB lives.
 */
function QuickCaptureGuide() {
  const [isVisible, setIsVisible] = useState(true);

  // Hide guide after 10 seconds
  useEffect(() => {
    const timer = setTimeout(() => {
      setIsVisible(false);
    }, 10000);
    return () => clearTimeout(timer);
  }, []);

  if (!isVisible) return null;

  return (
    <div
      className="fixed bottom-36 right-6 z-40 md:bottom-20 pointer-events-none animate-in fade-in duration-500"
      aria-hidden="true"
    >
      <div className="flex flex-col items-center">
        <div className="bg-background/95 backdrop-blur-sm rounded-lg px-3 py-2 shadow-lg border text-sm font-medium mb-2">
          Quick capture here!
        </div>
        <ArrowDown className="h-6 w-6 text-primary animate-bounce" />
      </div>
    </div>
  );
}

FirstItemCaptureCard.displayName = 'FirstItemCaptureCard';
