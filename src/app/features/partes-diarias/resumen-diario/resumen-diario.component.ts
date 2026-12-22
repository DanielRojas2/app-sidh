import { Component, OnDestroy, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import {
  Establecimiento,
  HabitacionEstablecimiento,
  ResumenDiario,
} from '../../../core/models/sidh.models';
import { AuthService } from '../../../core/services/auth.service';
import { CatalogosService } from '../../../core/services/catalogos.service';
import { EstablecimientosService } from '../../../core/services/establecimientos.service';
import { HabitacionesService } from '../../../core/services/habitaciones.service';
import { ParteDiariaPdfService } from '../../../core/services/parte-diaria-pdf.service';
import { PartesDiariasService } from '../../../core/services/partes-diarias.service';
import { ToastService } from '../../../core/services/toast.service';
import { getTodayLaPazISO } from '../../../core/utils/date-bo.util';
import {
  getCategoriaLabel,
  getTipoEstablecimientoLabel,
} from '../../../core/validators/sidh.validators';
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
        <p class="page-subtitle">Reporte oficial de movimiento de hospedaje por fecha y establecimiento.</p>
      </div>
      @if (resumen()) {
        <button type="button" class="btn btn-primary btn-sm" (click)="descargarPdf()" [disabled]="generatingPdf()">
          @if (generatingPdf()) {
            <span class="spinner" aria-hidden="true"></span>
            <span>Generando PDF...</span>
          } @else {
            <span>Ver Reporte PDF</span>
          }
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
        <header class="report-header">
          <img src="images/escudos/ESCUDO-LETRAS-NEGRAS.png" alt="Oruro" width="56" />
          <div style="flex: 1;">
            <h2 style="margin: 0; font-size: 1.15rem; color: var(--sidh-primary);">PARTE DIARIA DE HOSPEDAJE — SIDH ORURO</h2>
            <p style="margin: 0.2rem 0 0; font-size: 0.86rem; color: var(--sidh-text-secondary);">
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
          <p class="text-secondary" style="font-size: 0.88rem;"><strong>Observaciones:</strong> {{ res.observaciones }}</p>
        }

        @if (!res.sin_movimiento) {
          <h3 class="sec-h3 mt-2">Ingresos (Llegaron)</h3>
          @if (res.llegaron.length === 0) {
            <p class="text-muted">Sin ingresos registrados.</p>
          } @else {
            <div class="table-wrap mb-2">
              <table class="sidh-table">
                <thead>
                  <tr>
                    <th>Hora</th>
                    <th>Pieza</th>
                    <th>Nombre Completo</th>
                    <th>CI / Pasaporte</th>
                    <th>Edad</th>
                    <th>Est. Civil</th>
                    <th>Nacionalidad</th>
                    <th>Procedencia</th>
                    <th>Profesión</th>
                  </tr>
                </thead>
                <tbody>
                  @for (d of res.llegaron; track d.id) {
                    <tr>
                      <td>{{ d.hora_movimiento?.slice(0, 5) ?? '—' }}</td>
                      <td><strong>{{ getPiezaLabel(d.id_habitacionestablecimiento) }}</strong></td>
                      <td><strong>{{ d.nombre_completo }}</strong></td>
                      <td>{{ d.nro_ci_pasaporte ?? '—' }}</td>
                      <td>{{ d.edad ?? '—' }}</td>
                      <td>{{ d.estado_civil ?? '—' }}</td>
                      <td>{{ getNacionalidadLabel(d.id_nacionalidad) }}</td>
                      <td>{{ d.procedencia ?? '—' }}</td>
                      <td>{{ getProfesionLabel(d.id_profesion) }}</td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          }

          <h3 class="sec-h3 mt-2">Salidas (Salieron)</h3>
          @if (res.salieron.length === 0) {
            <p class="text-muted">Sin salidas registradas.</p>
          } @else {
            <div class="table-wrap mb-2">
              <table class="sidh-table">
                <thead>
                  <tr>
                    <th>Hora</th>
                    <th>Pieza</th>
                    <th>Nombre Completo</th>
                  </tr>
                </thead>
                <tbody>
                  @for (d of res.salieron; track d.id) {
                    <tr>
                      <td>{{ d.hora_movimiento?.slice(0, 5) ?? '—' }}</td>
                      <td><strong>{{ getPiezaLabel(d.id_habitacionestablecimiento) }}</strong></td>
                      <td><strong>{{ d.nombre_completo }}</strong></td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          }

          <h3 class="sec-h3 mt-2">Permanecen</h3>
          @if (res.permanecen.length === 0) {
            <p class="text-muted">Sin huéspedes en permanencia.</p>
          } @else {
            <div class="table-wrap mb-2">
              <table class="sidh-table">
                <thead>
                  <tr>
                    <th>Pieza</th>
                    <th>Nombre Completo</th>
                    <th>Nacionalidad</th>
                  </tr>
                </thead>
                <tbody>
                  @for (d of res.permanecen; track d.id) {
                    <tr>
                      <td><strong>{{ getPiezaLabel(d.id_habitacionestablecimiento) }}</strong></td>
                      <td><strong>{{ d.nombre_completo }}</strong></td>
                      <td>{{ getNacionalidadLabel(d.id_nacionalidad) }}</td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          }
        }

        <!-- Visor de Respaldo Físico (sin SHA-256 ni botón técnico de auditoría) -->
        <div class="respaldo-card mt-2">
          <div class="flex-between" style="flex-wrap: wrap;">
            <div>
              <strong style="font-size: 0.94rem;">Respaldo Físico del Formulario</strong>
              <p class="text-muted" style="margin: 0.15rem 0 0; font-size: 0.8rem;">
                @if (res.respaldo) {
                  Documento físico adjunto para verificación visual.
                } @else {
                  No se adjuntó fotografía o PDF de respaldo físico.
                }
              </p>
            </div>

            @if (res.respaldo && respaldoObjectUrl()) {
              <button type="button" class="btn btn-soft btn-sm" (click)="abrirRespaldoEnNuevaVentana()">
                {{ respaldoIsPdf() ? 'Abrir PDF' : 'Ver respaldo en nueva ventana' }}
              </button>
            }
          </div>

          @if (res.respaldo) {
            @if (loadingRespaldo()) {
              <p class="text-muted mt-1" style="font-size: 0.82rem;">Cargando vista previa del respaldo...</p>
            } @else if (respaldoObjectUrl() && !respaldoIsPdf()) {
              <div class="respaldo-thumb-wrap mt-2" (click)="abrirRespaldoEnNuevaVentana()" title="Abrir respaldo en nueva ventana">
                <img [src]="respaldoObjectUrl()" alt="Respaldo físico de la Parte Diaria" class="respaldo-thumb" />
              </div>
            } @else if (respaldoUnavailable()) {
              <p class="text-muted mt-1" style="font-size: 0.8rem; margin-bottom: 0;">
                Respaldo registrado (<code>{{ res.respaldo }}</code>). Para previsualizar la imagen directamente aquí, el backend debe exponer <code>GET /api/v1/partes-diarias/{{ res.id_partediaria }}/respaldo</code>.
              </p>
            }
          }
        </div>
      </section>
    }
  `,
  styles: [
    `
      .report-header {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 1rem;
        padding-bottom: 0.85rem;
        border-bottom: 2px solid var(--sidh-primary);
      }
      .sec-h3 {
        margin: 0 0 0.5rem;
        font-size: 0.96rem;
        color: var(--sidh-primary);
      }
      .respaldo-card {
        padding: 1rem;
        background: var(--sidh-surface-subtle);
        border: 1px solid var(--sidh-border);
        border-radius: var(--radius-md);
      }
      .respaldo-thumb-wrap {
        display: inline-block;
        cursor: zoom-in;
        border-radius: var(--radius-md);
        overflow: hidden;
        border: 1px solid var(--sidh-border-strong);
        max-width: 320px;
      }
      .respaldo-thumb {
        width: 100%;
        max-height: 220px;
        object-fit: cover;
        display: block;
      }
    `,
  ],
})
export class ResumenDiarioComponent implements OnInit, OnDestroy {
  private readonly route = inject(ActivatedRoute);
  readonly auth = inject(AuthService);
  private readonly catalogos = inject(CatalogosService);
  private readonly establecimientosSrv = inject(EstablecimientosService);
  private readonly habitacionesSrv = inject(HabitacionesService);
  private readonly partesSrv = inject(PartesDiariasService);
  private readonly pdfSrv = inject(ParteDiariaPdfService);
  private readonly toast = inject(ToastService);

  readonly establecimientos = signal<Establecimiento[]>([]);
  readonly habitaciones = signal<HabitacionEstablecimiento[]>([]);
  readonly resumen = signal<ResumenDiario | null>(null);
  readonly loading = signal(false);
  readonly generatingPdf = signal(false);

  // Visor de respaldo
  readonly loadingRespaldo = signal(false);
  readonly respaldoObjectUrl = signal<string | null>(null);
  readonly respaldoDataUrl = signal<string | null>(null);
  readonly respaldoIsPdf = signal(false);
  readonly respaldoUnavailable = signal(false);

  establecimientoId: number | null = null;
  fecha = getTodayLaPazISO();

  ngOnInit(): void {
    this.catalogos.loadNacionalidades().subscribe();
    this.catalogos.loadProfesiones().subscribe();
    this.catalogos.loadTiposEstablecimiento().subscribe();
    this.catalogos.loadCategorias().subscribe();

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

  ngOnDestroy(): void {
    this.revokeRespaldoUrl();
  }

  consultar(): void {
    if (!this.establecimientoId || !this.fecha) {
      this.toast.warning('Filtros requeridos', 'Seleccione establecimiento y fecha.');
      return;
    }

    const estId = Number(this.establecimientoId);
    this.loading.set(true);
    this.resetRespaldoPreview();

    this.habitacionesSrv.listarPorEstablecimiento(estId).subscribe({
      next: (list) => this.habitaciones.set(list),
      error: () => this.habitaciones.set([]),
    });

    this.partesSrv.obtenerResumenDiario(estId, this.fecha).subscribe({
      next: (data) => {
        this.loading.set(false);
        this.resumen.set(data);
        if (data.id_partediaria && data.respaldo) {
          this.cargarRespaldoVisual(data.id_partediaria, data.respaldo);
        }
      },
      error: (err: HttpErrorResponse) => {
        this.loading.set(false);
        this.resumen.set(null);
        this.toast.fromHttpError(err, 'No se pudo obtener el resumen diario');
      },
    });
  }

  private cargarRespaldoVisual(parteId: number, respaldoPath: string): void {
    this.loadingRespaldo.set(true);
    this.respaldoUnavailable.set(false);

    this.partesSrv.obtenerRespaldoBlob(parteId, respaldoPath).subscribe({
      next: (blob) => {
        this.loadingRespaldo.set(false);
        const isPdf =
          blob.type === 'application/pdf' || respaldoPath.toLowerCase().endsWith('.pdf');
        this.respaldoIsPdf.set(isPdf);
        this.respaldoObjectUrl.set(URL.createObjectURL(blob));

        if (!isPdf) {
          const reader = new FileReader();
          reader.onload = () => this.respaldoDataUrl.set(String(reader.result));
          reader.readAsDataURL(blob);
        }
      },
      error: () => {
        this.loadingRespaldo.set(false);
        this.respaldoUnavailable.set(true);
      },
    });
  }

  abrirRespaldoEnNuevaVentana(): void {
    const url = this.respaldoObjectUrl();
    if (!url) return;
    window.open(url, '_blank', 'noopener,noreferrer');
  }

  async descargarPdf(): Promise<void> {
    const res = this.resumen();
    if (!res) return;

    const est = this.establecimientos().find((e) => e.id === res.id_establecimiento) ?? null;
    const tipoObj = est
      ? this.catalogos.tiposEstablecimiento().find((t) => t.id === est.id_tipoestablecimiento)
      : null;
    const catObj = est
      ? this.catalogos.categorias().find((c) => c.id === est.id_categoria)
      : null;

    this.generatingPdf.set(true);
    try {
      await this.pdfSrv.generarYDescargar({
        resumen: res,
        establecimiento: est,
        establecimientoNombre: this.getEstNombre(res.id_establecimiento),
        tipoEstablecimiento: tipoObj ? getTipoEstablecimientoLabel(tipoObj) : undefined,
        categoria: catObj ? getCategoriaLabel(catObj) : undefined,
        resolvePieza: (id) => this.getPiezaLabel(id),
        resolveNacionalidad: (id) => this.getNacionalidadLabel(id),
        resolveProfesion: (id) => this.getProfesionLabel(id),
        respaldoImageDataUrl: this.respaldoDataUrl(),
      });
    } finally {
      this.generatingPdf.set(false);
    }
  }

  getEstNombre(id: number): string {
    return this.establecimientos().find((e) => e.id === id)?.nombre ?? `Establecimiento #${id}`;
  }

  getPiezaLabel(id?: number | null): string {
    if (!id) return '—';
    const hab = this.habitaciones().find((h) => h.id === id);
    return hab ? hab.nro_pieza : `${id}`;
  }

  getNacionalidadLabel(id?: number | null): string {
    if (!id) return '—';
    const nac = this.catalogos.nacionalidades().find((n) => n.id === id);
    return nac ? nac.nacionalidad : `#${id}`;
  }

  getProfesionLabel(id?: number | null): string {
    if (!id) return '—';
    const prof = this.catalogos.profesiones().find((p) => p.id === id);
    return prof ? prof.profesion : `#${id}`;
  }

  private resetRespaldoPreview(): void {
    this.revokeRespaldoUrl();
    this.respaldoDataUrl.set(null);
    this.respaldoIsPdf.set(false);
    this.respaldoUnavailable.set(false);
  }

  private revokeRespaldoUrl(): void {
    const url = this.respaldoObjectUrl();
    if (url) {
      URL.revokeObjectURL(url);
      this.respaldoObjectUrl.set(null);
    }
  }
}
