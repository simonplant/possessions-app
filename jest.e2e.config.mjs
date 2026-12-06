import nextJest from 'next/jest.js';

// Real path: `next build` first; globalSetup starts `next start` on a migrated _test database.
const createConfig = nextJest({ dir: './' })({
  testEnvironment: 'node',
  modulePathIgnorePatterns: ['<rootDir>/.next/'],
  testTimeout: 30000,
  maxWorkers: 1,
  moduleNameMapper: { '^@/(.*)$': '<rootDir>/src/$1' },
  globalSetup: '<rootDir>/tests/support/global-setup.ts',
  globalTeardown: '<rootDir>/tests/support/global-teardown.ts',
  // Domain and in-process MCP, OAuth and web tests run under jest.db.config.mjs.
  testPathIgnorePatterns: [
    '/node_modules/',
    '<rootDir>/tests/acceptance/domain/',
    '<rootDir>/tests/acceptance/mcp-inproc/',
    '<rootDir>/tests/acceptance/oauth-inproc/',
    '<rootDir>/tests/acceptance/web-inproc/',
  ],
  testMatch: [
    process.env.KNOWN_BUGS === '1'
      ? '<rootDir>/tests/known_bugs/**/*.test.ts'
      : '<rootDir>/tests/{acceptance,golden}/**/*.test.ts',
  ],
});

// `postgres` ships ESM only; transform it so tests can edit test-database rows (an expired key).
export default async function e2eJestConfig() {
  const config = await createConfig();
  const [nodeModules, ...rest] = config.transformIgnorePatterns;
  config.transformIgnorePatterns = [
    nodeModules === '/node_modules/'
      ? '/node_modules/(?!postgres/)'
      : nodeModules.replace('(?!(', '(?!(postgres|'),
    ...rest,
  ];
  return config;
}
