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
        <h1 class="page-title">Panel de Administración — SIDH</h1>
        <p class="page-subtitle">Control departamental de hospedaje · Jornada {{ hoy | fechaBo }}</p>
      </div>
      <a routerLink="/admin/solicitudes" class="btn btn-primary">Revisar Solicitudes</a>
    </div>

    <div class="grid-4 mb-3">
      <div class="kpi-card">
        <span class="kpi-label">Solicitudes Pendientes</span>
        <span class="kpi-value">{{ pendientes() }}</span>
        <span class="kpi-meta">Por aprobar o rechazar</span>
      </div>
      <div class="kpi-card">
        <span class="kpi-label">Establecimientos Activos</span>
        <span class="kpi-value">{{ aprobados() }}</span>
        <span class="kpi-meta">Habilitados en Oruro</span>
      </div>
      <div class="kpi-card">
        <span class="kpi-label">Partes de Hoy</span>
        <span class="kpi-value">{{ partesHoy() }}</span>
        <span class="kpi-meta">{{ hoy | fechaBo }}</span>
      </div>
      <div class="kpi-card">
        <span class="kpi-label">Dependientes</span>
        <span class="kpi-value">{{ dependientes() }}</span>
        <span class="kpi-meta">Recepcionistas registrados</span>
      </div>
    </div>

    <section class="card">
      <div class="card-header">
        <h2>Accesos Rápidos de Gestión</h2>
      </div>
      <div class="grid-3">
        <a routerLink="/admin/solicitudes" class="quick-tile">
          <strong>Bandeja de Solicitudes</strong>
          <span>Aprobar o rechazar altas de gerentes y establecimientos.</span>
        </a>
        <a routerLink="/partes-diarias" class="quick-tile">
          <strong>Auditoría de Partes Diarias</strong>
          <span>Consultar reportes globales y verificar integridad SHA-256/HMAC.</span>
        </a>
        <a routerLink="/admin/establecimientos" class="quick-tile">
          <strong>Padrón de Establecimientos</strong>
          <span>Listado departamental de hoteles, hostales y alojamientos.</span>
        </a>
      </div>
    </section>
  `,
  styles: [
    `
      .quick-tile {
        display: flex;
        flex-direction: column;
        gap: 0.3rem;
        padding: 1.1rem;
        border: 1px solid var(--sidh-border);
        border-radius: var(--radius-md);
        background: var(--sidh-surface-muted);
        text-decoration: none;
        color: var(--sidh-text);
        transition: border-color var(--transition-fast), background var(--transition-fast);

        strong { color: var(--sidh-primary); font-size: 0.95rem; }
        span { font-size: 0.82rem; color: var(--sidh-text-secondary); }
        &:hover { border-color: var(--sidh-primary); background: var(--sidh-primary-soft); }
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
