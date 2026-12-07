import {
  calculateCompliance,
  type Counts,
  type ResponseValue,
} from './compliance';

export type GroupCount = {
  assessment_id: string;
  process_id: string | null;
  value: ResponseValue | null;
  count: number;
};
const emptyCounts = (): Counts => ({ C: 0, P: 0, NC: 0, NA: 0, pending: 0 });

export function summarizeGroups(groups: GroupCount[]) {
  const total = emptyCounts();
  const assessments: Record<
    string,
    { total: Counts; processes: Record<string, Counts> }
  > = {};
  for (const group of groups) {
    const key = group.value ?? 'pending';
    total[key] += group.count;
    const assessment = (assessments[group.assessment_id] ??= {
      total: emptyCounts(),
      processes: {},
    });
    assessment.total[key] += group.count;
    if (group.process_id) {
      const counts = (assessment.processes[group.process_id] ??= emptyCounts());
      counts[key] += group.count;
    }
  }
  return {
    overall: calculateCompliance(total),
    byAssessment: Object.fromEntries(
      Object.entries(assessments).map(([id, record]) => [
        id,
        {
          overall: calculateCompliance(record.total),
          processes: Object.fromEntries(
            Object.entries(record.processes).map(([id, counts]) => [
              id,
              calculateCompliance(counts),
            ]),
          ),
        },
      ]),
    ),
  };
}
