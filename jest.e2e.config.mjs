import nextJest from 'next/jest.js';

// Real path: `next build` first; globalSetup starts `next start` on a migrated _test database.
export default nextJest({ dir: './' })({
  testEnvironment: 'node',
  modulePathIgnorePatterns: ['<rootDir>/.next/'],
  testTimeout: 30000,
  maxWorkers: 1,
  moduleNameMapper: { '^@/(.*)$': '<rootDir>/src/$1' },
  globalSetup: '<rootDir>/tests/support/global-setup.ts',
  globalTeardown: '<rootDir>/tests/support/global-teardown.ts',
  // Domain tests run in process under jest.db.config.mjs.
  testPathIgnorePatterns: ['/node_modules/', '<rootDir>/tests/acceptance/domain/'],
  testMatch: [
    process.env.KNOWN_BUGS === '1'
      ? '<rootDir>/tests/known_bugs/**/*.test.ts'
      : '<rootDir>/tests/{acceptance,golden}/**/*.test.ts',
  ],
});
