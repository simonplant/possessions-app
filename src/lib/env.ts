/**
 * Environment variable validation
 *
 * Validates required environment variables on server startup.
 * Fails fast with clear error messages if configuration is missing.
 *
 * Required variables cause startup failure if missing.
 * Optional variables have fallbacks or graceful degradation.
 */

/**
 * Required environment variables - server will not start without these
 */
const REQUIRED_SERVER_VARS = [
  'DATABASE_URL',
  'AUTH_SECRET',
  'REDIS_URL',
  'ANTHROPIC_API_KEY',
] as const;

/**
 * Optional environment variables - app works without these
 */
const OPTIONAL_SERVER_VARS = [
  'NEXT_PUBLIC_APP_URL',
  'GOOGLE_CLIENT_ID',
  'GOOGLE_CLIENT_SECRET',
  'APPLE_CLIENT_ID',
  'APPLE_CLIENT_SECRET',
  'STRIPE_SECRET_KEY',
  'STRIPE_WEBHOOK_SECRET',
  'SENTRY_DSN',
  // Feature flags
  'NEXT_PUBLIC_ENABLE_HISTORY',
  'NEXT_PUBLIC_ENABLE_MOVES',
  'NEXT_PUBLIC_ENABLE_VIDEO',
  'NEXT_PUBLIC_OFFLINE_MODE',
] as const;

type RequiredVar = (typeof REQUIRED_SERVER_VARS)[number];
type OptionalVar = (typeof OPTIONAL_SERVER_VARS)[number];

/**
 * Validated environment configuration
 */
export interface EnvConfig {
  // Required - server will not start without these
  DATABASE_URL: string;
  AUTH_SECRET: string;
  REDIS_URL: string;
  ANTHROPIC_API_KEY: string;

  // Optional - app works without these
  NEXT_PUBLIC_APP_URL: string;
  GOOGLE_CLIENT_ID?: string;
  GOOGLE_CLIENT_SECRET?: string;
  APPLE_CLIENT_ID?: string;
  APPLE_CLIENT_SECRET?: string;
  STRIPE_SECRET_KEY?: string;
  STRIPE_WEBHOOK_SECRET?: string;
  SENTRY_DSN?: string;

  // Feature flags
  NEXT_PUBLIC_ENABLE_HISTORY?: string;
  NEXT_PUBLIC_ENABLE_MOVES?: string;
  NEXT_PUBLIC_ENABLE_VIDEO?: string;
  NEXT_PUBLIC_OFFLINE_MODE?: string;
}

/**
 * Error thrown when required environment variables are missing
 */
export class EnvValidationError extends Error {
  public readonly missingVars: string[];

  constructor(missing: string[]) {
    const message = [
      'Missing required environment variables:',
      ...missing.map((v) => `  - ${v}`),
      '',
      'Please set these in your .env.local file or deployment environment.',
      'See .env.example for reference.',
    ].join('\n');

    super(message);
    this.name = 'EnvValidationError';
    this.missingVars = missing;
  }
}

/**
 * Error thrown when AUTH_SECRET is too weak for secure JWT signing
 */
export class WeakAuthSecretError extends Error {
  public readonly reason: 'default_value' | 'too_short';

  constructor(reason: 'default_value' | 'too_short') {
    const message =
      reason === 'default_value'
        ? [
            'AUTH_SECRET is set to a default placeholder value.',
            '',
            'AUTH_SECRET must be a unique, cryptographically secure string.',
            'Generate a secure value with: openssl rand -base64 32',
          ].join('\n')
        : [
            'AUTH_SECRET is too short for secure JWT signing.',
            '',
            'AUTH_SECRET must be at least 32 characters long.',
            'Generate a secure value with: openssl rand -base64 32',
          ].join('\n');

    super(message);
    this.name = 'WeakAuthSecretError';
    this.reason = reason;
  }
}

/**
 * Check if we should skip validation (during build)
 */
function shouldSkipValidation(): boolean {
  return process.env.SKIP_ENV_VALIDATION === 'true';
}

/**
 * Validate that all required environment variables are present
 * @throws EnvValidationError if required variables are missing
 */
export function validateEnv(): EnvConfig {
  // Skip validation during build if flag is set
  if (shouldSkipValidation()) {
    // Return a mock config during build - it won't actually be used
    return {
      DATABASE_URL: 'postgres://build:build@localhost:5432/build',
      AUTH_SECRET: 'build-secret',
      REDIS_URL: 'redis://localhost:6379',
      ANTHROPIC_API_KEY: 'build-key',
      NEXT_PUBLIC_APP_URL: 'http://localhost:3000',
    };
  }

  // Check for missing required variables
  const missing: string[] = [];

  for (const key of REQUIRED_SERVER_VARS) {
    if (!process.env[key]) {
      missing.push(key);
    }
  }

  if (missing.length > 0) {
    throw new EnvValidationError(missing);
  }

  // Validate AUTH_SECRET is not a weak/default value
  const authSecret = process.env.AUTH_SECRET!;
  const DEFAULT_AUTH_SECRET = 'your_secret_key_here';
  const MIN_AUTH_SECRET_LENGTH = 32;

  if (authSecret === DEFAULT_AUTH_SECRET) {
    throw new WeakAuthSecretError('default_value');
  }

  if (authSecret.length < MIN_AUTH_SECRET_LENGTH) {
    throw new WeakAuthSecretError('too_short');
  }

  // Build validated config object with required variables
  const config: EnvConfig = {
    DATABASE_URL: process.env.DATABASE_URL!,
    AUTH_SECRET: process.env.AUTH_SECRET!,
    REDIS_URL: process.env.REDIS_URL!,
    ANTHROPIC_API_KEY: process.env.ANTHROPIC_API_KEY!,
    NEXT_PUBLIC_APP_URL: process.env.NEXT_PUBLIC_APP_URL ?? 'http://localhost:3000',
  };

  // Add optional variables if present
  for (const key of OPTIONAL_SERVER_VARS) {
    const value = process.env[key];
    if (value) {
      (config as unknown as Record<string, string>)[key] = value;
    }
  }

  return config;
}

// Singleton cache for validated environment
let _validatedEnv: EnvConfig | null = null;
let _hasValidated = false;

/**
 * Get the validated environment configuration
 * Validates once on first call, then returns cached config
 */
export function getEnv(): EnvConfig {
  if (!_validatedEnv) {
    _validatedEnv = validateEnv();
    _hasValidated = true;
  }
  return _validatedEnv;
}

/**
 * Check if environment has been validated
 */
export function hasValidatedEnv(): boolean {
  return _hasValidated;
}

/**
 * Check if environment is valid without throwing
 */
export function isEnvValid(): boolean {
  try {
    validateEnv();
    return true;
  } catch {
    return false;
  }
}

/**
 * Get missing required variables (for diagnostics)
 */
export function getMissingRequiredVars(): string[] {
  const missing: string[] = [];
  for (const key of REQUIRED_SERVER_VARS) {
    if (!process.env[key]) {
      missing.push(key);
    }
  }
  return missing;
}

/**
 * Reset validation state (for testing only)
 * @internal
 */
export function _resetEnvValidation(): void {
  _validatedEnv = null;
  _hasValidated = false;
}

/**
 * Convenience accessors for commonly used environment variables
 * Each access triggers validation if not already done
 */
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
    return getEnv().NEXT_PUBLIC_APP_URL;
  },
};

// Export lists for documentation and testing
export { REQUIRED_SERVER_VARS, OPTIONAL_SERVER_VARS };
export type { RequiredVar, OptionalVar };
