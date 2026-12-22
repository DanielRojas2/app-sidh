import { Component, OnInit, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { DependientesService } from '../../../core/services/dependientes.service';
import { EstablecimientosService } from '../../../core/services/establecimientos.service';
import { PartesDiariasService } from '../../../core/services/partes-diarias.service';
import { SolicitudesService } from '../../../core/services/solicitudes.service';
import { getTodayLaPazISO } from '../../../core/utils/date-bo.util';
import { FechaBoPipe } from '../../../shared/pipes/fecha-bo.pipe';

@Component({
  selector: 'app-admin-dashboard',
  standalone: true,
  imports: [RouterLink, FechaBoPipe],
  template: `
    <div class="page-header">
      <div>
        <h1 class="page-title">Panel Principal</h1>
        <p class="page-subtitle">Resumen departamental · {{ hoy | fechaBo }}</p>
      </div>
      <a routerLink="/admin/solicitudes" class="btn btn-primary btn-sm">Revisar Solicitudes</a>
    </div>

    <div class="grid-4 mb-2">
      <div class="kpi-card accent-warn">
        <span class="kpi-label">Solicitudes Pendientes</span>
        <span class="kpi-value">{{ pendientes() }}</span>
        <span class="kpi-meta">Esperando revisión</span>
      </div>
      <div class="kpi-card accent-ok">
        <span class="kpi-label">Establecimientos Activos</span>
        <span class="kpi-value">{{ aprobados() }}</span>
        <span class="kpi-meta">Habilitados en Oruro</span>
      </div>
      <div class="kpi-card accent-primary">
        <span class="kpi-label">Partes de Hoy</span>
        <span class="kpi-value">{{ partesHoy() }}</span>
        <span class="kpi-meta">{{ hoy | fechaBo }}</span>
      </div>
      <div class="kpi-card">
        <span class="kpi-label">Dependientes</span>
        <span class="kpi-value">{{ dependientes() }}</span>
        <span class="kpi-meta">Personal registrado</span>
      </div>
    </div>

    <section class="data-panel">
      <div class="data-toolbar">
        <strong style="font-size: 0.9rem;">Accesos Rápidos</strong>
      </div>
      <div class="quick-grid">
        <a routerLink="/admin/solicitudes" class="quick-tile">
          <div class="tile-head">
            <strong>Bandeja de Solicitudes</strong>
            <span class="tile-arrow">→</span>
          </div>
          <span>Aprobar o rechazar altas de gerentes y establecimientos.</span>
        </a>
        <a routerLink="/partes-diarias" class="quick-tile">
          <div class="tile-head">
            <strong>Partes Diarias</strong>
            <span class="tile-arrow">→</span>
          </div>
          <span>Consultar y revisar los reportes diarios de hospedaje.</span>
        </a>
        <a routerLink="/admin/establecimientos" class="quick-tile">
          <div class="tile-head">
            <strong>Establecimientos</strong>
            <span class="tile-arrow">→</span>
          </div>
          <span>Auditar información completa y actualizar registros.</span>
        </a>
      </div>
    </section>
  `,
  styles: [
    `
      .kpi-card {
        border-top: 3px solid var(--sidh-border);
        &.accent-primary { border-top-color: var(--sidh-primary); }
        &.accent-ok { border-top-color: var(--sidh-success); }
        &.accent-warn { border-top-color: var(--sidh-warning); }
      }
      .quick-grid {
        display: grid;
        grid-template-columns: 1fr;
        @media (min-width: 768px) {
          grid-template-columns: repeat(3, 1fr);
        }
      }
      .quick-tile {
        display: flex;
        flex-direction: column;
        gap: 0.3rem;
        padding: 1.15rem 1.25rem;
        border-bottom: 1px solid var(--sidh-border);
        text-decoration: none;
        color: var(--sidh-text);
        transition: background var(--transition-fast);

        @media (min-width: 768px) {
          border-bottom: none;
          border-right: 1px solid var(--sidh-border);
          &:last-child { border-right: none; }
        }

        .tile-head {
          display: flex;
          align-items: center;
          justify-content: space-between;
          strong { color: var(--sidh-text); font-size: 0.92rem; }
          .tile-arrow { color: var(--sidh-text-muted); transition: transform var(--transition-fast); }
        }

        span { font-size: 0.82rem; color: var(--sidh-text-muted); }

        &:hover {
          background: var(--sidh-surface-subtle);
          .tile-head strong, .tile-arrow { color: var(--sidh-primary); }
          .tile-arrow { transform: translateX(3px); }
        }
      }
    `,
  ],
})
export class AdminDashboardComponent implements OnInit {
  private readonly solicitudesSrv = inject(SolicitudesService);
  private readonly establecimientosSrv = inject(EstablecimientosService);
  private readonly partesSrv = inject(PartesDiariasService);
  private readonly dependientesSrv = inject(DependientesService);

  readonly hoy = getTodayLaPazISO();
  readonly pendientes = signal(0);
  readonly aprobados = signal(0);
  readonly partesHoy = signal(0);
  readonly dependientes = signal(0);

  ngOnInit(): void {
    this.solicitudesSrv.listar('PENDIENTE').subscribe({ next: (l) => this.pendientes.set(l.length) });
    this.establecimientosSrv.listar('APROBADO').subscribe({ next: (l) => this.aprobados.set(l.length) });
    this.partesSrv.listar({ fecha: this.hoy }).subscribe({ next: (l) => this.partesHoy.set(l.length) });
    this.dependientesSrv.listar().subscribe({ next: (l) => this.dependientes.set(l.length) });
  }
}
