import type { Actor } from '../../identity/application/sessions';
import type { ResponseValue } from '../domain/compliance';

export type SubjectInput = {
  type: 'organization' | 'project';
  name: string;
  teamSize: number;
  targetProfile: string;
};
export type ChecklistFilter = {
  processId?: string;
  value?: ResponseValue | 'pending' | 'gap';
  offset: number;
};
export type Answer = {
  value: ResponseValue | null;
  notes: string | null;
  assigneeId: string | null;
  improvementAction: string | null;
};

export const ASSESSMENT_STORE = Symbol('assessment-store');

export interface AssessmentStore {
  subjects(): Promise<unknown[]>;
  createSubject(input: SubjectInput): Promise<unknown>;
  open(actor: Actor, subjectId: string, standardId: string): Promise<unknown>;
  detail(actor: Actor, id: string, filter: ChecklistFilter): Promise<unknown>;
  answer(
    actor: Actor,
    id: string,
    responseId: string,
    input: Answer,
  ): Promise<unknown>;
  dashboard(actor: Actor, subjectId: string): Promise<unknown>;
  history(actor: Actor, subjectId: string): Promise<unknown>;
  close(actor: Actor, id: string): Promise<unknown>;
}

export class AssessmentError extends Error {
  constructor(
    public readonly status: 404 | 409,
    message: string,
  ) {
    super(message);
  }
}
