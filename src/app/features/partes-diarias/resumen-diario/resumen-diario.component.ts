import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import {
  Establecimiento,
  ResumenDiario,
  VerificacionRespaldo,
} from '../../../core/models/sidh.models';
import { AuthService } from '../../../core/services/auth.service';
import { EstablecimientosService } from '../../../core/services/establecimientos.service';
import { PartesDiariasService } from '../../../core/services/partes-diarias.service';
import { ToastService } from '../../../core/services/toast.service';
import { getTodayLaPazISO } from '../../../core/utils/date-bo.util';
import { StatusBadgeComponent } from '../../../shared/components/status-badge/status-badge.component';
import { FechaBoPipe } from '../../../shared/pipes/fecha-bo.pipe';

@Component({
  selector: 'app-resumen-diario',
  standalone: true,
  imports: [FormsModule, StatusBadgeComponent, FechaBoPipe],
  template: `
    <div class="page-header no-print">
      <div>
        <h1 class="page-title">Resumen Diario</h1>
        <p class="page-subtitle">Reporte equivalente al formulario físico oficial de Partes Diarias.</p>
      </div>
      @if (resumen()) {
        <button type="button" class="btn btn-secondary btn-sm" (click)="imprimir()">
          Imprimir / PDF
        </button>
      }
    </div>

    <section class="card mb-2 no-print">
      <div class="grid-3" style="align-items: end;">
        <div class="form-group" style="margin-bottom: 0;">
          <label class="form-label" for="r-est">Establecimiento</label>
          @if (establecimientos().length > 0) {
            <select id="r-est" class="form-select" [(ngModel)]="establecimientoId">
              <option [ngValue]="null">Seleccione...</option>
              @for (est of establecimientos(); track est.id) {
                <option [ngValue]="est.id">{{ est.nombre }}</option>
              }
            </select>
          } @else {
            <input id="r-est" type="number" min="1" class="form-control" [(ngModel)]="establecimientoId" placeholder="ID Establecimiento" />
          }
        </div>

        <div class="form-group" style="margin-bottom: 0;">
          <label class="form-label" for="r-fecha">Fecha</label>
          <input id="r-fecha" type="date" class="form-control" [(ngModel)]="fecha" />
        </div>

        <div>
          <button type="button" class="btn btn-primary btn-block" (click)="consultar()" [disabled]="loading()">
            {{ loading() ? 'Consultando...' : 'Generar Resumen' }}
          </button>
        </div>
      </div>
    </section>

    @if (resumen(); as res) {
      <section class="card">
        <header class="print-header">
          <img src="images/escudos/ESCUDO-LETRAS-NEGRAS.png" alt="Oruro" width="64" />
          <div>
            <h2 style="margin: 0; color: var(--sidh-primary);">PARTE DIARIA DE HOSPEDAJE — SIDH ORURO</h2>
            <p style="margin: 0.2rem 0 0; font-size: 0.88rem; color: var(--sidh-text-secondary);">
              <strong>{{ getEstNombre(res.id_establecimiento) }}</strong> · Fecha: <strong>{{ res.fecha | fechaBo }}</strong>
            </p>
          </div>
          @if (res.sin_movimiento) {
            <app-status-badge status="SM" />
          }
        </header>

        <div class="grid-3 mt-2 mb-2">
          <div class="kpi-card">
            <span class="kpi-label">Llegaron</span>
            <span class="kpi-value">{{ res.llegaron.length }}</span>
          </div>
          <div class="kpi-card">
            <span class="kpi-label">Salieron</span>
            <span class="kpi-value">{{ res.salieron.length }}</span>
          </div>
          <div class="kpi-card">
            <span class="kpi-label">Permanecen</span>
            <span class="kpi-value">{{ res.permanecen.length }}</span>
          </div>
        </div>

        @if (res.observaciones) {
          <p class="text-secondary" style="font-size: 0.9rem;"><strong>Observaciones:</strong> {{ res.observaciones }}</p>
        }

        @if (!res.sin_movimiento) {
          <h3 class="mt-2">Ingresos (Llegaron)</h3>
          @if (res.llegaron.length === 0) {
            <p class="text-muted">Sin ingresos registrados.</p>
          } @else {
            <div class="table-wrap mb-2">
              <table class="sidh-table">
                <thead>
                  <tr>
                    <th>Hora</th>
                    <th>Nombre Completo</th>
                    <th>CI / Pasaporte</th>
                    <th>Edad</th>
                    <th>Estado Civil</th>
                    <th>Procedencia</th>
                  </tr>
                </thead>
                <tbody>
                  @for (d of res.llegaron; track d.id) {
                    <tr>
                      <td>{{ d.hora_movimiento ?? '—' }}</td>
                      <td><strong>{{ d.nombre_completo }}</strong></td>
                      <td>{{ d.nro_ci_pasaporte ?? '—' }}</td>
                      <td>{{ d.edad ?? '—' }}</td>
                      <td>{{ d.estado_civil ?? '—' }}</td>
                      <td>{{ d.procedencia ?? '—' }}</td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          }

          <h3 class="mt-2">Salidas (Salieron)</h3>
          @if (res.salieron.length === 0) {
            <p class="text-muted">Sin salidas registradas.</p>
          } @else {
            <div class="table-wrap mb-2">
              <table class="sidh-table">
                <thead>
                  <tr>
                    <th>Hora</th>
                    <th>Habitación</th>
                    <th>Nombre Completo</th>
                  </tr>
                </thead>
                <tbody>
                  @for (d of res.salieron; track d.id) {
                    <tr>
                      <td>{{ d.hora_movimiento ?? '—' }}</td>
                      <td>#{{ d.id_habitacionestablecimiento ?? '—' }}</td>
                      <td><strong>{{ d.nombre_completo }}</strong></td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          }

          <h3 class="mt-2">Permanecen</h3>
          @if (res.permanecen.length === 0) {
            <p class="text-muted">Sin huéspedes en permanencia.</p>
          } @else {
            <div class="table-wrap mb-2">
              <table class="sidh-table">
                <thead>
                  <tr>
                    <th>Nombre Completo</th>
                    <th>Pieza ID</th>
                    <th>Nacionalidad ID</th>
                  </tr>
                </thead>
                <tbody>
                  @for (d of res.permanecen; track d.id) {
                    <tr>
                      <td><strong>{{ d.nombre_completo }}</strong></td>
                      <td>#{{ d.id_habitacionestablecimiento }}</td>
                      <td>#{{ d.id_nacionalidad }}</td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          }
        }

        <!-- Bloque de integridad criptográfica del respaldo (ISO 27001 / OWASP A08) -->
        <div class="integrity-box mt-2">
          <div class="flex-between" style="flex-wrap: wrap;">
            <div>
              <strong>Respaldo Físico Sellado</strong>
              <p class="text-muted" style="margin: 0.2rem 0 0; font-size: 0.8rem; word-break: break-all;">
                @if (res.respaldo_sha256) {
                  SHA-256: <code>{{ res.respaldo_sha256 }}</code>
                } @else {
                  Aún no se adjuntó archivo de respaldo físico.
                }
              </p>
            </div>

            @if (res.id_partediaria && res.respaldo && auth.userRole() !== 'DEPENDIENTE') {
              <button
                type="button"
                class="btn btn-soft btn-sm no-print"
                (click)="verificarIntegridad(res.id_partediaria)"
                [disabled]="verifying()"
              >
                {{ verifying() ? 'Verificando...' : 'Auditar Integridad HMAC/SHA-256' }}
              </button>
            }
          </div>

          @if (verificacion(); as v) {
            <div class="alert mt-1" [class.alert-success]="v.integro" [class.alert-danger]="!v.integro">
              <div>
                <strong>{{ v.integro ? 'Respaldo Íntegro y Auténtico' : 'Alerta: Integridad Comprometida' }}</strong>
                @if (v.motivos.length > 0) {
                  <ul style="margin: 0.3rem 0 0; padding-left: 1.1rem;">
                    @for (m of v.motivos; track m) { <li>{{ m }}</li> }
                  </ul>
                }
              </div>
            </div>
          }
        </div>
      </section>
    }
  `,
  styles: [
    `
      .print-header {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 1rem;
        padding-bottom: 1rem;
        border-bottom: 2px solid var(--sidh-primary);
      }
      .integrity-box {
        padding: 1rem;
        background: var(--sidh-surface-muted);
        border: 1px solid var(--sidh-border);
        border-radius: var(--radius-md);
      }
    `,
  ],
})
export class ResumenDiarioComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  readonly auth = inject(AuthService);
  private readonly establecimientosSrv = inject(EstablecimientosService);
  private readonly partesSrv = inject(PartesDiariasService);
  private readonly toast = inject(ToastService);

  readonly establecimientos = signal<Establecimiento[]>([]);
  readonly resumen = signal<ResumenDiario | null>(null);
  readonly verificacion = signal<VerificacionRespaldo | null>(null);
  readonly loading = signal(false);
  readonly verifying = signal(false);

  establecimientoId: number | null = null;
  fecha = getTodayLaPazISO();

  ngOnInit(): void {
    const qpEst = this.route.snapshot.queryParamMap.get('establecimiento_id');
    const qpFecha = this.route.snapshot.queryParamMap.get('fecha');
    if (qpEst) this.establecimientoId = Number(qpEst);
    if (qpFecha) this.fecha = qpFecha;

    if (this.auth.userRole() !== 'DEPENDIENTE') {
      this.establecimientosSrv.listar().subscribe({
        next: (list) => {
          this.establecimientos.set(list);
          if (!this.establecimientoId && list.length === 1) {
            this.establecimientoId = list[0].id;
          }
          if (this.establecimientoId && this.fecha) {
            this.consultar();
          }
        },
      });
    } else if (this.establecimientoId && this.fecha) {
      this.consultar();
    }
  }

  consultar(): void {
    if (!this.establecimientoId || !this.fecha) {
      this.toast.warning('Filtros requeridos', 'Seleccione establecimiento y fecha.');
      return;
    }
    this.loading.set(true);
    this.verificacion.set(null);
    this.partesSrv.obtenerResumenDiario(Number(this.establecimientoId), this.fecha).subscribe({
      next: (data) => {
        this.loading.set(false);
        this.resumen.set(data);
      },
      error: (err: HttpErrorResponse) => {
        this.loading.set(false);
        this.resumen.set(null);
        this.toast.fromHttpError(err, 'No se pudo obtener el resumen diario');
      },
    });
  }

  verificarIntegridad(parteId: number): void {
    this.verifying.set(true);
    this.partesSrv.verificarRespaldo(parteId).subscribe({
      next: (v) => {
        this.verifying.set(false);
        this.verificacion.set(v);
      },
      error: (err: HttpErrorResponse) => {
        this.verifying.set(false);
        this.toast.fromHttpError(err, 'Error al verificar integridad del respaldo');
      },
    });
  }

  getEstNombre(id: number): string {
    return this.establecimientos().find((e) => e.id === id)?.nombre ?? `Establecimiento #${id}`;
  }

  imprimir(): void {
    window.print();
  }
}
