import nextJest from 'next/jest.js';

const createJestConfig = nextJest({
  dir: './',
});

// Simple config - unit tests only by default
export default createJestConfig({
  testEnvironment: 'node',
  modulePathIgnorePatterns: ['<rootDir>/.next/'],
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
    '<rootDir>/tests/{unit,property}/**/*.test.ts',
  ],
  // Skip coverage by default - it's slow
  collectCoverage: false,
});
