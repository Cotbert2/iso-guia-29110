import {
  availableSteps,
  hasSeenTour,
  markTourSeen,
  planTour,
  shouldShowTour,
  tourStepsFor,
  tourStorageKey,
  type TourStorage,
} from './tour';

function memoryStorage(initial: Record<string, string> = {}): TourStorage & {
  data: Record<string, string>;
} {
  const data = { ...initial };
  return {
    data,
    getItem: (key) => data[key] ?? null,
    setItem: (key, value) => {
      data[key] = value;
    },
  };
}

const brokenStorage: TourStorage = {
  getItem: () => {
    throw new Error('denied');
  },
  setItem: () => {
    throw new Error('denied');
  },
};

describe('tour persistence', () => {
  it('uses one versioned key per user', () => {
    expect(tourStorageKey('a')).toBe('iso-guia.tour.v1.a');
    expect(tourStorageKey('a')).not.toBe(tourStorageKey('b'));
  });

  it('shows on the first visit and not after it was marked as seen', () => {
    const storage = memoryStorage();
    expect(shouldShowTour(storage, 'a')).toBe(true);
    markTourSeen(storage, 'a');
    expect(hasSeenTour(storage, 'a')).toBe(true);
    expect(shouldShowTour(storage, 'a')).toBe(false);
  });

  it('keeps users that share a browser independent', () => {
    const storage = memoryStorage();
    markTourSeen(storage, 'a');
    expect(shouldShowTour(storage, 'a')).toBe(false);
    expect(shouldShowTour(storage, 'b')).toBe(true);
  });

  it('never throws and never nags when storage is unavailable', () => {
    expect(shouldShowTour(brokenStorage, 'a')).toBe(false);
    expect(shouldShowTour(null, 'a')).toBe(false);
    expect(() => markTourSeen(brokenStorage, 'a')).not.toThrow();
    expect(() => markTourSeen(null, 'a')).not.toThrow();
  });
});

describe('tour steps per role', () => {
  const copy = (role: Parameters<typeof tourStepsFor>[0]) =>
    tourStepsFor(role)
      .map(({ title, description }) => `${title} ${description}`)
      .join(' ');

  it('guides administrators through catalog administration and users', () => {
    const steps = tourStepsFor('administrator');
    const selectors = steps.map(({ selector }) => selector);
    expect(selectors).toContain('[data-tour="catalog-admin"]');
    expect(selectors).toContain('[data-tour="nav-users"]');
    expect(selectors).not.toContain('[data-tour="nav-evaluations"]');
  });

  it('guides evaluators from the library to evaluations, evidence, gaps and reports', () => {
    const steps = tourStepsFor('evaluator');
    const selectors = steps.map(({ selector }) => selector);
    expect(selectors).toContain('[data-tour="nav-evaluations"]');
    expect(selectors).not.toContain('[data-tour="nav-users"]');
    expect(selectors).not.toContain('[data-tour="catalog-admin"]');
    expect(copy('evaluator')).toMatch(/evidencia/i);
    expect(copy('evaluator')).toMatch(/brechas/i);
    expect(copy('evaluator')).toMatch(/reporte/i);
  });

  it('guides consultants through the library, the map, the cards and the search', () => {
    const selectors = tourStepsFor('consultant').map(({ selector }) => selector);
    expect(selectors).toEqual(
      expect.arrayContaining([
        '[data-tour="catalog-search"]',
        '[data-tour="catalog-list"]',
        '[data-tour="catalog-map"]',
      ]),
    );
    expect(selectors).not.toContain('[data-tour="nav-evaluations"]');
    expect(selectors).not.toContain('[data-tour="nav-users"]');
  });

  it('gives every step unique ids and Spanish copy without emojis', () => {
    for (const role of ['administrator', 'evaluator', 'consultant'] as const) {
      const steps = tourStepsFor(role);
      expect(new Set(steps.map(({ id }) => id)).size).toBe(steps.length);
      for (const { title, description } of steps) {
        expect(title.trim()).not.toBe('');
        expect(description.trim()).not.toBe('');
        expect(`${title}${description}`).not.toMatch(/\p{Extended_Pictographic}/u);
      }
    }
  });

  it('skips steps whose element is not on screen and keeps steps without element', () => {
    const steps = [
      { id: 'a', title: 'A', description: 'a' },
      { id: 'b', selector: '#missing', title: 'B', description: 'b' },
      { id: 'c', selector: '#present', title: 'C', description: 'c' },
    ];
    expect(availableSteps(steps, (selector) => selector === '#present').map(({ id }) => id)).toEqual([
      'a',
      'c',
    ]);
  });
});

describe('tour planning', () => {
  const user = { id: 'u1', role: 'consultant' as const };
  const everything = () => true;

  it('plans the tour on the first visit only', () => {
    const storage = memoryStorage();
    expect(planTour({ storage, user, exists: everything })?.length).toBeGreaterThan(0);
    markTourSeen(storage, user.id);
    expect(planTour({ storage, user, exists: everything })).toBeNull();
  });

  it('relaunches on demand even when it was already seen', () => {
    const storage = memoryStorage();
    markTourSeen(storage, user.id);
    expect(planTour({ storage, user, exists: everything, force: true })?.length).toBeGreaterThan(0);
  });

  it('keeps the informational steps when no element is on screen', () => {
    const storage = memoryStorage();
    expect(
      planTour({ storage, user: { id: 'x', role: 'consultant' }, exists: () => false, force: true }),
    ).not.toBeNull();
  });
});
