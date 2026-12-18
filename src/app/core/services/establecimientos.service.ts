import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import {
  Establecimiento,
  EstablecimientoCreate,
  EstablecimientoUpdate,
  EstadoEstablecimiento,
} from '../models/sidh.models';

@Injectable({ providedIn: 'root' })
export class EstablecimientosService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiUrl}/establecimientos`;

  listar(estado?: EstadoEstablecimiento): Observable<Establecimiento[]> {
    let params = new HttpParams();
    if (estado) {
      params = params.set('estado', estado);
    }
    return this.http.get<Establecimiento[]>(this.baseUrl, { params });
  }

  obtenerPorId(id: number): Observable<Establecimiento> {
    return this.http.get<Establecimiento>(`${this.baseUrl}/${id}`);
  }

  actualizar(id: number, dto: EstablecimientoUpdate): Observable<Establecimiento> {
    // Anti-BOPLA: enviar solo campos definidos
    const payload: EstablecimientoUpdate = {};
    if (dto.nombre !== undefined) payload.nombre = dto.nombre.trim();
    if (dto.direccion !== undefined) payload.direccion = dto.direccion.trim();
    if (dto.coordenadas !== undefined) payload.coordenadas = dto.coordenadas?.trim() || null;
    if (dto.contacto !== undefined) payload.contacto = dto.contacto.trim();
    if (dto.id_categoria !== undefined) payload.id_categoria = Number(dto.id_categoria);
    if (dto.id_tipoestablecimiento !== undefined) {
      payload.id_tipoestablecimiento = Number(dto.id_tipoestablecimiento);
    }
    return this.http.patch<Establecimiento>(`${this.baseUrl}/${id}`, payload);
  }

  solicitarAdicional(dto: EstablecimientoCreate): Observable<Establecimiento> {
    const payload: EstablecimientoCreate = {
      nombre: dto.nombre.trim(),
      direccion: dto.direccion.trim(),
      coordenadas: dto.coordenadas?.trim() || null,
      contacto: dto.contacto.trim(),
      id_categoria: Number(dto.id_categoria),
      id_tipoestablecimiento: Number(dto.id_tipoestablecimiento),
    };
    return this.http.post<Establecimiento>(`${this.baseUrl}/solicitar-adicional`, payload);
  }
}
