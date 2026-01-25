import type { Metadata, Viewport } from 'next';
import { Geist, Geist_Mono, DM_Serif_Display } from 'next/font/google';
import './globals.css';
import { ServiceWorkerRegistration } from '@/components/ServiceWorkerRegistration';
import { LocalModeProvider } from '@/contexts/LocalModeContext';
import { ReducedMotionProvider } from '@/contexts/ReducedMotionContext';
import { UserPreferencesProvider } from '@/contexts/UserPreferencesContext';
import { FontSizeProvider } from '@/contexts/FontSizeContext';

const geistSans = Geist({
  variable: '--font-geist-sans',
  subsets: ['latin'],
});

const geistMono = Geist_Mono({
  variable: '--font-geist-mono',
  subsets: ['latin'],
});

const dmSerifDisplay = DM_Serif_Display({
  variable: '--font-display',
  subsets: ['latin'],
  weight: '400',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'Possessions - Inventory Management',
  description: 'Manage your personal possessions with AI-powered inventory tracking',
  manifest: '/manifest.json',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
    title: 'Possessions',
  },
  formatDetection: {
    telephone: false,
  },
};

export const viewport: Viewport = {
  themeColor: '#b86b3a',  // Warm amber to match brand primary
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <head>
        <link rel="apple-touch-icon" href="/icons/apple-touch-icon.png" />
      </head>
      <body className={`${geistSans.variable} ${geistMono.variable} ${dmSerifDisplay.variable} antialiased`}>
        <ReducedMotionProvider>
          <FontSizeProvider>
            <UserPreferencesProvider>
              <LocalModeProvider>
                {children}
                <ServiceWorkerRegistration />
              </LocalModeProvider>
            </UserPreferencesProvider>
          </FontSizeProvider>
        </ReducedMotionProvider>
      </body>
    </html>
  );
}
