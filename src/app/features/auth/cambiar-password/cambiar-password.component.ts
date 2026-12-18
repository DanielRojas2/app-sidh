import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';
import { AuthService } from '../../../core/services/auth.service';
import { ToastService } from '../../../core/services/toast.service';
import { matchFieldsValidator, pisiPasswordValidator } from '../../../core/validators/sidh.validators';
import { PasswordStrengthComponent } from '../../../shared/components/password-strength/password-strength.component';

@Component({
  selector: 'app-cambiar-password',
  standalone: true,
  imports: [ReactiveFormsModule, PasswordStrengthComponent],
  template: `
    <div class="page-header">
      <div>
        <h1 class="page-title">Cambiar Contraseña</h1>
        <p class="page-subtitle">Actualice su clave cumpliendo la política de seguridad PISI.</p>
      </div>
    </div>

    <section class="card" style="max-width: 520px;">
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
          <span>Guardar nueva contraseña</span>
        </button>
      </form>
    </section>
  `,
})
export class CambiarPasswordComponent {
  private readonly fb = inject(FormBuilder);
  private readonly auth = inject(AuthService);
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
