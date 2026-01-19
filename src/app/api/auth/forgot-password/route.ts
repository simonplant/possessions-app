import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/db/client';
import { users } from '@/db/schema';
import { eq } from 'drizzle-orm';
import crypto from 'crypto';
import { logError } from '@/lib/error-logger';
import { sendPasswordResetEmail } from '@/lib/email';

// Password reset token expires in 1 hour
const RESET_TOKEN_EXPIRY = 60 * 60 * 1000;

// Minimum response time to prevent timing attacks (ms)
// Adding jitter (random 0-200ms) makes statistical analysis harder
const MIN_RESPONSE_TIME_MS = 500;
const JITTER_MS = 200;

/**
 * Ensures consistent response timing to prevent email enumeration via timing attacks.
 * Waits until at least MIN_RESPONSE_TIME_MS + random jitter has elapsed since startTime.
 */
async function ensureConstantTime(startTime: number): Promise<void> {
  const elapsed = Date.now() - startTime;
  const jitter = Math.random() * JITTER_MS;
  const targetTime = MIN_RESPONSE_TIME_MS + jitter;
  const remaining = targetTime - elapsed;

  if (remaining > 0) {
    await new Promise((resolve) => setTimeout(resolve, remaining));
  }
}

export async function POST(request: NextRequest) {
  const startTime = Date.now();

  try {
    const body = await request.json();
    const { email } = body;

    if (!email) {
      await ensureConstantTime(startTime);
      return NextResponse.json({ error: 'Email is required' }, { status: 400 });
    }

    // Validate email format
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
      await ensureConstantTime(startTime);
      return NextResponse.json({ error: 'Invalid email format' }, { status: 400 });
    }

    // Find user by email
    const user = await db.query.users.findFirst({
      where: eq(users.email, email.toLowerCase()),
    });

    // Always return success to prevent email enumeration
    // Even if user doesn't exist, we don't want to reveal that
    if (!user) {
      await ensureConstantTime(startTime);
      return NextResponse.json({
        message: 'If an account exists, a reset link has been sent',
      });
    }

    // Generate secure reset token
    const resetToken = crypto.randomBytes(32).toString('hex');
    const resetExpires = new Date(Date.now() + RESET_TOKEN_EXPIRY);

    // Store token hash (not plain token) in database
    const tokenHash = crypto.createHash('sha256').update(resetToken).digest('hex');

    await db
      .update(users)
      .set({
        passwordResetToken: tokenHash,
        passwordResetExpires: resetExpires,
        updatedAt: new Date(),
      })
      .where(eq(users.id, user.id));

    // Send password reset email
    const resetUrl = `${process.env.NEXTAUTH_URL || 'http://localhost:3000'}/auth/reset-password?token=${resetToken}`;
    const emailResult = await sendPasswordResetEmail(user.email, resetUrl);

    await ensureConstantTime(startTime);

    // In development without email configured, return the reset URL directly
    if (process.env.NODE_ENV === 'development' && emailResult.messageId === 'dev-mode-no-send') {
      return NextResponse.json({
        message: 'If an account exists, a reset link has been sent',
        devResetUrl: resetUrl,
      });
    }

    return NextResponse.json({
      message: 'If an account exists, a reset link has been sent',
    });
  } catch (error) {
    logError(error, { route: '/api/auth/forgot-password', userAction: 'requestPasswordReset' });
    await ensureConstantTime(startTime);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
