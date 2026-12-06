/**
 * Next.js Instrumentation
 *
 * This file runs once at server startup before any routes are processed.
 * Used to:
 * 1. Initialize Sentry for error tracking
 * 2. Validate environment configuration early
 *
 * @see https://nextjs.org/docs/app/building-your-application/optimizing/instrumentation
 */

export async function register() {
  // Register Sentry for server-side error tracking
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    // Import server-side Sentry config
    await import('../sentry.server.config');

    // Next prints uncaught route and render errors itself; a failed ORM query would print its SQL params (R23).
    const { normalizeError } = await import('@/lib/error-logger');
    const print = console.error.bind(console);
    console.error = (...args: unknown[]) =>
      print(
        ...args.map((a) =>
          a instanceof Error && 'query' in a && 'params' in a ? normalizeError(a) : a
        )
      );
  }

  // Register Sentry for edge runtime
  if (process.env.NEXT_RUNTIME === 'edge') {
    await import('../sentry.edge.config');
  }

  // Only run environment validation on server (not in edge runtime or client)
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    // Dynamically import to avoid issues with client-side bundling
    const { getEnv, EnvValidationError } = await import('@/lib/env');

    try {
      // Validate environment configuration
      // This will throw EnvValidationError if required vars are missing
      getEnv();
      console.log('[instrumentation] Environment validation passed');
    } catch (error) {
      if (error instanceof EnvValidationError) {
        // Log the detailed error message
        console.error('[instrumentation] Environment validation failed:');
        console.error(error.message);

        // In production, fail fast with a clear error
        // The process will exit and the error will be visible in logs
        if (process.env.NODE_ENV === 'production') {
          process.exit(1);
        }

        // In development, throw to make it obvious
        throw error;
      }
      throw error;
    }
  }
}

/**
 * Called when errors occur in the Node.js instrumentation.
 * This enables Sentry to capture errors that occur during instrumentation.
 */
export const onRequestError = process.env.NEXT_PUBLIC_SENTRY_DSN
  ? async (
      error: Error,
      request: { method: string; url: string; headers: Record<string, string> },
      context: {
        routerKind: string;
        routeType: string;
        routePath: string;
        revalidateReason?: string;
      }
    ) => {
      const Sentry = await import('@sentry/nextjs');
      const { normalizeError } = await import('@/lib/error-logger');
      const { redactTokens } = await import('@/lib/token-headers');

      Sentry.captureException(normalizeError(error), {
        tags: {
          routerKind: context.routerKind,
          routeType: context.routeType,
          routePath: context.routePath,
        },
        extra: {
          method: request.method,
          path: redactTokens(request.url.split('?')[0]),
          revalidateReason: context.revalidateReason,
        },
      });
    }
  : undefined;
