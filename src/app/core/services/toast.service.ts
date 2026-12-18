import { Injectable, signal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { ApiErrorResponse } from '../models/sidh.models';

export type ToastType = 'success' | 'error' | 'warning' | 'info';

export interface ToastMessage {
  id: number;
  type: ToastType;
  title: string;
  detail?: string;
  requestId?: string;
}

@Injectable({ providedIn: 'root' })
export class ToastService {
  private nextId = 1;
  private readonly _toasts = signal<ToastMessage[]>([]);
  readonly toasts = this._toasts.asReadonly();

  show(type: ToastType, title: string, detail?: string, requestId?: string, durationMs = 5500): void {
    const id = this.nextId++;
    this._toasts.update((list) => [...list, { id, type, title, detail, requestId }]);
    if (durationMs > 0) {
      setTimeout(() => this.dismiss(id), durationMs);
    }
  }

  success(title: string, detail?: string): void {
    this.show('success', title, detail, undefined, 4500);
  }

  info(title: string, detail?: string): void {
    this.show('info', title, detail, undefined, 5000);
  }

  warning(title: string, detail?: string): void {
    this.show('warning', title, detail, undefined, 6000);
  }

  error(title: string, detail?: string, requestId?: string): void {
    this.show('error', title, detail, requestId, 7500);
  }

  dismiss(id: number): void {
    this._toasts.update((list) => list.filter((t) => t.id !== id));
  }

  /**
   * Traduce respuestas de error estándar de API-SIDH.md con trazabilidad request_id (OWASP A09 / PISI).
   */
  fromHttpError(err: HttpErrorResponse, fallbackTitle = 'No se pudo completar la operación'): void {
    if (err.status === 0) {
      this.error(
        'Sin conexión con el servidor',
        'Verifique su conexión de red o que el servicio SIDH esté disponible.'
      );
      return;
    }

    const body = err.error as Partial<ApiErrorResponse> | null;
    const reqId = body?.request_id;
    let detail = body?.detail;

    if (body?.errors?.length) {
      const firstErrors = body.errors
        .slice(0, 3)
        .map((e) => `${e.field}: ${e.message}`)
        .join(' · ');
      detail = detail ? `${detail} (${firstErrors})` : firstErrors;
    }

    switch (err.status) {
      case 401:
        this.error('Autenticación requerida', detail ?? 'Credenciales inválidas o sesión expirada.', reqId);
        break;
      case 403:
        this.error('Acceso denegado', detail ?? 'No cuenta con permisos o su cuenta aún no está activa.', reqId);
        break;
      case 404:
        this.error('Recurso no encontrado', detail ?? 'El registro solicitado no existe.', reqId);
        break;
      case 409:
        this.warning('Conflicto de registro', detail ?? 'Ya existe un registro duplicado.');
        break;
      case 422:
        this.error('Error de validación', detail ?? 'Revise los datos ingresados en el formulario.', reqId);
        break;
      case 423:
        this.error('Cuenta bloqueada temporalmente', detail ?? 'Demasiados intentos fallidos. Intente más tarde.', reqId);
        break;
      case 429:
        this.warning('Límite de solicitudes excedido', detail ?? 'Espere un momento antes de intentar nuevamente.');
        break;
      default:
        this.error(fallbackTitle, detail ?? `Error del servidor (HTTP ${err.status}).`, reqId);
        break;
    }
  }
}
