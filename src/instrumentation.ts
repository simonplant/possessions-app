/**
 * Next.js Instrumentation
 *
 * This file runs once at server startup before any routes are processed.
 * Used to validate environment configuration early, preventing cryptic
 * runtime errors from missing configuration.
 *
 * @see https://nextjs.org/docs/app/building-your-application/optimizing/instrumentation
 */

export async function register() {
  // Only run on server (not in edge runtime or client)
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
