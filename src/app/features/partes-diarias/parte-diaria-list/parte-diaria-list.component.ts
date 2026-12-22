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
        <p class="page-subtitle">Revisa tus registros guardados y sube fotos pendientes.</p>
      </div>
      @if (auth.userRole() !== 'ADMIN') {
        <a routerLink="/partes-diarias/nueva" class="btn btn-primary btn-sm">+ Nueva Parte</a>
      }
    </div>

    <section class="data-panel">
      <div class="data-toolbar">
        <div class="filters-row">
          @if (establecimientos().length > 1) {
            <select class="form-select filter-ctrl" [(ngModel)]="filtroEstId" (ngModelChange)="buscar()" aria-label="Filtrar por establecimiento">
              <option [ngValue]="null">Todos los establecimientos</option>
              @for (est of establecimientos(); track est.id) {
                <option [ngValue]="est.id">{{ est.nombre }}</option>
              }
            </select>
          }

          <input type="date" class="form-control filter-ctrl" [(ngModel)]="filtroFecha" (ngModelChange)="buscar()" aria-label="Filtrar por fecha" />

          <select class="form-select filter-ctrl" [(ngModel)]="filtroSm" (ngModelChange)="buscar()" aria-label="Filtrar por tipo">
            <option value="ALL">Todos los días</option>
            <option value="false">Con huéspedes</option>
            <option value="true">Sin huéspedes (S/M)</option>
          </select>
        </div>
      </div>

      @if (loading()) {
        <div class="empty-msg">Cargando partes diarias...</div>
      } @else if (partes().length === 0) {
        <div class="empty-msg">No se encontraron partes diarias con esos filtros.</div>
      } @else {
        <!-- Vista de tarjetas táctiles para móvil -->
        <div class="mobile-cards">
          @for (parte of partes(); track parte.id) {
            <article class="m-card">
              <div class="m-card-top">
                <div>
                  <strong>{{ parte.fecha | fechaBo }}</strong>
                  @if (establecimientos().length > 1 || auth.userRole() === 'ADMIN') {
                    <span class="m-sub">{{ getEstNombre(parte.id_establecimiento) }}</span>
                  }
                  <span class="m-sub">
                    {{ parte.sin_movimiento ? 'Sin huéspedes (S/M)' : parte.detalles.length + ' movimiento(s)' }}
                  </span>
                </div>
                <span class="photo-tag" [class.ok]="!!parte.respaldo">
                  {{ parte.respaldo ? '✓ Foto lista' : 'Falta foto' }}
                </span>
              </div>

              <div class="m-card-actions">
                <a
                  routerLink="/partes-diarias/resumen"
                  [queryParams]="{ establecimiento_id: parte.id_establecimiento, fecha: parte.fecha }"
                  class="btn btn-secondary btn-sm"
                >
                  Ver Resumen
                </a>
                @if (!parte.respaldo && auth.userRole() !== 'ADMIN') {
                  <label class="btn btn-soft btn-sm" style="cursor: pointer;">
                    {{ uploadingId() === parte.id ? 'Subiendo...' : 'Subir Foto' }}
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp,application/pdf"
                      capture="environment"
                      style="display: none;"
                      (change)="onUploadRespaldo(parte.id, $event)"
                    />
                  </label>
                }
              </div>
            </article>
          }
        </div>

        <!-- Tabla limpia para escritorio -->
        <div class="desktop-table table-wrap">
          <table class="sidh-table">
            <thead>
              <tr>
                <th>Fecha</th>
                <th>Establecimiento</th>
                <th>Movimientos</th>
                <th>Foto / Respaldo</th>
                <th style="text-align: right;">Acciones</th>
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
                    <span class="photo-tag" [class.ok]="!!parte.respaldo">
                      {{ parte.respaldo ? '✓ Foto adjunta' : 'Pendiente' }}
                    </span>
                  </td>
                  <td style="text-align: right;">
                    <div class="flex-wrap" style="justify-content: flex-end;">
                      <a
                        routerLink="/partes-diarias/resumen"
                        [queryParams]="{ establecimiento_id: parte.id_establecimiento, fecha: parte.fecha }"
                        class="btn btn-secondary btn-sm"
                      >
                        Resumen
                      </a>
                      @if (!parte.respaldo && auth.userRole() !== 'ADMIN') {
                        <label class="btn btn-soft btn-sm" style="cursor: pointer;">
                          {{ uploadingId() === parte.id ? 'Subiendo...' : 'Subir Foto' }}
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
  styles: [
    `
      .filters-row {
        display: flex;
        flex-wrap: wrap;
        gap: 0.5rem;
        width: 100%;
      }
      .filter-ctrl {
        flex: 1;
        min-width: 140px;
        min-height: 36px;
        font-size: 0.84rem;
      }
      .empty-msg {
        padding: 2rem 1rem;
        text-align: center;
        color: var(--sidh-text-muted);
        font-size: 0.88rem;
      }
      .mobile-cards {
        display: flex;
        flex-direction: column;
        @media (min-width: 768px) { display: none; }
      }
      .desktop-table {
        display: none;
        @media (min-width: 768px) { display: block; }
      }
      .m-card {
        padding: 0.9rem 1rem;
        border-bottom: 1px solid var(--sidh-border);
        display: flex;
        flex-direction: column;
        gap: 0.65rem;
        &:last-child { border-bottom: none; }
      }
      .m-card-top {
        display: flex;
        align-items: flex-start;
        justify-content: space-between;
        gap: 0.5rem;
        strong { display: block; font-size: 0.94rem; }
      }
      .m-sub {
        display: block;
        font-size: 0.78rem;
        color: var(--sidh-text-muted);
      }
      .m-card-actions {
        display: flex;
        gap: 0.5rem;
        .btn { flex: 1; }
      }
      .photo-tag {
        font-size: 0.72rem;
        font-weight: 700;
        padding: 0.2rem 0.55rem;
        border-radius: 99px;
        background: var(--sidh-warning-bg);
        color: var(--sidh-warning);
        white-space: nowrap;
        &.ok {
          background: var(--sidh-success-bg);
          color: var(--sidh-success);
        }
      }
    `,
  ],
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
        this.toast.success('Foto guardada', 'El respaldo físico se subió correctamente.');
        this.buscar();
      },
      error: (err: HttpErrorResponse) => {
        this.uploadingId.set(null);
        this.toast.fromHttpError(err, 'No se pudo subir la foto');
      },
    });
  }
}
