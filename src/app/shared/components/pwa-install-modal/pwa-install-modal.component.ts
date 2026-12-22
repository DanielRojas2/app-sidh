import { Component, inject } from '@angular/core';
import { PwaInstallService } from '../../../core/services/pwa-install.service';

@Component({
  selector: 'app-pwa-install-modal',
  standalone: true,
  template: `
    @if (pwa.showInstructions()) {
      <div class="pwa-backdrop" role="dialog" aria-modal="true" aria-labelledby="pwa-title" (click)="pwa.closeInstructions()">
        <div class="pwa-modal" (click)="$event.stopPropagation()">
          <div class="flex-between mb-1">
            <h3 id="pwa-title" style="margin: 0; color: var(--sidh-primary);">Instalar SIDH Oruro</h3>
            <button type="button" class="btn btn-ghost btn-sm" (click)="pwa.closeInstructions()" aria-label="Cerrar">✕</button>
          </div>

          @if (pwa.isIos()) {
            <p class="text-secondary" style="font-size: 0.88rem; margin-top: 0;">
              Para instalar la aplicación en tu iPhone o iPad:
            </p>
            <ol class="pwa-steps">
              <li>Toca el botón <strong>Compartir</strong> en la barra inferior de Safari.</li>
              <li>Desliza y selecciona <strong>"Agregar a pantalla de inicio"</strong>.</li>
              <li>Toca <strong>"Agregar"</strong> en la esquina superior derecha.</li>
            </ol>
          } @else {
            <p class="text-secondary" style="font-size: 0.88rem; margin-top: 0;">
              Para instalar la aplicación en tu dispositivo:
            </p>
            <ol class="pwa-steps">
              <li>Abre el menú del navegador (<strong>⋮</strong> o <strong>☰</strong>).</li>
              <li>Selecciona <strong>"Instalar aplicación"</strong> o <strong>"Agregar a la pantalla principal"</strong>.</li>
              <li>Confirma tocando <strong>"Instalar"</strong>.</li>
            </ol>
            @if (pwa.isInsecureLan()) {
              <p class="pwa-note">
                Nota: al acceder por dirección IP local en HTTP, el navegador requiere HTTPS para mostrar el instalador automático en un toque. En producción (HTTPS) se instalará directamente al pulsar el botón.
              </p>
            }
          }

          <div style="display: flex; justify-content: flex-end; margin-top: 1rem;">
            <button type="button" class="btn btn-primary btn-sm" (click)="pwa.closeInstructions()">Entendido</button>
          </div>
        </div>
      </div>
    }
  `,
  styles: [
    `
      .pwa-backdrop {
        position: fixed;
        inset: 0;
        background: rgba(15, 23, 42, 0.55);
        backdrop-filter: blur(2px);
        z-index: 9800;
        display: grid;
        place-items: center;
        padding: 1rem;
      }
      .pwa-modal {
        background: var(--sidh-surface);
        border-radius: var(--radius-lg);
        padding: 1.35rem;
        width: min(430px, 100%);
        box-shadow: var(--shadow-lg);
      }
      .pwa-steps {
        margin: 0;
        padding-left: 1.2rem;
        font-size: 0.86rem;
        color: var(--sidh-text);
        display: flex;
        flex-direction: column;
        gap: 0.45rem;
      }
      .pwa-note {
        margin: 0.75rem 0 0;
        padding: 0.55rem 0.75rem;
        border-radius: var(--radius-sm);
        background: var(--sidh-surface-muted);
        font-size: 0.76rem;
        color: var(--sidh-text-secondary);
      }
    `,
  ],
})
export class PwaInstallModalComponent {
  readonly pwa = inject(PwaInstallService);
}
