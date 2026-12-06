import nextJest from 'next/jest.js';

// Domain, in-process MCP and OAuth, and property tests: against the migrated possessions_test database, no server.
const createConfig = nextJest({ dir: './' })({
  testEnvironment: 'node',
  modulePathIgnorePatterns: ['<rootDir>/.next/'],
  testTimeout: 30000,
  maxWorkers: 1,
  moduleNameMapper: { '^@/(.*)$': '<rootDir>/src/$1' },
  globalSetup: '<rootDir>/tests/support/db-global-setup.ts',
  setupFiles: ['<rootDir>/tests/support/db-env.ts'],
  testMatch: [
    '<rootDir>/tests/acceptance/domain/**/*.test.ts',
    '<rootDir>/tests/acceptance/mcp-inproc/**/*.test.ts',
    '<rootDir>/tests/acceptance/oauth-inproc/**/*.test.ts',
    '<rootDir>/tests/acceptance/web-inproc/**/*.test.ts',
    '<rootDir>/tests/property/**/*.test.ts',
  ],
});

// `postgres` and Auth.js ship ESM only; transform them so src/db/client and the session-checked routes
// load inside Jest.
const ESM = 'postgres|next-auth|@auth|jose|oauth4webapi|@panva|preact|preact-render-to-string';
export default async function dbJestConfig() {
  const config = await createConfig();
  const [nodeModules, ...rest] = config.transformIgnorePatterns;
  config.transformIgnorePatterns = [
    nodeModules === '/node_modules/'
      ? `/node_modules/(?!(${ESM})/)`
      : nodeModules.replace('(?!(', `(?!(${ESM}|`),
    ...rest,
  ];
  return config;
}
