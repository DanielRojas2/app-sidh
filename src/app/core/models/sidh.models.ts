// ============================================================================
// Modelos de Dominio y DTOs — SIDH Oruro (Anti-BOPLA / API-SIDH.md)
// ============================================================================

export type Rol = 'ADMIN' | 'GERENTE_PROPIETARIO' | 'DEPENDIENTE';
export type EstadoUsuario = 'PENDIENTE' | 'ACTIVO' | 'RECHAZADO' | 'SUSPENDIDO';
export type EstadoEstablecimiento = 'PENDIENTE' | 'APROBADO' | 'RECHAZADO' | 'SUSPENDIDO';
export type EstadoCivil = 'SOLTERO' | 'CASADO' | 'DIVORCIADO' | 'VIUDO' | 'CONCUBINO';
export type TipoMovimiento = 'LLEGO' | 'SALIO' | 'PERMANECE';
export type EstadoHabitacion = 'LIBRE' | 'OCUPADA';
export type EstadoParteDiaria = 'BORRADOR' | 'ENVIADA';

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
  gerente?: GerenteInfo | null;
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

// --- Habitaciones y Piezas (con capacidad_maxima y estado en tiempo real) ---
export interface HabitacionEstablecimientoCreate {
  id_tipohabitacion: number;
  nro_pieza: string;
  capacidad_maxima?: number;
  descripcion?: string | null;
}

export interface HabitacionEstablecimientoLoteCreate {
  id_tipohabitacion: number;
  nros_pieza: string[];
  capacidad_maxima?: number;
  descripcion?: string | null;
}

export interface HabitacionEstablecimientoUpdate {
  id_tipohabitacion?: number;
  nro_pieza?: string;
  capacidad_maxima?: number;
  estado?: EstadoHabitacion;
  descripcion?: string | null;
}

export interface HabitacionEstablecimiento {
  id: number;
  id_establecimiento: number;
  id_tipohabitacion: number;
  nro_pieza: string;
  capacidad_maxima: number;
  ocupantes_actuales: number;
  estado: EstadoHabitacion;
  descripcion: string | null;
  tipo_habitacion?: TipoHabitacion | null;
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
  registrado_por?: number | null;
}

export interface ParteDiariaCreate {
  id_establecimiento: number;
  fecha?: string | null;
  sin_movimiento: boolean;
  observaciones?: string | null;
  autocompletar_permanecen?: boolean;
  detalles: ParteDiariaDetalleCreate[];
}

export interface ParteDiaria {
  id: number;
  id_establecimiento: number;
  fecha: string;
  estado?: EstadoParteDiaria;
  version?: number;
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

export interface HabitacionOcupadaInfo {
  id: number;
  id_habitacionestablecimiento?: number;
  nro_pieza: string;
  capacidad_maxima?: number;
  ocupantes_actuales?: number;
  estado?: EstadoHabitacion;
  huespedes_actuales?: Array<{ nombre_completo: string; id_nacionalidad?: number | null }>;
}

export interface EstadoHabitacionesResponse {
  id_establecimiento: number;
  habitaciones_ocupadas: HabitacionOcupadaInfo[];
  habitaciones_libres: HabitacionEstablecimiento[];
}

export interface BorradorParteDiariaResponse {
  ventana_inicio: string;
  ventana_fin: string;
  plazo_limite_envio: string;
  en_plazo: boolean;
  segundos_restantes: number;
  desde_cache: boolean;
  parte_diaria: ParteDiaria | null;
}

export interface BorradorUpdateRequest {
  sin_movimiento?: boolean;
  observaciones?: string | null;
  version_esperada?: number;
}

export interface BorradorEnviarRequest {
  fecha?: string;
  version_esperada?: number;
  autocompletar_permanecen?: boolean;
  requerir_respaldo?: boolean;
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

// --- Estadísticas Hoteleras Mensuales (Flujo 5) ---
export interface EstadisticaHoteleraCreate {
  id_establecimiento: number;
  anio: number;
  mes: number;
  ciudad: string;
  empleados_permanentes: number;
  empleados_eventuales: number;
  numero_formulario?: string | null;
}

export interface EstadisticaNacionalidadTotales {
  nacionalidad?: string;
  codificacion?: string;
  nombre?: string;
  ingresos?: number;
  permanencias?: number;
  i?: number;
  p?: number;
}

export interface EstadisticaDatosCalculados {
  seccion_a?: Record<string, unknown>;
  seccion_b?: Record<string, unknown>;
  seccion_c?: Record<string, unknown>;
  columnas?: Array<{ key?: string; label?: string; nombre?: string; codificacion?: string } | string>;
  nacionalidades?: Array<{ key?: string; label?: string; nombre?: string; codificacion?: string } | string>;
  matriz?: Record<string, Record<string, { i?: number; p?: number; I?: number; P?: number; ingresos?: number; permanencias?: number }>> | Array<Record<string, unknown>>;
  filas?: Array<Record<string, unknown>>;
  totales_por_nacionalidad?: Record<string, { i?: number; p?: number; I?: number; P?: number; ingresos?: number; permanencias?: number }>;
  resumen?: {
    nacionales?: { ingreso?: number; ingresos?: number; permanencia?: number; permanencias?: number; total?: number };
    extranjeros?: { ingreso?: number; ingresos?: number; permanencia?: number; permanencias?: number; total?: number };
    total?: { ingreso?: number; ingresos?: number; permanencia?: number; permanencias?: number; total?: number };
    ingreso?: { nals?: number; nacionales?: number; extr?: number; extranjeros?: number; total?: number };
    permanencia?: { nals?: number; nacionales?: number; extr?: number; extranjeros?: number; total?: number };
    totales?: { nals?: number; nacionales?: number; extr?: number; extranjeros?: number; total?: number };
  };
  [key: string]: unknown;
}

export interface EstadisticaHotelera {
  id: number;
  id_establecimiento: number;
  numero_formulario?: string | null;
  anio: number;
  mes: number;
  ciudad: string;
  empleados_permanentes: number;
  empleados_eventuales: number;
  total_empleados?: number;
  total_habitaciones?: number;
  total_plazas_camas?: number;
  datos_calculados?: EstadisticaDatosCalculados | null;
  respaldo: string | null;
  respaldo_nombre_original?: string | null;
  respaldo_mime_type?: string | null;
  creado_en: string;
  actualizado_en?: string;
}

export interface EstadisticaPrevisualizacionResponse {
  id_establecimiento?: number;
  anio?: number;
  mes?: number;
  plazo_limite_entrega?: string;
  en_plazo: boolean;
  segundos_restantes?: number;
  datos_calculados?: EstadisticaDatosCalculados;
  estadistica?: EstadisticaHotelera | null;
  [key: string]: unknown;
}
