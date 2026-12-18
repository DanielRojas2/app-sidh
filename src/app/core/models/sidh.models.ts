// ============================================================================
// Modelos de Dominio y DTOs — SIDH Oruro (Anti-BOPLA / API-SIDH.md)
// ============================================================================

export type Rol = 'ADMIN' | 'GERENTE_PROPIETARIO' | 'DEPENDIENTE';
export type EstadoUsuario = 'PENDIENTE' | 'ACTIVO' | 'RECHAZADO' | 'SUSPENDIDO';
export type EstadoEstablecimiento = 'PENDIENTE' | 'APROBADO' | 'RECHAZADO' | 'SUSPENDIDO';
export type EstadoCivil = 'SOLTERO' | 'CASADO' | 'DIVORCIADO' | 'VIUDO' | 'CONCUBINO';
export type TipoMovimiento = 'LLEGO' | 'SALIO' | 'PERMANECE';

// --- Errores API ---
export interface ValidationFieldError {
  field: string;
  message: string;
}

export interface ApiErrorResponse {
  error: string;
  detail: string;
  errors?: ValidationFieldError[];
  request_id?: string;
}

// --- Auth ---
export interface LoginRequest {
  correo: string;
  password: string;
}

export interface TokenResponse {
  access_token: string;
  refresh_token: string;
  token_type: 'bearer';
  expires_in: number;
}

export interface UsuarioMe {
  id: number;
  correo: string;
  rol: Rol;
  estado: EstadoUsuario;
  ultimo_acceso: string | null;
}

export interface ChangePasswordRequest {
  password_actual: string;
  password_nueva: string;
}

// --- Catálogos ---
export interface Categoria {
  id: number;
  categoria?: string;
  nombre?: string;
  descripcion?: string | null;
}

export interface TipoEstablecimiento {
  id: number;
  tipo_establecimiento?: string;
  nombre?: string;
  descripcion?: string | null;
}

export interface Nacionalidad {
  id: number;
  nacionalidad: string;
  codificacion: string;
}

export interface NacionalidadCreate {
  nacionalidad: string;
  codificacion: string;
}

export interface Profesion {
  id: number;
  profesion: string;
}

export interface ProfesionCreate {
  profesion: string;
}

export interface TipoHabitacion {
  id: number;
  tipo_habitacion: string;
  descripcion?: string | null;
}

export interface TipoHabitacionCreate {
  tipo_habitacion: string;
  descripcion?: string | null;
}

// --- Solicitudes de Registro ---
export interface GerenteRegistroCreate {
  nombres: string;
  ap_paterno: string;
  ap_materno: string;
  ci: string;
  celular: string;
  correo: string;
  password: string;
}

export interface EstablecimientoCreate {
  nombre: string;
  direccion: string;
  coordenadas?: string | null;
  contacto: string;
  id_categoria: number;
  id_tipoestablecimiento: number;
}

export interface SolicitudRegistroCreate {
  gerente: GerenteRegistroCreate;
  establecimiento: EstablecimientoCreate;
}

export interface GerenteInfo {
  id: number;
  id_usuario: number;
  nombres: string;
  ap_paterno: string;
  ap_materno: string;
  ci: string;
  celular: string;
  correo: string;
}

export interface Establecimiento {
  id: number;
  nombre: string;
  direccion: string;
  coordenadas: string | null;
  contacto: string;
  id_categoria: number;
  id_tipoestablecimiento: number;
  id_gerentepropietario: number;
  estado: EstadoEstablecimiento;
  observacion_revision: string | null;
  aprobado_en: string | null;
  creado_en: string;
}

export interface EstablecimientoUpdate {
  nombre?: string;
  direccion?: string;
  coordenadas?: string | null;
  contacto?: string;
  id_categoria?: number;
  id_tipoestablecimiento?: number;
}

export interface SolicitudRegistroResponse {
  mensaje: string;
  gerente: GerenteInfo;
  establecimiento: Establecimiento;
}

export interface RevisionSolicitudRequest {
  observacion?: string | null;
}

// --- Habitaciones y Piezas ---
export interface HabitacionBase {
  id: number;
  descripcion: string;
  id_tipohabitacion: number;
}

export interface HabitacionBaseCreate {
  descripcion: string;
  id_tipohabitacion: number;
}

export interface HabitacionEstablecimientoCreate {
  id_habitacion: number;
  nro_pieza: string;
  descripcion?: string | null;
}

export interface HabitacionEstablecimiento {
  id: number;
  id_establecimiento: number;
  id_habitacion: number;
  nro_pieza: string;
  descripcion: string | null;
}

// --- Dependientes ---
export interface DependienteCreate {
  nombres: string;
  ap_paterno: string;
  ap_materno: string;
  ci: string;
  celular: string;
  correo: string;
  password: string;
  id_establecimiento: number;
}

export interface Dependiente {
  id: number;
  id_usuario: number;
  nombres: string;
  ap_paterno: string;
  ap_materno: string;
  ci: string;
  celular: string;
  correo: string;
  id_establecimiento: number;
  estado?: EstadoUsuario;
}

export interface DependienteEstadoUpdate {
  estado: 'ACTIVO' | 'SUSPENDIDO';
}

// --- Partes Diarias (Maestro-Detalle) ---
export interface ParteDiariaDetalleCreate {
  tipo_movimiento: TipoMovimiento;
  hora_movimiento?: string | null;
  nombre_completo: string;
  procedencia?: string | null;
  nro_ci_pasaporte?: string | null;
  edad?: number | null;
  estado_civil?: EstadoCivil | null;
  id_habitacionestablecimiento?: number | null;
  id_nacionalidad?: number | null;
  id_profesion?: number | null;
}

export interface ParteDiariaDetalle extends ParteDiariaDetalleCreate {
  id: number;
  id_partediaria: number;
}

export interface ParteDiariaCreate {
  id_establecimiento: number;
  fecha?: string | null;
  sin_movimiento: boolean;
  observaciones?: string | null;
  detalles: ParteDiariaDetalleCreate[];
}

export interface ParteDiaria {
  id: number;
  id_establecimiento: number;
  fecha: string;
  sin_movimiento: boolean;
  observaciones: string | null;
  respaldo: string | null;
  respaldo_nombre_original: string | null;
  respaldo_mime_type: string | null;
  respaldo_tamano_bytes: number | null;
  respaldo_sha256: string | null;
  respaldo_hmac: string | null;
  respaldo_metadatos: Record<string, unknown> | null;
  registrado_por: number;
  creado_en: string;
  actualizado_en: string;
  detalles: ParteDiariaDetalle[];
}

export interface ResumenDiario {
  id_partediaria: number | null;
  fecha: string;
  id_establecimiento: number;
  sin_movimiento: boolean;
  observaciones: string | null;
  respaldo: string | null;
  respaldo_sha256: string | null;
  llegaron: ParteDiariaDetalle[];
  salieron: ParteDiariaDetalle[];
  permanecen: ParteDiariaDetalle[];
}

export interface VerificacionRespaldo {
  parte_id: number;
  integro: boolean;
  respaldo_sha256: string | null;
  motivos: string[];
}
