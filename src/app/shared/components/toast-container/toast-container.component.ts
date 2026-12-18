import { Component, inject } from '@angular/core';
import { ToastService } from '../../../core/services/toast.service';

@Component({
  selector: 'app-toast-container',
  standalone: true,
  template: `
    <div class="toast-stack" role="status" aria-live="polite" aria-atomic="false">
      @for (toast of toastService.toasts(); track toast.id) {
        <div class="toast-item" [class]="'toast-' + toast.type">
          <div class="toast-body">
            <strong class="toast-title">{{ toast.title }}</strong>
            @if (toast.detail) {
              <p class="toast-detail">{{ toast.detail }}</p>
            }
            @if (toast.requestId) {
              <span class="toast-ref">Ref: {{ toast.requestId }}</span>
            }
          </div>
          <button
            type="button"
            class="toast-close"
            (click)="toastService.dismiss(toast.id)"
            aria-label="Cerrar notificación"
          >
            ✕
          </button>
        </div>
      }
    </div>
  `,
  styles: [
    `
      .toast-stack {
        position: fixed;
        top: 1rem;
        right: 1rem;
        z-index: 9999;
        display: flex;
        flex-direction: column;
        gap: 0.6rem;
        width: min(390px, calc(100vw - 2rem));
        pointer-events: none;
      }
      .toast-item {
        pointer-events: auto;
        display: flex;
        align-items: flex-start;
        justify-content: space-between;
        gap: 0.75rem;
        padding: 0.9rem 1rem;
        border-radius: var(--radius-md);
        background: var(--sidh-surface);
        box-shadow: var(--shadow-md);
        border: 1px solid var(--sidh-border);
        border-left: 4px solid var(--sidh-primary);
        animation: toast-in 0.2s ease-out;
      }
      .toast-success { border-left-color: var(--sidh-success); }
      .toast-error { border-left-color: var(--sidh-danger); }
      .toast-warning { border-left-color: var(--sidh-warning); }
      .toast-info { border-left-color: var(--sidh-info); }
      .toast-body { flex: 1; min-width: 0; }
      .toast-title { display: block; font-size: 0.88rem; color: var(--sidh-text); }
      .toast-detail { margin: 0.2rem 0 0; font-size: 0.82rem; color: var(--sidh-text-secondary); }
      .toast-ref { display: inline-block; margin-top: 0.25rem; font-size: 0.7rem; color: var(--sidh-text-muted); font-family: monospace; }
      .toast-close {
        background: transparent;
        border: none;
        color: var(--sidh-text-muted);
        cursor: pointer;
        padding: 0.15rem 0.3rem;
        font-size: 0.85rem;
        line-height: 1;
        &:hover { color: var(--sidh-text); }
      }
      @keyframes toast-in {
        from { opacity: 0; transform: translateY(-8px); }
        to { opacity: 1; transform: translateY(0); }
      }
    `,
  ],
})
export class ToastContainerComponent {
  readonly toastService = inject(ToastService);
}
