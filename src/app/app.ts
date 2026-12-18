import { Component, effect, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { AuthService } from './core/services/auth.service';
import { SessionTimeoutService } from './core/services/session-timeout.service';
import { ToastContainerComponent } from './shared/components/toast-container/toast-container.component';
import { SessionTimeoutModalComponent } from './shared/components/session-timeout-modal/session-timeout-modal.component';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [RouterOutlet, ToastContainerComponent, SessionTimeoutModalComponent],
  template: `
    <router-outlet />
    <app-toast-container />
    <app-session-timeout-modal />
  `,
})
export class App {
  private readonly auth = inject(AuthService);
  private readonly sessionTimeout = inject(SessionTimeoutService);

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
