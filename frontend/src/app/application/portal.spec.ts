import { displayStatus } from './portal';

describe('assessment status', () => {
  it('distinguishes applicability and evidence independently from the percentage', () => {
    expect(displayStatus(null, false)).toBe('Sin ítems aplicables');
    expect(displayStatus('COMPLIANT', false)).toBe('Conforme por porcentaje · Evidencia pendiente');
    expect(displayStatus('COMPLIANT', true)).toBe('Conforme');
  });
});
