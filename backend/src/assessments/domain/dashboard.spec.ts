import { summarizeGroups } from './dashboard';

it('weights compliance by applicable items instead of averaging assessment percentages', () => {
  const result = summarizeGroups([
    { assessment_id: 'a', process_id: 'p', value: 'C', count: 1 },
    { assessment_id: 'b', process_id: null, value: 'NC', count: 3 },
    { assessment_id: 'b', process_id: null, value: 'NA', count: 10 },
  ]);
  expect(result.overall.percentage).toBe(25);
  expect(result.byAssessment.a.overall.percentage).toBe(100);
  expect(result.byAssessment.a.processes.p.percentage).toBe(100);
});
