import { Component, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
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
  imports: [FormsModule],
  template: `
    <section class="panel">
      <h2>Administración del catálogo</h2>
      @if (error()) {
        <p role="alert" class="error">{{ error() }}</p>
      }
      @if (saved()) {
        <p role="status">{{ saved() }}</p>
      }
      <button type="button" (click)="loadFamilies()">Cargar familias</button>
      <form class="fields" (ngSubmit)="addFamily()">
        <label>Nueva familia <input name="newFamily" [(ngModel)]="familyName" required /></label>
        <button [disabled]="busy()">Crear familia</button>
      </form>
      <details>
        <summary>Norma</summary>
        <div class="fields">
          <label
            >Editar norma
            <select [(ngModel)]="selectedId" (change)="selectStandard()">
              <option value="">Nueva norma</option>
              @for (item of standards(); track item.id) {
                <option [value]="item.id">{{ item.code }} · {{ item.title }}</option>
              }
            </select></label
          >
        </div>
        <form class="fields" (ngSubmit)="saveStandard()">
          <label
            >Familia
            <select name="family" [(ngModel)]="standard.family_id" required>
              <option value="">Seleccionar</option>
              @for (family of families(); track family.id) {
                <option [value]="family.id">{{ family.name }}</option>
              }
            </select></label
          >
          <label>Código <input name="code" [(ngModel)]="standard.code" required /></label>
          <label>Título <input name="title" [(ngModel)]="standard.title" required /></label>
          <label>Edición <input name="edition" [(ngModel)]="standard.edition" required /></label>
          <label
            >Categoría
            <select name="type" [(ngModel)]="standard.type">
              <option value="guide">Guía</option>
              <option value="overview">Visión general</option>
              <option value="profile">Perfil</option>
              <option value="assessment_certification">Evaluación y certificación</option>
            </select></label
          >
          <label
            >Enlace oficial
            <input name="url" [(ngModel)]="standard.official_url" type="url" required
          /></label>
          <label
            >Tipo de acceso
            <select name="access" [(ngModel)]="standard.access_type">
              <option value="free">Gratuito</option>
              <option value="paid">De pago</option>
              <option value="institutional">Institucional</option>
            </select></label
          >
          <label
            >Introducción <textarea name="intro" [(ngModel)]="standard.introduction"></textarea>
          </label>
          <button [disabled]="busy()">Guardar norma</button>
        </form>
        @if (selectedId) {
          <button type="button" [disabled]="busy()" (click)="archive('standards', selectedId)">
            Dar de baja norma
          </button>
        }
      </details>
      @if (selectedId) {
        <details>
          <summary>Apartados de la norma</summary>
          <ul>
            @for (entry of sections(); track entry.id) {
              <li>
                {{ entry.code }} · {{ entry.name }}
                <button (click)="section = { ...entry, parent_id: entry.parent_id ?? '' }">
                  Editar apartado
                </button>
                <button (click)="archive('sections', entry.id)">Dar de baja apartado</button>
              </li>
            }
          </ul>
          <form class="fields" (ngSubmit)="saveSection()">
            <label>Código <input name="sectionCode" [(ngModel)]="section.code" required /></label>
            <label>Nombre <input name="sectionName" [(ngModel)]="section.name" required /></label>
            <label
              >Tipo
              <select name="sectionType" [(ngModel)]="section.type">
                <option value="section">Sección</option>
                <option value="process">Proceso</option>
                <option value="activity">Actividad</option>
                <option value="task">Tarea</option>
              </select></label
            >
            <label
              >Apartado padre
              <select name="parent" [(ngModel)]="section.parent_id">
                <option value="">Ninguno</option>
                @for (entry of sections(); track entry.id) {
                  <option [value]="entry.id">{{ entry.code }} · {{ entry.name }}</option>
                }
              </select></label
            >
            <label
              >Orden
              <input name="sectionOrder" type="number" min="0" [(ngModel)]="section.sort_order"
            /></label>
            <button [disabled]="busy()">Guardar apartado</button>
          </form>
        </details>
        <details>
          <summary>Ítems de verificación</summary>
          <ul>
            @for (entry of items(); track entry.id) {
              <li>
                {{ entry.code }} · {{ entry.statement }}
                <button (click)="item = { ...entry }">Editar ítem</button>
                <button (click)="archive('items', entry.id)">Dar de baja ítem</button>
              </li>
            }
          </ul>
          <form class="fields" (ngSubmit)="saveItem()">
            <label
              >Apartado
              <select name="itemSection" [(ngModel)]="item.section_id" required>
                <option value="">Seleccionar</option>
                @for (entry of sections(); track entry.id) {
                  <option [value]="entry.id">{{ entry.code }} · {{ entry.name }}</option>
                }
              </select></label
            >
            <label>Código <input name="itemCode" [(ngModel)]="item.code" required /></label>
            <label
              >Enunciado
              <textarea name="statement" [(ngModel)]="item.statement" required></textarea>
            </label>
            <label
              >Producto esperado <input name="product" [(ngModel)]="item.expected_work_product"
            /></label>
            <label
              >Orden <input name="itemOrder" type="number" min="0" [(ngModel)]="item.sort_order"
            /></label>
            <button [disabled]="busy()">Guardar ítem</button>
          </form>
        </details>
      }
    </section>
  `,
})
export class CatalogAdmin {
  private readonly api = inject(PortalApi);
  readonly standards = input.required<Standard[]>();
  readonly changed = output<void>();
  readonly families = signal<Family[]>([]);
  readonly sections = signal<Section[]>([]);
  readonly items = signal<Item[]>([]);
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
    if (!window.confirm('¿Dar de baja este registro?')) return;
    return this.run(async () => {
      await this.api.write('DELETE', `admin/catalog/${kind}/${id}`);
      if (kind === 'standards') {
        this.selectedId = '';
        this.changed.emit();
      } else await this.loadChecklist();
      this.saved.set('Registro dado de baja.');
    });
  }
}
