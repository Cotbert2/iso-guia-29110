import { Injectable } from '@nestjs/common';
import type { EntityManager } from 'typeorm';
import { hashPassword } from '../../identity/infrastructure/passwords';

export interface AdminSeed {
  email: string;
  name: string;
  password: string;
}

@Injectable()
export class AdminSeeder {
  async seed(
    manager: Pick<EntityManager, 'query'>,
    account: AdminSeed,
  ): Promise<void> {
    const email = account.email.trim().toLowerCase();
    const name = account.name.trim();
    if (
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
      !name ||
      account.password.length < 12
    ) {
      throw new Error(
        'Configura un correo válido, un nombre y una contraseña de al menos 12 caracteres.',
      );
    }

    const findAdmin = () =>
      manager.query<Array<{ id: string }>>(
        "SELECT id FROM users WHERE email = $1 AND role = 'administrator' AND deleted_at IS NULL",
        [email],
      );
    if ((await findAdmin()).length) return;

    const inserted = await manager.query<Array<{ id: string }>>(
      `INSERT INTO users (name, email, role, password_hash) VALUES ($1, $2, 'administrator', $3)
       ON CONFLICT (email) WHERE deleted_at IS NULL DO NOTHING RETURNING id`,
      [name, email, await hashPassword(account.password)],
    );
    if (!inserted.length && !(await findAdmin()).length) {
      throw new Error(
        'El correo ya está asociado a una cuenta activa con otro rol.',
      );
    }
  }
}
