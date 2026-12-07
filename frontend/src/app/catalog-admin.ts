import { ConfirmationService } from 'primeng/api';
import { InputNumberModule } from 'primeng/inputnumber';
import { SelectModule } from 'primeng/select';
import { MessageModule } from 'primeng/message';
import { PanelModule } from 'primeng/panel';
import { Component, computed, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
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
    InputTextModule,
    TextareaModule,
    PanelModule,
    MessageModule,
    SelectModule,
    InputNumberModule,
  ],
  template: `
    <p-panel class="panel">
      <h2>Administración del catálogo</h2>
      @if (error()) {
        <p-message severity="error">{{ error() }}</p-message>
      }
      @if (saved()) {
        <p-message severity="success" role="status">{{ saved() }}</p-message>
      }
      <button pButton severity="secondary" type="button" (click)="loadFamilies()">
        Cargar familias
      </button>
      <form class="fields" (ngSubmit)="addFamily()">
        <label
          >Nueva familia <input pInputText name="newFamily" [(ngModel)]="familyName" required
        /></label>
        <button pButton severity="secondary" [disabled]="busy()">
          <span pButtonIcon class="pi pi-plus" aria-hidden="true"></span>
          <span pButtonLabel>Crear familia</span>
        </button>
      </form>
      <p-panel header="Norma" [toggleable]="true" [collapsed]="true" class="subpanel">
        <div class="fields">
          <label
            >Editar norma
            <p-select
              ariaLabel="Editar norma"
              [options]="standardOptions()"
              optionLabel="label"
              optionValue="id"
              [(ngModel)]="selectedId"
              (onChange)="selectStandard()"
          /></label>
        </div>
        <form class="fields" (ngSubmit)="saveStandard()">
          <label
            >Familia
            <p-select
              name="family"
              ariaLabel="Familia"
              [options]="families()"
              optionLabel="name"
              optionValue="id"
              [(ngModel)]="standard.family_id"
              required
          /></label>
          <label
            >Código <input pInputText name="code" [(ngModel)]="standard.code" required
          /></label>
          <label
            >Título <input pInputText name="title" [(ngModel)]="standard.title" required
          /></label>
          <label
            >Edición <input pInputText name="edition" [(ngModel)]="standard.edition" required
          /></label>
          <label
            >Categoría
            <p-select
              name="type"
              ariaLabel="Categoría"
              [options]="categories"
              optionLabel="label"
              optionValue="value"
              [(ngModel)]="standard.type"
          /></label>
          <label
            >Enlace oficial
            <input pInputText name="url" [(ngModel)]="standard.official_url" type="url" required
          /></label>
          <label
            >Tipo de acceso
            <p-select
              name="access"
              ariaLabel="Tipo de acceso"
              [options]="accessTypes"
              optionLabel="label"
              optionValue="value"
              [(ngModel)]="standard.access_type"
          /></label>
          <label
            >Introducción
            <textarea pTextarea name="intro" [(ngModel)]="standard.introduction"></textarea>
          </label>
          <button pButton severity="secondary" [disabled]="busy()">
            <span pButtonIcon class="pi pi-save" aria-hidden="true"></span>
            <span pButtonLabel>Guardar norma</span>
          </button>
        </form>
        @if (selectedId) {
          <button
            pButton
            severity="secondary"
            type="button"
            [disabled]="busy()"
            (click)="archive('standards', selectedId)"
          >
            Dar de baja norma
          </button>
        }
      </p-panel>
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
              >Código <input pInputText name="sectionCode" [(ngModel)]="section.code" required
            /></label>
            <label
              >Nombre <input pInputText name="sectionName" [(ngModel)]="section.name" required
            /></label>
            <label
              >Tipo
              <p-select
                name="sectionType"
                ariaLabel="Tipo de apartado"
                [options]="sectionTypes"
                optionLabel="label"
                optionValue="value"
                [(ngModel)]="section.type"
            /></label>
            <label
              >Apartado padre
              <p-select
                name="parent"
                ariaLabel="Apartado padre"
                [options]="parentOptions()"
                optionLabel="label"
                optionValue="id"
                [(ngModel)]="section.parent_id"
            /></label>
            <div class="filter-field">
              <label for="section-order">Orden</label>
              <p-inputnumber
                inputId="section-order"
                name="sectionOrder"
                [min]="0"
                [useGrouping]="false"
                [(ngModel)]="section.sort_order"
              />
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
              <p-select
                name="itemSection"
                ariaLabel="Apartado"
                [options]="sectionOptions()"
                optionLabel="label"
                optionValue="id"
                [(ngModel)]="item.section_id"
                required
            /></label>
            <label
              >Código <input pInputText name="itemCode" [(ngModel)]="item.code" required
            /></label>
            <label
              >Enunciado
              <textarea pTextarea name="statement" [(ngModel)]="item.statement" required></textarea>
            </label>
            <label
              >Producto esperado
              <input pInputText name="product" [(ngModel)]="item.expected_work_product"
            /></label>
            <div class="filter-field">
              <label for="item-order">Orden</label>
              <p-inputnumber
                inputId="item-order"
                name="itemOrder"
                [min]="0"
                [useGrouping]="false"
                [(ngModel)]="item.sort_order"
              />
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
  familyName = '';
  selectedId = '';
  standard = {
    family_id: '',
    code: '',
    title: '',
    edition: '',
    type: 'guide',
    official_url: '',
    access_type: 'paid',
    introduction: '',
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

  addFamily() {
    return this.run(async () => {
      const result = await this.api.write<Family>('POST', 'admin/catalog/families', {
        name: this.familyName,
      });
      this.families.update((items) => [...items, result]);
      this.standard.family_id = result.id;
      this.familyName = '';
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

  selectStandard() {
    return this.run(async () => {
      if (!this.selectedId) {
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
        };
        return;
      }
      this.standard = await this.api.get<typeof this.standard>(`catalog/${this.selectedId}`);
      await this.loadChecklist();
    });
  }

  saveStandard() {
    return this.run(async () => {
      const id = this.selectedId;
      const result = await this.api.write<{ id: string }>(
        id ? 'PATCH' : 'POST',
        `admin/catalog/standards${id ? '/' + id : ''}`,
        this.standard,
      );
      this.selectedId = result.id;
      await this.loadChecklist();
      this.changed.emit();
      this.saved.set('Norma guardada.');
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
