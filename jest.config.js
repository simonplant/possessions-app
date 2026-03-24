// eslint-disable-next-line @typescript-eslint/no-require-imports
const nextJest = require('next/jest');

const createJestConfig = nextJest({
  dir: './',
});

// Simple config - unit tests only by default
module.exports = createJestConfig({
  testEnvironment: 'node',
  testTimeout: 10000,
  setupFilesAfterEnv: ['<rootDir>/jest.setup.js'],
  moduleNameMapper: {
    '^@/(.*)$': '<rootDir>/src/$1',
  },
  // Only run component and lib tests by default (no DB needed)
  testMatch: [
    '<rootDir>/src/components/__tests__/**/*.test.[jt]s?(x)',
    '<rootDir>/src/lib/__tests__/**/*.test.[jt]s?(x)',
    '<rootDir>/src/contexts/__tests__/**/*.test.[jt]s?(x)',
    '<rootDir>/src/app/**/__tests__/**/*.test.[jt]s?(x)',
    '<rootDir>/src/hooks/__tests__/**/*.test.[jt]s?(x)',
    '<rootDir>/src/services/__tests__/unit/**/*.test.[jt]s?(x)',
    '<rootDir>/src/mcp/__tests__/**/*.test.[jt]s?(x)',
    '<rootDir>/.aishore/lib/__tests__/**/*.test.[jt]s?(x)',
  ],
  // Skip coverage by default - it's slow
  collectCoverage: false,
});
