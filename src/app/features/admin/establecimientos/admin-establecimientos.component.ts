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
        <h1 class="page-title">Establecimientos</h1>
        <p class="page-subtitle">Auditoría y actualización de establecimientos registrados en Oruro.</p>
      </div>
    </div>

    <!-- Panel unificado moderno (toolbar + tabla sin cajas anidadas ni scroll horizontal) -->
    <section class="data-panel">
      <div class="data-toolbar">
        <div class="segmented-tabs" role="tablist" aria-label="Filtrar por estado">
          <button type="button" [class.active]="!filtro()" (click)="filtrar(undefined)">Todos</button>
          <button type="button" [class.active]="filtro() === 'APROBADO'" (click)="filtrar('APROBADO')">Aprobados</button>
          <button type="button" [class.active]="filtro() === 'PENDIENTE'" (click)="filtrar('PENDIENTE')">Pendientes</button>
          <button type="button" [class.active]="filtro() === 'RECHAZADO'" (click)="filtrar('RECHAZADO')">Rechazados</button>
        </div>

        <div class="search-box">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/>
          </svg>
          <input
            type="search"
            [ngModel]="searchTerm()"
            (ngModelChange)="searchTerm.set($event)"
            placeholder="Buscar establecimiento, dirección o contacto..."
          />
        </div>
      </div>

      @if (loading()) {
        <div class="panel-empty">Cargando establecimientos...</div>
      } @else if (filteredItems().length === 0) {
        <div class="panel-empty">No se encontraron establecimientos para este filtro.</div>
      } @else {
        <div class="table-wrap">
          <table class="sidh-table">
            <thead>
              <tr>
                <th>Establecimiento</th>
                <th>Tipo y Categoría</th>
                <th>Dirección y Contacto</th>
                <th>Estado</th>
                <th style="text-align: right;">Acciones</th>
              </tr>
            </thead>
            <tbody>
              @for (est of filteredItems(); track est.id) {
                <tr class="clickable-row" (click)="openInspector(est)">
                  <td>
                    <div class="cell-primary">{{ est.nombre }}</div>
                    <div class="cell-sub">
                      @if (est.gerente) {
                        {{ est.gerente.nombres }} {{ est.gerente.ap_paterno }}
                      } @else {
                        Propietario #{{ est.id_gerentepropietario }}
                      }
                      · {{ countDependientes(est.id) }} dep.
                    </div>
                  </td>
                  <td>
                    <div class="cell-primary">{{ getTipoNombre(est.id_tipoestablecimiento) }}</div>
                    <div class="cell-sub">{{ getCatNombre(est.id_categoria) }}</div>
                  </td>
                  <td>
                    <div class="cell-primary">{{ est.direccion }}</div>
                    <div class="cell-sub">Tel: {{ est.contacto }}</div>
                  </td>
                  <td><app-status-badge [status]="est.estado" /></td>
                  <td style="text-align: right;" (click)="$event.stopPropagation()">
                    <button type="button" class="btn btn-secondary btn-sm" (click)="openInspector(est)">
                      Auditar / Editar
                    </button>
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      }
    </section>

    <!-- Panel Lateral Deslizable (Slide-Over Inspector) -->
    @if (selectedEst(); as est) {
      <div class="drawer-overlay" role="dialog" aria-modal="true" (click)="closeInspector()">
        <aside class="inspector-drawer" (click)="$event.stopPropagation()">
          <header class="inspector-header">
            <div>
              <div class="flex-wrap" style="gap: 0.5rem;">
                <h3>{{ est.nombre }}</h3>
                <app-status-badge [status]="est.estado" />
              </div>
              <span class="cell-sub">ID #{{ est.id }} · Registrado {{ est.creado_en | fechaBo }}</span>
            </div>
            <button type="button" class="btn btn-ghost btn-sm" (click)="closeInspector()" aria-label="Cerrar panel">✕</button>
          </header>

          <!-- Pestañas internas del inspector -->
          <div class="inspector-tabs">
            <button type="button" [class.active]="activeTab() === 'establecimiento'" (click)="activeTab.set('establecimiento')">
              Establecimiento
            </button>
            <button type="button" [class.active]="activeTab() === 'propietario'" (click)="activeTab.set('propietario')">
              Propietario
            </button>
            <button type="button" [class.active]="activeTab() === 'dependientes'" (click)="activeTab.set('dependientes')">
              Dependientes ({{ getDependientes(est.id).length }})
            </button>
          </div>

          <div class="inspector-body">
            <!-- TAB 1: ESTABLECIMIENTO (editable en el lugar) -->
            @if (activeTab() === 'establecimiento') {
              <form [formGroup]="editForm" (ngSubmit)="saveEdit()" novalidate>
                <div class="form-group">
                  <label class="form-label">Nombre del Establecimiento <span class="req">*</span></label>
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
                    <label class="form-label">Teléfono / Contacto <span class="req">*</span></label>
                    <input type="text" class="form-control" formControlName="contacto" />
                  </div>
                  <div class="form-group">
                    <label class="form-label">Ubicación</label>
                    <div style="display: flex; gap: 0.4rem;">
                      <input type="text" class="form-control" formControlName="coordenadas" placeholder="-17.9698,-67.1145" />
                      <button type="button" class="btn btn-soft btn-sm" (click)="mapOpen.set(true)" title="Abrir mapa">
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>
                      </button>
                    </div>
                  </div>
                </div>

                <div class="meta-strip">
                  <div><span>Registro</span><strong>{{ est.creado_en | fechaBo }}</strong></div>
                  <div><span>Aprobación</span><strong>{{ est.aprobado_en ? (est.aprobado_en | fechaBo) : 'Pendiente' }}</strong></div>
                  @if (est.observacion_revision) {
                    <div class="span-2"><span>Observación de revisión</span><strong>{{ est.observacion_revision }}</strong></div>
                  }
                </div>

                <div class="inspector-actions">
                  <button type="button" class="btn btn-secondary btn-sm" (click)="closeInspector()">Cancelar</button>
                  <button type="submit" class="btn btn-primary btn-sm" [disabled]="saving()">
                    {{ saving() ? 'Guardando...' : 'Guardar Cambios' }}
                  </button>
                </div>
              </form>
            }

            <!-- TAB 2: PROPIETARIO / GERENTE -->
            @if (activeTab() === 'propietario') {
              @if (est.gerente; as g) {
                <div class="meta-strip">
                  <div class="span-2"><span>Nombre completo</span><strong>{{ g.nombres }} {{ g.ap_paterno }} {{ g.ap_materno }}</strong></div>
                  <div><span>Cédula de Identidad</span><strong>{{ g.ci }}</strong></div>
                  <div><span>Celular</span><strong>{{ g.celular }}</strong></div>
                  <div class="span-2"><span>Correo electrónico</span><strong>{{ g.correo }}</strong></div>
                </div>
              } @else {
                <div class="meta-strip mb-2">
                  <div><span>ID Gerente Propietario</span><strong>#{{ est.id_gerentepropietario }}</strong></div>
                  <div><span>Estado Establecimiento</span><strong>{{ est.estado }}</strong></div>
                </div>
                <div class="alert alert-info">
                  <span>
                    El endpoint actual <code>GET /api/v1/establecimientos</code> del backend solo devuelve <code>id_gerentepropietario</code> sin los datos personales del propietario (nombres, CI, celular, correo). En cuanto el backend incluya el objeto <code>gerente</code> en la respuesta, aparecerá automáticamente completo aquí.
                  </span>
                </div>
              }
            }

            <!-- TAB 3: DEPENDIENTES -->
            @if (activeTab() === 'dependientes') {
              @if (getDependientes(est.id).length === 0) {
                <div class="panel-empty" style="padding: 1.5rem 0;">
                  Este establecimiento aún no tiene dependientes registrados.
                </div>
              } @else {
                <div class="dep-stack">
                  @for (d of getDependientes(est.id); track d.id) {
                    <div class="dep-card">
                      <div>
                        <div class="cell-primary">{{ d.nombres }} {{ d.ap_paterno }} {{ d.ap_materno }}</div>
                        <div class="cell-sub">CI: {{ d.ci }} · Cel: {{ d.celular }} · {{ d.correo }}</div>
                      </div>
                      <div class="flex-wrap" style="gap: 0.4rem;">
                        <app-status-badge [status]="d.estado ?? 'ACTIVO'" />
                        <button
                          type="button"
                          class="btn btn-secondary btn-sm"
                          (click)="toggleDependiente(d)"
                        >
                          {{ (d.estado ?? 'ACTIVO') === 'ACTIVO' ? 'Suspender' : 'Activar' }}
                        </button>
                      </div>
                    </div>
                  }
                </div>
              }
            }
          </div>
        </aside>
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
      .panel-empty {
        padding: 2.25rem 1.25rem;
        text-align: center;
        color: var(--sidh-text-muted);
        font-size: 0.88rem;
      }
      .clickable-row {
        cursor: pointer;
      }
      .cell-primary {
        font-weight: 600;
        color: var(--sidh-text);
        line-height: 1.3;
      }
      .cell-sub {
        font-size: 0.76rem;
        color: var(--sidh-text-muted);
        margin-top: 0.1rem;
      }
      .drawer-overlay {
        position: fixed;
        inset: 0;
        background: rgba(15, 23, 42, 0.45);
        backdrop-filter: blur(2px);
        z-index: 9000;
        display: flex;
        justify-content: flex-end;
      }
      .inspector-drawer {
        width: min(520px, 100vw);
        height: 100dvh;
        background: var(--sidh-surface);
        box-shadow: var(--shadow-lg);
        display: flex;
        flex-direction: column;
        overflow: hidden;
        animation: slide-in 180ms ease-out;
      }
      @keyframes slide-in {
        from { transform: translateX(24px); opacity: 0.6; }
        to { transform: translateX(0); opacity: 1; }
      }
      .inspector-header {
        display: flex;
        align-items: flex-start;
        justify-content: space-between;
        gap: 0.75rem;
        padding: 1rem 1.25rem;
        border-bottom: 1px solid var(--sidh-border);
        h3 { margin: 0; font-size: 1.05rem; color: var(--sidh-text); }
      }
      .inspector-tabs {
        display: flex;
        gap: 0.25rem;
        padding: 0 1.25rem;
        border-bottom: 1px solid var(--sidh-border);
        background: var(--sidh-surface-subtle);

        button {
          border: none;
          background: transparent;
          padding: 0.65rem 0.85rem;
          font-family: var(--font-body);
          font-size: 0.82rem;
          font-weight: 600;
          color: var(--sidh-text-muted);
          border-bottom: 2px solid transparent;
          cursor: pointer;
          transition: all var(--transition-fast);

          &:hover { color: var(--sidh-text); }
          &.active {
            color: var(--sidh-primary);
            border-bottom-color: var(--sidh-primary);
          }
        }
      }
      .inspector-body {
        flex: 1;
        overflow-y: auto;
        padding: 1.15rem 1.25rem;
      }
      .meta-strip {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 0.65rem;
        padding: 0.8rem 0.95rem;
        background: var(--sidh-surface-subtle);
        border: 1px solid var(--sidh-border);
        border-radius: var(--radius-md);

        > div {
          display: flex;
          flex-direction: column;
          &.span-2 { grid-column: span 2; }
          span { font-size: 0.72rem; color: var(--sidh-text-muted); }
          strong { font-size: 0.84rem; color: var(--sidh-text); }
        }
      }
      .inspector-actions {
        display: flex;
        justify-content: flex-end;
        gap: 0.5rem;
        margin-top: 1.15rem;
        padding-top: 0.85rem;
        border-top: 1px solid var(--sidh-border);
      }
      .dep-stack {
        display: flex;
        flex-direction: column;
        gap: 0.55rem;
      }
      .dep-card {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: space-between;
        gap: 0.65rem;
        padding: 0.75rem 0.9rem;
        border: 1px solid var(--sidh-border);
        border-radius: var(--radius-md);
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
  readonly activeTab = signal<'establecimiento' | 'propietario' | 'dependientes'>('establecimiento');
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
    this.cargarDependientes();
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

  cargarDependientes(): void {
    this.depSrv.listar().subscribe({ next: (list) => this.dependientes.set(list) });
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

  openInspector(est: Establecimiento): void {
    this.selectedEst.set(est);
    this.activeTab.set('establecimiento');
    this.selectedTipoId.set(est.id_tipoestablecimiento);
    this.editForm.patchValue({
      nombre: est.nombre,
      direccion: est.direccion,
      contacto: est.contacto,
      coordenadas: est.coordenadas ?? '',
      id_tipoestablecimiento: est.id_tipoestablecimiento,
      id_categoria: est.id_categoria,
    });

    // Consultar detalle individual por si el backend devuelve campos adicionales
    this.srv.obtenerPorId(est.id).subscribe({
      next: (full) => this.selectedEst.set(full),
    });
  }

  closeInspector(): void {
    this.selectedEst.set(null);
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
          this.toast.success('Establecimiento actualizado', updated.nombre);
          this.cargar();
        },
        error: (err: HttpErrorResponse) => {
          this.saving.set(false);
          this.toast.fromHttpError(err, 'No se pudo actualizar el establecimiento');
        },
      });
  }

  toggleDependiente(dep: Dependiente): void {
    const nuevo = (dep.estado ?? 'ACTIVO') === 'ACTIVO' ? 'SUSPENDIDO' : 'ACTIVO';
    this.depSrv.cambiarEstado(dep.id, nuevo).subscribe({
      next: () => {
        this.toast.success('Estado actualizado', `${dep.nombres} ahora está ${nuevo}.`);
        this.cargarDependientes();
      },
      error: (err: HttpErrorResponse) =>
        this.toast.fromHttpError(err, 'No se pudo cambiar el estado'),
    });
  }
}
