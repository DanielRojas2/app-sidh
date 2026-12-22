import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormBuilder, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';
import {
  Establecimiento,
  HabitacionEstablecimiento,
} from '../../../core/models/sidh.models';
import { CatalogosService } from '../../../core/services/catalogos.service';
import { EstablecimientosService } from '../../../core/services/establecimientos.service';
import { HabitacionesService } from '../../../core/services/habitaciones.service';
import { ToastService } from '../../../core/services/toast.service';

@Component({
  selector: 'app-gerente-habitaciones',
  standalone: true,
  imports: [ReactiveFormsModule, FormsModule],
  template: `
    <div class="page-header">
      <div>
        <h1 class="page-title">Mis Habitaciones</h1>
        <p class="page-subtitle">Registra las piezas de tu establecimiento una por una o varias a la vez.</p>
      </div>
      <button type="button" class="btn btn-primary btn-sm" (click)="toggleAddForm()">
        {{ showAddForm() ? 'Cerrar' : '+ Agregar Piezas' }}
      </button>
    </div>

    @if (establecimientos().length > 1) {
      <section class="card mb-2">
        <div class="form-group" style="margin-bottom: 0;">
          <label class="form-label" for="hab-est">Elige tu establecimiento</label>
          <select id="hab-est" class="form-select" [(ngModel)]="selectedEstId" (ngModelChange)="cargarPiezas()">
            <option [ngValue]="null">Seleccione...</option>
            @for (est of establecimientos(); track est.id) {
              <option [ngValue]="est.id">{{ est.nombre }}</option>
            }
          </select>
        </div>
      </section>
    }

    <!-- Formulario de creación (Lote o Individual) -->
    @if (showAddForm()) {
      <section class="card mb-2" style="border-top: 3px solid var(--sidh-primary);">
        <div class="card-header" style="margin-bottom: 0.85rem;">
          <div class="segmented-tabs" role="tablist">
            <button type="button" [class.active]="addMode() === 'lote'" (click)="addMode.set('lote')">
              Varias a la vez
            </button>
            <button type="button" [class.active]="addMode() === 'single'" (click)="addMode.set('single')">
              Una sola pieza
            </button>
          </div>
          <button type="button" class="btn btn-ghost btn-sm" (click)="showNewTipo.set(!showNewTipo())">
            {{ showNewTipo() ? 'Cancelar nuevo tipo' : '+ Nuevo tipo' }}
          </button>
        </div>

        <!-- Mini formulario opcional para crear un TipoHabitacion nuevo -->
        @if (showNewTipo()) {
          <div class="new-tipo-box mb-2">
            <div class="grid-2">
              <div class="form-group" style="margin-bottom: 0;">
                <label class="form-label">Nombre del nuevo tipo <span class="req">*</span></label>
                <input type="text" class="form-control" [(ngModel)]="nuevoTipoNombre" placeholder="Ej. Suite Ejecutiva" />
              </div>
              <div class="form-group" style="margin-bottom: 0;">
                <label class="form-label">Descripción (opcional)</label>
                <input type="text" class="form-control" [(ngModel)]="nuevoTipoDesc" placeholder="Ej. Con jacuzzi" />
              </div>
            </div>
            <div class="mt-1" style="display: flex; justify-content: flex-end;">
              <button type="button" class="btn btn-soft btn-sm" (click)="crearNuevoTipo()" [disabled]="savingTipo()">
                {{ savingTipo() ? 'Guardando...' : 'Guardar tipo de habitación' }}
              </button>
            </div>
          </div>
        }

        @if (addMode() === 'lote') {
          <form [formGroup]="loteForm" (ngSubmit)="guardarLote()" novalidate>
            <div class="grid-3">
              <div class="form-group">
                <label class="form-label">Tipo de habitación <span class="req">*</span></label>
                <select class="form-select" formControlName="id_tipohabitacion" (ngModelChange)="onTipoChangedLote($event)">
                  <option [ngValue]="null">Elige el tipo...</option>
                  @for (t of catalogos.tiposHabitaciones(); track t.id) {
                    <option [ngValue]="t.id">{{ t.tipo_habitacion }}</option>
                  }
                </select>
              </div>
              <div class="form-group">
                <label class="form-label">Capacidad (personas) <span class="req">*</span></label>
                <input type="number" min="1" max="50" class="form-control" formControlName="capacidad_maxima" />
              </div>
              <div class="form-group">
                <label class="form-label">Descripción común (opcional)</label>
                <input type="text" class="form-control" formControlName="descripcion" placeholder="Ej. Primer piso" />
              </div>
            </div>

            <!-- Generador rápido de rango numérico (ej. 101 al 105) -->
            <div class="range-helper mb-2">
              <span class="range-label">Rango rápido:</span>
              <input type="number" class="range-input" [(ngModel)]="rangoDesde" [ngModelOptions]="{ standalone: true }" placeholder="101" />
              <span>al</span>
              <input type="number" class="range-input" [(ngModel)]="rangoHasta" [ngModelOptions]="{ standalone: true }" placeholder="105" />
              <button type="button" class="btn btn-soft btn-sm" (click)="generarRango()">Generar</button>
            </div>

            <div class="form-group">
              <label class="form-label">Números de pieza (separados por coma o espacio) <span class="req">*</span></label>
              <input
                type="text"
                class="form-control"
                formControlName="nros_texto"
                placeholder="Ej. 101, 102, 103"
              />
            </div>

            @if (previewLote().length > 0) {
              <div class="chips-preview mb-2">
                <span class="preview-title">Se crearán {{ previewLote().length }} pieza(s):</span>
                <div class="chips-wrap">
                  @for (n of previewLote(); track n) {
                    <span class="pieza-chip">{{ n }}</span>
                  }
                </div>
              </div>
            }

            <button type="submit" class="btn btn-primary btn-block" [disabled]="!selectedEstId || saving()">
              {{ saving() ? 'Guardando piezas...' : 'Guardar ' + (previewLote().length || '') + ' Pieza(s)' }}
            </button>
          </form>
        } @else {
          <form [formGroup]="singleForm" (ngSubmit)="guardarIndividual()" novalidate>
            <div class="grid-3">
              <div class="form-group">
                <label class="form-label">Tipo de habitación <span class="req">*</span></label>
                <select class="form-select" formControlName="id_tipohabitacion" (ngModelChange)="onTipoChangedSingle($event)">
                  <option [ngValue]="null">Elige el tipo...</option>
                  @for (t of catalogos.tiposHabitaciones(); track t.id) {
                    <option [ngValue]="t.id">{{ t.tipo_habitacion }}</option>
                  }
                </select>
              </div>
              <div class="form-group">
                <label class="form-label">Número de pieza <span class="req">*</span></label>
                <input type="text" class="form-control" formControlName="nro_pieza" placeholder="Ej. 101, 16, A-2" />
              </div>
              <div class="form-group">
                <label class="form-label">Capacidad (personas) <span class="req">*</span></label>
                <input type="number" min="1" max="50" class="form-control" formControlName="capacidad_maxima" />
              </div>
            </div>

            <div class="form-group">
              <label class="form-label">Descripción (opcional)</label>
              <input type="text" class="form-control" formControlName="descripcion" placeholder="Ej. Primer piso, baño privado" />
            </div>

            <button type="submit" class="btn btn-primary btn-block" [disabled]="!selectedEstId || saving()">
              {{ saving() ? 'Guardando...' : 'Guardar Pieza' }}
            </button>
          </form>
        }
      </section>
    }

    <!-- Listado de piezas en tarjetas amigables con Editar y Eliminar -->
    <section class="data-panel">
      <div class="data-toolbar">
        <strong style="font-size: 0.9rem;">Piezas registradas ({{ piezas().length }})</strong>
        @if (piezas().length > 0) {
          <span class="text-muted" style="font-size: 0.78rem;">Ordenadas por número de pieza</span>
        }
      </div>

      @if (loading()) {
        <div class="empty-msg">Cargando habitaciones...</div>
      } @else if (piezas().length === 0) {
        <div class="empty-msg">
          Aún no agregaste habitaciones. Toca <strong>"+ Agregar Piezas"</strong> para empezar.
        </div>
      } @else {
        <div class="rooms-grid">
          @for (p of piezas(); track p.id) {
            <article class="room-tile">
              <div class="room-top">
                <span class="room-number">Pieza {{ p.nro_pieza }}</span>
                <span class="room-type-pill">{{ getTipoNombre(p) }}</span>
              </div>
              <div class="room-meta-row">
                <span class="cap-badge">Capacidad: {{ p.ocupantes_actuales ?? 0 }}/{{ p.capacidad_maxima ?? 1 }} pers.</span>
                <span class="state-pill" [class.occ]="p.estado === 'OCUPADA'">
                  {{ p.estado === 'OCUPADA' ? 'Ocupada' : 'Libre' }}
                </span>
              </div>
              @if (p.descripcion) {
                <span class="room-note">{{ p.descripcion }}</span>
              }
              <div class="room-actions">
                <button type="button" class="btn btn-secondary btn-sm" (click)="openEdit(p)">Editar</button>
                <button
                  type="button"
                  class="btn btn-ghost btn-sm text-danger"
                  [disabled]="p.estado === 'OCUPADA'"
                  [title]="p.estado === 'OCUPADA' ? 'No se puede eliminar una habitación ocupada' : 'Eliminar pieza'"
                  (click)="confirmDelete.set(p)"
                >
                  Eliminar
                </button>
              </div>
            </article>
          }
        </div>
      }
    </section>

    <!-- Modal de Edición -->
    @if (editingPieza(); as ep) {
      <div class="modal-backdrop" role="dialog" aria-modal="true" (click)="editingPieza.set(null)">
        <div class="modal-card" (click)="$event.stopPropagation()">
          <div class="flex-between mb-1">
            <h3 style="margin: 0; color: var(--sidh-primary);">Editar Pieza {{ ep.nro_pieza }}</h3>
            <button type="button" class="btn btn-ghost btn-sm" (click)="editingPieza.set(null)">✕</button>
          </div>

          <form [formGroup]="editForm" (ngSubmit)="guardarEdicion()" novalidate>
            <div class="form-group">
              <label class="form-label">Tipo de habitación <span class="req">*</span></label>
              <select class="form-select" formControlName="id_tipohabitacion">
                @for (t of catalogos.tiposHabitaciones(); track t.id) {
                  <option [ngValue]="t.id">{{ t.tipo_habitacion }}</option>
                }
              </select>
            </div>
            <div class="grid-2">
              <div class="form-group">
                <label class="form-label">Número de pieza <span class="req">*</span></label>
                <input type="text" class="form-control" formControlName="nro_pieza" />
              </div>
              <div class="form-group">
                <label class="form-label">Capacidad (personas) <span class="req">*</span></label>
                <input type="number" min="1" max="50" class="form-control" formControlName="capacidad_maxima" />
              </div>
            </div>
            <div class="form-group">
              <label class="form-label">Descripción</label>
              <input type="text" class="form-control" formControlName="descripcion" />
            </div>
            <div class="flex-wrap" style="justify-content: flex-end;">
              <button type="button" class="btn btn-secondary btn-sm" (click)="editingPieza.set(null)">Cancelar</button>
              <button type="submit" class="btn btn-primary btn-sm" [disabled]="saving()">
                {{ saving() ? 'Guardando...' : 'Guardar Cambios' }}
              </button>
            </div>
          </form>
        </div>
      </div>
    }

    <!-- Modal de Confirmación de Eliminación -->
    @if (confirmDelete(); as target) {
      <div class="modal-backdrop" role="dialog" aria-modal="true" (click)="confirmDelete.set(null)">
        <div class="modal-card" (click)="$event.stopPropagation()">
          <h3 style="margin: 0 0 0.4rem; color: var(--sidh-danger);">¿Eliminar Pieza {{ target.nro_pieza }}?</h3>
          <p class="text-secondary" style="margin: 0 0 1rem; font-size: 0.88rem;">
            Esta acción quitará la pieza <strong>{{ target.nro_pieza }}</strong> ({{ getTipoNombre(target) }}) de tu establecimiento.
          </p>
          <div class="flex-wrap" style="justify-content: flex-end;">
            <button type="button" class="btn btn-secondary btn-sm" (click)="confirmDelete.set(null)">Cancelar</button>
            <button type="button" class="btn btn-danger btn-sm" (click)="eliminarPieza(target)" [disabled]="deleting()">
              {{ deleting() ? 'Eliminando...' : 'Sí, eliminar' }}
            </button>
          </div>
        </div>
      </div>
    }
  `,
  styles: [
    `
      .new-tipo-box {
        padding: 0.85rem;
        border-radius: var(--radius-md);
        background: var(--sidh-surface-subtle);
        border: 1px dashed var(--sidh-primary-border);
      }
      .range-helper {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 0.45rem;
        padding: 0.65rem 0.8rem;
        background: var(--sidh-surface-subtle);
        border: 1px solid var(--sidh-border);
        border-radius: var(--radius-md);
        font-size: 0.82rem;
      }
      .range-label {
        font-weight: 600;
        color: var(--sidh-text-secondary);
      }
      .range-input {
        width: 74px;
        height: 32px;
        padding: 0.2rem 0.5rem;
        border: 1px solid var(--sidh-border-strong);
        border-radius: var(--radius-sm);
        font-size: 0.84rem;
        text-align: center;
      }
      .chips-preview {
        padding: 0.65rem 0.8rem;
        background: var(--sidh-primary-soft);
        border: 1px solid var(--sidh-primary-border);
        border-radius: var(--radius-md);
      }
      .preview-title {
        display: block;
        font-size: 0.76rem;
        font-weight: 600;
        color: var(--sidh-primary);
        margin-bottom: 0.4rem;
      }
      .chips-wrap {
        display: flex;
        flex-wrap: wrap;
        gap: 0.35rem;
      }
      .pieza-chip {
        padding: 0.16rem 0.55rem;
        border-radius: 99px;
        background: #fff;
        border: 1px solid var(--sidh-primary-border);
        color: var(--sidh-primary);
        font-size: 0.78rem;
        font-weight: 700;
      }
      .empty-msg {
        padding: 2rem 1rem;
        text-align: center;
        color: var(--sidh-text-muted);
        font-size: 0.88rem;
      }
      .rooms-grid {
        display: grid;
        grid-template-columns: 1fr;
        gap: 0.7rem;
        padding: 1rem;

        @media (min-width: 520px) {
          grid-template-columns: repeat(2, minmax(0, 1fr));
        }
        @media (min-width: 960px) {
          grid-template-columns: repeat(3, minmax(0, 1fr));
        }
      }
      .room-tile {
        background: var(--sidh-surface-subtle);
        border: 1px solid var(--sidh-border);
        border-radius: var(--radius-md);
        padding: 0.85rem;
        display: flex;
        flex-direction: column;
        gap: 0.4rem;
      }
      .room-top {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 0.5rem;
      }
      .room-number {
        font-family: var(--font-display);
        font-weight: 800;
        font-size: 1rem;
        color: var(--sidh-text);
      }
      .room-type-pill {
        font-size: 0.72rem;
        font-weight: 700;
        padding: 0.16rem 0.55rem;
        border-radius: 99px;
        background: var(--sidh-primary-soft);
        color: var(--sidh-primary);
      }
      .room-meta-row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 0.4rem;
      }
      .cap-badge {
        font-size: 0.75rem;
        font-weight: 600;
        color: var(--sidh-text-secondary);
      }
      .state-pill {
        font-size: 0.7rem;
        font-weight: 700;
        padding: 0.14rem 0.5rem;
        border-radius: 99px;
        background: var(--sidh-success-bg);
        color: var(--sidh-success);
        &.occ {
          background: var(--sidh-warning-bg);
          color: var(--sidh-warning);
        }
      }
      .room-note {
        font-size: 0.78rem;
        color: var(--sidh-text-muted);
      }
      .room-actions {
        display: flex;
        gap: 0.4rem;
        margin-top: auto;
        padding-top: 0.45rem;
        border-top: 1px solid var(--sidh-border);
        .btn { flex: 1; }
      }
      .modal-backdrop {
        position: fixed;
        inset: 0;
        background: rgba(15, 23, 42, 0.52);
        backdrop-filter: blur(2px);
        z-index: 9000;
        display: grid;
        place-items: center;
        padding: 1rem;
      }
      .modal-card {
        background: var(--sidh-surface);
        border-radius: var(--radius-lg);
        padding: 1.25rem;
        width: min(440px, 100%);
        box-shadow: var(--shadow-lg);
      }
    `,
  ],
})
export class GerenteHabitacionesComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  readonly catalogos = inject(CatalogosService);
  private readonly establecimientosSrv = inject(EstablecimientosService);
  private readonly habitacionesSrv = inject(HabitacionesService);
  private readonly toast = inject(ToastService);

  readonly establecimientos = signal<Establecimiento[]>([]);
  readonly piezas = signal<HabitacionEstablecimiento[]>([]);
  readonly loading = signal(false);

  readonly showAddForm = signal(false);
  readonly addMode = signal<'lote' | 'single'>('lote');
  readonly showNewTipo = signal(false);
  readonly saving = signal(false);
  readonly savingTipo = signal(false);
  readonly deleting = signal(false);

  readonly editingPieza = signal<HabitacionEstablecimiento | null>(null);
  readonly confirmDelete = signal<HabitacionEstablecimiento | null>(null);
  readonly loteTextoSignal = signal('');

  selectedEstId: number | null = null;
  rangoDesde: number | null = 101;
  rangoHasta: number | null = 105;
  nuevoTipoNombre = '';
  nuevoTipoDesc = '';

  readonly previewLote = computed(() => {
    const raw = this.loteTextoSignal();
    const tokens = raw
      .split(/[\s,;]+/)
      .map((s) => s.trim())
      .filter((s) => s.length > 0);
    return [...new Set(tokens)];
  });

  readonly loteForm = this.fb.nonNullable.group({
    id_tipohabitacion: [null as number | null, [Validators.required]],
    capacidad_maxima: [1, [Validators.required, Validators.min(1), Validators.max(50)]],
    nros_texto: ['', [Validators.required]],
    descripcion: [''],
  });

  readonly singleForm = this.fb.nonNullable.group({
    id_tipohabitacion: [null as number | null, [Validators.required]],
    nro_pieza: ['', [Validators.required]],
    capacidad_maxima: [1, [Validators.required, Validators.min(1), Validators.max(50)]],
    descripcion: [''],
  });

  readonly editForm = this.fb.nonNullable.group({
    id_tipohabitacion: [null as number | null, [Validators.required]],
    nro_pieza: ['', [Validators.required]],
    capacidad_maxima: [1, [Validators.required, Validators.min(1), Validators.max(50)]],
    descripcion: [''],
  });

  ngOnInit(): void {
    this.catalogos.loadTiposHabitaciones().subscribe();
    this.loteForm.controls.nros_texto.valueChanges.subscribe((v) =>
      this.loteTextoSignal.set(v ?? '')
    );

    this.establecimientosSrv.listar('APROBADO').subscribe({
      next: (list) => {
        this.establecimientos.set(list);
        if (list.length >= 1) {
          this.selectedEstId = list[0].id;
          this.cargarPiezas();
        }
      },
    });
  }

  toggleAddForm(): void {
    this.showAddForm.update((v) => !v);
  }

  cargarPiezas(): void {
    if (!this.selectedEstId) {
      this.piezas.set([]);
      return;
    }
    this.loading.set(true);
    this.habitacionesSrv.listarPorEstablecimiento(Number(this.selectedEstId)).subscribe({
      next: (list) => {
        this.loading.set(false);
        this.piezas.set(list);
      },
      error: (err: HttpErrorResponse) => {
        this.loading.set(false);
        this.toast.fromHttpError(err, 'No se pudieron cargar las habitaciones');
      },
    });
  }

  getTipoNombre(p: HabitacionEstablecimiento): string {
    if (p.tipo_habitacion?.tipo_habitacion) {
      return p.tipo_habitacion.tipo_habitacion;
    }
    return (
      this.catalogos.tiposHabitaciones().find((t) => t.id === p.id_tipohabitacion)
        ?.tipo_habitacion ?? 'Habitación'
    );
  }

  onTipoChangedLote(tipoId: number | null): void {
    this.loteForm.controls.capacidad_maxima.setValue(this.suggestCapacidad(tipoId));
  }

  onTipoChangedSingle(tipoId: number | null): void {
    this.singleForm.controls.capacidad_maxima.setValue(this.suggestCapacidad(tipoId));
  }

  private suggestCapacidad(tipoId: number | null): number {
    if (!tipoId) return 1;
    const label = (
      this.catalogos.tiposHabitaciones().find((t) => t.id === Number(tipoId))?.tipo_habitacion ?? ''
    ).toLowerCase();
    if (label.includes('cuádruple') || label.includes('cuadruple') || label.includes('familiar')) return 4;
    if (label.includes('triple')) return 3;
    if (label.includes('doble') || label.includes('matrimonial') || label.includes('suite')) return 2;
    if (label.includes('múltiple') || label.includes('multiple')) return 4;
    return 1;
  }

  generarRango(): void {
    const desde = Number(this.rangoDesde);
    const hasta = Number(this.rangoHasta);
    if (Number.isNaN(desde) || Number.isNaN(hasta) || hasta < desde) {
      this.toast.warning('Rango inválido', 'El número final debe ser mayor o igual al inicial.');
      return;
    }
    if (hasta - desde > 50) {
      this.toast.warning('Rango muy grande', 'Puedes generar hasta 50 piezas por lote.');
      return;
    }
    const nums: string[] = [];
    for (let i = desde; i <= hasta; i++) {
      nums.push(String(i));
    }
    this.loteForm.controls.nros_texto.setValue(nums.join(', '));
  }

  crearNuevoTipo(): void {
    if (!this.nuevoTipoNombre.trim()) {
      this.toast.warning('Nombre requerido', 'Escribe el nombre del tipo de habitación.');
      return;
    }
    this.savingTipo.set(true);
    this.catalogos
      .createTipoHabitacion({
        tipo_habitacion: this.nuevoTipoNombre,
        descripcion: this.nuevoTipoDesc || null,
      })
      .subscribe({
        next: (created) => {
          this.savingTipo.set(false);
          this.nuevoTipoNombre = '';
          this.nuevoTipoDesc = '';
          this.showNewTipo.set(false);
          this.loteForm.controls.id_tipohabitacion.setValue(created.id);
          this.singleForm.controls.id_tipohabitacion.setValue(created.id);
          this.toast.success('Tipo creado', created.tipo_habitacion);
        },
        error: (err: HttpErrorResponse) => {
          this.savingTipo.set(false);
          this.toast.fromHttpError(err, 'No se pudo crear el tipo de habitación');
        },
      });
  }

  guardarLote(): void {
    if (!this.selectedEstId || this.loteForm.invalid || this.previewLote().length === 0) {
      this.loteForm.markAllAsTouched();
      this.toast.warning('Datos incompletos', 'Elige un tipo e ingresa al menos un número de pieza.');
      return;
    }

    const v = this.loteForm.getRawValue();
    this.saving.set(true);
    this.habitacionesSrv
      .crearLote(Number(this.selectedEstId), {
        id_tipohabitacion: Number(v.id_tipohabitacion),
        nros_pieza: this.previewLote(),
        capacidad_maxima: Number(v.capacidad_maxima),
        descripcion: v.descripcion || null,
      })
      .subscribe({
        next: (created) => {
          this.saving.set(false);
          this.loteForm.reset();
          this.loteTextoSignal.set('');
          this.showAddForm.set(false);
          this.toast.success(
            `${created.length} pieza(s) registradas`,
            'Ya están disponibles para tus Partes Diarias.'
          );
          this.cargarPiezas();
        },
        error: (err: HttpErrorResponse) => {
          this.saving.set(false);
          this.toast.fromHttpError(err, 'No se pudieron registrar las piezas');
        },
      });
  }

  guardarIndividual(): void {
    if (!this.selectedEstId || this.singleForm.invalid) {
      this.singleForm.markAllAsTouched();
      return;
    }

    const v = this.singleForm.getRawValue();
    this.saving.set(true);
    this.habitacionesSrv
      .crearIndividual(Number(this.selectedEstId), {
        id_tipohabitacion: Number(v.id_tipohabitacion),
        nro_pieza: v.nro_pieza,
        capacidad_maxima: Number(v.capacidad_maxima),
        descripcion: v.descripcion || null,
      })
      .subscribe({
        next: (created) => {
          this.saving.set(false);
          this.singleForm.reset();
          this.showAddForm.set(false);
          this.toast.success(`Pieza ${created.nro_pieza} registrada`);
          this.cargarPiezas();
        },
        error: (err: HttpErrorResponse) => {
          this.saving.set(false);
          this.toast.fromHttpError(err, 'No se pudo registrar la pieza');
        },
      });
  }

  openEdit(p: HabitacionEstablecimiento): void {
    this.editingPieza.set(p);
    this.editForm.patchValue({
      id_tipohabitacion: p.id_tipohabitacion,
      nro_pieza: p.nro_pieza,
      capacidad_maxima: p.capacidad_maxima ?? 1,
      descripcion: p.descripcion ?? '',
    });
  }

  guardarEdicion(): void {
    const ep = this.editingPieza();
    if (!ep || this.editForm.invalid) {
      this.editForm.markAllAsTouched();
      return;
    }

    const v = this.editForm.getRawValue();
    this.saving.set(true);
    this.habitacionesSrv
      .actualizar(ep.id, {
        id_tipohabitacion: Number(v.id_tipohabitacion),
        nro_pieza: v.nro_pieza,
        capacidad_maxima: Number(v.capacidad_maxima),
        descripcion: v.descripcion || null,
      })
      .subscribe({
        next: () => {
          this.saving.set(false);
          this.editingPieza.set(null);
          this.toast.success('Pieza actualizada');
          this.cargarPiezas();
        },
        error: (err: HttpErrorResponse) => {
          this.saving.set(false);
          this.toast.fromHttpError(err, 'No se pudo actualizar la pieza');
        },
      });
  }

  eliminarPieza(p: HabitacionEstablecimiento): void {
    this.deleting.set(true);
    this.habitacionesSrv.eliminar(p.id).subscribe({
      next: () => {
        this.deleting.set(false);
        this.confirmDelete.set(null);
        this.toast.success(`Pieza ${p.nro_pieza} eliminada`);
        this.cargarPiezas();
      },
      error: (err: HttpErrorResponse) => {
        this.deleting.set(false);
        this.toast.fromHttpError(err, 'No se pudo eliminar la pieza');
      },
    });
  }
}
