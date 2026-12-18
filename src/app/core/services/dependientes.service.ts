import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import {
  Dependiente,
  DependienteCreate,
  DependienteEstadoUpdate,
} from '../models/sidh.models';

@Injectable({ providedIn: 'root' })
export class DependientesService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiUrl}/dependientes`;

  listar(): Observable<Dependiente[]> {
    return this.http.get<Dependiente[]>(this.baseUrl);
  }

  crear(dto: DependienteCreate): Observable<Dependiente> {
    const payload: DependienteCreate = {
      nombres: dto.nombres.trim(),
      ap_paterno: dto.ap_paterno.trim(),
      ap_materno: dto.ap_materno.trim(),
      ci: dto.ci.trim(),
      celular: dto.celular.trim(),
      correo: dto.correo.trim().toLowerCase(),
      password: dto.password,
      id_establecimiento: Number(dto.id_establecimiento),
    };
    return this.http.post<Dependiente>(this.baseUrl, payload);
  }

  cambiarEstado(
    dependienteId: number,
    estado: 'ACTIVO' | 'SUSPENDIDO'
  ): Observable<Dependiente> {
    const payload: DependienteEstadoUpdate = { estado };
    return this.http.patch<Dependiente>(
      `${this.baseUrl}/${dependienteId}/estado`,
      payload
    );
  }
}
