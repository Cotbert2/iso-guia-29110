import { Injectable } from '@nestjs/common';
import { Database } from '../../infrastructure/database/database.module';
import type { Accounts, Actor, Role } from '../application/sessions';

@Injectable()
export class PostgresAccounts implements Accounts {
  constructor(private readonly database: Database) {}

  async credentials(email: string) {
    const [user] = await this.database.query<Actor & { password_hash: string }>(
      'SELECT id, name, email, role, password_hash FROM users WHERE email = $1 AND deleted_at IS NULL',
      [email],
    );
    if (!user) return undefined;
    const { password_hash: passwordHash, ...actor } = user;
    return { actor, passwordHash };
  }

  async createSession(id: string, userId: string, expiresAt: Date) {
    await this.database.query(
      'INSERT INTO sessions (id, user_id, expires_at) VALUES ($1, $2, $3)',
      [id, userId, expiresAt.toISOString()],
    );
  }

  async activeActor(id: string, userId: string) {
    const [session] = await this.database.query<{ id: string }>(
      `SELECT id FROM sessions WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL
        AND expires_at > (statement_timestamp() AT TIME ZONE 'UTC')`,
      [id, userId],
    );
    if (!session) return undefined;
    const [actor] = await this.database.query<Actor>(
      'SELECT id, name, email, role FROM users WHERE id = $1 AND deleted_at IS NULL',
      [userId],
    );
    return actor;
  }

  revokeSession(id: string) {
    return this.database
      .query(
        "UPDATE sessions SET deleted_at = statement_timestamp() AT TIME ZONE 'UTC' WHERE id = $1 AND deleted_at IS NULL",
        [id],
      )
      .then(() => undefined);
  }

  list() {
    return this.database.query<Actor>(
      'SELECT id, name, email, role FROM users WHERE deleted_at IS NULL ORDER BY name, id LIMIT 200',
    );
  }

  async create(name: string, email: string, role: Role, hash: string) {
    const [actor] = await this.database.query<Actor>(
      'INSERT INTO users (name, email, role, password_hash) VALUES ($1, $2, $3, $4) RETURNING id, name, email, role',
      [name, email, role, hash],
    );
    return actor;
  }

  async changeRole(id: string, role: Role) {
    const rows = await this.database.query<Actor>(
      'WITH changed AS (UPDATE users SET role = $2 WHERE id = $1 AND deleted_at IS NULL RETURNING id, name, email, role) SELECT * FROM changed',
      [id, role],
    );
    return rows[0];
  }

  async deactivate(id: string) {
    await this.database.transaction(async (manager) => {
      await manager.query(
        "UPDATE users SET deleted_at = statement_timestamp() AT TIME ZONE 'UTC' WHERE id = $1 AND deleted_at IS NULL",
        [id],
      );
      await manager.query(
        "UPDATE sessions SET deleted_at = statement_timestamp() AT TIME ZONE 'UTC' WHERE user_id = $1 AND deleted_at IS NULL",
        [id],
      );
    });
  }
}
