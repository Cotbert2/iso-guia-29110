import { randomUUID } from 'node:crypto';

export type Role = 'administrator' | 'evaluator' | 'consultant';
export type Actor = { id: string; name: string; email: string; role: Role };
export type Identity = { actor: Actor; sessionId: string };

export interface Accounts {
  credentials(
    email: string,
  ): Promise<{ actor: Actor; passwordHash: string } | undefined>;
  createSession(id: string, userId: string, expiresAt: Date): Promise<void>;
  activeActor(id: string, userId: string): Promise<Actor | undefined>;
  revokeSession(id: string): Promise<void>;
}

interface TokenCodec {
  encode(claims: { sid: string; sub: string; exp: number }): string;
  decode(token: string): { sid: string; sub: string };
}

export class AccessError extends Error {
  constructor(public readonly status: 401 | 403) {
    super(status === 401 ? 'Autenticación requerida' : 'Acceso denegado');
  }
}

export class Sessions {
  constructor(
    private readonly accounts: Accounts,
    private readonly tokens: TokenCodec,
    private readonly comparePassword: (
      password: string,
      hash?: string,
    ) => Promise<boolean>,
  ) {}

  async login(email: string, password: string) {
    const account = await this.accounts.credentials(email.trim().toLowerCase());
    const matches = await this.comparePassword(password, account?.passwordHash);
    if (!account || !matches) throw new AccessError(401);

    const sid = randomUUID();
    const exp = Math.floor(Date.now() / 1000) + 8 * 60 * 60;
    await this.accounts.createSession(
      sid,
      account.actor.id,
      new Date(exp * 1000),
    );
    return {
      token: this.tokens.encode({ sid, sub: account.actor.id, exp }),
      actor: account.actor,
    };
  }

  async authenticate(authorization?: string): Promise<Identity> {
    const token = /^Bearer ([^\s]+)$/i.exec(authorization ?? '')?.[1];
    if (!token) throw new AccessError(401);

    let claims: { sid: string; sub: string };
    try {
      claims = this.tokens.decode(token);
    } catch {
      throw new AccessError(401);
    }
    const actor = await this.accounts.activeActor(claims.sid, claims.sub);
    if (!actor) throw new AccessError(401);
    return { actor, sessionId: claims.sid };
  }

  logout(identity: Identity) {
    return this.accounts.revokeSession(identity.sessionId);
  }
}

export function requireRole(actor: Actor, ...allowed: Role[]) {
  if (!allowed.includes(actor.role)) throw new AccessError(403);
}
