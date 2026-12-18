import { HttpClient } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { Observable, of, tap } from 'rxjs';
import { environment } from '../../../environments/environment';
import {
  Categoria,
  EstadoCivil,
  Nacionalidad,
  NacionalidadCreate,
  Profesion,
  ProfesionCreate,
  TipoEstablecimiento,
  TipoHabitacion,
  TipoHabitacionCreate,
} from '../models/sidh.models';

@Injectable({ providedIn: 'root' })
export class CatalogosService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiUrl}/catalogos`;

  readonly categorias = signal<Categoria[]>([]);
  readonly tiposEstablecimiento = signal<TipoEstablecimiento[]>([]);
  readonly departamentos = signal<string[]>([]);
  readonly estadosCiviles = signal<EstadoCivil[]>([]);
  readonly nacionalidades = signal<Nacionalidad[]>([]);
  readonly profesiones = signal<Profesion[]>([]);
  readonly tiposHabitaciones = signal<TipoHabitacion[]>([]);

  loadCategorias(force = false): Observable<Categoria[]> {
    if (!force && this.categorias().length > 0) return of(this.categorias());
    return this.http
      .get<Categoria[]>(`${this.baseUrl}/categorias`)
      .pipe(tap((data) => this.categorias.set(data)));
  }

  loadTiposEstablecimiento(force = false): Observable<TipoEstablecimiento[]> {
    if (!force && this.tiposEstablecimiento().length > 0) return of(this.tiposEstablecimiento());
    return this.http
      .get<TipoEstablecimiento[]>(`${this.baseUrl}/tipos-establecimiento`)
      .pipe(tap((data) => this.tiposEstablecimiento.set(data)));
  }

  loadDepartamentos(force = false): Observable<string[]> {
    if (!force && this.departamentos().length > 0) return of(this.departamentos());
    return this.http
      .get<string[]>(`${this.baseUrl}/departamentos`)
      .pipe(tap((data) => this.departamentos.set(data)));
  }

  loadEstadosCiviles(force = false): Observable<EstadoCivil[]> {
    if (!force && this.estadosCiviles().length > 0) return of(this.estadosCiviles());
    return this.http
      .get<EstadoCivil[]>(`${this.baseUrl}/estados-civiles`)
      .pipe(tap((data) => this.estadosCiviles.set(data)));
  }

  loadNacionalidades(force = false): Observable<Nacionalidad[]> {
    if (!force && this.nacionalidades().length > 0) return of(this.nacionalidades());
    return this.http
      .get<Nacionalidad[]>(`${this.baseUrl}/nacionalidades`)
      .pipe(tap((data) => this.nacionalidades.set(data)));
  }

  createNacionalidad(dto: NacionalidadCreate): Observable<Nacionalidad> {
    const payload: NacionalidadCreate = {
      nacionalidad: dto.nacionalidad.trim(),
      codificacion: dto.codificacion.trim().toUpperCase(),
    };
    return this.http
      .post<Nacionalidad>(`${this.baseUrl}/nacionalidades`, payload)
      .pipe(tap((created) => this.nacionalidades.update((list) => [...list, created])));
  }

  loadProfesiones(force = false): Observable<Profesion[]> {
    if (!force && this.profesiones().length > 0) return of(this.profesiones());
    return this.http
      .get<Profesion[]>(`${this.baseUrl}/profesiones`)
      .pipe(tap((data) => this.profesiones.set(data)));
  }

  createProfesion(dto: ProfesionCreate): Observable<Profesion> {
    const payload: ProfesionCreate = { profesion: dto.profesion.trim() };
    return this.http
      .post<Profesion>(`${this.baseUrl}/profesiones`, payload)
      .pipe(tap((created) => this.profesiones.update((list) => [...list, created])));
  }

  loadTiposHabitaciones(force = false): Observable<TipoHabitacion[]> {
    if (!force && this.tiposHabitaciones().length > 0) return of(this.tiposHabitaciones());
    return this.http
      .get<TipoHabitacion[]>(`${this.baseUrl}/tipos-habitaciones`)
      .pipe(tap((data) => this.tiposHabitaciones.set(data)));
  }

  createTipoHabitacion(dto: TipoHabitacionCreate): Observable<TipoHabitacion> {
    const payload: TipoHabitacionCreate = {
      tipo_habitacion: dto.tipo_habitacion.trim(),
      ...(dto.descripcion?.trim() ? { descripcion: dto.descripcion.trim() } : {}),
    };
    return this.http
      .post<TipoHabitacion>(`${this.baseUrl}/tipos-habitaciones`, payload)
      .pipe(tap((created) => this.tiposHabitaciones.update((list) => [...list, created])));
  }
}
