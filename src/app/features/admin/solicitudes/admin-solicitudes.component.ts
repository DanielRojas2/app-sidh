import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';
import { Establecimiento, EstadoEstablecimiento } from '../../../core/models/sidh.models';
import { SolicitudesService } from '../../../core/services/solicitudes.service';
import { ToastService } from '../../../core/services/toast.service';
import { StatusBadgeComponent } from '../../../shared/components/status-badge/status-badge.component';
import { FechaBoPipe } from '../../../shared/pipes/fecha-bo.pipe';

@Component({
  selector: 'app-admin-solicitudes',
  standalone: true,
  imports: [FormsModule, StatusBadgeComponent, FechaBoPipe],
  template: `
    <div class="page-header">
      <div>
        <h1 class="page-title">Solicitudes</h1>
        <p class="page-subtitle">Revisión y habilitación de establecimientos y gerentes.</p>
      </div>
    </div>

    <section class="data-panel">
      <div class="data-toolbar">
        <div class="segmented-tabs" role="tablist">
          @for (est of estados; track est) {
            <button
              type="button"
              [class.active]="estadoFiltro() === est"
              (click)="cambiarFiltro(est)"
            >
              {{ est }}
            </button>
          }
        </div>
      </div>

      @if (loading()) {
        <div style="padding: 2rem; text-align: center; color: var(--sidh-text-muted); font-size: 0.88rem;">Cargando solicitudes...</div>
      } @else if (solicitudes().length === 0) {
        <div style="padding: 2rem; text-align: center; color: var(--sidh-text-muted); font-size: 0.88rem;">No hay solicitudes en estado {{ estadoFiltro() }}.</div>
      } @else {
        <div class="table-wrap">
          <table class="sidh-table">
            <thead>
              <tr>
                <th>Establecimiento</th>
                <th>Dirección y Contacto</th>
                <th>Fecha Registro</th>
                <th>Estado</th>
                <th style="text-align: right;">Acciones</th>
              </tr>
            </thead>
            <tbody>
              @for (item of solicitudes(); track item.id) {
                <tr>
                  <td>
                    <strong>{{ item.nombre }}</strong>
                    @if (item.observacion_revision) {
                      <div class="text-muted" style="font-size: 0.76rem;">Obs: {{ item.observacion_revision }}</div>
                    }
                  </td>
                  <td>
                    <div>{{ item.direccion }}</div>
                    <small class="text-muted">Tel: {{ item.contacto }}</small>
                  </td>
                  <td>{{ item.creado_en | fechaBo }}</td>
                  <td><app-status-badge [status]="item.estado" /></td>
                  <td style="text-align: right;">
                    @if (item.estado === 'PENDIENTE') {
                      <div class="flex-wrap" style="justify-content: flex-end;">
                        <button type="button" class="btn btn-success btn-sm" (click)="openDecision(item, 'aprobar')">
                          Aprobar
                        </button>
                        <button type="button" class="btn btn-danger btn-sm" (click)="openDecision(item, 'rechazar')">
                          Rechazar
                        </button>
                      </div>
                    } @else {
                      <span class="text-muted" style="font-size: 0.8rem;">Revisado</span>
                    }
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      }
    </section>

    @if (modalTarget(); as target) {
      <div class="modal-backdrop" role="dialog" aria-modal="true" (click)="closeModal()">
        <div class="modal-card" (click)="$event.stopPropagation()">
          <h3 style="margin-top: 0; color: var(--sidh-primary);">
            {{ modalAction() === 'aprobar' ? 'Aprobar Solicitud' : 'Rechazar Solicitud' }}
          </h3>
          <p class="text-secondary" style="font-size: 0.9rem;">
            Establecimiento: <strong>{{ target.nombre }}</strong>
          </p>
          <div class="form-group">
            <label class="form-label" for="obs-rev">
              Observación {{ modalAction() === 'rechazar' ? '*' : '(opcional)' }}
            </label>
            <textarea
              id="obs-rev"
              class="form-textarea"
              [(ngModel)]="observacion"
              [placeholder]="modalAction() === 'aprobar' ? 'Licencia y documentación verificadas.' : 'Indique el motivo del rechazo...'"
            ></textarea>
          </div>
          <div class="flex-wrap" style="justify-content: flex-end;">
            <button type="button" class="btn btn-secondary btn-sm" (click)="closeModal()">Cancelar</button>
            <button
              type="button"
              class="btn btn-sm"
              [class.btn-success]="modalAction() === 'aprobar'"
              [class.btn-danger]="modalAction() === 'rechazar'"
              (click)="confirmDecision()"
              [disabled]="processing()"
            >
              {{ processing() ? 'Procesando...' : (modalAction() === 'aprobar' ? 'Confirmar Aprobación' : 'Confirmar Rechazo') }}
            </button>
          </div>
        </div>
      </div>
    }
  `,
  styles: [
    `
      .modal-backdrop {
        position: fixed;
        inset: 0;
        background: rgba(15, 23, 42, 0.55);
        z-index: 9000;
        display: grid;
        place-items: center;
        padding: 1rem;
      }
      .modal-card {
        background: var(--sidh-surface);
        border-radius: var(--radius-lg);
        padding: 1.5rem;
        width: min(460px, 100%);
        box-shadow: var(--shadow-lg);
      }
    `,
  ],
})
export class AdminSolicitudesComponent implements OnInit {
  private readonly solicitudesSrv = inject(SolicitudesService);
  private readonly toast = inject(ToastService);

