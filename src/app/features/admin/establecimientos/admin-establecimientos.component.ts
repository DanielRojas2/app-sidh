import { Component, OnInit, inject, signal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { Establecimiento, EstadoEstablecimiento } from '../../../core/models/sidh.models';
import { EstablecimientosService } from '../../../core/services/establecimientos.service';
import { ToastService } from '../../../core/services/toast.service';
import { StatusBadgeComponent } from '../../../shared/components/status-badge/status-badge.component';

@Component({
  selector: 'app-admin-establecimientos',
  standalone: true,
  imports: [StatusBadgeComponent],
  template: `
    <div class="page-header">
      <div>
        <h1 class="page-title">Establecimientos Departamentales</h1>
        <p class="page-subtitle">Padrón global de establecimientos de hospedaje registrados en SIDH.</p>
      </div>
      <div class="flex-wrap">
        <button type="button" class="btn btn-sm" [class.btn-primary]="!filtro()" [class.btn-secondary]="!!filtro()" (click)="filtrar(undefined)">Todos</button>
        <button type="button" class="btn btn-sm" [class.btn-primary]="filtro() === 'APROBADO'" [class.btn-secondary]="filtro() !== 'APROBADO'" (click)="filtrar('APROBADO')">Aprobados</button>
        <button type="button" class="btn btn-sm" [class.btn-primary]="filtro() === 'PENDIENTE'" [class.btn-secondary]="filtro() !== 'PENDIENTE'" (click)="filtrar('PENDIENTE')">Pendientes</button>
      </div>
    </div>

    <section class="card">
      @if (loading()) {
        <p class="text-secondary">Cargando establecimientos...</p>
      } @else if (items().length === 0) {
        <p class="text-secondary" style="margin: 0;">No existen establecimientos registrados para el filtro seleccionado.</p>
      } @else {
        <div class="table-wrap">
          <table class="sidh-table">
            <thead>
              <tr>
                <th>ID</th>
                <th>Nombre</th>
                <th>Dirección</th>
                <th>Contacto</th>
                <th>Estado</th>
              </tr>
            </thead>
            <tbody>
              @for (est of items(); track est.id) {
                <tr>
                  <td>#{{ est.id }}</td>
                  <td><strong>{{ est.nombre }}</strong></td>
                  <td>{{ est.direccion }}</td>
                  <td>{{ est.contacto }}</td>
                  <td><app-status-badge [status]="est.estado" /></td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      }
    </section>
  `,
})
export class AdminEstablecimientosComponent implements OnInit {
  private readonly srv = inject(EstablecimientosService);
  private readonly toast = inject(ToastService);

  readonly items = signal<Establecimiento[]>([]);
  readonly filtro = signal<EstadoEstablecimiento | undefined>('APROBADO');
  readonly loading = signal(false);

  ngOnInit(): void {
    this.cargar();
  }

  filtrar(estado: EstadoEstablecimiento | undefined): void {
    this.filtro.set(estado);
    this.cargar();
  }

  cargar(): void {
    this.loading.set(true);
    this.srv.listar(this.filtro()).subscribe({
      next: (list) => {
        this.loading.set(false);
        this.items.set(list);
      },
      error: (err: HttpErrorResponse) => {
        this.loading.set(false);
        this.toast.fromHttpError(err, 'No se pudo cargar establecimientos');
      },
    });
  }
}
