import { db } from '@/db/client';
import { users } from '@/db/schema/users';
import { assertTestDatabase } from './test-db';

/** The domain's Actor (intent/mcp-core/plan-w2.md, Interface). */
export type Actor = {
  userId: string;
  actorType: 'user' | 'agent';
  principalId: string;
  clientName: string;
};

export type TestUser = { userId: string; agent: Actor; web: Actor };

/** Inserts a user row directly and returns the two actors the plan defines for it. */
export async function createTestUser(): Promise<TestUser> {
  assertTestDatabase(process.env.DATABASE_URL ?? '');
  const userId = crypto.randomUUID();
  await db.insert(users).values({
    id: userId,
    email: `domain-${userId}@example.test`,
    name: 'Domain test',
  });
  return {
    userId,
    agent: {
      userId,
      actorType: 'agent',
      principalId: `test-key-${userId}`,
      clientName: 'Test agent',
    },
    web: { userId, actorType: 'user', principalId: 'web', clientName: 'Possessions web' },
  };
}