  readonly estados: EstadoEstablecimiento[] = ['PENDIENTE', 'APROBADO', 'RECHAZADO', 'SUSPENDIDO'];
  readonly estadoFiltro = signal<EstadoEstablecimiento>('PENDIENTE');
  readonly solicitudes = signal<Establecimiento[]>([]);
  readonly loading = signal(false);

  readonly modalTarget = signal<Establecimiento | null>(null);
  readonly modalAction = signal<'aprobar' | 'rechazar'>('aprobar');
  readonly processing = signal(false);
  observacion = '';

  ngOnInit(): void {
    this.cargar();
  }

  cambiarFiltro(estado: EstadoEstablecimiento): void {
    this.estadoFiltro.set(estado);
    this.cargar();
  }

  cargar(): void {
    this.loading.set(true);
    this.solicitudesSrv.listar(this.estadoFiltro()).subscribe({
      next: (list) => {
        this.loading.set(false);
        this.solicitudes.set(list);
      },
      error: (err: HttpErrorResponse) => {
        this.loading.set(false);
        this.toast.fromHttpError(err, 'Error al cargar solicitudes');
      },
    });
  }

  openDecision(item: Establecimiento, action: 'aprobar' | 'rechazar'): void {
    this.modalTarget.set(item);
    this.modalAction.set(action);
    this.observacion = '';
  }

  closeModal(): void {
    this.modalTarget.set(null);
  }

  confirmDecision(): void {
    const target = this.modalTarget();
    if (!target) return;
    if (this.modalAction() === 'rechazar' && !this.observacion.trim()) {
      this.toast.warning('Observación requerida', 'Indique el motivo del rechazo.');
      return;
    }

    this.processing.set(true);
    const req$ =
      this.modalAction() === 'aprobar'
        ? this.solicitudesSrv.aprobar(target.id, this.observacion)
        : this.solicitudesSrv.rechazar(target.id, this.observacion);

    req$.subscribe({
      next: () => {
        this.processing.set(false);
        this.closeModal();
        this.toast.success(
          this.modalAction() === 'aprobar' ? 'Solicitud aprobada' : 'Solicitud rechazada',
          target.nombre
        );
        this.cargar();
      },
      error: (err: HttpErrorResponse) => {
        this.processing.set(false);
        this.toast.fromHttpError(err, 'No se pudo procesar la decisión');
      },
    });
  }
}
