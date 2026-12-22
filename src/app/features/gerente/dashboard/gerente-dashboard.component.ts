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
    <div class="mob-home">
      <header class="home-greeting">
        <span class="date-pill">Hoy · {{ hoy | fechaBo }}</span>
        <h1>Bienvenido a tu panel</h1>
        <p>Administra tu establecimiento, tus habitaciones y registra tus Partes Diarias fácilmente.</p>
      </header>

      <!-- Acción principal del día -->
      <section class="hero-card">
        <div>
          <span class="hero-tag">{{ partesHoy().length > 0 ? '✓ Parte de hoy registrada' : 'Jornada de hoy' }}</span>
          <h2>Parte Diaria</h2>
          <p>Anota los huéspedes que llegaron, salieron o permanecen hoy y sube la foto de tu hoja.</p>
        </div>
        <a routerLink="/partes-diarias/nueva" class="btn hero-btn">
          + Registrar Parte Diaria
        </a>
      </section>

      <!-- Accesos rápidos en grilla táctil 2x2 -->
      <section class="shortcuts-grid" aria-label="Accesos rápidos">
        <a routerLink="/gerente/habitaciones" class="shortcut-card">
          <div class="sc-icon">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M2 4v16"/><path d="M2 8h18a2 2 0 0 1 2 2v10"/><path d="M2 17h20"/><path d="M6 8v9"/></svg>
          </div>
          <strong>Mis Habitaciones</strong>
          <span>Agrega y organiza tus piezas</span>
        </a>

        <a routerLink="/gerente/dependientes" class="shortcut-card">
          <div class="sc-icon">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/></svg>
          </div>
          <strong>Mi Personal ({{ dependientesCount() }})</strong>
          <span>Crea accesos para recepción</span>
        </a>

        <a routerLink="/partes-diarias" class="shortcut-card">
          <div class="sc-icon">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>
          </div>
          <strong>Historial de Partes</strong>
          <span>Revisa días anteriores y fotos</span>
        </a>

        <a routerLink="/estadisticas-hoteleras" class="shortcut-card">
          <div class="sc-icon">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/></svg>
          </div>
          <strong>Estadísticas Mensuales</strong>
          <span>Genera tu formulario antes del 6</span>
        </a>

        <a routerLink="/gerente/establecimientos" class="shortcut-card">
          <div class="sc-icon">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="4" y="2" width="16" height="20" rx="2"/><path d="M9 22v-4h6v4"/></svg>
          </div>
          <strong>Mis Hoteles ({{ establecimientos().length }})</strong>
          <span>Actualiza datos o agrega otro</span>
        </a>
      </section>

      <!-- Lista amigable de sus establecimientos -->
      <section class="est-section">
        <div class="flex-between mb-1">
          <h2 class="section-title">Tus Establecimientos</h2>
          <a routerLink="/gerente/establecimientos" class="see-all">Gestionar →</a>
        </div>

        @if (establecimientos().length === 0) {
          <div class="card" style="text-align: center; color: var(--sidh-text-muted); font-size: 0.86rem;">
            Aún no tienes establecimientos cargados.
          </div>
        } @else {
          <div class="est-cards">
            @for (est of establecimientos(); track est.id) {
              <article class="est-card">
                <div>
                  <strong>{{ est.nombre }}</strong>
                  <span>{{ est.direccion }}</span>
                </div>
                <app-status-badge [status]="est.estado" />
              </article>
            }
          </div>
        }
      </section>
    </div>
  `,
  styles: [
    `
      .mob-home {
        max-width: 820px;
        margin: 0 auto;
        display: flex;
        flex-direction: column;
        gap: 1.15rem;
      }
      .home-greeting {
        .date-pill {
          display: inline-block;
          font-size: 0.76rem;
          font-weight: 700;
          color: var(--sidh-primary);
          background: var(--sidh-primary-soft);
          padding: 0.2rem 0.65rem;
          border-radius: 99px;
          margin-bottom: 0.35rem;
        }
        h1 { margin: 0; font-size: 1.4rem; }
        p { margin: 0.2rem 0 0; font-size: 0.88rem; color: var(--sidh-text-secondary); }
      }
      .hero-card {
        background: linear-gradient(145deg, #6b0f1a 0%, #480810 100%);
        border-radius: var(--radius-xl);
        padding: 1.25rem;
        color: #fff;
        display: flex;
        flex-direction: column;
        gap: 1rem;
        box-shadow: var(--shadow-sm);

        @media (min-width: 640px) {
          flex-direction: row;
          align-items: center;
          justify-content: space-between;
        }

        .hero-tag {
          display: inline-block;
          font-size: 0.72rem;
          font-weight: 700;
          padding: 0.18rem 0.55rem;
          border-radius: 99px;
          background: rgba(255, 255, 255, 0.16);
          color: #fde68a;
          margin-bottom: 0.4rem;
        }
        h2 { margin: 0 0 0.25rem; font-size: 1.2rem; color: #fff; }
        p { margin: 0; font-size: 0.85rem; color: rgba(255, 255, 255, 0.88); max-width: 440px; }
      }
      .hero-btn {
        background: #fff;
        color: var(--sidh-primary);
        min-height: 44px;
        font-weight: 700;
        white-space: nowrap;
        &:hover { background: var(--sidh-primary-soft); }
      }
      .shortcuts-grid {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 0.75rem;

        @media (min-width: 768px) {
          grid-template-columns: repeat(4, minmax(0, 1fr));
        }
      }
      .shortcut-card {
        background: var(--sidh-surface);
        border: 1px solid var(--sidh-border);
        border-radius: var(--radius-lg);
        padding: 0.95rem;
        text-decoration: none;
        color: var(--sidh-text);
        display: flex;
        flex-direction: column;
        gap: 0.3rem;
        transition: border-color var(--transition-fast), box-shadow var(--transition-fast);

        .sc-icon {
          width: 36px;
          height: 36px;
          border-radius: var(--radius-md);
          background: var(--sidh-primary-soft);
          color: var(--sidh-primary);
          display: grid;
          place-items: center;
          margin-bottom: 0.2rem;
        }
        strong { font-size: 0.88rem; line-height: 1.2; }
        span { font-size: 0.75rem; color: var(--sidh-text-muted); line-height: 1.3; }

        &:hover {
          border-color: var(--sidh-primary-border);
          box-shadow: var(--shadow-sm);
        }
      }
      .section-title { margin: 0; font-size: 0.98rem; }
      .see-all { font-size: 0.82rem; font-weight: 600; text-decoration: none; }
      .est-cards {
        display: flex;
        flex-direction: column;
        gap: 0.6rem;
      }
      .est-card {
        background: var(--sidh-surface);
        border: 1px solid var(--sidh-border);
        border-radius: var(--radius-lg);
        padding: 0.9rem 1rem;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 0.75rem;

        strong { display: block; font-size: 0.92rem; }
        span { display: block; font-size: 0.78rem; color: var(--sidh-text-muted); }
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
