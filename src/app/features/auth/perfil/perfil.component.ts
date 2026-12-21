import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';
import { AuthService } from '../../../core/services/auth.service';
import { ToastService } from '../../../core/services/toast.service';
import { matchFieldsValidator, pisiPasswordValidator } from '../../../core/validators/sidh.validators';
import { PasswordStrengthComponent } from '../../../shared/components/password-strength/password-strength.component';
import { StatusBadgeComponent } from '../../../shared/components/status-badge/status-badge.component';
import { FechaBoPipe } from '../../../shared/pipes/fecha-bo.pipe';

@Component({
  selector: 'app-perfil',
  standalone: true,
  imports: [ReactiveFormsModule, PasswordStrengthComponent, StatusBadgeComponent, FechaBoPipe],
  template: `
    <div class="page-header">
      <div>
        <h1 class="page-title">Mi Perfil</h1>
        <p class="page-subtitle">Información de su cuenta y cambio de contraseña.</p>
      </div>
    </div>

    <div class="grid-2" style="align-items: start;">
      <section class="card">
        <div class="card-header">
          <h2>Datos de la Cuenta</h2>
        </div>
        @if (auth.user(); as u) {
          <div class="perfil-list">
            <div class="perfil-row">
              <span>Correo electrónico</span>
              <strong>{{ u.correo }}</strong>
            </div>
            <div class="perfil-row">
              <span>Rol</span>
              <strong>{{ formatRole(u.rol) }}</strong>
            </div>
            <div class="perfil-row">
              <span>Estado</span>
              <app-status-badge [status]="u.estado" />
            </div>
            @if (u.ultimo_acceso) {
              <div class="perfil-row">
                <span>Último acceso</span>
                <strong>{{ u.ultimo_acceso | fechaBo }}</strong>
              </div>
            }
          </div>
        }
      </section>

      <section class="card">
        <div class="card-header">
          <h2>Cambiar Contraseña</h2>
        </div>
        <form [formGroup]="form" (ngSubmit)="submit()" novalidate>
          <div class="form-group">
            <label class="form-label" for="pwd-actual">Contraseña actual <span class="req">*</span></label>
            <input id="pwd-actual" type="password" class="form-control" formControlName="password_actual" autocomplete="current-password" />
          </div>

          <div class="form-group">
            <label class="form-label" for="pwd-nueva">Nueva contraseña <span class="req">*</span></label>
            <input id="pwd-nueva" type="password" class="form-control" formControlName="password_nueva" autocomplete="new-password" />
            <app-password-strength [password]="passwordPreview()" />
          </div>

          <div class="form-group">
            <label class="form-label" for="pwd-confirm">Confirmar nueva contraseña <span class="req">*</span></label>
            <input id="pwd-confirm" type="password" class="form-control" formControlName="confirmar" autocomplete="new-password" />
            @if (form.controls.confirmar.touched && form.errors?.['fieldsMismatch']) {
              <span class="form-error">Las contraseñas nuevas no coinciden.</span>
            }
          </div>

          <button type="submit" class="btn btn-primary" [disabled]="loading()">
            @if (loading()) { <span class="spinner"></span> }
            <span>Actualizar contraseña</span>
          </button>
        </form>
      </section>
    </div>
  `,
  styles: [
    `
      .perfil-list {
        display: flex;
        flex-direction: column;
        gap: 0.75rem;
      }
      .perfil-row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 0.75rem;
        padding-bottom: 0.65rem;
        border-bottom: 1px solid var(--sidh-border);
        font-size: 0.9rem;

        &:last-child { border-bottom: none; padding-bottom: 0; }
        span { color: var(--sidh-text-secondary); }
      }
    `,
  ],
})
export class PerfilComponent {
  private readonly fb = inject(FormBuilder);
  readonly auth = inject(AuthService);
  private readonly toast = inject(ToastService);

  readonly loading = signal(false);
  readonly passwordPreview = signal('');

  readonly form = this.fb.nonNullable.group(
    {
      password_actual: ['', [Validators.required]],
      password_nueva: ['', [Validators.required, pisiPasswordValidator()]],
      confirmar: ['', [Validators.required]],
    },
    { validators: matchFieldsValidator('password_nueva', 'confirmar') }
  );

  constructor() {
    this.form.controls.password_nueva.valueChanges.subscribe((v) =>
      this.passwordPreview.set(v ?? '')
    );
  }

  formatRole(rol: string): string {
    if (rol === 'ADMIN') return 'Administrador';
    if (rol === 'GERENTE_PROPIETARIO') return 'Gerente / Propietario';
    return 'Dependiente';
  }

  submit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    this.loading.set(true);
    const { password_actual, password_nueva } = this.form.getRawValue();
    this.auth.changePassword({ password_actual, password_nueva }).subscribe({
      next: () => {
        this.loading.set(false);
        this.form.reset();
        this.toast.success('Contraseña actualizada', 'Su nueva clave ha sido registrada.');
      },
      error: (err: HttpErrorResponse) => {
        this.loading.set(false);
        this.toast.fromHttpError(err, 'No se pudo actualizar la contraseña');
      },
    });
  }
}
