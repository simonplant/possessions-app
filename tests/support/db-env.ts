import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { assertTestDatabase, TEST_DATABASE_URL } from './test-db';

// Runs before any test module loads src/db/client, so the client binds to the guarded test database.
assertTestDatabase(TEST_DATABASE_URL);
process.env.DATABASE_URL = TEST_DATABASE_URL;
// Idle pool connections close quickly so Jest can exit.
process.env.DB_IDLE_TIMEOUT = '1';
// Files land in a fresh temp dir, never public/uploads.
process.env.STORAGE_PROVIDER = 'local';
process.env.LOCAL_STORAGE_PATH = mkdtempSync(join(tmpdir(), 'possessions-domain-'));
