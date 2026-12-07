export type ResponseValue = 'C' | 'P' | 'NC' | 'NA';
export type Counts = Record<ResponseValue | 'pending', number>;
export type ComplianceStatus =
  'NOT_STARTED' | 'STARTED' | 'IN_PROGRESS' | 'NEAR_COMPLIANT' | 'COMPLIANT';

export function calculateCompliance(counts: Counts): {
  percentage: number | null;
  status: ComplianceStatus | null;
} {
  const { C, P, NC, NA, pending } = counts;
  if (C + P + NC + NA === 0) return { percentage: 0, status: 'NOT_STARTED' };

  const applicable = C + P + NC + pending;
  if (applicable === 0) return { percentage: null, status: null };

  const percentage = (100 * (C + P / 2)) / applicable;
  if (percentage === 100) return { percentage, status: 'COMPLIANT' };
  if (percentage >= 80) return { percentage, status: 'NEAR_COMPLIANT' };
  if (percentage >= 40) return { percentage, status: 'IN_PROGRESS' };
  return { percentage, status: 'STARTED' };
}
