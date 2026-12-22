import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { ParteDiaria } from '../../../core/models/sidh.models';
import { PartesDiariasService } from '../../../core/services/partes-diarias.service';
import { ToastService } from '../../../core/services/toast.service';
import { getTodayLaPazISO } from '../../../core/utils/date-bo.util';
import { FechaBoPipe } from '../../../shared/pipes/fecha-bo.pipe';

@Component({
  selector: 'app-dependiente-inicio',
  standalone: true,
  imports: [RouterLink, FechaBoPipe],
  template: `
    <div class="mob-container">
      <header class="greeting">
        <span class="date-pill">Hoy · {{ hoy | fechaBo }}</span>
        <h1>¡Hola! ¿Listo para el registro de hoy?</h1>
        <p>Desde aquí puedes anotar los huéspedes del día y subir la foto de tu hoja física.</p>
      </header>

      <!-- Tarjeta principal guiada del día -->
      @if (parteHoy(); as pHoy) {
        <section class="today-card done">
          <div class="today-badge">✓ Registrado hoy</div>
          <h2>La Parte Diaria de hoy ya está guardada</h2>
          <p>
            @if (pHoy.sin_movimiento) {
              Registraste este día sin movimiento de huéspedes.
            } @else {
              Registraste <strong>{{ pHoy.detalles.length }} movimiento(s)</strong> el día de hoy.
            }
          </p>

          <div class="today-actions">
            <a
              routerLink="/partes-diarias/resumen"
              [queryParams]="{ establecimiento_id: pHoy.id_establecimiento, fecha: pHoy.fecha }"
              class="btn btn-primary btn-block"
            >
              Ver resumen de hoy
            </a>
            @if (!pHoy.respaldo) {
              <label class="btn btn-soft btn-block" style="cursor: pointer;">
                {{ uploadingId() === pHoy.id ? 'Subiendo foto...' : 'Subir foto de la hoja física' }}
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp,application/pdf"
                  capture="environment"
                  style="display: none;"
                  (change)="subirFoto(pHoy.id, $event)"
                />
              </label>
            }
          </div>
        </section>
      } @else {
        <section class="today-card pending">
          <div class="today-badge">Pendiente de hoy</div>
          <h2>Registra tu Parte Diaria de hoy</h2>
          <p>Te tomará solo unos minutos. Puedes anotar llegadas, salidas o marcar si no hubo huéspedes.</p>
          <a routerLink="/partes-diarias/nueva" class="btn btn-primary btn-block big-cta">
            + Comenzar registro de hoy
          </a>
        </section>
      }

      <!-- Historial reciente en tarjetas táctiles (sin tablas apretadas) -->
      <section class="recent-section">
        <div class="flex-between mb-1">
          <h2 class="section-title">Últimos días registrados</h2>
          <a routerLink="/partes-diarias" class="see-all">Ver todos →</a>
        </div>

        @if (loading()) {
          <div class="empty-card">Cargando tus registros...</div>
        } @else if (recientes().length === 0) {
          <div class="empty-card">
            Aún no tienes registros guardados. Cuando registres tu primer día aparecerá aquí.
          </div>
        } @else {
          <div class="day-cards">
            @for (p of recientes(); track p.id) {
              <article class="day-card">
                <div class="day-top">
                  <div>
                    <strong class="day-date">{{ p.fecha | fechaBo }}</strong>
                    <span class="day-summary">
                      @if (p.sin_movimiento) {
                        Sin huéspedes (S/M)
                      } @else {
                        {{ p.detalles.length }} movimiento(s)
                      }
                    </span>
                  </div>
                  <span class="photo-pill" [class.ok]="!!p.respaldo">
                    {{ p.respaldo ? '✓ Foto lista' : 'Falta foto' }}
                  </span>
                </div>

                <div class="day-actions">
                  <a
                    routerLink="/partes-diarias/resumen"
                    [queryParams]="{ establecimiento_id: p.id_establecimiento, fecha: p.fecha }"
                    class="btn btn-secondary btn-sm"
                  >
                    Ver detalle
                  </a>
                  @if (!p.respaldo) {
                    <label class="btn btn-soft btn-sm" style="cursor: pointer;">
                      {{ uploadingId() === p.id ? 'Subiendo...' : 'Subir foto' }}
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp,application/pdf"
                        capture="environment"
                        style="display: none;"
                        (change)="subirFoto(p.id, $event)"
                      />
                    </label>
                  }
                </div>
              </article>
            }
          </div>
        }
      </section>
    </div>
  `,
  styles: [
    `
      .mob-container {
        max-width: 680px;
        margin: 0 auto;
        display: flex;
        flex-direction: column;
        gap: 1.15rem;
      }
      .greeting {
        .date-pill {
          display: inline-block;
          font-size: 0.76rem;
          font-weight: 700;
          color: var(--sidh-primary);
          background: var(--sidh-primary-soft);
          padding: 0.2rem 0.65rem;
          border-radius: 99px;
          margin-bottom: 0.4rem;
        }
        h1 {
          margin: 0;
          font-size: 1.38rem;
          color: var(--sidh-text);
        }
        p {
          margin: 0.25rem 0 0;
          font-size: 0.88rem;
          color: var(--sidh-text-secondary);
        }
      }
      .today-card {
        border-radius: var(--radius-xl);
        padding: 1.25rem;
        border: 1px solid var(--sidh-border);
        background: var(--sidh-surface);
        box-shadow: var(--shadow-sm);

        &.pending {
          background: linear-gradient(155deg, #6b0f1a 0%, #480810 100%);
          border-color: transparent;
          color: #fff;

          .today-badge {
            background: rgba(255, 255, 255, 0.16);
            color: #fde68a;
          }
          h2 { color: #fff; }
          p { color: rgba(255, 255, 255, 0.88); }
          .big-cta {
            background: #fff;
            color: var(--sidh-primary);
            min-height: 46px;
            font-size: 0.94rem;
            font-weight: 700;
            &:hover { background: var(--sidh-primary-soft); }
          }
        }

        &.done {
          border-left: 4px solid var(--sidh-success);
          .today-badge {
            background: var(--sidh-success-bg);
            color: var(--sidh-success);
          }
        }

        .today-badge {
          display: inline-block;
          font-size: 0.74rem;
          font-weight: 700;
          padding: 0.2rem 0.6rem;
          border-radius: 99px;
          margin-bottom: 0.55rem;
        }
        h2 {
          margin: 0 0 0.3rem;
          font-size: 1.15rem;
        }
        p {
          margin: 0 0 1rem;
          font-size: 0.86rem;
          color: var(--sidh-text-secondary);
        }
      }
      .today-actions {
        display: flex;
        flex-direction: column;
        gap: 0.55rem;
      }
      .section-title {
        margin: 0;
        font-size: 0.98rem;
        color: var(--sidh-text);
      }
      .see-all {
        font-size: 0.82rem;
        font-weight: 600;
        text-decoration: none;
      }
      .empty-card {
        background: var(--sidh-surface);
        border: 1px dashed var(--sidh-border-strong);
        border-radius: var(--radius-lg);
        padding: 1.4rem 1rem;
        text-align: center;
        font-size: 0.86rem;
        color: var(--sidh-text-muted);
      }
      .day-cards {
        display: flex;
        flex-direction: column;
        gap: 0.65rem;
      }
      .day-card {
        background: var(--sidh-surface);
        border: 1px solid var(--sidh-border);
        border-radius: var(--radius-lg);
        padding: 0.9rem 1rem;
        display: flex;
        flex-direction: column;
        gap: 0.7rem;
      }
      .day-top {
        display: flex;
        align-items: flex-start;
        justify-content: space-between;
        gap: 0.5rem;
      }
      .day-date {
        display: block;
        font-size: 0.94rem;
        color: var(--sidh-text);
      }
      .day-summary {
        display: block;
        font-size: 0.8rem;
        color: var(--sidh-text-muted);
      }
      .photo-pill {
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
      .day-actions {
        display: flex;
        gap: 0.5rem;
        .btn { flex: 1; }
      }
    `,
  ],
})
export class DependienteInicioComponent implements OnInit {
  private readonly partesSrv = inject(PartesDiariasService);
  private readonly toast = inject(ToastService);

  readonly hoy = getTodayLaPazISO();
  readonly recientes = signal<ParteDiaria[]>([]);
  readonly loading = signal(true);
  readonly uploadingId = signal<number | null>(null);

  readonly parteHoy = computed(
    () => this.recientes().find((p) => p.fecha === this.hoy) ?? null
  );

  ngOnInit(): void {
    this.cargar();
  }

  cargar(): void {
    this.loading.set(true);
    this.partesSrv.listar().subscribe({
      next: (list) => {
        this.loading.set(false);
        this.recientes.set(list.slice(0, 7));
      },
      error: () => this.loading.set(false),
    });
  }

  subirFoto(parteId: number, event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;

    this.uploadingId.set(parteId);
    this.partesSrv.subirRespaldo(parteId, file).subscribe({
      next: () => {
        this.uploadingId.set(null);
        this.toast.success('Foto guardada', 'El respaldo físico se subió correctamente.');
        this.cargar();
      },
      error: (err: HttpErrorResponse) => {
        this.uploadingId.set(null);
        this.toast.fromHttpError(err, 'No se pudo subir la foto');
      },
    });
  }
}
