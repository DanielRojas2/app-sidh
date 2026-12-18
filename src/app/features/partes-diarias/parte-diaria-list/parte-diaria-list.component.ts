import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { Establecimiento, ParteDiaria } from '../../../core/models/sidh.models';
import { AuthService } from '../../../core/services/auth.service';
import { EstablecimientosService } from '../../../core/services/establecimientos.service';
import { PartesDiariasService } from '../../../core/services/partes-diarias.service';
import { ToastService } from '../../../core/services/toast.service';
import { StatusBadgeComponent } from '../../../shared/components/status-badge/status-badge.component';
import { FechaBoPipe } from '../../../shared/pipes/fecha-bo.pipe';

@Component({
  selector: 'app-parte-diaria-list',
  standalone: true,
  imports: [FormsModule, RouterLink, StatusBadgeComponent, FechaBoPipe],
  template: `
    <div class="page-header">
      <div>
        <h1 class="page-title">Partes Diarias</h1>
        <p class="page-subtitle">Historial de partes diarias registradas y estado de sus respaldos físicos.</p>
      </div>
      @if (auth.userRole() !== 'ADMIN') {
        <a routerLink="/partes-diarias/nueva" class="btn btn-primary">+ Nueva Parte Diaria</a>
      }
    </div>

    <section class="card mb-2">
      <div class="grid-3">
        @if (establecimientos().length > 0) {
          <div class="form-group" style="margin-bottom: 0;">
            <label class="form-label" for="f-est">Establecimiento</label>
            <select id="f-est" class="form-select" [(ngModel)]="filtroEstId" (ngModelChange)="buscar()">
              <option [ngValue]="null">Todos</option>
              @for (est of establecimientos(); track est.id) {
                <option [ngValue]="est.id">{{ est.nombre }}</option>
              }
            </select>
          </div>
        }

        <div class="form-group" style="margin-bottom: 0;">
          <label class="form-label" for="f-fecha">Fecha</label>
          <input id="f-fecha" type="date" class="form-control" [(ngModel)]="filtroFecha" (ngModelChange)="buscar()" />
        </div>

        <div class="form-group" style="margin-bottom: 0;">
          <label class="form-label" for="f-sm">Tipo</label>
          <select id="f-sm" class="form-select" [(ngModel)]="filtroSm" (ngModelChange)="buscar()">
            <option value="ALL">Todas</option>
            <option value="false">Con movimiento</option>
            <option value="true">Sin Movimiento (S/M)</option>
          </select>
        </div>
      </div>
    </section>

    <section class="card">
      @if (loading()) {
        <p class="text-secondary">Cargando partes diarias...</p>
      } @else if (partes().length === 0) {
        <p class="text-secondary" style="margin: 0;">No se encontraron partes diarias con los filtros seleccionados.</p>
      } @else {
        <div class="table-wrap">
          <table class="sidh-table">
            <thead>
              <tr>
                <th>Fecha</th>
                <th>Establecimiento</th>
                <th>Movimientos</th>
                <th>Respaldo Físico</th>
                <th>Acciones</th>
              </tr>
            </thead>
            <tbody>
              @for (parte of partes(); track parte.id) {
                <tr>
                  <td><strong>{{ parte.fecha | fechaBo }}</strong></td>
                  <td>{{ getEstNombre(parte.id_establecimiento) }}</td>
                  <td>
                    @if (parte.sin_movimiento) {
                      <app-status-badge status="SM" />
                    } @else {
                      <span>{{ parte.detalles.length }} registro(s)</span>
                    }
                  </td>
                  <td>
                    @if (parte.respaldo) {
                      <app-status-badge status="INTEGRO" />
                    } @else {
                      <app-status-badge status="PENDIENTE" />
                    }
                  </td>
                  <td>
                    <div class="flex-wrap">
                      <a
                        routerLink="/partes-diarias/resumen"
                        [queryParams]="{ establecimiento_id: parte.id_establecimiento, fecha: parte.fecha }"
                        class="btn btn-secondary btn-sm"
                      >
                        Resumen
                      </a>
                      @if (!parte.respaldo && auth.userRole() !== 'ADMIN') {
                        <label class="btn btn-soft btn-sm" style="cursor: pointer;">
                          {{ uploadingId() === parte.id ? 'Subiendo...' : 'Subir Respaldo' }}
                          <input
                            type="file"
                            accept="image/jpeg,image/png,image/webp,application/pdf"
                            style="display: none;"
                            (change)="onUploadRespaldo(parte.id, $event)"
                          />
                        </label>
                      }
                    </div>
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      }
    </section>
  `,
})
export class ParteDiariaListComponent implements OnInit {
  readonly auth = inject(AuthService);
  private readonly partesSrv = inject(PartesDiariasService);
  private readonly establecimientosSrv = inject(EstablecimientosService);
  private readonly toast = inject(ToastService);

  readonly partes = signal<ParteDiaria[]>([]);
  readonly establecimientos = signal<Establecimiento[]>([]);
  readonly loading = signal(false);
  readonly uploadingId = signal<number | null>(null);

  filtroEstId: number | null = null;
  filtroFecha = '';
  filtroSm: 'ALL' | 'true' | 'false' = 'ALL';

  ngOnInit(): void {
    if (this.auth.userRole() !== 'DEPENDIENTE') {
      this.establecimientosSrv.listar().subscribe({
        next: (list) => this.establecimientos.set(list),
      });
    }
    this.buscar();
  }

  buscar(): void {
    this.loading.set(true);
    this.partesSrv
      .listar({
        establecimiento_id: this.filtroEstId,
        fecha: this.filtroFecha || null,
        sin_movimiento: this.filtroSm === 'ALL' ? null : this.filtroSm === 'true',
      })
      .subscribe({
        next: (list) => {
          this.loading.set(false);
          this.partes.set(list);
        },
        error: (err: HttpErrorResponse) => {
          this.loading.set(false);
          this.toast.fromHttpError(err, 'No se pudo cargar el listado de partes diarias');
        },
      });
  }

  getEstNombre(id: number): string {
    return this.establecimientos().find((e) => e.id === id)?.nombre ?? `Establecimiento #${id}`;
  }

  onUploadRespaldo(parteId: number, event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;

    this.uploadingId.set(parteId);
    this.partesSrv.subirRespaldo(parteId, file).subscribe({
      next: () => {
        this.uploadingId.set(null);
        this.toast.success('Respaldo sellado', 'Archivo adjuntado correctamente.');
        this.buscar();
      },
      error: (err: HttpErrorResponse) => {
        this.uploadingId.set(null);
        this.toast.fromHttpError(err, 'No se pudo subir el respaldo');
      },
    });
  }
}
