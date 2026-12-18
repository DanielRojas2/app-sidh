import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';
import { Establecimiento } from '../../../core/models/sidh.models';
import { CatalogosService } from '../../../core/services/catalogos.service';
import { EstablecimientosService } from '../../../core/services/establecimientos.service';
import { ToastService } from '../../../core/services/toast.service';
import {
  filterCategoriasByTipo,
  getCategoriaLabel,
  getTipoEstablecimientoLabel,
} from '../../../core/validators/sidh.validators';
import { StatusBadgeComponent } from '../../../shared/components/status-badge/status-badge.component';

@Component({
  selector: 'app-gerente-establecimientos',
  standalone: true,
  imports: [ReactiveFormsModule, StatusBadgeComponent],
  template: `
    <div class="page-header">
      <div>
        <h1 class="page-title">Mis Establecimientos</h1>
        <p class="page-subtitle">Actualice los datos de sus establecimientos o solicite el alta de uno adicional.</p>
      </div>
      <button type="button" class="btn btn-primary" (click)="openNew()">
        + Solicitar Establecimiento Adicional
      </button>
    </div>

    <div class="grid-2 mb-3">
      @for (est of establecimientos(); track est.id) {
        <article class="card">
          <div class="flex-between mb-1">
            <h3 style="margin: 0; color: var(--sidh-primary);">{{ est.nombre }}</h3>
            <app-status-badge [status]="est.estado" />
          </div>
          <p class="text-secondary" style="margin: 0.25rem 0; font-size: 0.88rem;">{{ est.direccion }}</p>
          <p class="text-muted" style="margin: 0 0 1rem; font-size: 0.82rem;">
            Contacto: {{ est.contacto }} @if (est.coordenadas) { · GPS: {{ est.coordenadas }} }
          </p>
          <button type="button" class="btn btn-secondary btn-sm" (click)="openEdit(est)">
            Editar información
          </button>
        </article>
      }
    </div>

    @if (formMode(); as mode) {
      <section class="card" style="border-top: 4px solid var(--sidh-primary);">
        <div class="card-header">
          <h2>{{ mode === 'new' ? 'Solicitar Establecimiento Adicional' : 'Editar Establecimiento' }}</h2>
          <button type="button" class="btn btn-ghost btn-sm" (click)="formMode.set(null)">Cerrar</button>
        </div>

        <form [formGroup]="form" (ngSubmit)="save()" novalidate>
          <div class="grid-2">
            <div class="form-group">
              <label class="form-label">Nombre <span class="req">*</span></label>
              <input type="text" class="form-control" formControlName="nombre" />
            </div>
            <div class="form-group">
              <label class="form-label">Contacto <span class="req">*</span></label>
              <input type="text" class="form-control" formControlName="contacto" />
            </div>
          </div>

          <div class="grid-2">
            <div class="form-group">
              <label class="form-label">Tipo de Establecimiento <span class="req">*</span></label>
              <select class="form-select" formControlName="id_tipoestablecimiento">
                <option [ngValue]="null">Seleccione...</option>
                @for (t of catalogos.tiposEstablecimiento(); track t.id) {
                  <option [ngValue]="t.id">{{ getTipoLabel(t) }}</option>
                }
              </select>
            </div>
            <div class="form-group">
              <label class="form-label">Categoría <span class="req">*</span></label>
              <select class="form-select" formControlName="id_categoria">
                <option [ngValue]="null">Seleccione...</option>
                @for (c of categoriasFiltradas(); track c.id) {
                  <option [ngValue]="c.id">{{ getCatLabel(c) }}</option>
                }
              </select>
            </div>
          </div>

          <div class="grid-2">
            <div class="form-group">
              <label class="form-label">Dirección <span class="req">*</span></label>
              <input type="text" class="form-control" formControlName="direccion" />
            </div>
            <div class="form-group">
              <label class="form-label">Coordenadas (opcional)</label>
              <input type="text" class="form-control" formControlName="coordenadas" placeholder="-17.9698,-67.1145" />
            </div>
          </div>

          <div class="flex-wrap" style="justify-content: flex-end;">
            <button type="button" class="btn btn-secondary" (click)="formMode.set(null)">Cancelar</button>
            <button type="submit" class="btn btn-primary" [disabled]="saving()">
              {{ saving() ? 'Guardando...' : (mode === 'new' ? 'Enviar Solicitud' : 'Guardar Cambios') }}
            </button>
          </div>
        </form>
      </section>
    }
  `,
})
export class GerenteEstablecimientosComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  readonly catalogos = inject(CatalogosService);
  private readonly srv = inject(EstablecimientosService);
  private readonly toast = inject(ToastService);

  readonly establecimientos = signal<Establecimiento[]>([]);
  readonly formMode = signal<'new' | 'edit' | null>(null);
  readonly editingId = signal<number | null>(null);
  readonly saving = signal(false);
  readonly selectedTipoId = signal<number | null>(null);

  readonly getCatLabel = getCategoriaLabel;
  readonly getTipoLabel = getTipoEstablecimientoLabel;

  readonly categoriasFiltradas = computed(() => {
    const tipo = this.catalogos.tiposEstablecimiento().find((t) => t.id === this.selectedTipoId());
    return filterCategoriasByTipo(this.catalogos.categorias(), tipo);
  });

  readonly form = this.fb.nonNullable.group({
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
    this.cargar();

    this.form.controls.id_tipoestablecimiento.valueChanges.subscribe((val) => {
      this.selectedTipoId.set(val ? Number(val) : null);
    });
  }

  cargar(): void {
    this.srv.listar().subscribe({ next: (l) => this.establecimientos.set(l) });
  }

  openNew(): void {
    this.editingId.set(null);
    this.form.reset();
    this.formMode.set('new');
  }

  openEdit(est: Establecimiento): void {
    this.editingId.set(est.id);
    this.selectedTipoId.set(est.id_tipoestablecimiento);
    this.form.patchValue({
      nombre: est.nombre,
      direccion: est.direccion,
      contacto: est.contacto,
      coordenadas: est.coordenadas ?? '',
      id_tipoestablecimiento: est.id_tipoestablecimiento,
      id_categoria: est.id_categoria,
    });
    this.formMode.set('edit');
  }

  save(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const v = this.form.getRawValue();
    const dto = {
      nombre: v.nombre,
      direccion: v.direccion,
      contacto: v.contacto,
      coordenadas: v.coordenadas || null,
      id_categoria: Number(v.id_categoria),
      id_tipoestablecimiento: Number(v.id_tipoestablecimiento),
    };

    this.saving.set(true);
    const req$ =
      this.formMode() === 'edit' && this.editingId()
        ? this.srv.actualizar(this.editingId()!, dto)
        : this.srv.solicitarAdicional(dto);

    req$.subscribe({
      next: () => {
        this.saving.set(false);
        this.formMode.set(null);
        this.toast.success(
          this.formMode() === 'edit' ? 'Establecimiento actualizado' : 'Solicitud enviada',
          'Los cambios se registraron correctamente.'
        );
        this.cargar();
      },
      error: (err: HttpErrorResponse) => {
        this.saving.set(false);
        this.toast.fromHttpError(err, 'No se pudo guardar el establecimiento');
      },
    });
  }
}
