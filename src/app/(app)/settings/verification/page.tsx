'use client';

import { useState, useEffect } from 'react';
import { ArrowLeft, DollarSign, Bell, Save, Check, AlertCircle } from 'lucide-react';
import Link from 'next/link';
import { toast } from 'sonner';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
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

interface HighValueSettings {
  threshold: number;
  maxPromptsPerWeek: number;
}

export default function VerificationSettingsPage() {
  const [settings, setSettings] = useState<HighValueSettings | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [threshold, setThreshold] = useState('500');
  const [maxPrompts, setMaxPrompts] = useState('3');
  const [hasChanges, setHasChanges] = useState(false);

  useEffect(() => {
    async function fetchSettings() {
      try {
        const response = await fetch('/api/settings/high-value-verification');
        if (response.ok) {
          const data = await response.json();
          setSettings(data.data);
          setThreshold(data.data.threshold.toString());
          setMaxPrompts(data.data.maxPromptsPerWeek.toString());
        }
      } catch (error) {
        logError(error, {
          componentName: 'VerificationSettingsPage',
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
      const thresholdChanged = parseInt(threshold, 10) !== settings.threshold;
      const maxPromptsChanged = parseInt(maxPrompts, 10) !== settings.maxPromptsPerWeek;
      setHasChanges(thresholdChanged || maxPromptsChanged);
    }
  }, [threshold, maxPrompts, settings]);

  const handleSave = async () => {
    setIsSaving(true);
    try {
      const response = await fetch('/api/settings/high-value-verification', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          threshold: parseInt(threshold, 10),
          maxPromptsPerWeek: parseInt(maxPrompts, 10),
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
        componentName: 'VerificationSettingsPage',
        userAction: 'saveSettings',
      });
      toast.error('Failed to save settings');
    } finally {
      setIsSaving(false);
    }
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
          <h1 className="page-title">Verification Settings</h1>
          <p className="text-muted-foreground">Configure high-value item verification prompts</p>
        </div>
      </div>

      {/* High-Value Item Settings */}
      <Card>
        <CardHeader>
          <div className="flex items-center gap-3">
            <DollarSign className="h-5 w-5 text-primary" />
            <div>
              <CardTitle>High-Value Item Threshold</CardTitle>
              <CardDescription>
                Items above this value will receive periodic verification reminders
              </CardDescription>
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
                <Label htmlFor="threshold">Threshold Amount ($)</Label>
                <div className="relative">
                  <DollarSign className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <Input
                    id="threshold"
                    type="number"
                    min="0"
                    step="100"
                    value={threshold}
                    onChange={(e) => setThreshold(e.target.value)}
                    className="pl-9 min-h-[44px]"
                    placeholder="500"
                  />
                </div>
                <p className="text-xs text-muted-foreground">
                  Items worth ${parseInt(threshold, 10).toLocaleString()} or more will be flagged
                  as high-value and require quarterly verification.
                </p>
              </div>

              <div className="p-3 bg-blue-50 dark:bg-blue-950/30 rounded-lg border border-blue-200 dark:border-blue-900">
                <div className="flex items-start gap-2">
                  <AlertCircle className="h-4 w-4 text-blue-500 mt-0.5 flex-shrink-0" />
                  <p className="text-sm text-blue-700 dark:text-blue-300">
                    High-value items will show verification prompts every 90 days to ensure your
                    valuable possessions are where you expect them to be.
                  </p>
                </div>
              </div>
            </>
          )}
        </CardContent>
      </Card>

      {/* Verification Frequency Settings */}
      <Card>
        <CardHeader>
          <div className="flex items-center gap-3">
            <Bell className="h-5 w-5 text-primary" />
            <div>
              <CardTitle>Verification Prompts</CardTitle>
              <CardDescription>Control how often you see verification reminders</CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          {isLoading ? (
            <Skeleton className="h-10 w-full" />
          ) : (
            <>
              <div className="space-y-2">
                <Label htmlFor="maxPrompts">Maximum Prompts Per Week</Label>
                <Select value={maxPrompts} onValueChange={setMaxPrompts}>
                  <SelectTrigger id="maxPrompts" className="min-h-[44px]">
                    <SelectValue placeholder="Select maximum prompts" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="1">1 prompt per week</SelectItem>
                    <SelectItem value="2">2 prompts per week</SelectItem>
                    <SelectItem value="3">3 prompts per week (recommended)</SelectItem>
                    <SelectItem value="5">5 prompts per week</SelectItem>
                    <SelectItem value="7">7 prompts per week</SelectItem>
                    <SelectItem value="10">10 prompts per week</SelectItem>
                  </SelectContent>
                </Select>
                <p className="text-xs text-muted-foreground">
                  Limits how many verification prompts you&apos;ll see each week to prevent fatigue.
                </p>
              </div>
            </>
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
