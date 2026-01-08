'use client';

import { Settings as SettingsIcon } from 'lucide-react';

export default function SettingsPage() {
  return (
    <div className="container mx-auto px-4 py-8">
      <div className="flex items-center gap-3 mb-6">
        <SettingsIcon className="h-8 w-8 text-gray-600" />
        <h1 className="text-2xl font-bold text-gray-900">Settings</h1>
      </div>

      <div className="bg-gray-50 rounded-lg p-8 text-center">
        <p className="text-gray-600">
          Settings page coming soon. You will be able to configure your preferences and account settings here.
        </p>
      </div>
    </div>
  );
}
