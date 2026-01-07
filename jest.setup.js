// Load environment variables from .env.test
// eslint-disable-next-line @typescript-eslint/no-require-imports
require('dotenv').config({ path: '.env.test' });

// Set test environment variables
process.env.NODE_ENV = 'test';
process.env.DATABASE_URL =
  process.env.DATABASE_URL ||
  'postgresql://possessions:possessions_dev@localhost:5432/possessions_test';
process.env.REDIS_URL = process.env.REDIS_URL || 'redis://localhost:6379/1';

// Mock console methods to reduce noise in test output
global.console = {
  ...console,
  // Keep error and warn for debugging
  error: jest.fn(),
  warn: jest.fn(),
  // Suppress log, info, debug
  log: jest.fn(),
  info: jest.fn(),
  debug: jest.fn(),
};
