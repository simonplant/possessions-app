'use client';

import { useState, useEffect } from 'react';
import {
  ArrowLeft,
  Bell,
  BellOff,
  Clock,
  Gauge,
  Save,
  Check,
  AlertCircle,
  Moon,
} from 'lucide-react';
import Link from 'next/link';
import { toast } from 'sonner';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { logError } from '@/lib/error-logger';

type PromptCadence = 'AGGRESSIVE' | 'BALANCED' | 'MINIMAL';
type AlertFrequency = 'REALTIME' | 'DAILY' | 'WEEKLY' | 'NEVER';
type AlertType =
  | 'VERIFICATION'
  | 'INSURANCE_GAP'
  | 'MOVE_PREP'
  | 'VALUE_DEPRECIATION'
  | 'DATA_QUALITY'
  | 'TRACKER_BATTERY';

interface PromptFrequencySettings {
  promptCadence: PromptCadence;
  dailyLimit: number | null;
  quietHoursEnabled: boolean;
  quietHoursStart: number;
  quietHoursEnd: number;
  typeFrequencies: Record<AlertType, AlertFrequency>;
  typePushSettings: Record<AlertType, boolean>;
  dailyPromptCount: number;
  isInQuietHours: boolean;
  canShowPrompt: boolean;
  remainingPrompts: number | null;
}

const ALERT_TYPE_LABELS: Record<AlertType, { label: string; description: string }> = {
  VERIFICATION: {
    label: 'Item Verification',
    description: 'Reminders to verify items are where you expect',
  },
  INSURANCE_GAP: {
    label: 'Insurance Coverage',
    description: 'Alerts about high-value items without documentation',
  },
  MOVE_PREP: {
    label: 'Moving Preparation',
    description: 'Reminders as your move date approaches',
  },
  VALUE_DEPRECIATION: {
    label: 'Value Updates',
    description: 'Suggestions to review item valuations',
  },
  DATA_QUALITY: {
    label: 'Data Quality',
    description: 'Alerts about inventory data that needs attention',
  },
  TRACKER_BATTERY: {
    label: 'Tracker Battery',
    description: 'Low battery warnings for Bluetooth trackers',
  },
};

const CADENCE_OPTIONS: { value: PromptCadence; label: string; description: string }[] = [
  { value: 'AGGRESSIVE', label: 'Aggressive', description: 'Unlimited prompts per day' },
  { value: 'BALANCED', label: 'Balanced', description: '3 prompts per day (recommended)' },
  { value: 'MINIMAL', label: 'Minimal', description: '1 prompt per day' },
];

const FREQUENCY_OPTIONS: { value: AlertFrequency; label: string }[] = [
  { value: 'REALTIME', label: 'Immediately' },
  { value: 'DAILY', label: 'Once per day' },
  { value: 'WEEKLY', label: 'Once per week' },
  { value: 'NEVER', label: 'Disabled' },
];

const HOUR_OPTIONS = Array.from({ length: 24 }, (_, i) => {
  const hour12 = i === 0 ? 12 : i > 12 ? i - 12 : i;
  const period = i < 12 ? 'AM' : 'PM';
  return { value: i.toString(), label: `${hour12}:00 ${period}` };
});

