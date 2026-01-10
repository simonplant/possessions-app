'use client';

/**
 * Offline Banner Provider
 *
 * Client component wrapper for OfflineBanner that can be used in server component layouts.
 * Handles mounting the banner at the top of the viewport.
 */

import React from 'react';
import { OfflineBanner } from './OfflineBanner';

export function OfflineBannerProvider() {
  return <OfflineBanner showRetry />;
}

export default OfflineBannerProvider;
