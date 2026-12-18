import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import {
  HabitacionBase,
  HabitacionBaseCreate,
  HabitacionEstablecimiento,
  HabitacionEstablecimientoCreate,
} from '../models/sidh.models';

@Injectable({ providedIn: 'root' })
export class HabitacionesService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiUrl}/habitaciones`;

  listarCatalogoBase(): Observable<HabitacionBase[]> {
    return this.http.get<HabitacionBase[]>(this.baseUrl);
  }

  crearCatalogoBase(dto: HabitacionBaseCreate): Observable<HabitacionBase> {
    const payload: HabitacionBaseCreate = {
      descripcion: dto.descripcion.trim(),
      id_tipohabitacion: Number(dto.id_tipohabitacion),
    };
    return this.http.post<HabitacionBase>(this.baseUrl, payload);
  }

  listarPorEstablecimiento(establecimientoId: number): Observable<HabitacionEstablecimiento[]> {
    return this.http.get<HabitacionEstablecimiento[]>(
      `${this.baseUrl}/establecimiento/${establecimientoId}`
    );
  }

  asignarAEstablecimiento(
    establecimientoId: number,
    dto: HabitacionEstablecimientoCreate
  ): Observable<HabitacionEstablecimiento> {
    const payload: HabitacionEstablecimientoCreate = {
      id_habitacion: Number(dto.id_habitacion),
      nro_pieza: dto.nro_pieza.trim(),
      ...(dto.descripcion?.trim() ? { descripcion: dto.descripcion.trim() } : {}),
    };
    return this.http.post<HabitacionEstablecimiento>(
      `${this.baseUrl}/establecimiento/${establecimientoId}`,
      payload
    );
  }
}
