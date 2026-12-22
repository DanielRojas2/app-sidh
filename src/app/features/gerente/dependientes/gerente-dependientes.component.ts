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
        <h1 class="page-title">Mi Personal</h1>
        <p class="page-subtitle">Crea accesos para tus recepcionistas o suspende su ingreso cuando lo necesites.</p>
      </div>
      <button type="button" class="btn btn-primary btn-sm" (click)="showForm.set(!showForm())">
        {{ showForm() ? 'Cerrar' : '+ Nuevo Personal' }}
      </button>
    </div>

    @if (showForm()) {
      <section class="card mb-2" style="border-top: 3px solid var(--sidh-primary);">
        <div class="card-header">
          <h2>Registrar Dependiente / Recepcionista</h2>
        </div>
        <form [formGroup]="form" (ngSubmit)="crear()" novalidate>
          <div class="form-group">
            <label class="form-label">Nombres <span class="req">*</span></label>
            <input type="text" class="form-control" formControlName="nombres" placeholder="Ej. Ana" />
          </div>

          <div class="grid-2">
            <div class="form-group">
              <label class="form-label">Apellido Paterno <span class="req">*</span></label>
              <input type="text" class="form-control" formControlName="ap_paterno" />
            </div>
            <div class="form-group">
              <label class="form-label">Apellido Materno <span class="req">*</span></label>
              <input type="text" class="form-control" formControlName="ap_materno" />
            </div>
          </div>

          <div class="grid-2">
            <div class="form-group">
              <label class="form-label">CI <span class="req">*</span></label>
              <input type="text" class="form-control" formControlName="ci" />
            </div>
            <div class="form-group">
              <label class="form-label">Celular (8 dígitos) <span class="req">*</span></label>
              <input type="tel" class="form-control" formControlName="celular" maxlength="8" />
            </div>
          </div>

          @if (establecimientos().length > 1) {
            <div class="form-group">
              <label class="form-label">Establecimiento asignado <span class="req">*</span></label>
              <select class="form-select" formControlName="id_establecimiento">
                <option [ngValue]="null">Elige un establecimiento...</option>
                @for (est of establecimientos(); track est.id) {
                  <option [ngValue]="est.id">{{ est.nombre }}</option>
                }
              </select>
            </div>
          }

          <div class="grid-2">
            <div class="form-group">
              <label class="form-label">Correo para iniciar sesión <span class="req">*</span></label>
              <input type="email" class="form-control" formControlName="correo" placeholder="recepcion@hotel.bo" />
            </div>
            <div class="form-group">
              <label class="form-label">Contraseña inicial <span class="req">*</span></label>
              <input type="password" class="form-control" formControlName="password" autocomplete="new-password" />
              <app-password-strength [password]="pwdPreview()" />
            </div>
          </div>

          <button type="submit" class="btn btn-primary btn-block" [disabled]="saving()">
            {{ saving() ? 'Creando cuenta...' : 'Crear acceso' }}
          </button>
        </form>
      </section>
    }

    <!-- Tarjetas táctiles amigables para móvil y escritorio -->
    <section class="data-panel">
      <div class="data-toolbar">
        <strong style="font-size: 0.9rem;">Personal registrado ({{ dependientes().length }})</strong>
      </div>

      @if (dependientes().length === 0) {
        <div style="padding: 2rem 1rem; text-align: center; color: var(--sidh-text-muted); font-size: 0.88rem;">
          Aún no registraste personal de recepción. Toca <strong>"+ Nuevo Personal"</strong> para crear un acceso.
        </div>
      } @else {
        <div class="person-list">
          @for (dep of dependientes(); track dep.id) {
            <article class="person-card">
              <div class="person-info">
                <div class="flex-wrap" style="gap: 0.45rem;">
                  <strong>{{ dep.nombres }} {{ dep.ap_paterno }} {{ dep.ap_materno }}</strong>
                  <app-status-badge [status]="dep.estado ?? 'ACTIVO'" />
                </div>
                <span class="p-sub">{{ dep.correo }}</span>
                <span class="p-sub">CI: {{ dep.ci }} · Cel: {{ dep.celular }}</span>
              </div>

              <button
                type="button"
                class="btn btn-sm"
                [class.btn-secondary]="(dep.estado ?? 'ACTIVO') === 'ACTIVO'"
                [class.btn-success]="dep.estado === 'SUSPENDIDO'"
                (click)="toggleEstado(dep)"
              >
                {{ (dep.estado ?? 'ACTIVO') === 'ACTIVO' ? 'Suspender acceso' : 'Reactivar acceso' }}
              </button>
            </article>
          }
        </div>
      }
    </section>
  `,
  styles: [
    `
      .person-list {
        display: flex;
        flex-direction: column;
      }
      .person-card {
        padding: 0.95rem 1.1rem;
        border-bottom: 1px solid var(--sidh-border);
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: space-between;
        gap: 0.75rem;
        &:last-child { border-bottom: none; }
      }
      .person-info {
        display: flex;
        flex-direction: column;
        gap: 0.15rem;
        strong { font-size: 0.92rem; }
      }
      .p-sub {
        font-size: 0.78rem;
        color: var(--sidh-text-muted);
      }
    `,
  ],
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
        if (list.length >= 1) {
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
          if (this.establecimientos().length >= 1) {
            this.form.controls.id_establecimiento.setValue(this.establecimientos()[0].id);
          }
          this.showForm.set(false);
          this.toast.success('Personal creado', 'Ya puede iniciar sesión con su correo y contraseña.');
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
