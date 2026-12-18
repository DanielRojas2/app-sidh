import { Component, OnInit, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';
import { Dependiente, Establecimiento } from '../../../core/models/sidh.models';
import { DependientesService } from '../../../core/services/dependientes.service';
import { EstablecimientosService } from '../../../core/services/establecimientos.service';
import { ToastService } from '../../../core/services/toast.service';
import { celularBoValidator, pisiPasswordValidator } from '../../../core/validators/sidh.validators';
import { PasswordStrengthComponent } from '../../../shared/components/password-strength/password-strength.component';
import { StatusBadgeComponent } from '../../../shared/components/status-badge/status-badge.component';

@Component({
  selector: 'app-gerente-dependientes',
  standalone: true,
  imports: [ReactiveFormsModule, PasswordStrengthComponent, StatusBadgeComponent],
  template: `
    <div class="page-header">
      <div>
        <h1 class="page-title">Gestión de Dependientes</h1>
        <p class="page-subtitle">Dé de alta personal de recepción y controle su acceso al sistema.</p>
      </div>
      <button type="button" class="btn btn-primary" (click)="showForm.set(!showForm())">
        {{ showForm() ? 'Ocultar formulario' : '+ Nuevo Dependiente' }}
      </button>
    </div>

    @if (showForm()) {
      <section class="card mb-2" style="border-top: 4px solid var(--sidh-primary);">
        <div class="card-header">
          <h2>Registrar Nuevo Dependiente</h2>
        </div>
        <form [formGroup]="form" (ngSubmit)="crear()" novalidate>
          <div class="grid-3">
            <div class="form-group">
              <label class="form-label">Nombres <span class="req">*</span></label>
              <input type="text" class="form-control" formControlName="nombres" />
            </div>
            <div class="form-group">
              <label class="form-label">Apellido Paterno <span class="req">*</span></label>
              <input type="text" class="form-control" formControlName="ap_paterno" />
            </div>
            <div class="form-group">
              <label class="form-label">Apellido Materno <span class="req">*</span></label>
              <input type="text" class="form-control" formControlName="ap_materno" />
            </div>
          </div>

          <div class="grid-3">
            <div class="form-group">
              <label class="form-label">CI <span class="req">*</span></label>
              <input type="text" class="form-control" formControlName="ci" />
            </div>
            <div class="form-group">
              <label class="form-label">Celular (8 dígitos) <span class="req">*</span></label>
              <input type="tel" class="form-control" formControlName="celular" maxlength="8" />
            </div>
            <div class="form-group">
              <label class="form-label">Establecimiento <span class="req">*</span></label>
              <select class="form-select" formControlName="id_establecimiento">
                <option [ngValue]="null">Seleccione...</option>
                @for (est of establecimientos(); track est.id) {
                  <option [ngValue]="est.id">{{ est.nombre }}</option>
                }
              </select>
            </div>
          </div>

          <div class="grid-2">
            <div class="form-group">
              <label class="form-label">Correo de acceso <span class="req">*</span></label>
              <input type="email" class="form-control" formControlName="correo" />
            </div>
            <div class="form-group">
              <label class="form-label">Contraseña inicial <span class="req">*</span></label>
              <input type="password" class="form-control" formControlName="password" autocomplete="new-password" />
              <app-password-strength [password]="pwdPreview()" />
            </div>
          </div>

          <button type="submit" class="btn btn-primary" [disabled]="saving()">
            {{ saving() ? 'Creando cuenta...' : 'Crear Dependiente' }}
          </button>
        </form>
      </section>
    }

    <section class="card">
      @if (dependientes().length === 0) {
        <p class="text-secondary" style="margin: 0;">Aún no ha registrado dependientes.</p>
      } @else {
        <div class="table-wrap">
          <table class="sidh-table">
            <thead>
              <tr>
                <th>Nombre Completo</th>
                <th>CI / Celular</th>
                <th>Correo</th>
                <th>Estado</th>
                <th>Acciones</th>
              </tr>
            </thead>
            <tbody>
              @for (dep of dependientes(); track dep.id) {
                <tr>
                  <td><strong>{{ dep.nombres }} {{ dep.ap_paterno }} {{ dep.ap_materno }}</strong></td>
                  <td>{{ dep.ci }} · {{ dep.celular }}</td>
                  <td>{{ dep.correo }}</td>
                  <td><app-status-badge [status]="dep.estado ?? 'ACTIVO'" /></td>
                  <td>
                    <button
                      type="button"
                      class="btn btn-sm"
                      [class.btn-danger]="(dep.estado ?? 'ACTIVO') === 'ACTIVO'"
                      [class.btn-success]="dep.estado === 'SUSPENDIDO'"
                      (click)="toggleEstado(dep)"
                    >
                      {{ (dep.estado ?? 'ACTIVO') === 'ACTIVO' ? 'Suspender' : 'Activar' }}
                    </button>
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      }
    </section>
  `,
})
export class GerenteDependientesComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly depSrv = inject(DependientesService);
  private readonly estSrv = inject(EstablecimientosService);
  private readonly toast = inject(ToastService);

  readonly dependientes = signal<Dependiente[]>([]);
  readonly establecimientos = signal<Establecimiento[]>([]);
  readonly showForm = signal(false);
  readonly saving = signal(false);
  readonly pwdPreview = signal('');

  readonly form = this.fb.nonNullable.group({
    nombres: ['', [Validators.required]],
    ap_paterno: ['', [Validators.required]],
    ap_materno: ['', [Validators.required]],
    ci: ['', [Validators.required]],
    celular: ['', [Validators.required, celularBoValidator()]],
    correo: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required, pisiPasswordValidator()]],
    id_establecimiento: [null as number | null, [Validators.required]],
  });

  ngOnInit(): void {
    this.form.controls.password.valueChanges.subscribe((v) => this.pwdPreview.set(v ?? ''));
    this.estSrv.listar('APROBADO').subscribe({
      next: (list) => {
        this.establecimientos.set(list);
        if (list.length === 1) {
          this.form.controls.id_establecimiento.setValue(list[0].id);
        }
      },
    });
    this.cargar();
  }

  cargar(): void {
    this.depSrv.listar().subscribe({ next: (list) => this.dependientes.set(list) });
  }

  crear(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    this.saving.set(true);
    const v = this.form.getRawValue();
    this.depSrv
      .crear({
        ...v,
        id_establecimiento: Number(v.id_establecimiento),
      })
      .subscribe({
        next: () => {
          this.saving.set(false);
          this.form.reset();
          this.showForm.set(false);
          this.toast.success('Dependiente creado', 'El usuario ya puede iniciar sesión.');
          this.cargar();
        },
        error: (err: HttpErrorResponse) => {
          this.saving.set(false);
          this.toast.fromHttpError(err, 'No se pudo registrar al dependiente');
        },
      });
  }

  toggleEstado(dep: Dependiente): void {
    const nuevo = (dep.estado ?? 'ACTIVO') === 'ACTIVO' ? 'SUSPENDIDO' : 'ACTIVO';
    this.depSrv.cambiarEstado(dep.id, nuevo).subscribe({
      next: () => {
        this.toast.success('Estado actualizado', `${dep.nombres} ahora está ${nuevo}.`);
        this.cargar();
      },
      error: (err: HttpErrorResponse) =>
        this.toast.fromHttpError(err, 'No se pudo cambiar el estado'),
    });
  }
}
