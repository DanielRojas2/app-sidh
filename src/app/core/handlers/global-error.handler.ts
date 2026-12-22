import { ErrorHandler, Injectable, inject, isDevMode } from '@angular/core';
import { ToastService } from '../services/toast.service';

/**
 * OWASP A10 (Mishandling of Exceptional Conditions) / A09:
 * Captura excepciones no controladas sin exponer stack traces ni PII al usuario en producción.
 */
@Injectable()
export class GlobalErrorHandler implements ErrorHandler {
  private readonly toast = inject(ToastService);

  handleError(error: unknown): void {
    // Evitar duplicar errores HTTP ya manejados por los componentes
    if (error && typeof error === 'object' && 'status' in error) {
      return;
    }
    if (isDevMode()) {
      console.error('[SIDH Dev Error]', error);
    }
    this.toast.error(
      'Ocurrió un error inesperado',
      'Si el problema persiste, recargue la página o comuníquese con soporte SIDH.'
    );
  }
}
