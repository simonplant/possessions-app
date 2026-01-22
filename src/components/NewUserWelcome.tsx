'use client';

import { useState } from 'react';
import { Sparkles, MessageCircle, ArrowRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { ConversationalOnboarding } from '@/components/ConversationalOnboarding';

/**
 * NewUserWelcome - Welcome card for new users that launches conversational onboarding
 *
 * AI-ONBOARD-001: Conversational setup with smart defaults
 *
 * Shows a friendly welcome message and CTA to start the AI-guided setup.
 * Renders the ConversationalOnboarding modal when clicked.
 */
export function NewUserWelcome() {
  const [showOnboarding, setShowOnboarding] = useState(false);

  return (
    <>
      <Card className="bg-gradient-to-br from-primary/5 via-background to-primary/10 border-primary/20">
        <CardContent className="pt-6 pb-6">
          <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4">
            <div className="h-14 w-14 rounded-2xl bg-primary/10 flex items-center justify-center flex-shrink-0">
              <Sparkles className="h-7 w-7 text-primary" />
            </div>
            <div className="flex-1 min-w-0">
              <h2 className="text-xl font-semibold tracking-tight">Welcome to your inventory!</h2>
              <p className="text-muted-foreground mt-1">
                Let me help you set up your home in under 3 minutes. I&apos;ll guide you through adding
                your address, rooms, and your first item.
              </p>
            </div>
            <Button
              size="lg"
              onClick={() => setShowOnboarding(true)}
              className="w-full sm:w-auto min-h-[44px]"
            >
              <MessageCircle className="h-4 w-4 mr-2" />
              Start Setup
              <ArrowRight className="h-4 w-4 ml-2" />
            </Button>
          </div>
        </CardContent>
      </Card>

      <ConversationalOnboarding
        isOpen={showOnboarding}
        onClose={() => setShowOnboarding(false)}
      />
    </>
  );
}

NewUserWelcome.displayName = 'NewUserWelcome';
