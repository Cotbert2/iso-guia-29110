import { Sessions, type Accounts } from './sessions';

describe('revocable sessions', () => {
  it('loads the current role and rejects the same token after logout', async () => {
    const actor = {
      id: 'test-user',
      name: 'Demo',
      email: 'demo@example.test',
      role: 'consultant' as const,
    };
    const active = new Set<string>();
    const accounts: Accounts = {
      credentials: async () => ({ actor, passwordHash: 'hash' }),
      createSession: async (id) => {
        active.add(id);
      },
      activeActor: async (id) =>
        active.has(id) ? { ...actor, role: 'evaluator' } : undefined,
      revokeSession: async (id) => {
        active.delete(id);
      },
    };
    const sessions = new Sessions(
      accounts,
      {
        encode: ({ sid, sub }) => `${sid}:${sub}`,
        decode: (token) => {
          const [sid, sub] = token.split(':');
          return { sid, sub };
        },
      },
      async (password) => password === 'valid-password',
    );

    await expect(sessions.login(actor.email, 'wrong')).rejects.toMatchObject({
      status: 401,
    });
    const { token } = await sessions.login(actor.email, 'valid-password');
    const identity = await sessions.authenticate(`Bearer ${token}`);
    expect(identity.actor.role).toBe('evaluator');
    await sessions.logout(identity);
    await expect(
      sessions.authenticate(`Bearer ${token}`),
    ).rejects.toMatchObject({ status: 401 });
  });
});
