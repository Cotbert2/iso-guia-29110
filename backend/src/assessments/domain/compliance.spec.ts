import { calculateCompliance } from './compliance';

describe('compliance', () => {
  it('reproduces the guide example and excludes non-applicable items', () => {
    expect(
      calculateCompliance({ C: 6, P: 2, NC: 2, NA: 2, pending: 0 }),
    ).toEqual({
      percentage: 70,
      status: 'IN_PROGRESS',
    });
  });

  it.each([
    [0, 0, 0, 0, 1, 0, 'NOT_STARTED'],
    [0, 0, 1, 0, 0, 0, 'STARTED'],
    [0, 0, 0, 1, 0, null, null],
    [2, 0, 3, 0, 0, 40, 'IN_PROGRESS'],
    [4, 0, 1, 0, 0, 80, 'NEAR_COMPLIANT'],
    [1, 0, 0, 0, 0, 100, 'COMPLIANT'],
    [1, 0, 0, 0, 2, 100 / 3, 'STARTED'],
  ])(
    'preserves boundaries and includes unanswered items',
    (C, P, NC, NA, pending, percentage, status) => {
      const result = calculateCompliance({ C, P, NC, NA, pending });
      expect(result.status).toBe(status);
      if (percentage === null) expect(result.percentage).toBeNull();
      else expect(result.percentage).toBeCloseTo(percentage);
    },
  );
});
