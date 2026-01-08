// eslint-disable-next-line @typescript-eslint/no-require-imports
const nextJest = require('next/jest');

const createJestConfig = nextJest({
  // Provide the path to your Next.js app to load next.config.js and .env files in your test environment
  dir: './',
});

// Add any custom config to be passed to Jest
const customJestConfig = {
  setupFilesAfterEnv: ['<rootDir>/jest.setup.js'],
  testEnvironment: 'node',
  // Increase timeout for integration tests with database operations
  testTimeout: 30000,
  moduleNameMapper: {
    '^@/(.*)$': '<rootDir>/src/$1',
  },
  testMatch: ['**/__tests__/**/*.test.[jt]s?(x)', '**/?(*.)+(spec|test).[jt]s?(x)'],
  collectCoverageFrom: [
    'src/services/**/*.{ts,tsx}',
    'src/db/schema/**/*.{ts,tsx}',
    '!src/**/*.d.ts',
    '!src/**/*.stories.{js,jsx,ts,tsx}',
    '!src/services/**/__tests__/**',
  ],
  coverageThreshold: {
    // Core services coverage thresholds
    // Based on actual coverage as of Jan 2026
    './src/services/inventory/index.ts': {
      branches: 5,
      functions: 70,
      lines: 40,
      statements: 40,
    },
    './src/services/moving/index.ts': {
      branches: 95,
      functions: 95,
      lines: 95,
      statements: 95,
    },
    './src/services/valuation/index.ts': {
      branches: 55,
      functions: 45,
      lines: 75,
      statements: 75,
    },
    './src/services/insurance/index.ts': {
      branches: 70,
      functions: 85,
      lines: 90,
      statements: 90,
    },
  },
};

// createJestConfig is exported this way to ensure that next/jest can load the Next.js config which is async
module.exports = createJestConfig(customJestConfig);
