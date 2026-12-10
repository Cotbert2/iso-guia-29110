import { checkPassword, hashPassword } from './passwords';

describe('password hashing (RNF-03)', () => {
  it('never stores the plain password and verifies only the right one', async () => {
    const password = 'correct horse battery staple';
    const hash = await hashPassword(password);

    expect(hash).not.toContain(password);
    expect(hash).toMatch(/^scrypt:[a-f0-9]{32}:[a-f0-9]{128}$/);
    await expect(checkPassword(password, hash)).resolves.toBe(true);
    await expect(checkPassword('another password', hash)).resolves.toBe(false);
  });

  it('uses a fresh salt for every hash', async () => {
    const [first, second] = await Promise.all([
      hashPassword('same password'),
      hashPassword('same password'),
    ]);
    expect(first).not.toBe(second);
  });

  it('rejects unknown users and malformed hashes without throwing', async () => {
    await expect(checkPassword('anything', undefined)).resolves.toBe(false);
    await expect(checkPassword('anything', 'plain:text')).resolves.toBe(false);
  });
});
