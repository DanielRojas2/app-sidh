import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import {
  EstadisticaHotelera,
  EstadisticaHoteleraCreate,
  EstadisticaPrevisualizacionResponse,
} from '../models/sidh.models';

export interface EstadisticaFiltros {
  establecimiento_id?: number | null;
  anio?: number | null;
  mes?: number | null;
}

@Injectable({ providedIn: 'root' })
export class EstadisticasHotelerasService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiUrl}/estadisticas-hoteleras`;

  previsualizar(
    establecimientoId: number,
    anio: number,
    mes: number
  ): Observable<EstadisticaPrevisualizacionResponse> {
    const params = new HttpParams()
      .set('anio', String(anio))
      .set('mes', String(mes));
    return this.http.get<EstadisticaPrevisualizacionResponse>(
      `${this.baseUrl}/previsualizar/${establecimientoId}`,
      { params }
    );
  }

  generar(dto: EstadisticaHoteleraCreate): Observable<EstadisticaHotelera> {
    // Anti-BOPLA: únicamente los campos permitidos del contrato
    const payload: EstadisticaHoteleraCreate = {
      id_establecimiento: Number(dto.id_establecimiento),
      anio: Number(dto.anio),
      mes: Number(dto.mes),
      ciudad: dto.ciudad.trim() || 'Oruro',
      empleados_permanentes: Number(dto.empleados_permanentes ?? 0),
      empleados_eventuales: Number(dto.empleados_eventuales ?? 0),
      ...(dto.numero_formulario?.trim()
        ? { numero_formulario: dto.numero_formulario.trim() }
        : {}),
    };
    return this.http.post<EstadisticaHotelera>(this.baseUrl, payload);
  }

  subirRespaldo(estadisticaId: number, file: File): Observable<EstadisticaHotelera> {
    const formData = new FormData();
    formData.append('file', file, file.name);
    return this.http.post<EstadisticaHotelera>(
      `${this.baseUrl}/${estadisticaId}/respaldo`,
      formData
    );
  }

  obtenerRespaldoBlob(estadisticaId: number): Observable<Blob> {
    return this.http.get(`${this.baseUrl}/${estadisticaId}/respaldo`, {
      responseType: 'blob',
    });
  }

  listar(filtros?: EstadisticaFiltros): Observable<EstadisticaHotelera[]> {
    let params = new HttpParams();
    if (filtros?.establecimiento_id) {
      params = params.set('establecimiento_id', String(filtros.establecimiento_id));
    }
    if (filtros?.anio) {
      params = params.set('anio', String(filtros.anio));
    }
    if (filtros?.mes) {
      params = params.set('mes', String(filtros.mes));
    }
    return this.http.get<EstadisticaHotelera[]>(this.baseUrl, { params });
  }

  obtenerPorId(id: number): Observable<EstadisticaHotelera> {
    return this.http.get<EstadisticaHotelera>(`${this.baseUrl}/${id}`);
  }
}
