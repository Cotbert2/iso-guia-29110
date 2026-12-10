import { displayStatus, pickDefaultSubject } from './portal';

describe('assessment status', () => {
  it('distinguishes applicability and evidence independently from the percentage', () => {
    expect(displayStatus(null, false)).toBe('Sin ítems aplicables');
    expect(displayStatus('COMPLIANT', false)).toBe('Conforme por porcentaje · Evidencia pendiente');
    expect(displayStatus('COMPLIANT', true)).toBe('Conforme');
  });
});

describe('default evaluation subject', () => {
  const older = {
    id: 'a',
    name: 'Older',
    target_profile: 'Básico',
    team_size: 3,
    created_at: '2026-01-01T00:00:00',
  };
  const newer = {
    id: 'b',
    name: 'Newer',
    target_profile: 'Básico',
    team_size: 3,
    created_at: '2026-06-01T00:00:00',
  };

  it('prefers the remembered subject when it is still available', () => {
    expect(pickDefaultSubject([older, newer], 'a')?.id).toBe('a');
  });

  it('falls back to the most recently created subject', () => {
    expect(pickDefaultSubject([older, newer], null)?.id).toBe('b');
    expect(pickDefaultSubject([older, newer], 'gone')?.id).toBe('b');
  });

  it('returns nothing when the user has no subject available', () => {
    expect(pickDefaultSubject([], 'a')).toBeUndefined();
  });
});
