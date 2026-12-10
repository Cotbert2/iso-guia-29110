import { ConfirmationService } from 'primeng/api';
import { InputNumberModule } from 'primeng/inputnumber';
import { SelectModule } from 'primeng/select';
import { MessageModule } from 'primeng/message';
import { PanelModule } from 'primeng/panel';
import { Component, computed, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { Dialog } from 'primeng/dialog';
import { IconField } from 'primeng/iconfield';
import { InputIcon } from 'primeng/inputicon';
import { InputTextModule } from 'primeng/inputtext';
import { TextareaModule } from 'primeng/textarea';
import type { Standard } from './application/portal';
import { PortalApi } from './infrastructure/portal-api';

type Family = { id: string; name: string };
type Section = {
  id: string;
  parent_id: string | null;
  code: string;
  name: string;
  type: string;
  sort_order: number;
};
type Item = {
  id: string;
  section_id: string;
  code: string;
  statement: string;
  expected_work_product: string;
  sort_order: number;
};

@Component({
  selector: 'app-catalog-admin',
  imports: [
    FormsModule,
    ButtonModule,
    Dialog,
    IconField,
    InputIcon,
    InputTextModule,
    TextareaModule,
    PanelModule,
    MessageModule,
    SelectModule,
    InputNumberModule,
  ],
  template: `
    <p-panel class="panel">
      <header class="catalog-admin-heading">
        <h2>Administración del catálogo</h2>
        <div class="actions">
          <button
            pButton
            severity="secondary"
            outlined
            type="button"
            [disabled]="busy()"
            (click)="openFamilyEditor()"
          >
            <span pButtonIcon class="pi pi-folder-plus" aria-hidden="true"></span>
            <span pButtonLabel>Crear familia</span>
          </button>
          <button
            pButton
            severity="contrast"
            type="button"
            [disabled]="busy()"
            (click)="openStandardEditor()"
          >
            <span pButtonIcon class="pi pi-book" aria-hidden="true"></span>
            <span pButtonLabel>Gestionar normas</span>
          </button>
        </div>
      </header>
      @if (!standardEditorVisible() && !familyEditorVisible() && error()) {
        <p-message severity="error">{{ error() }}</p-message>
      }
      @if (saved()) {
        <p-message severity="success" role="status">{{ saved() }}</p-message>
      }
      @if (selectedStandard(); as entry) {
        <div class="actions catalog-standard-actions">
          <span>{{ entry.code }} · {{ entry.title }}</span>
          <button
            pButton
            text
            severity="danger"
            type="button"
            [disabled]="busy()"
            (click)="archive('standards', selectedId)"
          >
            Dar de baja norma
          </button>
        </div>
      }
      <p-dialog
        header="Crear familia"
        [visible]="familyEditorVisible()"
        (visibleChange)="!$event && closeFamilyEditor()"
        [modal]="true"
        [draggable]="false"
        [resizable]="false"
        [closable]="!busy()"
        [closeOnEscape]="!busy()"
        [style]="{ width: '28rem', maxWidth: 'calc(100vw - 2rem)' }"
        closeAriaLabel="Cerrar formulario de familia"
      >
        @if (error(); as message) {
          <p-message severity="error">{{ message }}</p-message>
        }
        <form class="stack" (ngSubmit)="addFamily()">
          <label>
            Nombre de la familia
            <p-iconfield iconPosition="left" class="icon-form-field">
              <p-inputicon class="pi pi-folder" aria-hidden="true" />
              <input pInputText name="newFamily" [(ngModel)]="familyName" required />
            </p-iconfield>
          </label>
          <div class="actions standard-editor-actions">
            <button
              pButton
              text
              severity="secondary"
              type="button"
              [disabled]="busy()"
              (click)="closeFamilyEditor()"
            >
              Cancelar
            </button>
            <button
              pButton
              severity="contrast"
              type="submit"
              [disabled]="busy() || !familyName.trim()"
            >
              Crear familia
            </button>
          </div>
        </form>
      </p-dialog>
      <p-dialog
        header="Gestionar norma"
        [visible]="standardEditorVisible()"
        (visibleChange)="standardEditorVisible.set($event)"
        [modal]="true"
        [draggable]="false"
        [resizable]="false"
        [style]="{ width: '40rem', maxWidth: 'calc(100vw - 2rem)' }"
        closeAriaLabel="Cerrar editor de normas"
      >
        @if (error(); as message) {
          <p-message severity="error">{{ message }}</p-message>
        }
        <div class="standard-editor-picker">
          <label
            >Norma a gestionar
            <p-iconfield iconPosition="left" class="icon-form-field">
              <p-inputicon class="pi pi-list" aria-hidden="true" />
              <p-select
                ariaLabel="Norma a gestionar"
                appendTo="body"
                [disabled]="busy()"
                [options]="standardOptions()"
                optionLabel="label"
                optionValue="id"
                [(ngModel)]="selectedId"
                (onChange)="selectStandard()" /></p-iconfield
          ></label>
        </div>
        <form #standardForm="ngForm" class="standard-editor-form" (ngSubmit)="saveStandard()">
          <label
            >Familia
            <p-iconfield iconPosition="left" class="icon-form-field">
              <p-inputicon class="pi pi-folder" aria-hidden="true" />
              <p-select
                name="family"
                ariaLabel="Familia"
                appendTo="body"
                [options]="familyOptions()"
                optionLabel="label"
                optionValue="id"
                [(ngModel)]="standard.family_id"
                placeholder="Seleccionar familia"
                required
              >
                <ng-template #selectedItem>{{ selectedFamilyLabel }}</ng-template>
              </p-select>
            </p-iconfield></label
          >
          <label
            >Código
            <p-iconfield iconPosition="left" class="icon-form-field">
              <p-inputicon class="pi pi-hashtag" aria-hidden="true" />
              <input pInputText name="code" [(ngModel)]="standard.code" required /></p-iconfield
          ></label>
          <label class="standard-editor-wide"
            >Título
            <p-iconfield iconPosition="left" class="icon-form-field">
              <p-inputicon class="pi pi-file" aria-hidden="true" />
              <input pInputText name="title" [(ngModel)]="standard.title" required /></p-iconfield
          ></label>
          <label
            >Edición
            <p-iconfield iconPosition="left" class="icon-form-field">
              <p-inputicon class="pi pi-calendar" aria-hidden="true" />
              <input
                pInputText
                name="edition"
                [(ngModel)]="standard.edition"
                required /></p-iconfield
          ></label>
          <label
            >Categoría
            <p-iconfield iconPosition="left" class="icon-form-field">
              <p-inputicon class="pi pi-list" aria-hidden="true" />
              <p-select
                name="type"
                ariaLabel="Categoría"
                appendTo="body"
                [options]="categories"
                optionLabel="label"
                optionValue="value"
                [(ngModel)]="standard.type" /></p-iconfield
          ></label>
          <label
            >Enlace oficial
            <p-iconfield iconPosition="left" class="icon-form-field">
              <p-inputicon class="pi pi-link" aria-hidden="true" />
              <input
                pInputText
                name="url"
                [(ngModel)]="standard.official_url"
                type="url"
                required /></p-iconfield
          ></label>
          <label
            >Tipo de acceso
            <p-iconfield iconPosition="left" class="icon-form-field">
              <p-inputicon class="pi pi-list" aria-hidden="true" />
              <p-select
                name="access"
                ariaLabel="Tipo de acceso"
                appendTo="body"
                [options]="accessTypes"
                optionLabel="label"
                optionValue="value"
                [(ngModel)]="standard.access_type" /></p-iconfield
          ></label>
          <label class="standard-editor-wide"
            >Introducción
            <p-iconfield iconPosition="left" class="icon-form-field">
              <p-inputicon class="pi pi-align-left" aria-hidden="true" />
              <textarea
                pTextarea
                rows="4"
                name="intro"
                [(ngModel)]="standard.introduction"
              ></textarea>
            </p-iconfield>
          </label>
          <label class="standard-editor-wide">
            Propósito
            <p-iconfield iconPosition="left" class="icon-form-field">
              <p-inputicon class="pi pi-flag" aria-hidden="true" />
              <textarea pTextarea rows="2" name="purpose" [(ngModel)]="standard.purpose"></textarea>
            </p-iconfield>
          </label>
          <label class="standard-editor-wide">
            Audiencia
            <p-iconfield iconPosition="left" class="icon-form-field">
              <p-inputicon class="pi pi-users" aria-hidden="true" />
              <textarea
                pTextarea
                rows="2"
                name="audience"
                [(ngModel)]="standard.audience"
              ></textarea>
            </p-iconfield>
          </label>
          <label class="standard-editor-wide">
            Perfiles relacionados (separados por coma)
            <p-iconfield iconPosition="left" class="icon-form-field">
              <p-inputicon class="pi pi-list" aria-hidden="true" />
              <textarea pTextarea rows="2" name="profiles" [(ngModel)]="profilesText"></textarea>
            </p-iconfield>
          </label>
          <label class="standard-editor-wide">
            Contenido principal
            <p-iconfield iconPosition="left" class="icon-form-field">
              <p-inputicon class="pi pi-align-left" aria-hidden="true" />
              <textarea
                pTextarea
                rows="2"
                name="mainContent"
                [(ngModel)]="standard.main_content"
              ></textarea>
            </p-iconfield>
          </label>
          <div class="actions standard-editor-actions standard-editor-wide">
            <button
              pButton
              text
              severity="secondary"
              type="button"
              (click)="standardEditorVisible.set(false)"
            >
              Cancelar
            </button>
            <button
              pButton
              severity="contrast"
              type="submit"
              [disabled]="busy() || standardForm.invalid"
            >
              <span pButtonIcon class="pi pi-save" aria-hidden="true"></span>
              <span pButtonLabel>Guardar norma</span>
            </button>
          </div>
        </form>
      </p-dialog>
      @if (selectedId) {
        <p-panel
          header="Apartados de la norma"
          [toggleable]="true"
          [collapsed]="true"
          class="subpanel"
        >
          <ul>
            @for (entry of sections(); track entry.id) {
              <li>
                {{ entry.code }} · {{ entry.name }}
                <button
                  pButton
                  severity="secondary"
                  (click)="section = { ...entry, parent_id: entry.parent_id ?? '' }"
                >
                  Editar apartado
                </button>
                <button pButton severity="secondary" (click)="archive('sections', entry.id)">
                  Dar de baja apartado
                </button>
              </li>
            }
          </ul>
          <form class="fields" (ngSubmit)="saveSection()">
            <label
              >Código
              <p-iconfield iconPosition="left" class="icon-form-field">
                <p-inputicon class="pi pi-hashtag" aria-hidden="true" />
                <input
                  pInputText
                  name="sectionCode"
                  [(ngModel)]="section.code"
                  required /></p-iconfield
            ></label>
            <label
              >Nombre
              <p-iconfield iconPosition="left" class="icon-form-field">
                <p-inputicon class="pi pi-sitemap" aria-hidden="true" />
                <input
                  pInputText
                  name="sectionName"
                  [(ngModel)]="section.name"
                  required /></p-iconfield
            ></label>
            <label
              >Tipo
              <p-iconfield iconPosition="left" class="icon-form-field">
                <p-inputicon class="pi pi-list" aria-hidden="true" />
                <p-select
                  name="sectionType"
                  ariaLabel="Tipo de apartado"
                  [options]="sectionTypes"
                  optionLabel="label"
                  optionValue="value"
                  [(ngModel)]="section.type" /></p-iconfield
            ></label>
            <label
              >Apartado padre
              <p-iconfield iconPosition="left" class="icon-form-field">
                <p-inputicon class="pi pi-list" aria-hidden="true" />
                <p-select
                  name="parent"
                  ariaLabel="Apartado padre"
                  [options]="parentOptions()"
                  optionLabel="label"
                  optionValue="id"
                  [(ngModel)]="section.parent_id" /></p-iconfield
            ></label>
            <div class="filter-field">
              <label for="section-order">Orden</label>
              <p-iconfield iconPosition="left" class="icon-form-field">
                <p-inputicon class="pi pi-hashtag" aria-hidden="true" />
                <p-inputnumber
                  inputId="section-order"
                  name="sectionOrder"
                  [min]="0"
                  [useGrouping]="false"
                  [(ngModel)]="section.sort_order"
                />
              </p-iconfield>
            </div>
            <button pButton severity="secondary" [disabled]="busy()">
              <span pButtonIcon class="pi pi-save" aria-hidden="true"></span>
              <span pButtonLabel>Guardar apartado</span>
            </button>
          </form>
        </p-panel>
        <p-panel
          header="Ítems de verificación"
          [toggleable]="true"
          [collapsed]="true"
          class="subpanel"
        >
          <ul>
            @for (entry of items(); track entry.id) {
              <li>
                {{ entry.code }} · {{ entry.statement }}
                <button pButton severity="secondary" (click)="item = { ...entry }">
                  Editar ítem
                </button>
                <button pButton severity="secondary" (click)="archive('items', entry.id)">
                  Dar de baja ítem
                </button>
              </li>
            }
          </ul>
          <form class="fields" (ngSubmit)="saveItem()">
            <label
              >Apartado
              <p-iconfield iconPosition="left" class="icon-form-field">
                <p-inputicon class="pi pi-list" aria-hidden="true" />
                <p-select
                  name="itemSection"
                  ariaLabel="Apartado"
                  [options]="sectionOptions()"
                  optionLabel="label"
                  optionValue="id"
                  [(ngModel)]="item.section_id"
                  required /></p-iconfield
            ></label>
            <label
              >Código
              <p-iconfield iconPosition="left" class="icon-form-field">
                <p-inputicon class="pi pi-hashtag" aria-hidden="true" />
                <input pInputText name="itemCode" [(ngModel)]="item.code" required /></p-iconfield
            ></label>
            <label
              >Enunciado
              <p-iconfield iconPosition="left" class="icon-form-field">
                <p-inputicon class="pi pi-align-left" aria-hidden="true" />
                <textarea
                  pTextarea
                  name="statement"
                  [(ngModel)]="item.statement"
                  required
                ></textarea>
              </p-iconfield>
            </label>
            <label
              >Producto esperado
              <p-iconfield iconPosition="left" class="icon-form-field">
                <p-inputicon class="pi pi-file" aria-hidden="true" />
                <input
                  pInputText
                  name="product"
                  [(ngModel)]="item.expected_work_product" /></p-iconfield
            ></label>
            <div class="filter-field">
              <label for="item-order">Orden</label>
              <p-iconfield iconPosition="left" class="icon-form-field">
                <p-inputicon class="pi pi-hashtag" aria-hidden="true" />
                <p-inputnumber
                  inputId="item-order"
                  name="itemOrder"
                  [min]="0"
                  [useGrouping]="false"
                  [(ngModel)]="item.sort_order"
                />
              </p-iconfield>
            </div>
            <button pButton severity="secondary" [disabled]="busy()">
              <span pButtonIcon class="pi pi-save" aria-hidden="true"></span>
              <span pButtonLabel>Guardar ítem</span>
            </button>
          </form>
        </p-panel>
      }
    </p-panel>
  `,
})
export class CatalogAdmin {
  private readonly confirmation = inject(ConfirmationService);
  private readonly api = inject(PortalApi);
  readonly standards = input.required<Standard[]>();
  readonly changed = output<void>();
  readonly families = signal<Family[]>([]);
  readonly familyOptions = computed(() =>
    this.families().map(({ id, name }) => ({ id, label: name })),
  );
  readonly sections = signal<Section[]>([]);
  readonly items = signal<Item[]>([]);
  readonly standardOptions = computed(() => [
    { id: '', label: 'Nueva norma' },
    ...this.standards().map((entry) => ({ id: entry.id, label: `${entry.code} · ${entry.title}` })),
  ]);
  readonly sectionOptions = computed(() =>
    this.sections().map((entry) => ({
      id: entry.id,
      label: `${entry.code} · ${entry.name}`,
    })),
  );
  readonly parentOptions = computed(() => [{ id: '', label: 'Ninguno' }, ...this.sectionOptions()]);
  readonly categories = [
    { value: 'guide', label: 'Guía' },
    { value: 'overview', label: 'Visión general' },
    { value: 'profile', label: 'Perfil' },
    { value: 'assessment_certification', label: 'Evaluación y certificación' },
  ];
  readonly accessTypes = [
    { value: 'free', label: 'Gratuito' },
    { value: 'paid', label: 'De pago' },
    { value: 'institutional', label: 'Institucional' },
    { value: 'reference', label: 'Referencia histórica' },
  ];
  readonly sectionTypes = [
    { value: 'section', label: 'Sección' },
    { value: 'process', label: 'Proceso' },
    { value: 'activity', label: 'Actividad' },
    { value: 'task', label: 'Tarea' },
  ];
  readonly error = signal('');
  readonly saved = signal('');
  readonly busy = signal(false);
  readonly standardEditorVisible = signal(false);
  readonly familyEditorVisible = signal(false);
  familyName = '';
  selectedId = '';
  profilesText = '';
  standard = {
    family_id: '',
    code: '',
    title: '',
    edition: '',
    type: 'guide',
    official_url: '',
    access_type: 'paid',
    introduction: '',
    audience: '',
    purpose: '',
    main_content: '',
    profiles: [] as string[],
    sources: [] as Array<{ title: string; url: string }>,
  };
  section = { id: '', parent_id: '', code: '', name: '', type: 'section', sort_order: 0 };
  item = {
    id: '',
    section_id: '',
    code: '',
    statement: '',
    expected_work_product: '',
    sort_order: 0,
  };

  private async run(work: () => Promise<void>) {
    this.error.set('');
    this.saved.set('');
    this.busy.set(true);
    try {
      await work();
    } catch {
      this.error.set('No se pudo actualizar el catálogo. Revisa los campos y permisos.');
    } finally {
      this.busy.set(false);
    }
  }

  loadFamilies() {
    return this.run(async () =>
      this.families.set(await this.api.get<Family[]>('admin/catalog/families')),
    );
  }

  openFamilyEditor() {
    this.error.set('');
    this.saved.set('');
    this.familyEditorVisible.set(true);
  }

  closeFamilyEditor() {
    this.familyEditorVisible.set(false);
    this.familyName = '';
    this.error.set('');
  }

  addFamily() {
    return this.run(async () => {
      const result = await this.api.write<Family>('POST', 'admin/catalog/families', {
        name: this.familyName.trim(),
      });
      this.families.update((items) => [...items, result]);
      this.standard.family_id = result.id;
      this.closeFamilyEditor();
      this.saved.set('Familia creada.');
    });
  }

  private async loadChecklist() {
    const result = await this.api.get<{ sections: Section[]; items: Item[] }>(
      `catalog/${this.selectedId}/checklist`,
    );
    this.sections.set(result.sections);
    this.items.set(result.items);
  }

  selectedStandard() {
    return this.standards().find(({ id }) => id === this.selectedId);
  }

  get selectedFamilyLabel() {
    return this.families().find(({ id }) => id === this.standard.family_id)?.name ?? '';
  }

  async openStandardEditor() {
    this.error.set('');
    await this.loadFamilies();
    if (this.error()) return;
    await this.selectStandard();
    if (!this.error()) this.standardEditorVisible.set(true);
  }

  selectStandard() {
    return this.run(async () => {
      if (!this.selectedId) {
        this.profilesText = '';
        this.standard = {
          family_id: this.families()[0]?.id ?? '',
          code: '',
          title: '',
          edition: '',
          type: 'guide',
          official_url: '',
          access_type: 'paid',
          introduction: '',
          sources: [],
          audience: '',
          purpose: '',
          main_content: '',
          profiles: [],
        };
        return;
      }
      this.standard = await this.api.get<typeof this.standard>(`catalog/${this.selectedId}`);
      this.profilesText = this.standard.profiles?.join(', ') ?? '';
      await this.loadChecklist();
    });
  }

  saveStandard() {
    return this.run(async () => {
      const id = this.selectedId;
      const result = await this.api.write<{ id: string }>(
        id ? 'PATCH' : 'POST',
        `admin/catalog/standards${id ? '/' + id : ''}`,
        {
          ...this.standard,
          profiles: this.profilesText
            .split(',')
            .map((value) => value.trim())
            .filter(Boolean),
        },
      );
      this.selectedId = result.id;
      await this.loadChecklist();
      this.changed.emit();
      this.saved.set('Norma guardada.');
      this.standardEditorVisible.set(false);
    });
  }

  saveSection() {
    return this.run(async () => {
      const id = this.section.id;
      await this.api.write(id ? 'PATCH' : 'POST', `admin/catalog/sections${id ? '/' + id : ''}`, {
        ...this.section,
        standard_id: this.selectedId,
      });
      this.section = { id: '', parent_id: '', code: '', name: '', type: 'section', sort_order: 0 };
      await this.loadChecklist();
      this.saved.set('Apartado guardado.');
    });
  }

  saveItem() {
    return this.run(async () => {
      const id = this.item.id;
      await this.api.write(id ? 'PATCH' : 'POST', `admin/catalog/items${id ? '/' + id : ''}`, {
        ...this.item,
        standard_id: this.selectedId,
      });
      this.item = {
        id: '',
        section_id: '',
        code: '',
        statement: '',
        expected_work_product: '',
        sort_order: 0,
      };
      await this.loadChecklist();
      this.saved.set('Ítem guardado.');
    });
  }

  archive(kind: string, id: string) {
    this.confirmation.confirm({
      header: 'Dar de baja registro',
      message: 'El registro dejará de mostrarse en el catálogo activo.',
      acceptLabel: 'Dar de baja',
      rejectLabel: 'Cancelar',
      rejectButtonStyleClass: 'p-button-secondary p-button-text',
      accept: () =>
        void this.run(async () => {
          await this.api.write('DELETE', `admin/catalog/${kind}/${id}`);
          if (kind === 'standards') {
            this.selectedId = '';
            this.changed.emit();
          } else await this.loadChecklist();
          this.saved.set('Registro dado de baja.');
        }),
    });
  }
}
