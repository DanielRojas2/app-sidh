import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import {
  ParteDiaria,
  ParteDiariaCreate,
  ParteDiariaDetalleCreate,
  ResumenDiario,
  VerificacionRespaldo,
} from '../models/sidh.models';

export interface ParteDiariaFiltros {
  establecimiento_id?: number | null;
  fecha?: string | null;
  sin_movimiento?: boolean | null;
}

/**
 * Construye un DTO de detalle estrictamente conforme a Anti-BOPLA (extra="forbid")
 * y a los campos permitidos por tipo_movimiento en API-SIDH.md.
 */
export function sanitizeDetalleForApi(
  raw: ParteDiariaDetalleCreate
): ParteDiariaDetalleCreate {
  const nombre = raw.nombre_completo.trim();
  const hora = raw.hora_movimiento?.trim()
    ? raw.hora_movimiento.trim().length === 5
      ? `${raw.hora_movimiento.trim()}:00`
      : raw.hora_movimiento.trim()
    : null;

  if (raw.tipo_movimiento === 'SALIO') {
    const out: ParteDiariaDetalleCreate = {
      tipo_movimiento: 'SALIO',
      nombre_completo: nombre,
    };
    if (hora) out.hora_movimiento = hora;
    return out;
  }

  if (raw.tipo_movimiento === 'PERMANECE') {
    return {
      tipo_movimiento: 'PERMANECE',
      nombre_completo: nombre,
      id_habitacionestablecimiento: Number(raw.id_habitacionestablecimiento),
      id_nacionalidad: Number(raw.id_nacionalidad),
    };
  }

  // LLEGO
  const out: ParteDiariaDetalleCreate = {
    tipo_movimiento: 'LLEGO',
    nombre_completo: nombre,
    nro_ci_pasaporte: raw.nro_ci_pasaporte?.trim() || null,
    edad: raw.edad !== null && raw.edad !== undefined ? Number(raw.edad) : null,
    estado_civil: raw.estado_civil ?? null,
    id_habitacionestablecimiento: Number(raw.id_habitacionestablecimiento),
    id_nacionalidad: Number(raw.id_nacionalidad),
    id_profesion: Number(raw.id_profesion),
  };
  if (hora) out.hora_movimiento = hora;
  if (raw.procedencia?.trim()) out.procedencia = raw.procedencia.trim();
  return out;
}

export function buildParteDiariaPayload(dto: ParteDiariaCreate): ParteDiariaCreate {
  const payload: ParteDiariaCreate = {
    id_establecimiento: Number(dto.id_establecimiento),
    sin_movimiento: Boolean(dto.sin_movimiento),
    detalles: dto.sin_movimiento
      ? []
      : dto.detalles.map((d) => sanitizeDetalleForApi(d)),
  };
  if (dto.fecha?.trim()) {
    payload.fecha = dto.fecha.trim();
  }
  if (dto.observaciones?.trim()) {
    payload.observaciones = dto.observaciones.trim();
  }
  return payload;
}

@Injectable({ providedIn: 'root' })
export class PartesDiariasService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiUrl}/partes-diarias`;

  listar(filtros?: ParteDiariaFiltros): Observable<ParteDiaria[]> {
    let params = new HttpParams();
    if (filtros?.establecimiento_id) {
      params = params.set('establecimiento_id', String(filtros.establecimiento_id));
    }
    if (filtros?.fecha) {
      params = params.set('fecha', filtros.fecha);
    }
    if (filtros?.sin_movimiento !== null && filtros?.sin_movimiento !== undefined) {
      params = params.set('sin_movimiento', String(filtros.sin_movimiento));
    }
    return this.http.get<ParteDiaria[]>(this.baseUrl, { params });
  }

  obtenerPorId(parteId: number): Observable<ParteDiaria> {
    return this.http.get<ParteDiaria>(`${this.baseUrl}/${parteId}`);
  }

  crear(dto: ParteDiariaCreate): Observable<ParteDiaria> {
    const payload = buildParteDiariaPayload(dto);
    return this.http.post<ParteDiaria>(this.baseUrl, payload);
  }

  subirRespaldo(parteId: number, file: File): Observable<ParteDiaria> {
    const formData = new FormData();
    formData.append('file', file, file.name);
    return this.http.post<ParteDiaria>(`${this.baseUrl}/${parteId}/respaldo`, formData);
  }

  verificarRespaldo(parteId: number): Observable<VerificacionRespaldo> {
    return this.http.get<VerificacionRespaldo>(
      `${this.baseUrl}/${parteId}/verificar-respaldo`
    );
  }

  obtenerResumenDiario(
    establecimientoId: number,
    fecha: string
  ): Observable<ResumenDiario> {
    const params = new HttpParams()
      .set('establecimiento_id', String(establecimientoId))
      .set('fecha', fecha);
    return this.http.get<ResumenDiario>(`${this.baseUrl}/resumen-diario`, { params });
  }
}
