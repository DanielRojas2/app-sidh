import { Component, OnInit, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Establecimiento, ParteDiaria } from '../../../core/models/sidh.models';
import { DependientesService } from '../../../core/services/dependientes.service';
import { EstablecimientosService } from '../../../core/services/establecimientos.service';
import { PartesDiariasService } from '../../../core/services/partes-diarias.service';
import { getTodayLaPazISO } from '../../../core/utils/date-bo.util';
import { StatusBadgeComponent } from '../../../shared/components/status-badge/status-badge.component';
import { FechaBoPipe } from '../../../shared/pipes/fecha-bo.pipe';

@Component({
  selector: 'app-gerente-dashboard',
  standalone: true,
  imports: [RouterLink, StatusBadgeComponent, FechaBoPipe],
  template: `
    <div class="page-header">
      <div>
        <h1 class="page-title">Panel del Gerente / Propietario</h1>
        <p class="page-subtitle">Gestión de sus establecimientos y Partes Diarias · Hoy {{ hoy | fechaBo }}</p>
      </div>
      <a routerLink="/partes-diarias/nueva" class="btn btn-primary">+ Registrar Parte Diaria</a>
    </div>

    <div class="grid-3 mb-3">
      <div class="kpi-card">
        <span class="kpi-label">Mis Establecimientos</span>
        <span class="kpi-value">{{ establecimientos().length }}</span>
        <span class="kpi-meta">Registrados en su cuenta</span>
      </div>
      <div class="kpi-card">
        <span class="kpi-label">Dependientes</span>
        <span class="kpi-value">{{ dependientesCount() }}</span>
        <span class="kpi-meta">Personal de recepción</span>
      </div>
      <div class="kpi-card">
        <span class="kpi-label">Partes de Hoy</span>
        <span class="kpi-value">{{ partesHoy().length }}</span>
        <span class="kpi-meta">{{ hoy | fechaBo }}</span>
      </div>
    </div>

    <div class="grid-2">
      <section class="card">
        <div class="card-header">
          <h2>Mis Establecimientos</h2>
          <a routerLink="/gerente/establecimientos" class="btn btn-secondary btn-sm">Administrar</a>
        </div>
        @if (establecimientos().length === 0) {
          <p class="text-secondary" style="margin: 0;">Sin establecimientos registrados.</p>
        } @else {
          @for (est of establecimientos(); track est.id) {
            <div class="est-row">
              <div>
                <strong>{{ est.nombre }}</strong>
                <div class="text-muted" style="font-size: 0.8rem;">{{ est.direccion }}</div>
              </div>
              <app-status-badge [status]="est.estado" />
            </div>
          }
        }
      </section>

      <section class="card">
        <div class="card-header">
          <h2>Acciones Rápidas</h2>
        </div>
        <div style="display: flex; flex-direction: column; gap: 0.65rem;">
          <a routerLink="/partes-diarias/nueva" class="btn btn-primary btn-block">Cargar Parte Diaria de Hoy</a>
          <a routerLink="/gerente/habitaciones" class="btn btn-secondary btn-block">Configurar Habitaciones / Piezas</a>
          <a routerLink="/gerente/dependientes" class="btn btn-secondary btn-block">Gestionar Dependientes</a>
          <a routerLink="/partes-diarias/resumen" class="btn btn-soft btn-block">Ver Resumen Diario</a>
        </div>
      </section>
    </div>
  `,
  styles: [
    `
      .est-row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 0.75rem;
        padding: 0.75rem 0;
        border-bottom: 1px solid var(--sidh-border);
        &:last-child { border-bottom: none; }
      }
    `,
  ],
})
export class GerenteDashboardComponent implements OnInit {
  private readonly establecimientosSrv = inject(EstablecimientosService);
  private readonly dependientesSrv = inject(DependientesService);
  private readonly partesSrv = inject(PartesDiariasService);

  readonly hoy = getTodayLaPazISO();
  readonly establecimientos = signal<Establecimiento[]>([]);
  readonly dependientesCount = signal(0);
  readonly partesHoy = signal<ParteDiaria[]>([]);

  ngOnInit(): void {
    this.establecimientosSrv.listar().subscribe({ next: (l) => this.establecimientos.set(l) });
    this.dependientesSrv.listar().subscribe({ next: (l) => this.dependientesCount.set(l.length) });
    this.partesSrv.listar({ fecha: this.hoy }).subscribe({ next: (l) => this.partesHoy.set(l) });
  }
}
