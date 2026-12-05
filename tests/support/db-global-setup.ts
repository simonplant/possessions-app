import { resetTestDatabase } from './test-db';

/** Wipes possessions_test and applies every migration once per run. No server. */
export default async function dbGlobalSetup() {
  await resetTestDatabase();
}
