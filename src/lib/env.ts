/**
 * Environment variable validation
 *
 * Validates required environment variables on server startup.
 * Fails fast with clear error messages if configuration is missing.
 */

interface EnvConfig {
  // Required - server will not start without these
  DATABASE_URL: string;
  AUTH_SECRET: string;
  REDIS_URL: string;

  // Required for AI features
  ANTHROPIC_API_KEY: string;

  // Optional - app works without these
  NEXT_PUBLIC_APP_URL?: string;
  GOOGLE_CLIENT_ID?: string;
  GOOGLE_CLIENT_SECRET?: string;
  APPLE_CLIENT_ID?: string;
  APPLE_CLIENT_SECRET?: string;
  STRIPE_SECRET_KEY?: string;
  STRIPE_WEBHOOK_SECRET?: string;

  // Feature flags
  NEXT_PUBLIC_ENABLE_HISTORY?: string;
  NEXT_PUBLIC_ENABLE_MOVES?: string;
  NEXT_PUBLIC_ENABLE_VIDEO?: string;
  NEXT_PUBLIC_OFFLINE_MODE?: string;
}

const requiredVars = [
  'DATABASE_URL',
  'AUTH_SECRET',
  'REDIS_URL',
  'ANTHROPIC_API_KEY',
] as const;

const optionalVars = [
  'NEXT_PUBLIC_APP_URL',
  'GOOGLE_CLIENT_ID',
  'GOOGLE_CLIENT_SECRET',
  'APPLE_CLIENT_ID',
  'APPLE_CLIENT_SECRET',
  'STRIPE_SECRET_KEY',
  'STRIPE_WEBHOOK_SECRET',
  'NEXT_PUBLIC_ENABLE_HISTORY',
  'NEXT_PUBLIC_ENABLE_MOVES',
  'NEXT_PUBLIC_ENABLE_VIDEO',
  'NEXT_PUBLIC_OFFLINE_MODE',
] as const;

class EnvValidationError extends Error {
  constructor(missing: string[]) {
    super(
      `Missing required environment variables:\n${missing.map((v) => `  - ${v}`).join('\n')}\n\nPlease set these in your .env.local file or deployment environment.`
    );
    this.name = 'EnvValidationError';
  }
}

function validateEnv(): EnvConfig {
  // Skip validation during build if flag is set
  if (process.env.SKIP_ENV_VALIDATION === 'true') {
    return {} as EnvConfig;
  }

  const missing: string[] = [];

  for (const key of requiredVars) {
    if (!process.env[key]) {
      missing.push(key);
    }
  }

  if (missing.length > 0) {
    throw new EnvValidationError(missing);
  }

  // Build validated config object
  const config: EnvConfig = {
    DATABASE_URL: process.env.DATABASE_URL!,
    AUTH_SECRET: process.env.AUTH_SECRET!,
    REDIS_URL: process.env.REDIS_URL!,
    ANTHROPIC_API_KEY: process.env.ANTHROPIC_API_KEY!,
  };

  // Add optional vars if present
  for (const key of optionalVars) {
    if (process.env[key]) {
      (config as unknown as Record<string, string>)[key] = process.env[key]!;
    }
  }

  return config;
}

// Validate on module load (server startup)
// This runs once when the module is first imported
let _env: EnvConfig | null = null;

export function getEnv(): EnvConfig {
  if (!_env) {
    _env = validateEnv();
  }
  return _env;
}

// For cases where you want to check without throwing
export function isEnvValid(): boolean {
  try {
    validateEnv();
    return true;
  } catch {
    return false;
  }
}

// Export individual getters for convenience
export const env = {
  get DATABASE_URL() {
    return getEnv().DATABASE_URL;
  },
  get AUTH_SECRET() {
    return getEnv().AUTH_SECRET;
  },
  get REDIS_URL() {
    return getEnv().REDIS_URL;
  },
  get ANTHROPIC_API_KEY() {
    return getEnv().ANTHROPIC_API_KEY;
  },
  get NEXT_PUBLIC_APP_URL() {
    return getEnv().NEXT_PUBLIC_APP_URL ?? 'http://localhost:3000';
  },
};
