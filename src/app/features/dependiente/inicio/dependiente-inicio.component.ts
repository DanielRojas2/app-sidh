import { Component, OnInit, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ParteDiaria } from '../../../core/models/sidh.models';
import { PartesDiariasService } from '../../../core/services/partes-diarias.service';
import { getTodayLaPazISO } from '../../../core/utils/date-bo.util';
import { StatusBadgeComponent } from '../../../shared/components/status-badge/status-badge.component';
import { FechaBoPipe } from '../../../shared/pipes/fecha-bo.pipe';

@Component({
  selector: 'app-dependiente-inicio',
  standalone: true,
  imports: [RouterLink, StatusBadgeComponent, FechaBoPipe],
  template: `
    <div class="page-header">
      <div>
        <h1 class="page-title">Operación Diaria — Recepción</h1>
        <p class="page-subtitle">Jornada actual: <strong>{{ hoy | fechaBo }}</strong></p>
      </div>
    </div>

    <section class="hero-action card mb-3">
      <div>
        <h2 style="margin: 0 0 0.35rem; color: #fff;">Parte Diaria de Hoy ({{ hoy | fechaBo }})</h2>
        <p style="margin: 0; color: rgba(255,255,255,0.88); font-size: 0.92rem;">
          Registre los ingresos, salidas y permanencias del día y adjunte la foto de su respaldo físico.
        </p>
      </div>
      <a routerLink="/partes-diarias/nueva" class="btn hero-btn">
        + Registrar Parte Diaria
      </a>
    </section>

    <section class="card">
      <div class="card-header">
        <h2>Últimas Partes Diarias</h2>
        <a routerLink="/partes-diarias" class="btn btn-secondary btn-sm">Ver todas</a>
      </div>

      @if (recientes().length === 0) {
        <p class="text-secondary" style="margin: 0;">Aún no existen partes diarias registradas.</p>
      } @else {
        <div class="table-wrap">
          <table class="sidh-table">
            <thead>
              <tr>
                <th>Fecha</th>
                <th>Movimientos</th>
                <th>Respaldo</th>
                <th>Ver</th>
              </tr>
            </thead>
            <tbody>
              @for (p of recientes(); track p.id) {
                <tr>
                  <td><strong>{{ p.fecha | fechaBo }}</strong></td>
                  <td>
                    @if (p.sin_movimiento) {
                      <app-status-badge status="SM" />
                    } @else {
                      {{ p.detalles.length }} registro(s)
                    }
                  </td>
                  <td><app-status-badge [status]="p.respaldo ? 'INTEGRO' : 'PENDIENTE'" /></td>
                  <td>
                    <a
                      routerLink="/partes-diarias/resumen"
                      [queryParams]="{ establecimiento_id: p.id_establecimiento, fecha: p.fecha }"
                      class="btn btn-soft btn-sm"
                    >
                      Resumen
                    </a>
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
      .hero-action {
        background: linear-gradient(135deg, #580910 0%, #3b050a 100%);
        border: none;
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: space-between;
        gap: 1.25rem;
      }
      .hero-btn {
        background: #fff;
        color: var(--sidh-primary);
        font-weight: 700;
        &:hover { background: var(--sidh-primary-soft); }
      }
    `,
  ],
})
export class DependienteInicioComponent implements OnInit {
  private readonly partesSrv = inject(PartesDiariasService);
  readonly hoy = getTodayLaPazISO();
  readonly recientes = signal<ParteDiaria[]>([]);

  ngOnInit(): void {
    this.partesSrv.listar().subscribe({
      next: (list) => this.recientes.set(list.slice(0, 7)),
    });
  }
}
