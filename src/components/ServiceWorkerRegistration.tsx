'use client';

import { useEffect } from 'react';
import { logError, logWarning } from '@/lib/error-logger';

/**
 * Component that registers the service worker for PWA functionality.
 * Handles installation prompts and update notifications.
 */
export function ServiceWorkerRegistration() {
  useEffect(() => {
    if (
      typeof window !== 'undefined' &&
      'serviceWorker' in navigator &&
      process.env.NODE_ENV === 'production'
    ) {
      // Register service worker
      navigator.serviceWorker
        .register('/sw.js')
        .then((registration) => {
          // Check for updates periodically
          setInterval(
            () => {
              registration.update();
            },
            60 * 60 * 1000
          ); // Check every hour

          // Handle updates
          registration.addEventListener('updatefound', () => {
            const newWorker = registration.installing;
            if (newWorker) {
              newWorker.addEventListener('statechange', () => {
                if (newWorker.state === 'installed' && navigator.serviceWorker.controller) {
                  // New service worker is ready, notify user
                  logWarning('New content available, refresh to update', {
                    componentName: 'ServiceWorkerRegistration',
                  });
                }
              });
            }
          });
        })
        .catch((error) => {
          logError(error, {
            componentName: 'ServiceWorkerRegistration',
            userAction: 'register',
          });
        });
    }
  }, []);

  return null;
}
