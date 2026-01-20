/**
 * Email Service
 *
 * Simple email sending abstraction. Uses Resend in production,
 * logs to console in development.
 *
 * Configuration:
 * - RESEND_API_KEY: API key for Resend (required in production)
 * - EMAIL_FROM: Default sender email (default: noreply@possessions.app)
 */

import { logError, logWarning } from '@/lib/error-logger';

export interface EmailOptions {
  to: string;
  subject: string;
  html: string;
  text?: string;
  from?: string;
}

export interface EmailResult {
  success: boolean;
  messageId?: string;
  error?: string;
}

const DEFAULT_FROM = process.env.EMAIL_FROM || 'Possessions <noreply@possessions.app>';

/**
 * Send an email using the configured provider.
 *
 * In development without RESEND_API_KEY, logs the email instead.
 */
export async function sendEmail(options: EmailOptions): Promise<EmailResult> {
  const { to, subject, html, text, from = DEFAULT_FROM } = options;

  // Development mode: log instead of sending
  if (!process.env.RESEND_API_KEY) {
    if (process.env.NODE_ENV === 'development') {
      logWarning('Email not sent (no RESEND_API_KEY)', {
        componentName: 'EmailService',
        metadata: { to, subject, from },
      });
      // In development, return success so flows work
      return { success: true, messageId: 'dev-mode-no-send' };
    }
    // In production without API key, this is an error
    logError(new Error('RESEND_API_KEY not configured'), {
      componentName: 'EmailService',
      userAction: 'sendEmail',
      metadata: { to, subject },
    });
    return { success: false, error: 'Email service not configured' };
  }

  try {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
      },
      body: JSON.stringify({
        from,
        to,
        subject,
        html,
        text: text || stripHtml(html),
      }),
    });

    if (!response.ok) {
      const errorBody = await response.text();
      logError(new Error(`Resend API error: ${response.status}`), {
        componentName: 'EmailService',
        userAction: 'sendEmail',
        metadata: { status: response.status, body: errorBody },
      });
      return { success: false, error: 'Failed to send email' };
    }

    const data = await response.json();
    return { success: true, messageId: data.id };
  } catch (error) {
    logError(error, {
      componentName: 'EmailService',
      userAction: 'sendEmail',
      metadata: { to, subject },
    });
    return { success: false, error: 'Failed to send email' };
  }
}

/**
 * Send a password reset email.
 */
export async function sendPasswordResetEmail(
  email: string,
  resetUrl: string
): Promise<EmailResult> {
  const subject = 'Reset your Possessions password';
  const html = `
    <!DOCTYPE html>
    <html>
      <head>
        <meta charset="utf-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
      </head>
      <body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; line-height: 1.6; color: #333; max-width: 600px; margin: 0 auto; padding: 20px;">
        <h1 style="color: #1a1a1a; font-size: 24px; margin-bottom: 20px;">Reset your password</h1>
        <p>We received a request to reset your password. Click the button below to create a new password:</p>
        <p style="margin: 30px 0;">
          <a href="${resetUrl}" style="display: inline-block; background-color: #0070f3; color: white; padding: 12px 24px; text-decoration: none; border-radius: 6px; font-weight: 500;">Reset Password</a>
        </p>
        <p style="color: #666; font-size: 14px;">This link will expire in 1 hour.</p>
        <p style="color: #666; font-size: 14px;">If you didn't request this, you can safely ignore this email.</p>
        <hr style="border: none; border-top: 1px solid #eee; margin: 30px 0;">
        <p style="color: #999; font-size: 12px;">Possessions - Your personal inventory manager</p>
      </body>
    </html>
  `;

  return sendEmail({ to: email, subject, html });
}

/**
 * Send a welcome email to new users.
 */
export async function sendWelcomeEmail(email: string, name?: string): Promise<EmailResult> {
  const subject = 'Welcome to Possessions!';
  const greeting = name ? `Hi ${name}` : 'Welcome';
  const html = `
    <!DOCTYPE html>
    <html>
      <head>
        <meta charset="utf-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
      </head>
      <body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; line-height: 1.6; color: #333; max-width: 600px; margin: 0 auto; padding: 20px;">
        <h1 style="color: #1a1a1a; font-size: 24px; margin-bottom: 20px;">${greeting}!</h1>
        <p>Thanks for joining Possessions. We're here to help you organize and track everything you own.</p>
        <p>Here are a few things you can do:</p>
        <ul style="padding-left: 20px;">
          <li>Add your first location (home, storage unit, etc.)</li>
          <li>Create areas within your locations (rooms, zones)</li>
          <li>Start cataloging your items with photos</li>
          <li>Use AI to automatically categorize and value items</li>
        </ul>
        <p style="margin: 30px 0;">
          <a href="${process.env.NEXTAUTH_URL || 'http://localhost:3000'}/locations" style="display: inline-block; background-color: #0070f3; color: white; padding: 12px 24px; text-decoration: none; border-radius: 6px; font-weight: 500;">Get Started</a>
        </p>
        <hr style="border: none; border-top: 1px solid #eee; margin: 30px 0;">
        <p style="color: #999; font-size: 12px;">Possessions - Your personal inventory manager</p>
      </body>
    </html>
  `;

  return sendEmail({ to: email, subject, html });
}

/**
 * Strip HTML tags for plain text version.
 */
function stripHtml(html: string): string {
  return html
    .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, '')
    .replace(/<script[^>]*>[\s\S]*?<\/script>/gi, '')
    .replace(/<[^>]+>/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}
