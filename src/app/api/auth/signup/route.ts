import { NextRequest, NextResponse } from 'next/server';
import { createUser } from '@/lib/auth/utils';
import { logError } from '@/lib/error-logger';
import { validatePassword } from '@/lib/password-validation';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { email, password, name } = body;

    if (!email || !password) {
      return NextResponse.json({ error: 'Email and password are required' }, { status: 400 });
    }

    // Validate email format
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
      return NextResponse.json({ error: 'Invalid email format' }, { status: 400 });
    }

    // Validate password strength using zxcvbn
    const passwordValidation = validatePassword(password);
    if (!passwordValidation.isValid) {
      return NextResponse.json(
        {
          error: passwordValidation.errors[0] || 'Password does not meet requirements',
          errors: passwordValidation.errors,
          suggestions: passwordValidation.suggestions,
        },
        { status: 400 }
      );
    }

    const user = await createUser(email, password, name);

    return NextResponse.json(
      {
        user: {
          id: user.id,
          email: user.email,
          name: user.name,
        },
      },
      { status: 201 }
    );
  } catch (error) {
    if (error instanceof Error && error.message === 'User already exists') {
      return NextResponse.json({ error: 'User already exists' }, { status: 409 });
    }

    logError(error, { route: '/api/auth/signup', userAction: 'signup' });
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
