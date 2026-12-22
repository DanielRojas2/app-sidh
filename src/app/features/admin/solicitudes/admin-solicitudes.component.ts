import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';
import { Establecimiento, EstadoEstablecimiento } from '../../../core/models/sidh.models';
import { CatalogosService } from '../../../core/services/catalogos.service';
import { SolicitudesService } from '../../../core/services/solicitudes.service';
import { ToastService } from '../../../core/services/toast.service';
import {
  getCategoriaLabel,
  getTipoEstablecimientoLabel,
} from '../../../core/validators/sidh.validators';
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
                <th>Solicitante</th>
                <th>Dirección y Contacto</th>
                <th>Fecha</th>
                <th>Estado</th>
                <th style="text-align: right;">Acciones</th>
              </tr>
            </thead>
            <tbody>
              @for (item of solicitudes(); track item.id) {
                <tr>
                  <td>
                    <strong>{{ item.nombre }}</strong>
                    <div class="text-muted" style="font-size: 0.76rem;">
                      {{ getTipoNombre(item.id_tipoestablecimiento) }} · {{ getCatNombre(item.id_categoria) }}
                    </div>
                  </td>
                  <td>
                    @if (item.gerente; as g) {
                      <div><strong>{{ g.nombres }} {{ g.ap_paterno }} {{ g.ap_materno }}</strong></div>
                      <small class="text-muted">CI: {{ g.ci }} · {{ g.correo }}</small>
                    } @else {
                      <span class="text-muted">Gerente #{{ item.id_gerentepropietario }}</span>
                    }
                  </td>
                  <td>
                    <div>{{ item.direccion }}</div>
                    <small class="text-muted">Tel: {{ item.contacto }}</small>
                  </td>
                  <td>{{ item.creado_en | fechaBo }}</td>
                  <td><app-status-badge [status]="item.estado" /></td>
                  <td style="text-align: right;">
                    <div class="flex-wrap" style="justify-content: flex-end;">
                      @if (item.estado === 'PENDIENTE') {
                        <button type="button" class="btn btn-success btn-sm" (click)="openDecision(item, 'aprobar')">
                          Aprobar
                        </button>
                        <button type="button" class="btn btn-danger btn-sm" (click)="openDecision(item, 'rechazar')">
                          Rechazar
                        </button>
                      } @else {
                        <button type="button" class="btn btn-secondary btn-sm" (click)="openDecision(item, 'ver')">
                          Ver ficha
                        </button>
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

    <!-- Modal completo con toda la información del solicitante para corroborar -->
    @if (modalTarget(); as target) {
      <div class="modal-backdrop" role="dialog" aria-modal="true" (click)="closeModal()">
        <div class="modal-card" (click)="$event.stopPropagation()">
          <header class="modal-head">
            <div>
              <h3>
                @if (modalAction() === 'aprobar') {
                  Aprobar Solicitud de Alta
                } @else if (modalAction() === 'rechazar') {
                  Rechazar Solicitud de Alta
                } @else {
                  Ficha de Solicitud
                }
              </h3>
              <span class="text-muted" style="font-size: 0.78rem;">Registrado el {{ target.creado_en | fechaBo }}</span>
            </div>
            <button type="button" class="btn btn-ghost btn-sm" (click)="closeModal()" aria-label="Cerrar">✕</button>
          </header>

          <div class="modal-body">
            <!-- Datos completos del Establecimiento -->
            <div class="info-section mb-2">
              <h4>Establecimiento</h4>
              <div class="info-grid">
                <div><span>Nombre</span><strong>{{ target.nombre }}</strong></div>
                <div><span>Tipo y Categoría</span><strong>{{ getTipoNombre(target.id_tipoestablecimiento) }} · {{ getCatNombre(target.id_categoria) }}</strong></div>
                <div class="span-2"><span>Dirección</span><strong>{{ target.direccion }}</strong></div>
                <div><span>Teléfono / Contacto</span><strong>{{ target.contacto }}</strong></div>
                <div><span>Ubicación</span><strong style="font-family: monospace; font-size: 0.8rem;">{{ target.coordenadas || 'No registrada' }}</strong></div>
              </div>
            </div>

            <!-- Datos completos del Gerente / Propietario -->
            <div class="info-section mb-2">
              <h4>Gerente / Propietario</h4>
              @if (target.gerente; as g) {
                <div class="info-grid">
                  <div class="span-2"><span>Nombre completo</span><strong>{{ g.nombres }} {{ g.ap_paterno }} {{ g.ap_materno }}</strong></div>
                  <div><span>Cédula de Identidad</span><strong>{{ g.ci }}</strong></div>
                  <div><span>Celular</span><strong>{{ g.celular }}</strong></div>
                  <div class="span-2"><span>Correo electrónico</span><strong>{{ g.correo }}</strong></div>
                </div>
              } @else {
                <p class="text-muted" style="margin: 0; font-size: 0.84rem;">ID Gerente Propietario: #{{ target.id_gerentepropietario }}</p>
              }
            </div>

            @if (modalAction() !== 'ver') {
              <div class="form-group" style="margin-bottom: 0;">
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
            } @else if (target.observacion_revision) {
              <div class="info-section">
                <h4>Observación de revisión</h4>
                <p style="margin: 0; font-size: 0.86rem;">{{ target.observacion_revision }}</p>
              </div>
            }
          </div>

          <footer class="modal-foot">
            <button type="button" class="btn btn-secondary btn-sm" (click)="closeModal()">
              {{ modalAction() === 'ver' ? 'Cerrar' : 'Cancelar' }}
            </button>
            @if (modalAction() !== 'ver') {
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
            }
          </footer>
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
        backdrop-filter: blur(2px);
        z-index: 9000;
        display: grid;
        place-items: center;
        padding: 1rem;
      }
      .modal-card {
        background: var(--sidh-surface);
        border-radius: var(--radius-lg);
        width: min(560px, 100%);
        max-height: 90dvh;
        display: flex;
        flex-direction: column;
        overflow: hidden;
        box-shadow: var(--shadow-lg);
      }
      .modal-head {
        display: flex;
        align-items: flex-start;
        justify-content: space-between;
        gap: 0.75rem;
        padding: 1rem 1.25rem;
        border-bottom: 1px solid var(--sidh-border);
        h3 { margin: 0; font-size: 1.05rem; color: var(--sidh-primary); }
      }
      .modal-body {
        padding: 1rem 1.25rem;
        overflow-y: auto;
      }
      .info-section {
        background: var(--sidh-surface-subtle);
        border: 1px solid var(--sidh-border);
        border-radius: var(--radius-md);
        padding: 0.75rem 0.9rem;

        h4 {
          margin: 0 0 0.45rem;
          font-size: 0.74rem;
          text-transform: uppercase;
          letter-spacing: 0.04em;
          color: var(--sidh-primary);
          border-bottom: 1px solid var(--sidh-border);
          padding-bottom: 0.25rem;
        }
      }
      .info-grid {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 0.45rem 0.75rem;

        > div {
          display: flex;
          flex-direction: column;
          &.span-2 { grid-column: span 2; }
          span { font-size: 0.72rem; color: var(--sidh-text-muted); }
          strong { font-size: 0.84rem; color: var(--sidh-text); word-break: break-word; }
        }
      }
      .modal-foot {
        display: flex;
        justify-content: flex-end;
        gap: 0.5rem;
        padding: 0.85rem 1.25rem;
        border-top: 1px solid var(--sidh-border);
      }
    `,
  ],
})
export class AdminSolicitudesComponent implements OnInit {
  private readonly solicitudesSrv = inject(SolicitudesService);
  private readonly catalogos = inject(CatalogosService);
  private readonly toast = inject(ToastService);

  readonly estados: EstadoEstablecimiento[] = ['PENDIENTE', 'APROBADO', 'RECHAZADO', 'SUSPENDIDO'];
  readonly estadoFiltro = signal<EstadoEstablecimiento>('PENDIENTE');
  readonly solicitudes = signal<Establecimiento[]>([]);
  readonly loading = signal(false);

  readonly modalTarget = signal<Establecimiento | null>(null);
  readonly modalAction = signal<'aprobar' | 'rechazar' | 'ver'>('aprobar');
  readonly processing = signal(false);
  observacion = '';

  ngOnInit(): void {
    this.catalogos.loadTiposEstablecimiento().subscribe();
    this.catalogos.loadCategorias().subscribe();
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

  getTipoNombre(id: number): string {
    const t = this.catalogos.tiposEstablecimiento().find((x) => x.id === id);
    return t ? getTipoEstablecimientoLabel(t) : `Tipo #${id}`;
  }

  getCatNombre(id: number): string {
    const c = this.catalogos.categorias().find((x) => x.id === id);
    return c ? getCategoriaLabel(c) : `Cat. #${id}`;
  }

  openDecision(item: Establecimiento, action: 'aprobar' | 'rechazar' | 'ver'): void {
    this.modalTarget.set(item);
    this.modalAction.set(action);
    this.observacion = '';
  }

  closeModal(): void {
    this.modalTarget.set(null);
  }

  confirmDecision(): void {
    const target = this.modalTarget();
    if (!target || this.modalAction() === 'ver') return;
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
