import { Component, computed, input } from '@angular/core';

@Component({
  selector: 'app-status-badge',
  standalone: true,
  template: `<span class="badge" [class]="badgeClass()">{{ label() }}</span>`,
  styles: [
    `
      .badge {
        display: inline-flex;
        align-items: center;
        gap: 0.3rem;
        padding: 0.22rem 0.65rem;
        border-radius: var(--radius-pill);
        font-size: 0.75rem;
        font-weight: 700;
        letter-spacing: 0.02em;
        white-space: nowrap;
      }
      .badge-success { background: var(--sidh-success-bg); color: var(--sidh-success); }
      .badge-warning { background: var(--sidh-warning-bg); color: var(--sidh-warning); }
      .badge-danger  { background: var(--sidh-danger-bg);  color: var(--sidh-danger); }
      .badge-info    { background: var(--sidh-info-bg);    color: var(--sidh-info); }
      .badge-neutral { background: #e5e7eb; color: #374151; }
    `,
  ],
})
export class StatusBadgeComponent {
  readonly status = input.required<string>();

  readonly label = computed(() => {
    const s = this.status().toUpperCase();
    const map: Record<string, string> = {
      ACTIVO: 'Activo',
      APROBADO: 'Aprobado',
      PENDIENTE: 'Pendiente',
      RECHAZADO: 'Rechazado',
      SUSPENDIDO: 'Suspendido',
      LLEGO: 'Llegó',
      SALIO: 'Salió',
      PERMANECE: 'Permanece',
      SM: 'Sin Movimiento (S/M)',
      INTEGRO: 'Respaldo Íntegro',
      ALTERADO: 'Alterado',
    };
    return map[s] ?? this.status();
  });

  readonly badgeClass = computed(() => {
    const s = this.status().toUpperCase();
    if (['ACTIVO', 'APROBADO', 'LLEGO', 'INTEGRO'].includes(s)) return 'badge-success';
    if (['PENDIENTE', 'PERMANECE', 'SM'].includes(s)) return 'badge-warning';
    if (['RECHAZADO', 'SUSPENDIDO', 'ALTERADO'].includes(s)) return 'badge-danger';
    if (['SALIO'].includes(s)) return 'badge-info';
    return 'badge-neutral';
  });
}
