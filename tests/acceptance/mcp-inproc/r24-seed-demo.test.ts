import { spawn } from 'node:child_process';
import { compare, hash as bcryptHash } from 'bcryptjs';
import { InprocAgent } from '../../support/inproc-mcp';
import { allHistory, normalize, seed, type ItemDetail, type ItemOut, type PlaceTreeOut } from '../../support/mcp';
import { bootOAuth } from '../../support/oauth-inproc';
import { withTestSql } from '../../support/sql';
import { TEST_DATABASE_URL } from '../../support/test-db';

// R24 R2 (intent/mcp-core/plan-w9.md, Demo account): `scripts/seed-demo.ts` creates or resets DEMO_EMAIL
// with DEMO_PASSWORD, credentials sign-in; ~25 items across locations, areas and containers, photos for
// about half, one loan, one sold item, a short history; idempotent; an ordinary user (R2). Run as a child
// process against possessions_test; its inventory is read back through the MCP tools on a key minted
// for the demo user.

const DEMO_PASSWORD = 'Demo-Passw0rd-r24!';
const TIMEOUT = 180_000;

beforeAll(async () => {
  await bootOAuth();
});

type Run = { code: number | null; output: string };

/** `tsx scripts/seed-demo.ts` with the suite's database and storage; `undefined` removes a variable. */
function seedDemo(env: Record<string, string | undefined>): Promise<Run> {
  const full: Record<string, string | undefined> = {
    ...process.env,
    DATABASE_URL: TEST_DATABASE_URL,
    STORAGE_PROVIDER: 'local',
    LOCAL_STORAGE_PATH: process.env.LOCAL_STORAGE_PATH,
    ...env,
  };
  for (const [k, v] of Object.entries(env)) if (v === undefined) delete full[k];
  return new Promise((resolve, reject) => {
    const child = spawn('node_modules/.bin/tsx', ['scripts/seed-demo.ts'], {
      env: full as NodeJS.ProcessEnv,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let output = '';
    child.stdout.on('data', (c: Buffer) => (output += c.toString()));
    child.stderr.on('data', (c: Buffer) => (output += c.toString()));
    child.on('error', reject);
    child.on('close', (code) => resolve({ code, output }));
  });
}

const freshEmail = (tag: string) => `demo-${tag}-${crypto.randomUUID().slice(0, 8)}@example.test`;

const usersWith = (email: string) =>
  withTestSql(async (sql) => sql<{ id: string; password: string | null }[]>`select id, password from users where email = ${email}`);

/** Row counts of every inventory table and of users. */
const tableCounts = () =>
  withTestSql(async (sql) => {
    const [r] = await sql<Record<string, number>[]>`
      select
        (select count(*)::int from users) as users,
        (select count(*)::int from locations) as locations,
        (select count(*)::int from areas) as areas,
        (select count(*)::int from containers) as containers,
        (select count(*)::int from items) as items,
        (select count(*)::int from item_files) as item_files,
        (select count(*)::int from changes) as changes`;
    return r;
  });

// inferred: a breakdown is a { key: count } map or a list of entries carrying the key and a count (as
// tests/acceptance/mcp/r6-reads.test.ts reads it).
const countIn = (breakdown: unknown, key: string): number => {
  if (Array.isArray(breakdown)) {
    const hit = breakdown.find(
      (e) => typeof e === 'object' && e !== null && Object.values(e as object).includes(key)
    ) as { count?: number } | undefined;
    return hit?.count ?? 0;
  }
  if (breakdown && typeof breakdown === 'object') {
    const v = (breakdown as Record<string, unknown>)[key];
    return typeof v === 'number' ? v : 0;
  }
  return 0;
};
type Summary = { itemCount: number; totalValue: number; byState: unknown };

async function allItems(agent: InprocAgent): Promise<ItemOut[]> {
  const out: ItemOut[] = [];
  let cursor: string | undefined;
  for (let pages = 0; pages < 20; pages++) {
    const res = await agent.ok<{ items: ItemOut[]; nextCursor?: string | null }>('search_items', {
      limit: 100,
      ...(cursor ? { cursor } : {}),
    });
    out.push(...res.items);
    cursor = res.nextCursor ?? undefined;
    if (!cursor) return out;
  }
  throw new Error('search_items paged more than 20 times');
}

const kindsOf = (tree: PlaceTreeOut): Record<string, number> => {
  const counts: Record<string, number> = { location: 0, area: 0, container: 0 };
  const walk = (t: PlaceTreeOut) =>
    t.forEach((n) => {
      counts[n.kind]++;
      walk(n.children);
    });
  walk(tree);
  return counts;
};

/** The demo user's inventory as its own agent sees it. */
async function demoState(email: string) {
  const [user] = await usersWith(email);
  if (!user) throw new Error(`no user ${email}`);
  const agent = await InprocAgent.connect({ userId: user.id });
  const summary = await agent.ok<Summary>('inventory_summary', {});
  const items = await allItems(agent);
  let photos = 0;
  for (const i of items) photos += (await agent.ok<ItemDetail>('get_item', { itemId: i.id })).photos.length;
  const { places } = await agent.ok<{ places: PlaceTreeOut }>('list_places', {});
  const history = (await allHistory(agent)).length;
  await agent.close();
  return {
    itemCount: summary.itemCount,
    totalValue: summary.totalValue,
    loaned: countIn(summary.byState, 'LOANED'),
    sold: countIn(summary.byState, 'SOLD'),
    photos,
    names: items.map((i) => i.name).sort(),
    kinds: kindsOf(places),
    history,
  };
}

/** Everything another user's agent can read. */
async function readable(agent: InprocAgent) {
  const { places } = await agent.ok<{ places: PlaceTreeOut }>('list_places', {});
  const items = await allItems(agent);
  const details = [];
  for (const i of items) details.push(await agent.ok<ItemDetail>('get_item', { itemId: i.id }));
  const summary = await agent.ok('inventory_summary', {});
  const history = (await allHistory(agent)).map((c) => c.changeId);
  return JSON.stringify(normalize({ places, details, summary, history }));
}

/** Every row of the account and inventory tables, serialized in a stable order. */
const snapshot = () =>
  withTestSql(async (sql) => {
    const out: Record<string, string> = {};
    for (const t of ['users', 'accounts', 'locations', 'areas', 'containers', 'items', 'item_files', 'changes']) {
      const [r] = await sql<{ rows: string }[]>`
        select coalesce(jsonb_agg(to_jsonb(x) order by to_jsonb(x)::text), '[]'::jsonb)::text as rows
        from ${sql(t)} x`;
      out[t] = r.rows;
    }
    return out;
  });

/**
 * A user with seeded inventory, then given `email` and `password` (a bcrypt hash of it, or null) and,
 * when `provider` is set, a linked sign-in from that provider.
 */
async function existingUser(email: string, password: string | null, provider?: 'google' | 'apple') {
  const agent = await InprocAgent.connect();
  await seed(agent, ' r24-existing');
  await agent.close();
  const hash = password === null ? null : await bcryptHash(password, 10);
  await withTestSql(async (sql) => {
    await sql`update users set email = ${email}, password = ${hash} where id = ${agent.userId}`;
    if (provider)
      await sql`insert into accounts (user_id, type, provider, provider_account_id)
        values (${agent.userId}, 'oidc', ${provider}, ${crypto.randomUUID()})`;
  });
  return agent.userId;
}

/**
 * Seeds DEMO_EMAIL over a foreign account and expects refusal with every row unchanged. Control: the same
 * invocation after turning that account into the demo account (password DEMO_PASSWORD, no linked
 * sign-in) succeeds, so the refusal is the ownership rule and not a failed run.
 */
async function expectRefused(tag: string, password: string | null, provider?: 'google' | 'apple') {
  const email = freshEmail(tag);
  const userId = await existingUser(email, password, provider);
  const before = await snapshot();
  const refused = await seedDemo({ DEMO_EMAIL: email, DEMO_PASSWORD });
  const after = await snapshot();
  const demoHash = await bcryptHash(DEMO_PASSWORD, 10);
  await withTestSql(async (sql) => {
    await sql`delete from accounts where user_id = ${userId}`;
    await sql`update users set password = ${demoHash} where id = ${userId}`;
  });
  const control = await seedDemo({ DEMO_EMAIL: email, DEMO_PASSWORD });
  expect({ refusedExit: refused.code !== 0, state: after, controlExit: control.code }).toEqual({
    refusedExit: true,
    state: before,
    controlExit: 0,
  });
}

// Owner ruling: an existing DEMO_EMAIL is reset only when it is the demo account — a password account whose
// password is DEMO_PASSWORD with no Google/Apple sign-in. Any other account under DEMO_EMAIL → non-zero exit,
// nothing changed. Resetting the demo account itself is the reseed in the R24 R2 test below.
test(
  'R24 R2 DEMO_EMAIL owned by a password account with a different password → non-zero exit, nothing changed',
  () => expectRefused('taken', 'Someone-Elses-Passw0rd!'),
  TIMEOUT
);

test(
  'R24 R2 DEMO_EMAIL owned by an OAuth-only account (no password, Google sign-in) → non-zero exit, nothing changed',
  () => expectRefused('oauth', null, 'google'),
  TIMEOUT
);

test(
  'R24 R2 DEMO_EMAIL whose password is DEMO_PASSWORD but with an Apple sign-in linked → non-zero exit, nothing changed',
  () => expectRefused('linked', DEMO_PASSWORD, 'apple'),
  TIMEOUT
);

test(
  'R24 missing DEMO_PASSWORD → non-zero exit and nothing written; the same run with it seeds the account',
  async () => {
    const email = freshEmail('nopw');
    const before = await tableCounts();
    const refused = await seedDemo({ DEMO_EMAIL: email, DEMO_PASSWORD: undefined });
    const after = await tableCounts();
    const refusedUsers = (await usersWith(email)).length;
    // Control: the identical invocation with the password seeds, so the refusal is the missing variable.
    const seeded = await seedDemo({ DEMO_EMAIL: email, DEMO_PASSWORD });
    const seededUsers = (await usersWith(email)).length;
    expect({
      refusedExit: refused.code !== 0,
      unchanged: after,
      refusedUsers,
      seededExit: seeded.code,
      seededUsers,
    }).toEqual({ refusedExit: true, unchanged: before, refusedUsers: 0, seededExit: 0, seededUsers: 1 });
  },
  TIMEOUT
);

test(
  'R24 R2 the demo account signs in with DEMO_PASSWORD, holds the sample inventory, reseeds identically, and leaves another user untouched',
  async () => {
    const other = await InprocAgent.connect();
    const w = await seed(other, ' r24');
    await other.ok('set_item_state', { itemId: w.lamp.id, state: 'SOLD' });
    const otherBefore = await readable(other);

    const email = freshEmail('main');
    const first = await seedDemo({ DEMO_EMAIL: email, DEMO_PASSWORD });
    if (first.code !== 0) throw new Error(`seed-demo exited ${first.code}: ${first.output}`);
    const [user] = await usersWith(email);
    // inferred: credentials sign-in checks the password against users.password with bcrypt, as the
    // signup route stores it; the db suite has no Next server to sign in through.
    const signIn = {
      right: await compare(DEMO_PASSWORD, user?.password ?? ''),
      wrong: await compare(`${DEMO_PASSWORD}x`, user?.password ?? ''),
      plaintext: user?.password === DEMO_PASSWORD,
    };
    const once = await demoState(email);

    const second = await seedDemo({ DEMO_EMAIL: email, DEMO_PASSWORD });
    const accounts = (await usersWith(email)).length;
    const twice = await demoState(email);
    const otherAfter = await readable(other);
    await other.close();

    expect(signIn).toEqual({ right: true, wrong: false, plaintext: false });
    expect(once.itemCount).toBeGreaterThanOrEqual(20);
    expect(once.photos).toBeGreaterThanOrEqual(10);
    // inferred: "across locations, areas and containers" means at least one of each; "a short history"
    // means at least one change.
    expect({
      loaned: once.loaned,
      sold: once.sold,
      location: once.kinds.location > 0,
      area: once.kinds.area > 0,
      container: once.kinds.container > 0,
      history: once.history > 0,
    }).toEqual({ loaned: 1, sold: 1, location: true, area: true, container: true, history: true });
    // Idempotent: the rerun resets to the same inventory, one account.
    // inferred: the history may differ between runs; the inventory may not.
    const inventory = (s: typeof once) => ({ ...s, history: undefined });
    expect({ exit: second.code, accounts, inventory: inventory(twice) }).toEqual({
      exit: 0,
      accounts: 1,
      inventory: inventory(once),
    });
    // R2: the seed touches only the demo account.
    expect(otherAfter === otherBefore).toBe(true);
  },
  TIMEOUT
);
