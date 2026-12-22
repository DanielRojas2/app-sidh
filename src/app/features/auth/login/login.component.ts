import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { AuthService } from '../../../core/services/auth.service';
import { PwaInstallService } from '../../../core/services/pwa-install.service';
import { ToastService } from '../../../core/services/toast.service';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink],
  templateUrl: './login.component.html',
  styleUrl: './login.component.scss',
})
export class LoginComponent {
  private readonly fb = inject(FormBuilder);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  readonly pwa = inject(PwaInstallService);

  readonly loading = signal(false);
  readonly showPassword = signal(false);
  readonly helpOpen = signal(false);
  readonly errorBanner = signal<string | null>(null);

  readonly form = this.fb.nonNullable.group({
    correo: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required, Validators.minLength(6)]],
  });

  submit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    this.loading.set(true);
    this.errorBanner.set(null);

    this.auth.login(this.form.getRawValue()).subscribe({
      next: (user) => {
        this.loading.set(false);
        this.toast.success('Bienvenido a SIDH Oruro', `Sesión iniciada como ${user.correo}`);
        this.router.navigate([this.auth.getHomeRouteForRole(user.rol)]);
      },
      error: (err: HttpErrorResponse) => {
        this.loading.set(false);
        const detail = err.error?.detail;
        if (err.status === 401) {
          this.errorBanner.set(detail ?? 'Correo electrónico o contraseña incorrectos.');
        } else if (err.status === 403) {
          this.errorBanner.set(
            detail ?? 'Su cuenta aún está pendiente de aprobación o se encuentra suspendida.'
          );
        } else if (err.status === 423) {
          this.errorBanner.set(
            detail ?? 'Cuenta bloqueada temporalmente por demasiados intentos fallidos.'
          );
        } else {
          this.errorBanner.set(detail ?? 'No se pudo iniciar sesión. Intente nuevamente.');
        }
        this.toast.fromHttpError(err, 'Error al iniciar sesión');
      },
    });
  }
}
