import { AdminSeeder } from './admin.seeder';

describe('administrator seeder', () => {
  it('normalizes the configured identity and leaves an existing administrator intact', async () => {
    const seeder = new AdminSeeder();
    const query = jest.fn().mockResolvedValueOnce([{ id: 'existing' }]);
    await seeder.seed(
      { query },
      {
        email: '  OWNER@EXAMPLE.TEST ',
        name: 'Owner',
        password: 'test-password-long',
      },
    );
    expect(query).toHaveBeenCalledTimes(1);
    expect(query.mock.calls[0][1]).toEqual(['owner@example.test']);
  });
});
