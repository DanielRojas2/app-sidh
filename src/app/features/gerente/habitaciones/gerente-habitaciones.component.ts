import { Component, OnInit, inject, signal } from '@angular/core';
import { FormBuilder, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';
import {
  Establecimiento,
  HabitacionBase,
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
        <h1 class="page-title">Habitaciones y Piezas</h1>
        <p class="page-subtitle">Configure las piezas de cada establecimiento para poder registrar Partes Diarias.</p>
      </div>
    </div>

    <section class="card mb-2">
      <div class="form-group" style="max-width: 420px; margin-bottom: 0;">
        <label class="form-label" for="hab-est">Establecimiento Aprobado</label>
        <select id="hab-est" class="form-select" [(ngModel)]="selectedEstId" (ngModelChange)="cargarPiezas()">
          <option [ngValue]="null">Seleccione establecimiento...</option>
          @for (est of establecimientos(); track est.id) {
            <option [ngValue]="est.id">{{ est.nombre }}</option>
          }
        </select>
      </div>
    </section>

    <div class="grid-2 mb-2">
      <!-- Asignar pieza al establecimiento -->
      <section class="card">
        <div class="card-header">
          <h2>Asignar Pieza al Establecimiento</h2>
        </div>
        <form [formGroup]="asignarForm" (ngSubmit)="asignarPieza()" novalidate>
          <div class="form-group">
            <label class="form-label">Habitación base <span class="req">*</span></label>
            <select class="form-select" formControlName="id_habitacion">
              <option [ngValue]="null">Seleccione del catálogo...</option>
              @for (h of catalogoBase(); track h.id) {
                <option [ngValue]="h.id">#{{ h.id }} — {{ h.descripcion }}</option>
              }
            </select>
          </div>
          <div class="grid-2">
            <div class="form-group">
              <label class="form-label">Nro. de Pieza <span class="req">*</span></label>
              <input type="text" class="form-control" formControlName="nro_pieza" placeholder="Ej. 101, 16, A-2" />
            </div>
            <div class="form-group">
              <label class="form-label">Descripción (opcional)</label>
              <input type="text" class="form-control" formControlName="descripcion" placeholder="Segundo piso, vista a la calle" />
            </div>
          </div>
          <button type="submit" class="btn btn-primary" [disabled]="!selectedEstId || savingAsignar()">
            {{ savingAsignar() ? 'Asignando...' : 'Asignar Pieza' }}
          </button>
        </form>
      </section>

      <!-- Crear nueva habitación base -->
      <section class="card">
        <div class="card-header">
          <h2>Crear Habitación en Catálogo Base</h2>
        </div>
        <form [formGroup]="baseForm" (ngSubmit)="crearHabitacionBase()" novalidate>
          <div class="form-group">
            <label class="form-label">Tipo de Habitación <span class="req">*</span></label>
            <select class="form-select" formControlName="id_tipohabitacion">
              <option [ngValue]="null">Seleccione tipo...</option>
              @for (t of catalogos.tiposHabitaciones(); track t.id) {
                <option [ngValue]="t.id">{{ t.tipo_habitacion }}</option>
              }
            </select>
          </div>
          <div class="form-group">
            <label class="form-label">Descripción <span class="req">*</span></label>
            <input type="text" class="form-control" formControlName="descripcion" placeholder="Ej. Habitación matrimonial con baño privado" />
          </div>
          <button type="submit" class="btn btn-soft" [disabled]="savingBase()">
            {{ savingBase() ? 'Creando...' : '+ Agregar al Catálogo' }}
          </button>
        </form>
      </section>
    </div>

    <!-- Piezas configuradas -->
    <section class="card">
      <div class="card-header">
        <h2>Piezas Configuradas ({{ piezas().length }})</h2>
      </div>
      @if (piezas().length === 0) {
        <p class="text-secondary" style="margin: 0;">Aún no hay piezas asignadas a este establecimiento.</p>
      } @else {
        <div class="table-wrap">
          <table class="sidh-table">
            <thead>
              <tr>
                <th>ID Pieza</th>
                <th>Nro. Pieza</th>
                <th>Habitación Base</th>
                <th>Descripción</th>
              </tr>
            </thead>
            <tbody>
              @for (p of piezas(); track p.id) {
                <tr>
                  <td>#{{ p.id }}</td>
                  <td><strong>{{ p.nro_pieza }}</strong></td>
                  <td>#{{ p.id_habitacion }}</td>
                  <td>{{ p.descripcion ?? '—' }}</td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      }
    </section>
  `,
})
export class GerenteHabitacionesComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  readonly catalogos = inject(CatalogosService);
  private readonly establecimientosSrv = inject(EstablecimientosService);
  private readonly habitacionesSrv = inject(HabitacionesService);
  private readonly toast = inject(ToastService);

  readonly establecimientos = signal<Establecimiento[]>([]);
  readonly catalogoBase = signal<HabitacionBase[]>([]);
  readonly piezas = signal<HabitacionEstablecimiento[]>([]);
  readonly savingAsignar = signal(false);
  readonly savingBase = signal(false);

  selectedEstId: number | null = null;

  readonly asignarForm = this.fb.nonNullable.group({
    id_habitacion: [null as number | null, [Validators.required]],
    nro_pieza: ['', [Validators.required]],
    descripcion: [''],
  });

  readonly baseForm = this.fb.nonNullable.group({
    id_tipohabitacion: [null as number | null, [Validators.required]],
    descripcion: ['', [Validators.required]],
  });

  ngOnInit(): void {
    this.catalogos.loadTiposHabitaciones().subscribe();
    this.cargarCatalogoBase();
    this.establecimientosSrv.listar('APROBADO').subscribe({
      next: (list) => {
        this.establecimientos.set(list);
        if (list.length === 1) {
          this.selectedEstId = list[0].id;
          this.cargarPiezas();
        }
      },
    });
  }

  cargarCatalogoBase(): void {
    this.habitacionesSrv.listarCatalogoBase().subscribe({
      next: (list) => this.catalogoBase.set(list),
    });
  }

  cargarPiezas(): void {
    if (!this.selectedEstId) {
      this.piezas.set([]);
      return;
    }
    this.habitacionesSrv.listarPorEstablecimiento(Number(this.selectedEstId)).subscribe({
      next: (list) => this.piezas.set(list),
      error: (err: HttpErrorResponse) =>
        this.toast.fromHttpError(err, 'No se pudieron cargar las piezas'),
    });
  }

  asignarPieza(): void {
    if (!this.selectedEstId || this.asignarForm.invalid) {
      this.asignarForm.markAllAsTouched();
      return;
    }
    this.savingAsignar.set(true);
    const v = this.asignarForm.getRawValue();
    this.habitacionesSrv
      .asignarAEstablecimiento(Number(this.selectedEstId), {
        id_habitacion: Number(v.id_habitacion),
        nro_pieza: v.nro_pieza,
        descripcion: v.descripcion || null,
      })
      .subscribe({
        next: () => {
          this.savingAsignar.set(false);
          this.asignarForm.reset();
          this.toast.success('Pieza asignada', 'La habitación ya está disponible en Partes Diarias.');
          this.cargarPiezas();
        },
        error: (err: HttpErrorResponse) => {
          this.savingAsignar.set(false);
          this.toast.fromHttpError(err, 'No se pudo asignar la pieza');
        },
      });
  }

  crearHabitacionBase(): void {
    if (this.baseForm.invalid) {
      this.baseForm.markAllAsTouched();
      return;
    }
    this.savingBase.set(true);
    const v = this.baseForm.getRawValue();
    this.habitacionesSrv
      .crearCatalogoBase({
        id_tipohabitacion: Number(v.id_tipohabitacion),
        descripcion: v.descripcion,
      })
      .subscribe({
        next: () => {
          this.savingBase.set(false);
          this.baseForm.reset();
          this.toast.success('Habitación agregada al catálogo');
          this.cargarCatalogoBase();
        },
        error: (err: HttpErrorResponse) => {
          this.savingBase.set(false);
          this.toast.fromHttpError(err, 'No se pudo crear la habitación base');
        },
      });
  }
}
