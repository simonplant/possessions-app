'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { ConversationalOnboarding } from '@/components/ConversationalOnboarding';

/**
 * AI-ONBOARD-001: Conversational onboarding page
 *
 * This page hosts the conversational onboarding flow for new users.
 * Users are redirected here from the dashboard when they have no locations.
 */
export default function OnboardingPage() {
  const router = useRouter();
  const [isOpen, setIsOpen] = useState(true);

  const handleClose = () => {
    setIsOpen(false);
    router.push('/');
  };

  const handleComplete = () => {
    // Completion is handled by the component
  };

  // If somehow closed without completing, go to dashboard
  useEffect(() => {
    if (!isOpen) {
      router.push('/');
    }
  }, [isOpen, router]);

  return (
    <ConversationalOnboarding
      isOpen={isOpen}
      onClose={handleClose}
      onComplete={handleComplete}
    />
  );
}
