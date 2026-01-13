import zxcvbn from 'zxcvbn';

export interface PasswordValidationResult {
  isValid: boolean;
  score: number; // 0-4 from zxcvbn
  errors: string[];
  suggestions: string[];
}

export interface PasswordRequirements {
  minLength: number;
  requireComplexity: boolean;
}

// Default requirements: 12 chars OR 8 chars with complexity
const DEFAULT_REQUIREMENTS: PasswordRequirements = {
  minLength: 12,
  requireComplexity: true,
};

/**
 * Check if password meets complexity requirements:
 * - At least one uppercase letter
 * - At least one lowercase letter
 * - At least one number
 * - At least one special character
 */
function checkComplexity(password: string): {
  hasUppercase: boolean;
  hasLowercase: boolean;
  hasNumber: boolean;
  hasSpecial: boolean;
  meetsComplexity: boolean;
} {
  const hasUppercase = /[A-Z]/.test(password);
  const hasLowercase = /[a-z]/.test(password);
  const hasNumber = /[0-9]/.test(password);
  const hasSpecial = /[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?`~]/.test(password);

  return {
    hasUppercase,
    hasLowercase,
    hasNumber,
    hasSpecial,
    meetsComplexity: hasUppercase && hasLowercase && hasNumber && hasSpecial,
  };
}

/**
 * Validate password strength using zxcvbn and custom rules.
 *
 * Password is valid if:
 * - At least 12 characters long, OR
 * - At least 8 characters with complexity (uppercase, lowercase, number, special char)
 * - zxcvbn score >= 2 (fair or better)
 */
export function validatePassword(
  password: string,
  requirements: PasswordRequirements = DEFAULT_REQUIREMENTS
): PasswordValidationResult {
  const errors: string[] = [];
  const suggestions: string[] = [];

  // Run zxcvbn analysis
  const zxcvbnResult = zxcvbn(password);
  const score = zxcvbnResult.score;

  // Add zxcvbn suggestions
  if (zxcvbnResult.feedback.warning) {
    suggestions.push(zxcvbnResult.feedback.warning);
  }
  suggestions.push(...zxcvbnResult.feedback.suggestions);

  // Check length and complexity requirements
  const complexity = checkComplexity(password);
  const meetsLengthOnly = password.length >= requirements.minLength;
  const meetsComplexityPath = password.length >= 8 && complexity.meetsComplexity;

  // Password must meet either:
  // 1. 12+ characters, OR
  // 2. 8+ characters with full complexity
  if (!meetsLengthOnly && !meetsComplexityPath) {
    if (password.length < 8) {
      errors.push('Password must be at least 8 characters');
    } else if (password.length < requirements.minLength && !complexity.meetsComplexity) {
      errors.push(
        `Password must be at least ${requirements.minLength} characters, or 8+ characters with uppercase, lowercase, number, and special character`
      );

      // Add specific missing complexity requirements
      if (!complexity.hasUppercase) {
        suggestions.push('Add an uppercase letter');
      }
      if (!complexity.hasLowercase) {
        suggestions.push('Add a lowercase letter');
      }
      if (!complexity.hasNumber) {
        suggestions.push('Add a number');
      }
      if (!complexity.hasSpecial) {
        suggestions.push('Add a special character (!@#$%^&*...)');
      }
    }
  }

  // Require minimum zxcvbn score of 2 (fair) regardless of length/complexity
  if (score < 2) {
    errors.push('Password is too weak or easily guessable');
  }

  return {
    isValid: errors.length === 0,
    score,
    errors,
    suggestions: [...new Set(suggestions)], // Remove duplicates
  };
}

/**
 * Get password strength label based on zxcvbn score
 */
export function getStrengthLabel(score: number): string {
  switch (score) {
    case 0:
      return 'Very weak';
    case 1:
      return 'Weak';
    case 2:
      return 'Fair';
    case 3:
      return 'Strong';
    case 4:
      return 'Very strong';
    default:
      return 'Unknown';
  }
}

/**
 * Get color class for password strength indicator
 */
export function getStrengthColor(score: number): string {
  switch (score) {
    case 0:
      return 'bg-red-500';
    case 1:
      return 'bg-orange-500';
    case 2:
      return 'bg-yellow-500';
    case 3:
      return 'bg-lime-500';
    case 4:
      return 'bg-green-500';
    default:
      return 'bg-gray-300';
  }
}

/**
 * Get text color class for password strength label
 */
export function getStrengthTextColor(score: number): string {
  switch (score) {
    case 0:
      return 'text-red-600';
    case 1:
      return 'text-orange-600';
    case 2:
      return 'text-yellow-600';
    case 3:
      return 'text-lime-600';
    case 4:
      return 'text-green-600';
    default:
      return 'text-gray-500';
  }
}
