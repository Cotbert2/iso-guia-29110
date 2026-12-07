import { FileUpload } from 'primeng/fileupload';
import { ConfirmationService } from 'primeng/api';
import { ToolbarModule } from 'primeng/toolbar';
import { TableModule } from 'primeng/table';
import { ProgressBar } from 'primeng/progressbar';
import { PasswordModule } from 'primeng/password';
import { Panel } from 'primeng/panel';
import { MultiSelect } from 'primeng/multiselect';
import { MessageModule } from 'primeng/message';
import { InputNumberModule } from 'primeng/inputnumber';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import { DatePipe, DecimalPipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { CardModule } from 'primeng/card';
import { InputTextModule } from 'primeng/inputtext';
import { Select } from 'primeng/select';
import { TagModule } from 'primeng/tag';
import {
  displayStatus,
  type Actor,
  type AnswerRow,
  type Assessment,
  type AssessmentDetail,
  type Dashboard,
  type Delivery,
  type Evidence,
  type Standard,
  type Subject,
} from './application/portal';
import { CatalogAdmin } from './catalog-admin';
import { PortalUseCases, type CatalogResult } from './application/portal-use-cases';
import { PortalApi } from './infrastructure/portal-api';

@Component({
  selector: 'app-root',
  imports: [
    FormsModule,
    DatePipe,
    DecimalPipe,
    CatalogAdmin,
    ButtonModule,
    CardModule,
    InputTextModule,
    TagModule,
    Select,
    ConfirmDialogModule,
    FileUpload,
    InputNumberModule,
    MessageModule,
    MultiSelect,
    Panel,
    PasswordModule,
    ProgressBar,
    TableModule,
    ToolbarModule,
  ],
  templateUrl: './app.html',
  providers: [ConfirmationService],
})
export class App {
  private readonly confirmation = inject(ConfirmationService);
  private readonly api = inject(PortalApi);
  private readonly portal = new PortalUseCases(this.api);
  private busyOperations = 0;
  readonly actor = signal<Actor | null>(null);
  readonly busy = signal(false);
  readonly error = signal('');
  readonly notice = signal('');
  readonly tab = signal<'catalog' | 'evaluations' | 'users'>('catalog');
  readonly groups = signal<Array<{ type: string; standards: Standard[] }>>([]);
  readonly links = signal<CatalogResult['links']>([]);
  readonly standards = computed(() => this.groups().flatMap((group) => group.standards));
  readonly selected = signal<Standard | null>(null);
  readonly mapNodes = computed(() => {
    const standards = new Map(this.standards().map((standard) => [standard.id, standard]));
    const groups = new Map<string, { source: Standard; targets: Standard[] }>();
    for (const link of this.links()) {
      const source = standards.get(link.source_standard_id);
      const target = standards.get(link.target_standard_id);
      if (!source || !target) continue;
      const group = groups.get(source.id) ?? { source, targets: [] };
      group.targets.push(target);
      groups.set(source.id, group);
    }
    return [...groups.values()];
  });
  readonly checklistPreview = signal<Array<{ id: string; code: string; statement: string }>>([]);
  readonly subjects = signal<Subject[]>([]);
  readonly history = signal<Assessment[]>([]);
  readonly detail = signal<AssessmentDetail | null>(null);
  readonly dashboard = signal<Dashboard | null>(null);
  readonly users = signal<Actor[]>([]);
  readonly assignees = signal<Actor[]>([]);
  readonly deliveries = signal<Delivery[]>([]);
  readonly reportId = signal('');
  readonly compared = signal<Assessment[]>([]);
  readonly recipientOptions = computed(() =>
    this.users().map((user) => ({
      id: user.id,
      label: `${user.name} · ${user.email}`,
    })),
  );
  readonly reportFormats = ['PDF', 'XLSX'];
  readonly subjectTypes = [
    { value: 'organization', label: 'Organización' },
    { value: 'project', label: 'Proyecto' },
  ];
  readonly roles = [
    { value: 'consultant', label: 'Consultor' },
    { value: 'evaluator', label: 'Evaluador' },
    { value: 'administrator', label: 'Administrador' },
  ];
  readonly standardOptions = computed(() =>
    this.standards().map((entry) => ({
      id: entry.id,
      label: `${entry.code} · ${entry.title}`,
    })),
  );
  readonly percentNumber = Number;
  readonly processes = computed(() => {
    const names = new Map<string, string>();
    for (const entry of this.detail()?.processes ?? []) {
      names.set(
        entry.process_id,
        entry.path.find(({ id }) => id === entry.process_id)?.name ?? entry.process_id,
      );
    }
    return Array.from(names, ([id, name]) => ({ id, name }));
  });
  readonly status = displayStatus;
  readonly responseOptions = [
    { value: 'C', label: 'Cumple' },
    { value: 'P', label: 'Cumple parcialmente' },
    { value: 'NC', label: 'No cumple' },
    { value: 'NA', label: 'No aplica' },
  ];
  readonly processFilters = computed(() => [{ id: '', name: 'Todos' }, ...this.processes()]);
  readonly responseFilters = [
    { value: '', label: 'Todas' },
    { value: 'pending', label: 'Pendientes' },
    { value: 'gap', label: 'Brechas' },
    ...this.responseOptions,
  ];
  readonly groupLabels: Record<string, string> = {
    overview: 'Visión general',
    profile: 'Perfiles',
    assessment_certification: 'Evaluación y certificación',
    guide: 'Guías',
  };
  readonly roleLabels = {
    administrator: 'Administrador',
    evaluator: 'Evaluador',
    consultant: 'Consultor',
  };
  readonly accessLabels: Record<string, string> = {
    free: 'Gratuito',
    paid: 'De pago',
    institutional: 'Institucional',
  };
  readonly deliveryLabels: Record<string, string> = {
    pending: 'Pendiente',
    processing: 'En proceso',
    sent: 'Enviado',
    failed: 'Fallido',
    indeterminate: 'Indeterminado',
  };
  email = '';
  password = '';
  subjectId = '';
  standardId = '';
  newSubject = { name: '', teamSize: 1, type: 'organization', targetProfile: 'Básico' };
  newUser = { name: '', email: '', password: '', role: 'consultant' };
  processId = '';
  filter = '';
  offset = 0;
  reportFormat = 'PDF';
  recipients: string[] = [];
  evidenceUrl: Record<string, string> = {};

  private async run(action: () => Promise<void>) {
    this.busyOperations++;
    this.busy.set(true);
    this.error.set('');
    try {
      await action();
    } catch (error) {
      this.error.set(
        error instanceof HttpErrorResponse && typeof error.error?.message === 'string'
          ? error.error.message
          : 'No se pudo completar la operación.',
      );
    } finally {
      this.busyOperations--;
      this.busy.set(this.busyOperations > 0);
    }
  }

  private async loadCatalog() {
    const result = await this.portal.browse();
    this.groups.set(
      Object.entries(result.groups).map(([type, standards]) => ({ type, standards })),
    );
    this.links.set(result.links);
  }

  refreshCatalog() {
    return this.run(() => this.loadCatalog());
  }

  login() {
    return this.run(async () => {
      const actor = await this.portal.login(this.email, this.password);
      this.actor.set(actor);
      this.password = '';
      await this.loadCatalog();
      if (actor.role === 'evaluator') {
        await this.loadSubjects();
        this.assignees.set(await this.api.get<Actor[]>('users'));
      }
    });
  }

  logout() {
    return this.run(async () => {
      await this.portal.logout();
      this.actor.set(null);
      this.tab.set('catalog');
      this.groups.set([]);
      this.links.set([]);
      this.selected.set(null);
      this.subjects.set([]);
      this.history.set([]);
      this.dashboard.set(null);
      this.detail.set(null);
      this.users.set([]);
      this.assignees.set([]);
      this.deliveries.set([]);
      this.compared.set([]);
      this.checklistPreview.set([]);
      this.subjectId = '';
      this.standardId = '';
      this.reportId.set('');
      this.recipients = [];
      this.notice.set('');
    });
  }

  selectStandard(id: string) {
    return this.run(async () => {
      this.selected.set(await this.portal.standard(id));
      this.checklistPreview.set([]);
    });
  }

  preview(id: string) {
    return this.run(async () => {
      const data = await this.api.get<{
        items: Array<{ id: string; code: string; statement: string }>;
      }>(`catalog/${id}/checklist`);
      this.checklistPreview.set(data.items);
    });
  }

  selectTab(tab: 'catalog' | 'evaluations' | 'users') {
    this.tab.set(tab);
    return this.run(async () => {
      if (tab === 'evaluations') await this.loadSubjects();
      if (tab === 'users') this.users.set(await this.api.get<Actor[]>('users'));
    });
  }

  private async loadSubjects() {
    this.subjects.set(await this.portal.subjects());
  }

  addSubject() {
    return this.run(async () => {
      const subject = await this.api.write<Subject>('POST', 'subjects', this.newSubject);
      this.subjectId = subject.id;
      await this.loadSubjects();
      await this.loadHistory();
    });
  }

  useStandard(id: string) {
    this.standardId = id;
    return this.selectTab('evaluations');
  }

  openFromCatalog(standardId: string, subjectId: string) {
    this.standardId = standardId;
    this.subjectId = subjectId;
    this.tab.set('evaluations');
    return this.run(async () => {
      await this.loadHistory();
      const current = this.history().find(
        (entry) => entry.standard_id === standardId && !entry.closed_at,
      );
      if (current) await this.loadAssessment(current.id);
      else {
        const created = await this.portal.open(subjectId, standardId);
        await this.loadHistory();
        await this.loadAssessment(created.id);
      }
    });
  }

  private async loadHistory() {
    this.history.set(this.subjectId ? await this.portal.history(this.subjectId) : []);
    this.dashboard.set(this.subjectId ? await this.portal.dashboard(this.subjectId) : null);
  }

  changeSubject() {
    this.detail.set(null);
    this.compared.set([]);
    return this.run(() => this.loadHistory());
  }

  startAssessment() {
    return this.run(async () => {
      const assessment = await this.portal.open(this.subjectId, this.standardId);
      await this.loadHistory();
      await this.loadAssessment(assessment.id);
    });
  }

  private async loadAssessment(id: string) {
    this.processId = '';
    this.filter = '';
    this.offset = 0;
    this.reportId.set('');
    this.deliveries.set([]);
    await this.loadDetail(id);
  }

  viewAssessment(id: string) {
    return this.run(() => this.loadAssessment(id));
  }

  private async loadDetail(id: string) {
    this.detail.set(
      await this.portal.checklist(id, {
        offset: this.offset,
        processId: this.processId,
        filter: this.filter,
      }),
    );
  }

  applyFilter(id: string) {
    this.offset = 0;
    return this.run(() => this.loadDetail(id));
  }

  page(id: string, direction: number) {
    this.offset = Math.max(0, this.offset + direction * 50);
    return this.run(() => this.loadDetail(id));
  }

  async saveAnswer(id: string, row: AnswerRow, value = row.value) {
    return this.run(async () => {
      await this.portal.answer(id, row.id, {
        value,
        notes: row.notes,
        assigneeId: row.assignee_id || null,
        improvementAction: row.improvement_action,
      });
      await this.loadDetail(id);
      await this.loadHistory();
      this.notice.set('Respuesta guardada.');
    });
  }

  addLink(id: string, row: AnswerRow) {
    return this.run(async () => {
      await this.api.write('POST', `assessments/${id}/responses/${row.id}/evidence/link`, {
        url: this.evidenceUrl[row.id],
      });
      this.evidenceUrl[row.id] = '';
      await this.loadDetail(id);
      await this.loadHistory();
    });
  }

  async upload(id: string, row: AnswerRow, file: File | undefined, uploader: FileUpload) {
    if (!file) return;
    await this.run(async () => {
      const body = new FormData();
      body.append('file', file);
      await this.api.write('POST', `assessments/${id}/responses/${row.id}/evidence/file`, body);
      await this.loadDetail(id);
      await this.loadHistory();
    });
    uploader.clear();
  }

  itemPath(row: AnswerRow) {
    return row.item_snapshot.path.map(({ name }) => name).join(' / ');
  }

  evidenceFor(id: string) {
    return this.detail()?.evidence.filter((evidence) => evidence.response_id === id) ?? [];
  }

  downloadEvidence(id: string, evidence: Evidence) {
    return this.run(async () =>
      this.saveFile(
        await this.api.download(
          `assessments/${id}/responses/${evidence.response_id}/evidence/${evidence.id}/file`,
        ),
        evidence.file_name ?? 'evidencia',
      ),
    );
  }

  closeAssessment(id: string) {
    this.confirmation.confirm({
      header: 'Cerrar evaluación',
      message: 'Después del cierre, las respuestas quedan protegidas frente a edición.',
      acceptLabel: 'Cerrar evaluación',
      rejectLabel: 'Cancelar',
      rejectButtonStyleClass: 'p-button-secondary p-button-text',
      accept: () =>
        void this.run(async () => {
          await this.api.write('POST', `assessments/${id}/close`);
          await this.loadDetail(id);
          await this.loadHistory();
        }),
    });
  }

  compare(assessment: Assessment) {
    this.compared.update((items) =>
      items.some(({ id }) => id === assessment.id)
        ? items.filter(({ id }) => id !== assessment.id)
        : [...items.slice(-1), assessment],
    );
  }

  downloadReport(id: string) {
    return this.run(async () => {
      const file = await this.api.download(`assessments/${id}/reports/export`, {
        format: this.reportFormat,
        requestKey: crypto.randomUUID(),
      });
      this.saveFile(file, `reporte.${this.reportFormat.toLowerCase()}`);
    });
  }

  private saveFile(blob: Blob, filename: string) {
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  loadRecipients() {
    return this.run(async () => this.users.set(await this.api.get<Actor[]>('users')));
  }

  sendReport(id: string) {
    return this.run(async () => {
      const result = await this.api.write<{ reportId: string; deliveries: Delivery[] }>(
        'POST',
        `assessments/${id}/reports/send`,
        {
          format: this.reportFormat,
          requestKey: crypto.randomUUID(),
          recipients: this.recipients,
        },
      );
      this.reportId.set(result.reportId);
      this.deliveries.set(result.deliveries);
      this.deliveries.set(
        await this.api.write<Delivery[]>(
          'POST',
          `assessments/${id}/reports/${result.reportId}/deliveries`,
          {},
        ),
      );
    });
  }

  retry(id: string) {
    return this.run(async () => {
      this.deliveries.set(
        await this.api.write<Delivery[]>(
          'POST',
          `assessments/${id}/reports/${this.reportId()}/deliveries`,
          { retry: true },
        ),
      );
    });
  }

  addUser() {
    return this.run(async () => {
      await this.api.write('POST', 'users', this.newUser);
      this.newUser = { name: '', email: '', password: '', role: 'consultant' };
      this.users.set(await this.api.get<Actor[]>('users'));
    });
  }

  updateRole(userId: string, role: string) {
    return this.run(async () => {
      await this.api.write('PATCH', `users/${userId}`, { role });
      this.users.set(await this.api.get<Actor[]>('users'));
    });
  }

  deactivateUser(userId: string) {
    this.confirmation.confirm({
      header: 'Dar de baja cuenta',
      message: 'La cuenta perderá acceso y sus sesiones se revocarán.',
      acceptLabel: 'Dar de baja',
      rejectLabel: 'Cancelar',
      rejectButtonStyleClass: 'p-button-secondary p-button-text',
      accept: () =>
        void this.run(async () => {
          await this.api.write('DELETE', `users/${userId}`);
          this.users.set(await this.api.get<Actor[]>('users'));
        }),
    });
  }
}
