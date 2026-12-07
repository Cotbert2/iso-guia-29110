import type { Actor, Assessment, AssessmentDetail, Dashboard, Standard, Subject } from './portal';

export interface PortalTransport {
  token: string;
  get<T>(path: string): Promise<T>;
  write<T>(method: 'POST' | 'PATCH' | 'DELETE', path: string, body?: unknown): Promise<T>;
  download(path: string, body?: unknown): Promise<Blob>;
}

export type CatalogResult = {
  groups: Record<string, Standard[]>;
  links: Array<{ source_standard_id: string; target_standard_id: string }>;
};

export class PortalUseCases {
  constructor(private readonly transport: PortalTransport) {}

  async login(email: string, password: string) {
    const { token, actor } = await this.transport.write<{ token: string; actor: Actor }>(
      'POST',
      'session',
      { email, password },
    );
    this.transport.token = token;
    return actor;
  }

  hasSession(): boolean {
    return Boolean(this.transport.token);
  }

  restoreSession(): Promise<Actor> {
    return this.transport.get<Actor>('session');
  }

  forgetSession() {
    this.transport.token = '';
  }

  async logout() {
    await this.transport.write('DELETE', 'session');
    this.forgetSession();
  }

  browse() {
    return this.transport.get<CatalogResult>('catalog');
  }

  standard(id: string) {
    return this.transport.get<Standard>(`catalog/${id}`);
  }

  subjects() {
    return this.transport.get<Subject[]>('subjects');
  }

  history(subject: string) {
    return this.transport.get<Assessment[]>(`subjects/${subject}/assessments`);
  }

  dashboard(subject: string) {
    return this.transport.get<Dashboard>(`subjects/${subject}/dashboard`);
  }

  open(subject: string, standardId: string) {
    return this.transport.write<Assessment>('POST', `subjects/${subject}/assessments`, {
      standardId,
    });
  }

  checklist(id: string, options: { offset: number; processId: string; filter: string }) {
    const parameters = new URLSearchParams({ offset: String(options.offset) });
    if (options.processId) parameters.set('processId', options.processId);
    if (options.filter) parameters.set('value', options.filter);
    return this.transport.get<AssessmentDetail>(`assessments/${id}?${parameters}`);
  }

  answer(
    id: string,
    responseId: string,
    input: {
      value: string | null;
      notes: string | null;
      assigneeId: string | null;
      improvementAction: string | null;
    },
  ) {
    return this.transport.write('PATCH', `assessments/${id}/responses/${responseId}`, input);
  }
}
