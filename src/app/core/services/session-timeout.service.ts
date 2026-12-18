import { Injectable, NgZone, inject, signal } from '@angular/core';
import { environment } from '../../../environments/environment';
import { AuthService } from './auth.service';
import { ToastService } from './toast.service';

/**
 * Control PISI / OWASP A07: cierre automático de sesión por inactividad
 * con aviso previo de 60 segundos.
 */
@Injectable({ providedIn: 'root' })
export class SessionTimeoutService {
  private readonly auth = inject(AuthService);
  private readonly toast = inject(ToastService);
  private readonly zone = inject(NgZone);

  private warningTimer: ReturnType<typeof setTimeout> | null = null;
  private logoutTimer: ReturnType<typeof setTimeout> | null = null;
  private countdownInterval: ReturnType<typeof setInterval> | null = null;
  private listening = false;

  private readonly _warningVisible = signal(false);
  private readonly _remainingSeconds = signal(60);

  readonly warningVisible = this._warningVisible.asReadonly();
  readonly remainingSeconds = this._remainingSeconds.asReadonly();

  private readonly activityEvents = ['mousemove', 'mousedown', 'keydown', 'touchstart', 'scroll'];
  private readonly boundReset = () => {
    if (!this._warningVisible()) {
      this.resetTimers();
    }
  };

  start(): void {
    if (this.listening) return;
    this.listening = true;

    this.zone.runOutsideAngular(() => {
      this.activityEvents.forEach((ev) =>
        window.addEventListener(ev, this.boundReset, { passive: true })
      );
    });

    this.resetTimers();
  }

  stop(): void {
    if (!this.listening) return;
    this.listening = false;

    this.activityEvents.forEach((ev) => window.removeEventListener(ev, this.boundReset));
    this.clearTimers();
    this._warningVisible.set(false);
  }

  continueSession(): void {
    this._warningVisible.set(false);
    this.resetTimers();
  }

  private resetTimers(): void {
    this.clearTimers();
    if (!this.auth.isAuthenticated()) return;

    const totalMs = environment.sessionIdleTimeoutMs;
    const warnBeforeMs = environment.sessionWarningBeforeMs;
    const warnAtMs = Math.max(totalMs - warnBeforeMs, 5000);

    this.zone.runOutsideAngular(() => {
      this.warningTimer = setTimeout(() => {
        this.zone.run(() => this.showWarning(Math.round(warnBeforeMs / 1000)));
      }, warnAtMs);

      this.logoutTimer = setTimeout(() => {
        this.zone.run(() => this.forceLogout());
      }, totalMs);
    });
  }

  private showWarning(seconds: number): void {
    this._remainingSeconds.set(seconds);
    this._warningVisible.set(true);

    if (this.countdownInterval) clearInterval(this.countdownInterval);
    this.countdownInterval = setInterval(() => {
      this._remainingSeconds.update((s) => Math.max(0, s - 1));
    }, 1000);
  }

  private forceLogout(): void {
    this.stop();
    this.toast.warning(
      'Sesión cerrada por inactividad',
      'Por seguridad (PISI), su sesión se cerró automáticamente.'
    );
    this.auth.logout(true).subscribe();
  }

  private clearTimers(): void {
    if (this.warningTimer) clearTimeout(this.warningTimer);
    if (this.logoutTimer) clearTimeout(this.logoutTimer);
    if (this.countdownInterval) clearInterval(this.countdownInterval);
    this.warningTimer = null;
    this.logoutTimer = null;
    this.countdownInterval = null;
  }
}
