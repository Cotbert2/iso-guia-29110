import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

const derive = promisify(scrypt);
const digestLength = 64;

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const digest = (await derive(password, salt, digestLength)) as Buffer;
  return `scrypt:${salt.toString('hex')}:${digest.toString('hex')}`;
}

export async function checkPassword(
  password: string,
  hash?: string,
): Promise<boolean> {
  const match = /^scrypt:([a-f0-9]{32}):([a-f0-9]{128})$/.exec(hash ?? '');
  const salt = match ? Buffer.from(match[1], 'hex') : Buffer.alloc(16);
  const digest = (await derive(password, salt, digestLength)) as Buffer;
  return (
    match !== null && timingSafeEqual(digest, Buffer.from(match[2], 'hex'))
  );
}