export default function NotificationsSettingsPage() {
  const [settings, setSettings] = useState<PromptFrequencySettings | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [hasChanges, setHasChanges] = useState(false);

  // Form state
  const [promptCadence, setPromptCadence] = useState<PromptCadence>('BALANCED');
  const [quietHoursEnabled, setQuietHoursEnabled] = useState(true);
  const [quietHoursStart, setQuietHoursStart] = useState('22');
  const [quietHoursEnd, setQuietHoursEnd] = useState('8');
  const [typeFrequencies, setTypeFrequencies] = useState<Record<AlertType, AlertFrequency>>({
    VERIFICATION: 'DAILY',
    INSURANCE_GAP: 'WEEKLY',
    MOVE_PREP: 'REALTIME',
    VALUE_DEPRECIATION: 'WEEKLY',
    DATA_QUALITY: 'WEEKLY',
    TRACKER_BATTERY: 'REALTIME',
  });

  useEffect(() => {
    async function fetchSettings() {
      try {
        const response = await fetch('/api/settings/prompt-frequency');
        if (response.ok) {
          const data = await response.json();
          setSettings(data.data);
          setPromptCadence(data.data.promptCadence);
          setQuietHoursEnabled(data.data.quietHoursEnabled);
          setQuietHoursStart(data.data.quietHoursStart.toString());
          setQuietHoursEnd(data.data.quietHoursEnd.toString());
          setTypeFrequencies(data.data.typeFrequencies);
        }
      } catch (error) {
        logError(error, {
          componentName: 'NotificationsSettingsPage',
          userAction: 'fetchSettings',
        });
        toast.error('Failed to load settings');
      } finally {
        setIsLoading(false);
      }
    }
    fetchSettings();
  }, []);

  useEffect(() => {
    if (settings) {
      const cadenceChanged = promptCadence !== settings.promptCadence;
      const quietEnabledChanged = quietHoursEnabled !== settings.quietHoursEnabled;
      const quietStartChanged = parseInt(quietHoursStart, 10) !== settings.quietHoursStart;
      const quietEndChanged = parseInt(quietHoursEnd, 10) !== settings.quietHoursEnd;
      const frequenciesChanged = Object.keys(typeFrequencies).some(
        (key) =>
          typeFrequencies[key as AlertType] !== settings.typeFrequencies[key as AlertType]
      );

      setHasChanges(
        cadenceChanged ||
          quietEnabledChanged ||
          quietStartChanged ||
          quietEndChanged ||
          frequenciesChanged
      );
    }
  }, [
    promptCadence,
    quietHoursEnabled,
    quietHoursStart,
    quietHoursEnd,
    typeFrequencies,
    settings,
  ]);

  const handleSave = async () => {
    setIsSaving(true);
    try {
      const response = await fetch('/api/settings/prompt-frequency', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          promptCadence,
          quietHoursEnabled,
          quietHoursStart: parseInt(quietHoursStart, 10),
          quietHoursEnd: parseInt(quietHoursEnd, 10),
          typeFrequencies,
        }),
      });

      if (!response.ok) {
        throw new Error('Failed to save settings');
      }

      const data = await response.json();
      setSettings(data.data);
      setHasChanges(false);
      toast.success('Settings saved');
    } catch (error) {
      logError(error, {
        componentName: 'NotificationsSettingsPage',
        userAction: 'saveSettings',
      });
      toast.error('Failed to save settings');
    } finally {
      setIsSaving(false);
    }
  };

  const handleTypeFrequencyChange = (type: AlertType, frequency: AlertFrequency) => {
    setTypeFrequencies((prev) => ({
      ...prev,
      [type]: frequency,
    }));
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center gap-4">
        <Button variant="ghost" size="icon" asChild className="min-h-[44px] min-w-[44px]">
          <Link href="/settings" aria-label="Back to settings">
            <ArrowLeft className="h-5 w-5" />
          </Link>
        </Button>
        <div>
          <h1 className="page-title">Notifications & Prompts</h1>
          <p className="text-muted-foreground">Control how and when you receive notifications</p>
        </div>
      </div>

      {/* Current Status Card */}
      {!isLoading && settings && (
        <Card className="border-primary/20 bg-primary/5">
          <CardContent className="py-4">
            <div className="flex items-center gap-3">
              {settings.canShowPrompt ? (
                <>
                  <Bell className="h-5 w-5 text-primary" />
                  <div>
                    <p className="text-sm font-medium">Prompts are active</p>
                    <p className="text-xs text-muted-foreground">
                      {settings.remainingPrompts !== null
                        ? `${settings.remainingPrompts} prompt${settings.remainingPrompts !== 1 ? 's' : ''} remaining today`
                        : 'Unlimited prompts'}
                    </p>
                  </div>
                </>
              ) : settings.isInQuietHours ? (
                <>
                  <Moon className="h-5 w-5 text-muted-foreground" />
                  <div>
                    <p className="text-sm font-medium">Quiet hours active</p>
                    <p className="text-xs text-muted-foreground">
                      Prompts will resume at {HOUR_OPTIONS[settings.quietHoursEnd].label}
                    </p>
                  </div>
                </>
              ) : (
                <>
                  <BellOff className="h-5 w-5 text-muted-foreground" />
                  <div>
                    <p className="text-sm font-medium">Daily limit reached</p>
                    <p className="text-xs text-muted-foreground">
                      Prompts will resume tomorrow
                    </p>
                  </div>
                </>
              )}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Frequency Settings */}
      <Card>
        <CardHeader>
          <div className="flex items-center gap-3">
            <Gauge className="h-5 w-5 text-primary" />
            <div>
              <CardTitle>Prompt Frequency</CardTitle>
              <CardDescription>Choose how often you want to receive prompts</CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          {isLoading ? (
            <Skeleton className="h-10 w-full" />
          ) : (
            <>
              <div className="space-y-2">
                <Label htmlFor="cadence">Daily Cadence</Label>
                <Select value={promptCadence} onValueChange={(v) => setPromptCadence(v as PromptCadence)}>
                  <SelectTrigger id="cadence" className="min-h-[44px]">
                    <SelectValue placeholder="Select frequency" />
                  </SelectTrigger>
                  <SelectContent>
                    {CADENCE_OPTIONS.map((option) => (
                      <SelectItem key={option.value} value={option.value}>
                        <div className="flex flex-col">
                          <span>{option.label}</span>
                          <span className="text-xs text-muted-foreground">
                            {option.description}
                          </span>
                        </div>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <p className="text-xs text-muted-foreground">
                  Controls the maximum number of prompts you&apos;ll see each day.
                </p>
              </div>

              <div className="p-3 bg-blue-50 dark:bg-blue-950/30 rounded-lg border border-blue-200 dark:border-blue-900">
                <div className="flex items-start gap-2">
                  <AlertCircle className="h-4 w-4 text-blue-500 mt-0.5 flex-shrink-0" />
                  <p className="text-sm text-blue-700 dark:text-blue-300">
                    {promptCadence === 'AGGRESSIVE'
                      ? 'You will receive all applicable prompts with no daily limit.'
                      : promptCadence === 'MINIMAL'
                        ? 'You will see at most 1 prompt per day. Additional prompts will be queued for later.'
                        : 'You will see at most 3 prompts per day, prioritizing the most important ones.'}
                  </p>
                </div>
              </div>
            </>
          )}
        </CardContent>
      </Card>

      {/* Quiet Hours Settings */}
      <Card>
        <CardHeader>
          <div className="flex items-center gap-3">
            <Clock className="h-5 w-5 text-primary" />
            <div>
              <CardTitle>Quiet Hours</CardTitle>
              <CardDescription>Suppress prompts during specific hours</CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          {isLoading ? (
            <div className="space-y-4">
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
            </div>
          ) : (
            <>
              <div className="space-y-2">
                <Label htmlFor="quietEnabled">Quiet Hours</Label>
                <Select
                  value={quietHoursEnabled ? 'enabled' : 'disabled'}
                  onValueChange={(v) => setQuietHoursEnabled(v === 'enabled')}
                >
                  <SelectTrigger id="quietEnabled" className="min-h-[44px]">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="enabled">Enabled</SelectItem>
                    <SelectItem value="disabled">Disabled</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              {quietHoursEnabled && (
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="quietStart">Start Time</Label>
                    <Select value={quietHoursStart} onValueChange={setQuietHoursStart}>
                      <SelectTrigger id="quietStart" className="min-h-[44px]">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {HOUR_OPTIONS.map((option) => (
                          <SelectItem key={option.value} value={option.value}>
                            {option.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="quietEnd">End Time</Label>
                    <Select value={quietHoursEnd} onValueChange={setQuietHoursEnd}>
                      <SelectTrigger id="quietEnd" className="min-h-[44px]">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {HOUR_OPTIONS.map((option) => (
                          <SelectItem key={option.value} value={option.value}>
                            {option.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              )}

              <p className="text-xs text-muted-foreground">
                During quiet hours, prompts are suppressed but not lost. They&apos;ll appear when
                quiet hours end.
              </p>
            </>
          )}
        </CardContent>
      </Card>

      {/* Per-Type Settings */}
      <Card>
        <CardHeader>
          <div className="flex items-center gap-3">
            <Bell className="h-5 w-5 text-primary" />
            <div>
              <CardTitle>Prompt Types</CardTitle>
              <CardDescription>Enable or disable specific types of prompts</CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          {isLoading ? (
            <div className="space-y-4">
              {[1, 2, 3, 4, 5, 6].map((i) => (
                <Skeleton key={i} className="h-16 w-full" />
              ))}
            </div>
          ) : (
            <div className="space-y-4">
              {(Object.keys(ALERT_TYPE_LABELS) as AlertType[]).map((type) => (
                <div
                  key={type}
                  className="flex items-center justify-between p-3 rounded-lg border bg-card"
                >
                  <div className="flex-1 min-w-0 mr-4">
                    <p className="font-medium text-sm">{ALERT_TYPE_LABELS[type].label}</p>
                    <p className="text-xs text-muted-foreground">
                      {ALERT_TYPE_LABELS[type].description}
                    </p>
                  </div>
                  <Select
                    value={typeFrequencies[type]}
                    onValueChange={(v) => handleTypeFrequencyChange(type, v as AlertFrequency)}
                  >
                    <SelectTrigger className="w-[140px] min-h-[44px]">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {FREQUENCY_OPTIONS.map((option) => (
                        <SelectItem key={option.value} value={option.value}>
                          {option.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Save Button */}
      <div className="flex justify-end">
        <Button
          onClick={handleSave}
          disabled={!hasChanges || isSaving}
          className="min-h-[44px]"
        >
          {isSaving ? (
            <>Saving...</>
          ) : hasChanges ? (
            <>
              <Save className="h-4 w-4 mr-2" />
              Save Changes
            </>
          ) : (
            <>
              <Check className="h-4 w-4 mr-2" />
              Saved
            </>
          )}
        </Button>
      </div>
    </div>
  );
}
