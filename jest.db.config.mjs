import nextJest from 'next/jest.js';

// Domain, in-process MCP and property tests: against the migrated possessions_test database, no server.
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
    '<rootDir>/tests/property/**/*.test.ts',
  ],
});

// `postgres` ships ESM only; transform it so src/db/client loads inside Jest.
export default async function dbJestConfig() {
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
