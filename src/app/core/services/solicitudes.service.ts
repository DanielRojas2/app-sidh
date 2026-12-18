import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import {
  Establecimiento,
  EstadoEstablecimiento,
  RevisionSolicitudRequest,
  SolicitudRegistroCreate,
  SolicitudRegistroResponse,
} from '../models/sidh.models';

@Injectable({ providedIn: 'root' })
export class SolicitudesService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiUrl}/solicitudes`;

  registrarSolicitud(dto: SolicitudRegistroCreate): Observable<SolicitudRegistroResponse> {
    // Anti-BOPLA: whitelisting explícito de campos
    const payload: SolicitudRegistroCreate = {
      gerente: {
        nombres: dto.gerente.nombres.trim(),
        ap_paterno: dto.gerente.ap_paterno.trim(),
        ap_materno: dto.gerente.ap_materno.trim(),
        ci: dto.gerente.ci.trim(),
        celular: dto.gerente.celular.trim(),
        correo: dto.gerente.correo.trim().toLowerCase(),
        password: dto.gerente.password,
      },
      establecimiento: {
        nombre: dto.establecimiento.nombre.trim(),
        direccion: dto.establecimiento.direccion.trim(),
        coordenadas: dto.establecimiento.coordenadas?.trim() || null,
        contacto: dto.establecimiento.contacto.trim(),
        id_categoria: Number(dto.establecimiento.id_categoria),
        id_tipoestablecimiento: Number(dto.establecimiento.id_tipoestablecimiento),
      },
    };
    return this.http.post<SolicitudRegistroResponse>(`${this.baseUrl}/registro`, payload);
  }

  listar(estado: EstadoEstablecimiento = 'PENDIENTE'): Observable<Establecimiento[]> {
    const params = new HttpParams().set('estado', estado);
    return this.http.get<Establecimiento[]>(this.baseUrl, { params });
  }

  aprobar(establecimientoId: number, observacion?: string): Observable<Establecimiento> {
    const payload: RevisionSolicitudRequest = {
      observacion: observacion?.trim() || null,
    };
    return this.http.post<Establecimiento>(
      `${this.baseUrl}/${establecimientoId}/aprobar`,
      payload
    );
  }

  rechazar(establecimientoId: number, observacion: string): Observable<Establecimiento> {
    const payload: RevisionSolicitudRequest = {
      observacion: observacion.trim(),
    };
    return this.http.post<Establecimiento>(
      `${this.baseUrl}/${establecimientoId}/rechazar`,
      payload
    );
  }
}
