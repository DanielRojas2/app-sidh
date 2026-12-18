import { Component, inject } from '@angular/core';
import { AuthService } from '../../../core/services/auth.service';
import { SessionTimeoutService } from '../../../core/services/session-timeout.service';

@Component({
  selector: 'app-session-timeout-modal',
  standalone: true,
  template: `
    @if (timeout.warningVisible()) {
      <div class="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="timeout-title">
        <div class="modal-card">
          <h3 id="timeout-title">Su sesión está por expirar</h3>
          <p>
            Por normativa de seguridad institucional (PISI), su sesión se cerrará
            automáticamente por inactividad en
            <strong>{{ timeout.remainingSeconds() }} segundos</strong>.
          </p>
          <div class="modal-actions">
            <button type="button" class="btn btn-secondary" (click)="logoutNow()">
              Cerrar sesión
            </button>
            <button type="button" class="btn btn-primary" (click)="timeout.continueSession()">
              Continuar trabajando
            </button>
          </div>
        </div>
      </div>
    }
  `,
  styles: [
    `
      .modal-backdrop {
        position: fixed;
        inset: 0;
        background: rgba(15, 23, 42, 0.6);
        backdrop-filter: blur(3px);
        z-index: 10000;
        display: grid;
        place-items: center;
        padding: 1rem;
      }
      .modal-card {
        background: var(--sidh-surface);
        border-radius: var(--radius-lg);
        padding: 1.5rem;
        width: min(420px, 100%);
        box-shadow: var(--shadow-lg);

        h3 { margin: 0 0 0.6rem; color: var(--sidh-primary); }
        p { margin: 0 0 1.25rem; font-size: 0.92rem; color: var(--sidh-text-secondary); }
      }
      .modal-actions {
        display: flex;
        justify-content: flex-end;
        gap: 0.6rem;
      }
    `,
  ],
})
export class SessionTimeoutModalComponent {
  readonly timeout = inject(SessionTimeoutService);
  private readonly auth = inject(AuthService);

  logoutNow(): void {
    this.timeout.stop();
    this.auth.logout(true).subscribe();
  }
}
