'use client';

import { useState } from 'react';
import { Shield, FileDown, Trash2, ExternalLink, Check } from 'lucide-react';

interface PrivacyScreenProps {
  onAccept: () => void;
  onDecline?: () => void;
}

/**
 * Privacy Screen Component
 *
 * Displays privacy messaging during onboarding to establish trust with users.
 * Shows data ownership statement, export/delete options, and requires acknowledgment.
 */
export function PrivacyScreen({ onAccept, onDecline }: PrivacyScreenProps) {
  const [acknowledged, setAcknowledged] = useState(false);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="text-center space-y-2">
        <div className="mx-auto w-12 h-12 rounded-full bg-primary/10 flex items-center justify-center">
          <Shield className="h-6 w-6 text-primary" />
        </div>
        <h2 className="text-2xl font-bold tracking-tight">Your data belongs to you</h2>
        <p className="text-muted-foreground">
          We believe in transparency and data portability
        </p>
      </div>

      {/* Key Points */}
      <div className="space-y-4">
        <div className="flex items-start gap-4 p-4 bg-muted rounded-lg">
          <div className="shrink-0 w-10 h-10 rounded-full bg-green-100 dark:bg-green-900/30 flex items-center justify-center">
            <FileDown className="h-5 w-5 text-green-600 dark:text-green-400" />
          </div>
          <div>
            <p className="font-medium">Export anytime</p>
            <p className="text-sm text-muted-foreground mt-1">
              Download your complete inventory data in CSV or JSON format whenever you want.
              No restrictions, no waiting periods.
            </p>
          </div>
        </div>

        <div className="flex items-start gap-4 p-4 bg-muted rounded-lg">
          <div className="shrink-0 w-10 h-10 rounded-full bg-red-100 dark:bg-red-900/30 flex items-center justify-center">
            <Trash2 className="h-5 w-5 text-destructive dark:text-red-400" />
          </div>
          <div>
            <p className="font-medium">Delete anytime</p>
            <p className="text-sm text-muted-foreground mt-1">
              You can permanently delete your account and all associated data at any time
              from your account settings.
            </p>
          </div>
        </div>

        <div className="flex items-start gap-4 p-4 bg-muted rounded-lg">
          <div className="shrink-0 w-10 h-10 rounded-full bg-blue-100 dark:bg-blue-900/30 flex items-center justify-center">
            <Shield className="h-5 w-5 text-primary dark:text-blue-400" />
          </div>
          <div>
            <p className="font-medium">No lock-in</p>
            <p className="text-sm text-muted-foreground mt-1">
              You can always leave. We don&apos;t hold your data hostage. Your inventory
              belongs to you, not us.
            </p>
          </div>
        </div>
      </div>

      {/* Privacy Policy Link */}
      <div className="text-center">
        <a
          href="/privacy-policy"
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-2 text-sm text-primary hover:underline focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-2 rounded"
          aria-label="Read our Privacy Policy (opens in new tab)"
        >
          Read our Privacy Policy
          <ExternalLink className="h-3 w-3" aria-hidden="true" />
        </a>
      </div>

      {/* Acknowledgment Checkbox */}
      <div className="flex items-start gap-3 p-4 border rounded-lg">
        <label className="flex items-start gap-3 cursor-pointer">
          <div className="relative shrink-0 mt-0.5">
            <input
              type="checkbox"
              checked={acknowledged}
              onChange={(e) => setAcknowledged(e.target.checked)}
              className="sr-only peer"
              aria-describedby="privacy-acknowledgment-description"
            />
            <div className="w-6 h-6 border-2 rounded flex items-center justify-center peer-checked:bg-primary peer-checked:border-primary peer-focus:ring-2 peer-focus:ring-primary peer-focus:ring-offset-2 min-w-[24px] min-h-[24px]">
              {acknowledged && <Check className="h-4 w-4 text-primary-foreground" />}
            </div>
          </div>
          <span id="privacy-acknowledgment-description" className="text-sm">
            I understand that my data belongs to me and I can export or delete it at any time.
          </span>
        </label>
      </div>

      {/* Actions */}
      <div className="flex flex-col gap-3 sm:flex-row sm:justify-end">
        {onDecline && (
          <button
            type="button"
            onClick={onDecline}
            className="py-3 px-6 border border-border rounded-md shadow-sm text-sm font-medium text-muted-foreground bg-background hover:bg-muted focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-primary min-h-[44px]"
          >
            Back
          </button>
        )}
        <button
          type="button"
          onClick={onAccept}
          disabled={!acknowledged}
          className="py-3 px-6 border border-transparent rounded-md shadow-sm text-sm font-medium text-white bg-primary hover:bg-primary/90 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-primary disabled:opacity-50 disabled:cursor-not-allowed min-h-[44px]"
          aria-label="Continue to create account"
        >
          Continue
        </button>
      </div>
    </div>
  );
}
