import { Component, effect, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { AuthService } from './core/services/auth.service';
import { PwaInstallService } from './core/services/pwa-install.service';
import { SessionTimeoutService } from './core/services/session-timeout.service';
import { ToastContainerComponent } from './shared/components/toast-container/toast-container.component';
import { SessionTimeoutModalComponent } from './shared/components/session-timeout-modal/session-timeout-modal.component';
import { PwaInstallModalComponent } from './shared/components/pwa-install-modal/pwa-install-modal.component';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [
    RouterOutlet,
    ToastContainerComponent,
    SessionTimeoutModalComponent,
    PwaInstallModalComponent,
  ],
  template: `
    <router-outlet />
    <app-toast-container />
    <app-session-timeout-modal />
    <app-pwa-install-modal />
  `,
})
export class App {
  private readonly auth = inject(AuthService);
  private readonly sessionTimeout = inject(SessionTimeoutService);
  // Inicializa el listener global de beforeinstallprompt desde el arranque
  private readonly _pwa = inject(PwaInstallService);

  constructor() {
    effect(() => {
      if (this.auth.isAuthenticated()) {
        this.sessionTimeout.start();
      } else {
        this.sessionTimeout.stop();
      }
    });
  }
}
