import { normalizeEvidenceUrl } from './evidence';

it('only accepts external HTTP(S) evidence links without embedded credentials', () => {
  expect(normalizeEvidenceUrl('https://example.org/doc')).toBe(
    'https://example.org/doc',
  );
  expect(() => normalizeEvidenceUrl('javascript:alert(1)')).toThrow();
  expect(() =>
    normalizeEvidenceUrl('https://user:secret@example.org/'),
  ).toThrow();
});
