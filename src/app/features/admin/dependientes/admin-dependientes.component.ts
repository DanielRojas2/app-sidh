import { Component, OnInit, inject, signal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { Dependiente } from '../../../core/models/sidh.models';
import { DependientesService } from '../../../core/services/dependientes.service';
import { ToastService } from '../../../core/services/toast.service';
import { StatusBadgeComponent } from '../../../shared/components/status-badge/status-badge.component';

@Component({
  selector: 'app-admin-dependientes',
  standalone: true,
  imports: [StatusBadgeComponent],
  template: `
    <div class="page-header">
      <div>
        <h1 class="page-title">Dependientes Registrados</h1>
        <p class="page-subtitle">Personal de recepción habilitado en establecimientos del departamento.</p>
      </div>
    </div>

    <section class="data-panel">
      @if (loading()) {
        <div style="padding: 2rem; text-align: center; color: var(--sidh-text-muted); font-size: 0.88rem;">Cargando dependientes...</div>
      } @else if (items().length === 0) {
        <div style="padding: 2rem; text-align: center; color: var(--sidh-text-muted); font-size: 0.88rem;">No hay dependientes registrados.</div>
      } @else {
        <div class="table-wrap">
          <table class="sidh-table">
            <thead>
              <tr>
                <th>Dependiente</th>
                <th>CI / Celular</th>
                <th>Correo</th>
                <th>Establecimiento</th>
                <th>Estado</th>
                <th style="text-align: right;">Acción</th>
              </tr>
            </thead>
            <tbody>
              @for (dep of items(); track dep.id) {
                <tr>
                  <td><strong>{{ dep.nombres }} {{ dep.ap_paterno }} {{ dep.ap_materno }}</strong></td>
                  <td>{{ dep.ci }} · {{ dep.celular }}</td>
                  <td>{{ dep.correo }}</td>
                  <td>#{{ dep.id_establecimiento }}</td>
                  <td><app-status-badge [status]="dep.estado ?? 'ACTIVO'" /></td>
                  <td style="text-align: right;">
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
export class AdminDependientesComponent implements OnInit {
  private readonly srv = inject(DependientesService);
  private readonly toast = inject(ToastService);

  readonly items = signal<Dependiente[]>([]);
  readonly loading = signal(false);

  ngOnInit(): void {
    this.cargar();
  }

  cargar(): void {
    this.loading.set(true);
    this.srv.listar().subscribe({
      next: (list) => {
        this.loading.set(false);
        this.items.set(list);
      },
      error: (err: HttpErrorResponse) => {
        this.loading.set(false);
        this.toast.fromHttpError(err, 'No se pudo cargar dependientes');
      },
    });
  }

  toggleEstado(dep: Dependiente): void {
    const nuevo = (dep.estado ?? 'ACTIVO') === 'ACTIVO' ? 'SUSPENDIDO' : 'ACTIVO';
    this.srv.cambiarEstado(dep.id, nuevo).subscribe({
      next: () => {
        this.toast.success('Estado actualizado', `${dep.nombres} ahora está ${nuevo}.`);
        this.cargar();
      },
      error: (err: HttpErrorResponse) =>
        this.toast.fromHttpError(err, 'No se pudo cambiar el estado'),
    });
  }
}
