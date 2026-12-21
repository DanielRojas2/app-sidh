import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormBuilder, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';
import {
  Dependiente,
  Establecimiento,
  EstadoEstablecimiento,
} from '../../../core/models/sidh.models';
import { CatalogosService } from '../../../core/services/catalogos.service';
import { DependientesService } from '../../../core/services/dependientes.service';
import { EstablecimientosService } from '../../../core/services/establecimientos.service';
import { ToastService } from '../../../core/services/toast.service';
import {
  filterCategoriasByTipo,
  getCategoriaLabel,
  getTipoEstablecimientoLabel,
} from '../../../core/validators/sidh.validators';
import { MapPickerModalComponent } from '../../../shared/components/map-picker-modal/map-picker-modal.component';
import { StatusBadgeComponent } from '../../../shared/components/status-badge/status-badge.component';
import { FechaBoPipe } from '../../../shared/pipes/fecha-bo.pipe';

@Component({
  selector: 'app-admin-establecimientos',
  standalone: true,
  imports: [
    FormsModule,
    ReactiveFormsModule,
    StatusBadgeComponent,
    FechaBoPipe,
    MapPickerModalComponent,
  ],
  template: `
    <div class="page-header">
      <div>
        <h1 class="page-title">Establecimientos Departamentales</h1>
        <p class="page-subtitle">Información completa para auditoría y actualización de establecimientos registrados.</p>
      </div>
      <div class="flex-wrap">
        <button type="button" class="btn btn-sm" [class.btn-primary]="!filtro()" [class.btn-secondary]="!!filtro()" (click)="filtrar(undefined)">Todos</button>
        <button type="button" class="btn btn-sm" [class.btn-primary]="filtro() === 'APROBADO'" [class.btn-secondary]="filtro() !== 'APROBADO'" (click)="filtrar('APROBADO')">Aprobados</button>
        <button type="button" class="btn btn-sm" [class.btn-primary]="filtro() === 'PENDIENTE'" [class.btn-secondary]="filtro() !== 'PENDIENTE'" (click)="filtrar('PENDIENTE')">Pendientes</button>
        <button type="button" class="btn btn-sm" [class.btn-primary]="filtro() === 'RECHAZADO'" [class.btn-secondary]="filtro() !== 'RECHAZADO'" (click)="filtrar('RECHAZADO')">Rechazados</button>
      </div>
    </div>

    <section class="card mb-2" style="padding: 0.9rem 1.1rem;">
      <input
        type="search"
        class="form-control"
        style="min-height: 40px;"
        [ngModel]="searchTerm()"
        (ngModelChange)="searchTerm.set($event)"
        placeholder="Buscar por nombre, dirección, contacto o ID..."
      />
    </section>

    <section class="card">
      @if (loading()) {
        <p class="text-secondary">Cargando establecimientos...</p>
      } @else if (filteredItems().length === 0) {
        <p class="text-secondary" style="margin: 0;">No existen establecimientos para el criterio seleccionado.</p>
      } @else {
        <div class="table-wrap">
          <table class="sidh-table">
            <thead>
              <tr>
                <th>ID</th>
                <th>Establecimiento</th>
                <th>Tipo y Categoría</th>
                <th>Dirección y Ubicación</th>
                <th>Contacto</th>
                <th>Registro / Aprobación</th>
                <th>Estado</th>
                <th>Acciones</th>
              </tr>
            </thead>
            <tbody>
              @for (est of filteredItems(); track est.id) {
                <tr>
                  <td>#{{ est.id }}</td>
                  <td>
                    <strong>{{ est.nombre }}</strong>
                    <div class="text-muted" style="font-size: 0.76rem;">
                      Gerente ID: #{{ est.id_gerentepropietario }} · {{ countDependientes(est.id) }} dep.
                    </div>
                  </td>
                  <td>
                    <div>{{ getTipoNombre(est.id_tipoestablecimiento) }}</div>
                    <small class="text-muted">{{ getCatNombre(est.id_categoria) }}</small>
                  </td>
                  <td>
                    <div>{{ est.direccion }}</div>
                    @if (est.coordenadas) {
                      <small class="text-muted" style="font-family: monospace;">{{ est.coordenadas }}</small>
                    }
                  </td>
                  <td>{{ est.contacto }}</td>
                  <td>
                    <div>Reg: {{ est.creado_en | fechaBo }}</div>
                    @if (est.aprobado_en) {
                      <small class="text-muted">Apr: {{ est.aprobado_en | fechaBo }}</small>
                    }
                  </td>
                  <td><app-status-badge [status]="est.estado" /></td>
                  <td>
                    <div class="flex-wrap">
                      <button type="button" class="btn btn-secondary btn-sm" (click)="openDetail(est, false)">
                        Auditar
                      </button>
                      <button type="button" class="btn btn-soft btn-sm" (click)="openDetail(est, true)">
                        Editar
                      </button>
                    </div>
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      }
    </section>

    <!-- Modal de Detalle Completo / Auditoría y Edición -->
    @if (selectedEst(); as est) {
      <div class="audit-backdrop" role="dialog" aria-modal="true" (click)="closeDetail()">
        <div class="audit-modal" (click)="$event.stopPropagation()">
          <header class="audit-header">
            <div>
              <h3>{{ editMode() ? 'Actualizar Establecimiento' : 'Ficha de Auditoría — Establecimiento' }}</h3>
              <span class="text-muted" style="font-size: 0.8rem;">Registro #{{ est.id }} · Gerente Propietario #{{ est.id_gerentepropietario }}</span>
            </div>
            <button type="button" class="btn btn-ghost btn-sm" (click)="closeDetail()" aria-label="Cerrar">✕</button>
          </header>

          <div class="audit-body">
            @if (!editMode()) {
              <div class="detail-grid">
                <div><span>Nombre</span><strong>{{ est.nombre }}</strong></div>
                <div><span>Estado</span><app-status-badge [status]="est.estado" /></div>
                <div><span>Tipo</span><strong>{{ getTipoNombre(est.id_tipoestablecimiento) }}</strong></div>
                <div><span>Categoría</span><strong>{{ getCatNombre(est.id_categoria) }}</strong></div>
                <div class="span-2"><span>Dirección</span><strong>{{ est.direccion }}</strong></div>
                <div><span>Teléfono / Contacto</span><strong>{{ est.contacto }}</strong></div>
                <div><span>Ubicación</span><strong style="font-family: monospace;">{{ est.coordenadas || 'No registrada' }}</strong></div>
                <div><span>Fecha de registro</span><strong>{{ est.creado_en | fechaBo }}</strong></div>
                <div><span>Fecha de aprobación</span><strong>{{ est.aprobado_en ? (est.aprobado_en | fechaBo) : '—' }}</strong></div>
                @if (est.observacion_revision) {
                  <div class="span-2"><span>Observación de revisión</span><strong>{{ est.observacion_revision }}</strong></div>
                }
              </div>

              <div class="mt-2">
                <h4 style="margin: 0 0 0.5rem; font-size: 0.88rem; color: var(--sidh-primary);">
                  Dependientes asociados ({{ getDependientes(est.id).length }})
                </h4>
                @if (getDependientes(est.id).length === 0) {
                  <p class="text-muted" style="margin: 0; font-size: 0.84rem;">No hay dependientes asignados a este establecimiento.</p>
                } @else {
                  <div class="dep-list">
                    @for (d of getDependientes(est.id); track d.id) {
                      <div class="dep-item">
                        <div>
                          <strong>{{ d.nombres }} {{ d.ap_paterno }} {{ d.ap_materno }}</strong>
                          <div class="text-muted" style="font-size: 0.78rem;">CI: {{ d.ci }} · Cel: {{ d.celular }} · {{ d.correo }}</div>
                        </div>
                        <app-status-badge [status]="d.estado ?? 'ACTIVO'" />
                      </div>
                    }
                  </div>
                }
              </div>

              <footer class="audit-footer">
                <button type="button" class="btn btn-secondary btn-sm" (click)="closeDetail()">Cerrar</button>
                <button type="button" class="btn btn-primary btn-sm" (click)="startEdit(est)">Actualizar Información</button>
              </footer>
            } @else {
              <form [formGroup]="editForm" (ngSubmit)="saveEdit()" novalidate>
                <div class="form-group">
                  <label class="form-label">Nombre <span class="req">*</span></label>
                  <input type="text" class="form-control" formControlName="nombre" />
                </div>

                <div class="grid-2">
                  <div class="form-group">
                    <label class="form-label">Tipo <span class="req">*</span></label>
                    <select class="form-select" formControlName="id_tipoestablecimiento">
                      @for (t of catalogos.tiposEstablecimiento(); track t.id) {
                        <option [ngValue]="t.id">{{ getTipoLabel(t) }}</option>
                      }
                    </select>
                  </div>
                  <div class="form-group">
                    <label class="form-label">Categoría <span class="req">*</span></label>
                    <select class="form-select" formControlName="id_categoria">
                      @for (c of categoriasFiltradas(); track c.id) {
                        <option [ngValue]="c.id">{{ getCatLabel(c) }}</option>
                      }
                    </select>
                  </div>
                </div>

                <div class="form-group">
                  <label class="form-label">Dirección <span class="req">*</span></label>
                  <input type="text" class="form-control" formControlName="direccion" />
                </div>

                <div class="grid-2">
                  <div class="form-group">
                    <label class="form-label">Contacto <span class="req">*</span></label>
                    <input type="text" class="form-control" formControlName="contacto" />
                  </div>
                  <div class="form-group">
                    <label class="form-label">Ubicación</label>
                    <div style="display: flex; gap: 0.4rem;">
                      <input type="text" class="form-control" formControlName="coordenadas" placeholder="-17.9698,-67.1145" />
                      <button type="button" class="btn btn-soft btn-sm" (click)="mapOpen.set(true)" title="Seleccionar en mapa">
                        Mapa
                      </button>
                    </div>
                  </div>
                </div>

                <footer class="audit-footer">
                  <button type="button" class="btn btn-secondary btn-sm" (click)="editMode.set(false)">Cancelar</button>
                  <button type="submit" class="btn btn-primary btn-sm" [disabled]="saving()">
                    {{ saving() ? 'Guardando...' : 'Guardar Cambios' }}
                  </button>
                </footer>
              </form>
            }
          </div>
        </div>
      </div>
    }

    @if (mapOpen()) {
      <app-map-picker-modal
        [initialCoords]="editForm.controls.coordenadas.value"
        [initialAddress]="editForm.controls.direccion.value"
        (coordsSelected)="onMapSelected($event)"
        (closed)="mapOpen.set(false)"
      />
    }
  `,
  styles: [
    `
      .audit-backdrop {
        position: fixed;
        inset: 0;
        background: rgba(15, 23, 42, 0.58);
        backdrop-filter: blur(2px);
        z-index: 9000;
        display: grid;
        place-items: center;
        padding: 1rem;
      }
      .audit-modal {
        background: var(--sidh-surface);
        border-radius: var(--radius-lg);
        width: min(640px, 100%);
        max-height: 90dvh;
        display: flex;
        flex-direction: column;
        overflow: hidden;
        box-shadow: var(--shadow-lg);
      }
      .audit-header {
        display: flex;
        align-items: flex-start;
        justify-content: space-between;
        gap: 0.75rem;
        padding: 1rem 1.25rem;
        border-bottom: 1px solid var(--sidh-border);
        h3 { margin: 0; font-size: 1.08rem; color: var(--sidh-primary); }
      }
      .audit-body {
        padding: 1.15rem 1.25rem;
        overflow-y: auto;
      }
      .detail-grid {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 0.75rem;
        background: var(--sidh-surface-muted);
        border: 1px solid var(--sidh-border);
        border-radius: var(--radius-md);
        padding: 0.9rem 1rem;

        > div {
          display: flex;
          flex-direction: column;
          gap: 0.15rem;
          &.span-2 { grid-column: span 2; }
          span { font-size: 0.74rem; color: var(--sidh-text-muted); }
          strong { font-size: 0.88rem; color: var(--sidh-text); }
        }
      }
      .dep-list {
        display: flex;
        flex-direction: column;
        gap: 0.5rem;
      }
      .dep-item {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 0.75rem;
        padding: 0.65rem 0.85rem;
        border: 1px solid var(--sidh-border);
        border-radius: var(--radius-sm);
        font-size: 0.86rem;
      }
      .audit-footer {
        display: flex;
        justify-content: flex-end;
        gap: 0.5rem;
        margin-top: 1.1rem;
        padding-top: 0.85rem;
        border-top: 1px solid var(--sidh-border);
      }
    `,
  ],
})
export class AdminEstablecimientosComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  readonly catalogos = inject(CatalogosService);
  private readonly srv = inject(EstablecimientosService);
  private readonly depSrv = inject(DependientesService);
  private readonly toast = inject(ToastService);

  readonly items = signal<Establecimiento[]>([]);
  readonly dependientes = signal<Dependiente[]>([]);
  readonly filtro = signal<EstadoEstablecimiento | undefined>('APROBADO');
  readonly searchTerm = signal('');
  readonly loading = signal(false);

  readonly selectedEst = signal<Establecimiento | null>(null);
  readonly editMode = signal(false);
  readonly saving = signal(false);
  readonly mapOpen = signal(false);
  readonly selectedTipoId = signal<number | null>(null);

  readonly getCatLabel = getCategoriaLabel;
  readonly getTipoLabel = getTipoEstablecimientoLabel;

  readonly filteredItems = computed(() => {
    const q = this.searchTerm().trim().toLowerCase();
    if (!q) return this.items();
    return this.items().filter(
      (e) =>
        e.nombre.toLowerCase().includes(q) ||
        e.direccion.toLowerCase().includes(q) ||
        e.contacto.toLowerCase().includes(q) ||
        String(e.id) === q
    );
  });

  readonly categoriasFiltradas = computed(() => {
    const tipo = this.catalogos.tiposEstablecimiento().find((t) => t.id === this.selectedTipoId());
    return filterCategoriasByTipo(this.catalogos.categorias(), tipo);
  });

  readonly editForm = this.fb.nonNullable.group({
    nombre: ['', [Validators.required]],
    direccion: ['', [Validators.required]],
    contacto: ['', [Validators.required]],
    coordenadas: [''],
    id_tipoestablecimiento: [null as number | null, [Validators.required]],
    id_categoria: [null as number | null, [Validators.required]],
  });

  ngOnInit(): void {
    this.catalogos.loadTiposEstablecimiento().subscribe();
    this.catalogos.loadCategorias().subscribe();
    this.depSrv.listar().subscribe({ next: (list) => this.dependientes.set(list) });
    this.cargar();

    this.editForm.controls.id_tipoestablecimiento.valueChanges.subscribe((val) => {
      const id = val ? Number(val) : null;
      this.selectedTipoId.set(id);
      const currentCat = this.editForm.controls.id_categoria.value;
      if (currentCat && !this.categoriasFiltradas().some((c) => c.id === Number(currentCat))) {
        this.editForm.controls.id_categoria.setValue(null);
      }
    });
  }

  filtrar(estado: EstadoEstablecimiento | undefined): void {
    this.filtro.set(estado);
    this.cargar();
  }

  cargar(): void {
    this.loading.set(true);
    this.srv.listar(this.filtro()).subscribe({
      next: (list) => {
        this.loading.set(false);
        this.items.set(list);
      },
      error: (err: HttpErrorResponse) => {
        this.loading.set(false);
        this.toast.fromHttpError(err, 'No se pudo cargar establecimientos');
      },
    });
  }

  getTipoNombre(id: number): string {
    const t = this.catalogos.tiposEstablecimiento().find((x) => x.id === id);
    return t ? getTipoEstablecimientoLabel(t) : `Tipo #${id}`;
  }

  getCatNombre(id: number): string {
    const c = this.catalogos.categorias().find((x) => x.id === id);
    return c ? getCategoriaLabel(c) : `Cat. #${id}`;
  }

  getDependientes(estId: number): Dependiente[] {
    return this.dependientes().filter((d) => d.id_establecimiento === estId);
  }

  countDependientes(estId: number): number {
    return this.getDependientes(estId).length;
  }

  openDetail(est: Establecimiento, edit: boolean): void {
    this.selectedEst.set(est);
    if (edit) {
      this.startEdit(est);
    } else {
      this.editMode.set(false);
    }
  }

  startEdit(est: Establecimiento): void {
    this.selectedTipoId.set(est.id_tipoestablecimiento);
    this.editForm.patchValue({
      nombre: est.nombre,
      direccion: est.direccion,
      contacto: est.contacto,
      coordenadas: est.coordenadas ?? '',
      id_tipoestablecimiento: est.id_tipoestablecimiento,
      id_categoria: est.id_categoria,
    });
    this.editMode.set(true);
  }

  closeDetail(): void {
    this.selectedEst.set(null);
    this.editMode.set(false);
  }

  onMapSelected(coords: string): void {
    this.editForm.controls.coordenadas.setValue(coords);
    this.mapOpen.set(false);
  }

  saveEdit(): void {
    const est = this.selectedEst();
    if (!est || this.editForm.invalid) {
      this.editForm.markAllAsTouched();
      return;
    }

    const v = this.editForm.getRawValue();
    this.saving.set(true);
    this.srv
      .actualizar(est.id, {
        nombre: v.nombre,
        direccion: v.direccion,
        contacto: v.contacto,
        coordenadas: v.coordenadas || null,
        id_categoria: Number(v.id_categoria),
        id_tipoestablecimiento: Number(v.id_tipoestablecimiento),
      })
      .subscribe({
        next: (updated) => {
          this.saving.set(false);
          this.selectedEst.set(updated);
          this.editMode.set(false);
          this.toast.success('Establecimiento actualizado', updated.nombre);
          this.cargar();
        },
        error: (err: HttpErrorResponse) => {
          this.saving.set(false);
          this.toast.fromHttpError(err, 'No se pudo actualizar el establecimiento');
        },
      });
  }
}
