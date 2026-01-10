import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/db/client';
import { users } from '@/db/schema';
import { eq } from 'drizzle-orm';
import crypto from 'crypto';
import { logError } from '@/lib/error-logger';

// Password reset token expires in 1 hour
const RESET_TOKEN_EXPIRY = 60 * 60 * 1000;

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { email } = body;

    if (!email) {
      return NextResponse.json({ error: 'Email is required' }, { status: 400 });
    }

    // Validate email format
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
      return NextResponse.json({ error: 'Invalid email format' }, { status: 400 });
    }

    // Find user by email
    const user = await db.query.users.findFirst({
      where: eq(users.email, email.toLowerCase()),
    });

    // Always return success to prevent email enumeration
    // Even if user doesn't exist, we don't want to reveal that
    if (!user) {
      // Simulate processing time to prevent timing attacks
      await new Promise((resolve) => setTimeout(resolve, 100));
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

    // In a real app, send email with reset link
    // For now, log the reset URL (remove in production)
    const resetUrl = `${process.env.NEXTAUTH_URL || 'http://localhost:3000'}/auth/reset-password?token=${resetToken}`;

    // TODO: Send email using email service (e.g., Resend, SendGrid)
    // await sendPasswordResetEmail(user.email, resetUrl);

    // Log for development (remove in production)
    if (process.env.NODE_ENV === 'development') {
      console.log('Password reset URL:', resetUrl);
    }

    return NextResponse.json({
      message: 'If an account exists, a reset link has been sent',
    });
  } catch (error) {
    logError(error, { route: '/api/auth/forgot-password', userAction: 'requestPasswordReset' });
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
