import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import {
  EstadoHabitacion,
  HabitacionEstablecimiento,
  HabitacionEstablecimientoCreate,
  HabitacionEstablecimientoLoteCreate,
  HabitacionEstablecimientoUpdate,
} from '../models/sidh.models';

@Injectable({ providedIn: 'root' })
export class HabitacionesService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiUrl}/habitaciones`;

  listarPorEstablecimiento(
    establecimientoId: number,
    estado?: EstadoHabitacion
  ): Observable<HabitacionEstablecimiento[]> {
    let params = new HttpParams();
    if (estado) {
      params = params.set('estado', estado);
    }
    return this.http.get<HabitacionEstablecimiento[]>(
      `${this.baseUrl}/establecimiento/${establecimientoId}`,
      { params }
    );
  }

  crearIndividual(
    establecimientoId: number,
    dto: HabitacionEstablecimientoCreate
  ): Observable<HabitacionEstablecimiento> {
    const payload: HabitacionEstablecimientoCreate = {
      id_tipohabitacion: Number(dto.id_tipohabitacion),
      nro_pieza: dto.nro_pieza.trim(),
      capacidad_maxima: Number(dto.capacidad_maxima ?? 1),
      ...(dto.descripcion?.trim() ? { descripcion: dto.descripcion.trim() } : {}),
    };
    return this.http.post<HabitacionEstablecimiento>(
      `${this.baseUrl}/establecimiento/${establecimientoId}`,
      payload
    );
  }

  crearLote(
    establecimientoId: number,
    dto: HabitacionEstablecimientoLoteCreate
  ): Observable<HabitacionEstablecimiento[]> {
    const payload: HabitacionEstablecimientoLoteCreate = {
      id_tipohabitacion: Number(dto.id_tipohabitacion),
      nros_pieza: dto.nros_pieza.map((n) => n.trim()).filter((n) => n.length > 0),
      capacidad_maxima: Number(dto.capacidad_maxima ?? 1),
      ...(dto.descripcion?.trim() ? { descripcion: dto.descripcion.trim() } : {}),
    };
    return this.http.post<HabitacionEstablecimiento[]>(
      `${this.baseUrl}/establecimiento/${establecimientoId}/lote`,
      payload
    );
  }

  actualizar(
    habitacionId: number,
    dto: HabitacionEstablecimientoUpdate
  ): Observable<HabitacionEstablecimiento> {
    const payload: HabitacionEstablecimientoUpdate = {};
    if (dto.id_tipohabitacion !== undefined) {
      payload.id_tipohabitacion = Number(dto.id_tipohabitacion);
    }
    if (dto.nro_pieza !== undefined) {
      payload.nro_pieza = dto.nro_pieza.trim();
    }
    if (dto.capacidad_maxima !== undefined) {
      payload.capacidad_maxima = Number(dto.capacidad_maxima);
    }
    if (dto.estado !== undefined) {
      payload.estado = dto.estado;
    }
    if (dto.descripcion !== undefined) {
      payload.descripcion = dto.descripcion?.trim() || null;
    }
    return this.http.patch<HabitacionEstablecimiento>(
      `${this.baseUrl}/${habitacionId}`,
      payload
    );
  }

  eliminar(habitacionId: number): Observable<void> {
    return this.http.delete<void>(`${this.baseUrl}/${habitacionId}`);
  }
}
