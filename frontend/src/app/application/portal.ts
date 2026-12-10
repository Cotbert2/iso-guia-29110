export type Actor = {
  id: string;
  name: string;
  email: string;
  role: 'administrator' | 'evaluator' | 'consultant';
};
export type Standard = {
  id: string;
  code: string;
  title: string;
  edition: string;
  type: string;
  access_type: string;
  official_url: string;
  introduction?: string;
  audience?: string;
  purpose?: string;
  profiles?: string[];
  main_content?: string;
  sources?: Array<{ title: string; url: string }>;
};
export type Subject = {
  id: string;
  name: string;
  target_profile: string;
  team_size: number;
  created_at?: string;
};
export type Assessment = {
  id: string;
  subject_id: string;
  standard_id: string;
  closed_at: string | null;
  assessed_at: string;
  compliance_percentage: string | null;
  implementation_status: string | null;
  evidence_complete: boolean;
  header_snapshot: Record<string, string>;
};
export type AnswerRow = {
  id: string;
  value: string | null;
  notes: string | null;
  improvement_action: string | null;
  assignee_id: string | null;
  assignee_name: string | null;
  answered_at: string | null;
  item_snapshot: {
    code: string;
    statement: string;
    expected_work_product: string;
    path: Array<{ name: string }>;
  };
};
export type Evidence = {
  id: string;
  response_id: string;
  type: string;
  file_name?: string;
  external_url?: string;
};
export type AssessmentDetail = {
  assessment: Assessment;
  responses: AnswerRow[];
  evidence: Evidence[];
  more: boolean;
  progress: { total: number; answered: number; matching: number };
  processes: Array<{ process_id: string; path: Array<{ id: string; name: string }> }>;
  processCompliance: Record<string, Compliance>;
};
export type Compliance = { percentage: number | null; status: string | null };
export type Dashboard = {
  overall: Compliance;
  assessments: Assessment[];
  byAssessment: Record<string, { overall: Compliance; processes: Record<string, Compliance> }>;
};
export type Delivery = { id: string; recipient_email: string; status: string; details?: string };

const labels: Record<string, string> = {
  NOT_STARTED: 'No iniciado',
  STARTED: 'En inicio',
  IN_PROGRESS: 'En progreso',
  NEAR_COMPLIANT: 'Casi conforme',
  COMPLIANT: 'Conforme',
};

export function displayStatus(status: string | null, evidenceComplete: boolean): string {
  if (status === null) return 'Sin ítems aplicables';
  if (status === 'COMPLIANT' && !evidenceComplete)
    return 'Conforme por porcentaje · Evidencia pendiente';
  return labels[status] ?? status;
}

/**
 * Chooses the organization an evaluation targets by default: the one the user used last
 * when it is still available, otherwise the most recently created one.
 */
export function pickDefaultSubject(subjects: Subject[], remembered: string | null) {
  const previous = subjects.find(({ id }) => id === remembered);
  if (previous) return previous;
  return subjects.reduce<Subject | undefined>(
    (latest, subject) =>
      !latest || (subject.created_at ?? '') > (latest.created_at ?? '') ? subject : latest,
    undefined,
  );
}
