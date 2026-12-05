import { readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import postgres from 'postgres';
import { createTestUser } from '../../support/users';
import { buildWorld, d, normalize, PNG } from '../../support/domain';
import { TEST_DATABASE_URL } from '../../support/test-db';

// Plan-w2: every write runs in one transaction and nothing is written when it fails. attachFile writes
// bytes to storage (LOCAL_STORAGE_PATH, set by tests/support/db-env.ts) as well as an item_files row, so a
// failed insert must leave no bytes behind.

const storageRoot = () => {
  const root = process.env.LOCAL_STORAGE_PATH;
  if (!root) throw new Error('LOCAL_STORAGE_PATH unset: run through jest.db.config.mjs');
  return root;
};

function filesUnder(dir: string): string[] {
  return readdirSync(dir, { recursive: true, encoding: 'utf8' })
    .map((rel) => join(dir, rel))
    .filter((p) => statSync(p).isFile())
    .sort();
}

describe('R7 attachFile leaves nothing in storage when the row insert fails', () => {
  test('R7 an item_files insert that fails after the bytes are written: error, no file listed, no bytes stored', async () => {
    const user = await createTestUser();
    const world = await buildWorld(user.agent);
    const { drill, saw } = world.items;

    // Control: a successful attach adds files under the root this test inspects.
    const beforeControl = filesUnder(storageRoot());
    await d.attachFile(user.agent, saw.id, { kind: 'photo', bytes: PNG, mimeType: 'image/png' });
    expect(filesUnder(storageRoot()).length).toBeGreaterThan(beforeControl.length);

    const itemBefore = normalize(await d.getItem(user.userId, drill.id));
    const stored = filesUnder(storageRoot());

    const sql = postgres(TEST_DATABASE_URL, { max: 1, onnotice: () => {} });
    try {
      await sql.unsafe(`
        create or replace function w2_test_fail_item_files() returns trigger language plpgsql as $$
        begin raise exception 'w2 test: item_files insert refused'; end $$;
        create trigger w2_test_fail_item_files before insert on item_files
          for each row execute function w2_test_fail_item_files();
      `);

      const outcome = await d
        .attachFile(user.agent, drill.id, {
          kind: 'photo',
          bytes: PNG,
          mimeType: 'image/png',
          filename: 'drill.png',
        })
        .then(
          () => 'resolved',
          () => 'rejected'
        );
      expect(outcome).toBe('rejected');
    } finally {
      await sql.unsafe(`
        drop trigger if exists w2_test_fail_item_files on item_files;
        drop function if exists w2_test_fail_item_files();
      `);
      await sql.end();
    }

    expect(normalize(await d.getItem(user.userId, drill.id))).toEqual(itemBefore);
    expect(filesUnder(storageRoot())).toEqual(stored);
  });
});
