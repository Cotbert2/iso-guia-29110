import { FileUpload } from 'primeng/fileupload';
import { ConfirmationService, MessageService } from 'primeng/api';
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
import {
  afterNextRender,
  Component,
  computed,
  ElementRef,
  inject,
  Injector,
  signal,
  viewChild,
  type OnInit,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { NavigationEnd, Router, RouterLink } from '@angular/router';
import { filter } from 'rxjs';
import { ButtonModule } from 'primeng/button';
import { CardModule } from 'primeng/card';
import { Chip } from 'primeng/chip';
import { Dialog } from 'primeng/dialog';
import { Drawer } from 'primeng/drawer';
import { IconField } from 'primeng/iconfield';
import { InputIcon } from 'primeng/inputicon';
import { InputTextModule } from 'primeng/inputtext';
import { Select } from 'primeng/select';
import { TagModule } from 'primeng/tag';
import { TabsModule } from 'primeng/tabs';
import { Toast } from 'primeng/toast';
import {
  displayStatus,
  pickDefaultSubject,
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
import { AssessmentCharts } from './assessment-charts';
import { PortalUseCases, type CatalogResult } from './application/portal-use-cases';
import { planTour, markTourSeen } from './application/tour';
import { PortalApi } from './infrastructure/portal-api';
import { runTour, type TourSession } from './infrastructure/tour-driver';

@Component({
  selector: 'app-root',
  imports: [
    FormsModule,
    RouterLink,
    DatePipe,
    DecimalPipe,
    CatalogAdmin,
    AssessmentCharts,
    ButtonModule,
    CardModule,
    Chip,
    Dialog,
    Drawer,
    IconField,
    InputIcon,
    InputTextModule,
    TagModule,
    TabsModule,
    Toast,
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
  providers: [ConfirmationService, MessageService],
})
export class App implements OnInit {
  private readonly confirmation = inject(ConfirmationService);
  private readonly messages = inject(MessageService);
  private readonly api = inject(PortalApi);
  private readonly router = inject(Router);
  private readonly injector = inject(Injector);
  private readonly checklistTable = viewChild<ElementRef<HTMLElement>>('checklistTable');
  private readonly portal = new PortalUseCases(this.api);
  private busyOperations = 0;
  private tourSession: TourSession | null = null;
  private checklistRequest = 0;
  readonly restoringSession = signal(this.portal.hasSession());
  readonly helpVisible = signal(false);
  readonly actor = signal<Actor | null>(null);
  readonly busy = signal(false);
  readonly error = signal('');
  readonly tab = signal<'catalog' | 'evaluations' | 'users'>('catalog');
  readonly assessmentId = signal<string | null>(null);
  readonly groups = signal<Array<{ type: string; standards: Standard[] }>>([]);
  readonly links = signal<CatalogResult['links']>([]);
  readonly standards = computed(() => this.groups().flatMap((group) => group.standards));
  readonly catalogSearch = signal('');
  readonly visibleCatalog = computed(() => {
    const normalize = (value: string) =>
      value.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');
    const terms = normalize(this.catalogSearch()).trim().split(/\s+/);
    return this.groups()
      .map(({ type, standards }) => ({
        type,
        standards: standards.filter(({ code, title, introduction }) => {
          const text = normalize(`${code} ${title} ${introduction ?? ''}`);
          return terms.every((term) => text.includes(term));
        }),
      }))
      .filter((group) => group.standards.length > 0);
  });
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
  readonly evidenceRowId = signal<string | null>(null);
  readonly evidenceRow = computed(() =>
    this.activeDetail()?.responses.find(({ id }) => id === this.evidenceRowId()),
  );
  readonly subjects = signal<Subject[]>([]);
  readonly history = signal<Assessment[]>([]);
  readonly detail = signal<AssessmentDetail | null>(null);
  readonly activeDetail = computed(() => {
    const detail = this.detail();
    return detail?.assessment.id === this.assessmentId() ? detail : null;
  });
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
    reference: 'Referencia histórica',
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
  detailTab = 'checklist';
  readonly evaluationDialog = signal<'subject' | 'assessment' | null>(null);
  readonly userEditorVisible = signal(false);
  readonly mapOpen = signal(false);
  catalogEvaluation = false;
  recipients: string[] = [];
  evidenceUrl: Record<string, string> = {};

  constructor() {
    this.router.events
      .pipe(
        filter((event) => event instanceof NavigationEnd),
        takeUntilDestroyed(),
      )
      .subscribe(() => void this.syncRoute());
  }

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

  async ngOnInit() {
    if (!this.restoringSession()) return;
    try {
      await this.run(async () => {
        let actor: Actor;
        try {
          actor = await this.portal.restoreSession();
        } catch (error) {
          if (error instanceof HttpErrorResponse && error.status === 401) {
            this.portal.forgetSession();
            return;
          }
          throw error;
        }
        await this.enterPortal(actor);
        void this.startTour();
      });
    } finally {
      this.restoringSession.set(false);
    }
  }

  private async enterPortal(actor: Actor) {
    this.actor.set(actor);
    await this.loadCatalog();
    if (actor.role === 'evaluator') {
      await this.loadSubjects();
      try {
        const remembered = localStorage.getItem(this.subjectPreferenceKey);
        if (remembered && this.subjects().some(({ id }) => id === remembered)) {
          this.subjectId = remembered;
        }
      } catch {
        // Evaluations still work when storage is unavailable.
      }
      if (
        this.subjectId &&
        !this.router.routerState.snapshot.root.firstChild?.paramMap.has('assessmentId')
      ) {
        await this.loadHistory();
      }
      this.assignees.set(await this.api.get<Actor[]>('users'));
    }
    await this.syncRoute();
  }

  login() {
    return this.run(async () => {
      const actor = await this.portal.login(this.email, this.password);
      this.password = '';
      await this.enterPortal(actor);
      if (actor.role === 'evaluator' && this.router.url === '/biblioteca') {
        await this.router.navigate(['/evaluaciones'], { replaceUrl: true });
      }
      void this.startTour();
    });
  }

  private get tourStorage() {
    try {
      return localStorage;
    } catch {
      return null;
    }
  }

  /** Shows the guided tour on the first visit of this user, or on demand when forced. */
  async startTour(force = false) {
    const actor = this.actor();
    if (!actor || this.tourSession?.isActive()) return;
    await this.whenPortalRendered();
    if (this.actor()?.id !== actor.id) return;
    const storage = this.tourStorage;
    const steps = planTour({
      storage,
      user: actor,
      force,
      exists: (selector) => document.querySelector(selector) !== null,
    });
    if (!steps) return;
    this.tourSession = await runTour(steps, {
      onClosed: () => {
        markTourSeen(storage, actor.id);
        this.tourSession = null;
      },
      restoreFocusTo: () => document.querySelector<HTMLElement>('[data-tour="tour-relaunch"]'),
    });
  }

  private async whenPortalRendered() {
    for (let attempt = 0; attempt < 40; attempt++) {
      await new Promise((resolve) => setTimeout(resolve, 50));
      if (!this.busy() && document.querySelector('main h1')) return;
    }
  }

  logout() {
    return this.run(async () => {
      this.tourSession?.destroy();
      try {
        await this.portal.logout();
      } catch (error) {
        if (!(error instanceof HttpErrorResponse && error.status === 401)) throw error;
        this.portal.forgetSession();
      }
      this.actor.set(null);
      this.tab.set('catalog');
      this.assessmentId.set(null);
      this.evaluationDialog.set(null);
      this.closeUserEditor();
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
      this.catalogSearch.set('');
      this.evidenceRowId.set(null);
      this.standardId = '';
      this.reportId.set('');
      this.recipients = [];
      this.messages.clear();
      await this.router.navigate(['/biblioteca'], { replaceUrl: true });
    });
  }

  clearStandard() {
    this.selected.set(null);
    this.checklistPreview.set([]);
  }

  selectStandard(id: string) {
    return this.run(async () => {
      this.selected.set(await this.portal.standard(id));
      this.checklistPreview.set([]);
      await this.ensureSubject();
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

  private async syncRoute() {
    const route = this.router.routerState.snapshot.root.firstChild;
    const actor = this.actor();
    if (!route || !actor) return;
    if (route.data['role'] && route.data['role'] !== actor.role) {
      await this.router.navigate(['/biblioteca'], { replaceUrl: true });
      return;
    }

    const tab = route.data['tab'] as 'catalog' | 'evaluations' | 'users';
    const id = route.paramMap.get('assessmentId');
    const changed = this.assessmentId() !== id;
    this.tab.set(tab);
    if (tab !== 'users' && this.userEditorVisible()) this.closeUserEditor();
    this.assessmentId.set(id);
    if (tab !== 'evaluations' || id) {
      this.evaluationDialog.set(null);
      this.catalogEvaluation = false;
    }
    if (changed) this.detail.set(null);

    if (tab === 'catalog') return;
    return this.run(async () => {
      if (tab === 'users') this.users.set(await this.api.get<Actor[]>('users'));
      if (id && changed) await this.loadAssessment(id);
    });
  }

  private async loadSubjects() {
    this.subjects.set(await this.portal.subjects());
  }

  addSubject() {
    return this.run(async () => {
      const subject = await this.api.write<Subject>('POST', 'subjects', this.newSubject);
      this.subjectId = subject.id;
      this.rememberSubject();
      await this.loadSubjects();
      await this.loadHistory();
      if (this.catalogEvaluation) this.evaluationDialog.set('assessment');
      else this.closeEvaluationDialog();
    });
  }

  closeEvaluationDialog() {
    this.evaluationDialog.set(null);
    this.catalogEvaluation = false;
    this.error.set('');
  }

  private get subjectPreferenceKey() {
    return `iso-guia-29110.subject.${this.actor()?.id}`;
  }

  private rememberSubject() {
    try {
      localStorage.setItem(this.subjectPreferenceKey, this.subjectId);
    } catch {
      // The chosen organization remains available for the current session.
    }
  }

  openAssessmentFor(standardId: string) {
    return this.history().find((entry) => entry.standard_id === standardId && !entry.closed_at);
  }

  /**
   * Preselects the organization an evaluation started from a standard sheet will target: the
   * one remembered for this user, otherwise the most recently created one. Nothing is chosen
   * when the user has no organization, so the registration flow stays as it was.
   */
  private async ensureSubject() {
    if (this.actor()?.role !== 'evaluator' || this.subjectId) return;
    let remembered: string | null = null;
    try {
      remembered = localStorage.getItem(this.subjectPreferenceKey);
    } catch {
      // Falls back to the most recent organization when storage is unavailable.
    }
    const subject = pickDefaultSubject(this.subjects(), remembered);
    if (!subject) return;
    this.subjectId = subject.id;
    await this.loadHistory();
  }

  async useStandard(standardId: string) {
    this.standardId = standardId;
    await this.run(() => this.ensureSubject());
    if (this.subjectId) {
      return this.openEvaluation(true);
    }
    await this.router.navigate(['/evaluaciones']);
    this.catalogEvaluation = true;
    this.evaluationDialog.set(this.subjects().length ? 'assessment' : 'subject');
  }

  private async loadHistory() {
    const subjectId = this.subjectId;
    if (!subjectId) {
      this.history.set([]);
      this.dashboard.set(null);
      return;
    }
    const [history, dashboard] = await Promise.all([
      this.portal.history(subjectId),
      this.portal.dashboard(subjectId),
    ]);
    if (this.subjectId === subjectId) {
      this.history.set(history);
      this.dashboard.set(dashboard);
    }
  }

  changeSubject() {
    this.rememberSubject();
    this.compared.set([]);
    this.history.set([]);
    this.dashboard.set(null);
    return this.run(() => this.loadHistory());
  }

  startAssessment() {
    return this.openEvaluation(this.catalogEvaluation);
  }

  private openEvaluation(resume: boolean) {
    return this.run(async () => {
      const current = resume ? this.openAssessmentFor(this.standardId) : undefined;
      const assessment = current ?? (await this.portal.open(this.subjectId, this.standardId));
      this.rememberSubject();
      if (!current) await this.loadHistory();
      this.closeEvaluationDialog();
      await this.viewAssessment(assessment.id);
    });
  }

  private async loadAssessment(id: string) {
    this.detailTab = 'checklist';
    this.processId = '';
    this.filter = '';
    this.evidenceRowId.set(null);
    this.offset = 0;
    this.reportId.set('');
    this.deliveries.set([]);
    await this.loadDetail(id);
    const assessment = this.activeDetail()?.assessment;
    if (!assessment || assessment.id !== id) return;
    this.standardId = assessment.standard_id;
    const subjectChanged = this.subjectId !== assessment.subject_id;
    if (subjectChanged) {
      this.subjectId = assessment.subject_id;
      this.rememberSubject();
    }
    if (subjectChanged || !this.dashboard()) await this.loadHistory();
  }

  viewAssessment(id: string) {
    return this.router.navigate(['/evaluaciones', id]);
  }

  private async loadDetail(id: string) {
    const request = ++this.checklistRequest;
    const detail = await this.portal.checklist(id, {
      offset: this.offset,
      processId: this.processId,
      filter: this.filter,
    });
    if (this.assessmentId() === id && request === this.checklistRequest) this.detail.set(detail);
  }

  applyFilter(id: string) {
    this.offset = 0;
    return this.run(() => this.loadDetail(id));
  }

  clearFilters(id: string) {
    this.processId = '';
    this.filter = '';
    return this.applyFilter(id);
  }

  get activeProcessLabel() {
    return this.processFilters().find(({ id }) => id === this.processId)?.name ?? '';
  }

  get activeResponseLabel() {
    return this.responseFilters.find(({ value }) => value === this.filter)?.label ?? '';
  }

  responseLabel(value: string | null) {
    return this.responseOptions.find((option) => option.value === value)?.label ?? 'Pendiente';
  }

  async goToFirstPending(id: string) {
    this.processId = '';
    this.filter = 'pending';
    await this.applyFilter(id);
    afterNextRender(
      () => {
        this.checklistTable()
          ?.nativeElement.querySelector<HTMLButtonElement>('tbody button')
          ?.focus();
      },
      { injector: this.injector },
    );
  }

  showGaps(id: string) {
    this.processId = '';
    this.filter = 'gap';
    this.detailTab = 'checklist';
    return this.applyFilter(id);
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
      if (this.assessmentId() === id) {
        this.messages.add({ severity: 'success', summary: 'Respuesta guardada.' });
      }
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

  isCompared(id: string) {
    return this.compared().some((assessment) => assessment.id === id);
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
      this.closeUserEditor();
      this.users.set(await this.api.get<Actor[]>('users'));
    });
  }

  openUserEditor() {
    this.error.set('');
    this.userEditorVisible.set(true);
  }

  closeUserEditor() {
    this.userEditorVisible.set(false);
    this.newUser = { name: '', email: '', password: '', role: 'consultant' };
    this.error.set('');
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
