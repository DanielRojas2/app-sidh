# Documentación de la API — SIDH ("Partes Diarias")

Guía técnica y funcional de integración para el frontend en **Angular 22** con el backend **SIDH (FastAPI + SQLAlchemy + Pydantic)**.

- **Base URL (Desarrollo)**: `http://127.0.0.1:8000`
- **Prefijo API**: `/api/v1`
- **Formato**: `application/json; charset=utf-8`
- **Zona horaria oficial**: `America/La_Paz` (`UTC-4`)
- **Swagger interactivo (solo desarrollo)**: `http://127.0.0.1:8000/docs`

---

## 1. Proceso de Negocio End-to-End

El sistema digitaliza el ciclo completo del registro de **Partes Diarias** con segregación de funciones (PISI / ISO 27001):

```mermaid
flowchart TD
    A["1. Gerente/Propietario llena formulario público de solicitud"] --> B["POST /api/v1/solicitudes/registro (Estado: PENDIENTE)"]
    B --> C["2. Admin inicia sesión y revisa solicitudes pendientes"]
    C --> D{"Decisión del Admin"}
    D -->|Rechazar| E["POST /api/v1/solicitudes/{id}/rechazar (Estado: RECHAZADO)"]
    D -->|Aprobar| F["POST /api/v1/solicitudes/{id}/aprobar (Usuario: ACTIVO, Establecimiento: APROBADO)"]
    F --> G["3. Gerente/Propietario inicia sesión (JWT)"]
    G --> H["Configura habitaciones/piezas del establecimiento"]
    G --> I["Da de alta y habilita/suspende Dependientes"]
    H --> J["4. Gerente o Dependiente registra ingresos diarios (Parte Diaria)"]
    I --> J
    J --> K["Registra salidas (PATCH /partes-diarias/{id}/salida)"]
    K --> L["5. Consulta y Resumen Diario (Llegaron, Salieron, Permanecen)"]
    L --> M["Admin consulta reportes globales para control turístico"]
```

### Reglas de Negocio Críticas para la UI en Angular 22

1. **Política Anti-BOPLA (`extra="forbid"`)**: el backend rechaza con `422` cualquier campo adicional no definido en el contrato JSON. En Angular, envía únicamente las propiedades esperadas por cada DTO (no envíes objetos completos de respuesta de vuelta en un `PATCH`/`POST`).
2. **Política de Contraseñas (PISI)**: mínimo **10 caracteres**, al menos 1 mayúscula, 1 minúscula, 1 dígito y 1 carácter especial.
3. **Regla Categoría vs. Tipo de Establecimiento**:
   - Si el usuario elige tipo **`Alojamiento`**, el selector de categoría solo debe ofrecer **`A`** y **`B`**.
   - Si elige **`Hotel`**, **`Apart Hotel`**, **`Hostal`** o **`Residencial`**, solo debe ofrecer **`5 estrellas`** a **`1 estrella`**.
4. **Regla de Procedencia en Parte Diaria**:
   - Campo **opcional** (`null` permitido siempre).
   - Si la nacionalidad seleccionada es **Bolivia (`BOL`)**, mostrar un selector desplegable con los **9 departamentos** (`GET /api/v1/catalogos/departamentos`) y opción vacía.
   - Si la nacionalidad **NO es Bolivia**, mostrar un **campo de texto libre opcional** (máx. 100 caracteres) para que el dependiente o gerente pueda registrar o no la procedencia del huésped.
5. **Aislamiento por Establecimiento (Anti-BOLA)**:
   - Un `GERENTE_PROPIETARIO` solo ve y edita sus propios establecimientos, habitaciones, dependientes y partes diarias.
   - Un `DEPENDIENTE` solo opera sobre el establecimiento al que fue asignado.
   - Un `ADMIN` tiene visibilidad global de consulta y aprueba/rechaza solicitudes.

---

## 2. Autenticación JWT, Sesiones y Roles

### Roles (`RolEnum`)
- `ADMIN`
- `GERENTE_PROPIETARIO`
- `DEPENDIENTE`

### Cabecera de Autenticación
Todos los endpoints protegidos requieren:
```http
Authorization: Bearer <access_token>
```

### Ciclo de Vida del Token
- **`access_token`**: vigencia corta (30 minutos por defecto).
- **`refresh_token`**: vigencia de 7 días con **rotación obligatoria** (al usar `/auth/refresh`, el token anterior queda revocado y se emite un nuevo par).
- **Bloqueo por fuerza bruta**: 5 intentos fallidos de login bloquean temporalmente la cuenta (`423 Locked`).
- **Logout real**: `POST /api/v1/auth/logout` revoca inmediatamente el `access_token` actual y, si se envía en el body, también el `refresh_token`.

---

## 3. Formato Estándar de Errores

Todas las respuestas de error mantienen una estructura uniforme con trazabilidad (`request_id`):

```json
{
  "error": "BUSINESS_RULE_VIOLATION",
  "detail": "La categoría 'A' solo puede utilizarse en establecimientos de tipo Alojamiento.",
  "request_id": "a7f3e210-4b2a-4c11-9d2a-8c42b1c9e011"
}
```

Para errores de validación de esquema (`422`), se incluye el arreglo `errors`:
```json
{
  "error": "VALIDATION_ERROR",
  "detail": "Error de validación en los datos enviados.",
  "errors": [
    { "field": "gerente.celular", "message": "String should match pattern '^\\d{8}$'" }
  ],
  "request_id": "a7f3e210-4b2a-4c11-9d2a-8c42b1c9e011"
}
```

| Código HTTP | `error` | Significado |
| :---: | :--- | :--- |
| `401` | `AUTHENTICATION_ERROR` / `TOKEN_EXPIRED` / `TOKEN_REVOKED` | Sin token, credenciales inválidas o sesión expirada/revocada. |
| `403` | `FORBIDDEN` | Rol sin permiso, cuenta no `ACTIVO` (ej. `PENDIENTE`) o recurso de otro establecimiento. |
| `404` | `NOT_FOUND` | Entidad inexistente. |
| `409` | `CONFLICT` | Registro duplicado (correo, CI, nombre de establecimiento, habitación ya asignada). |
| `422` | `VALIDATION_ERROR` / `BUSINESS_RULE_VIOLATION` | Error de validación Pydantic o violación de regla de negocio. |
| `423` | `ACCOUNT_LOCKED` | Cuenta bloqueada temporalmente por intentos fallidos. |
| `429` | `RATE_LIMIT_EXCEEDED` | Límite de solicitudes por minuto excedido. |

---

## 4. Referencia de Endpoints

### 4.1 Sistema

#### `GET /health` *(Público)*
Verifica disponibilidad del backend.
```json
{ "status": "ok", "service": "SIDH - Servicios de Partes Diarias", "version": "1.0.0" }
```

---

### 4.2 Autenticación (`/api/v1/auth`)

#### `POST /api/v1/auth/login` *(Público)*
**Request:**
```json
{
  "correo": "admin@sidh.gob.bo",
  "password": "AdminSidh#2026!Secure"
}
```
**Response `200 OK`:**
```json
{
  "access_token": "eyJhbGciOi...",
  "refresh_token": "eyJhbGciOi...",
  "token_type": "bearer",
  "expires_in": 1800
}
```

#### `POST /api/v1/auth/refresh` *(Público)*
Renueva el par de tokens y revoca el `refresh_token` anterior.
```json
{ "refresh_token": "eyJhbGciOi..." }
```
**Response `200 OK`**: mismo formato que `login`.

#### `POST /api/v1/auth/logout` *(Autenticado)*
```json
{ "refresh_token": "eyJhbGciOi..." }
```
*(El campo `refresh_token` es opcional; si no se envía, revoca únicamente el `access_token` actual).*
**Response**: `204 No Content`.

#### `GET /api/v1/auth/me` *(Autenticado)*
Devuelve el perfil base del usuario autenticado (ideal para inicializar el estado de sesión y guards en Angular).
**Response `200 OK`:**
```json
{
  "id": 2,
  "correo": "luis.morales@hotel.bo",
  "rol": "GERENTE_PROPIETARIO",
  "estado": "ACTIVO",
  "ultimo_acceso": "2026-12-17T21:10:00Z"
}
```

#### `POST /api/v1/auth/change-password` *(Autenticado)*
```json
{
  "password_actual": "Gerente#2026!Secure",
  "password_nueva": "NuevaClave#2027!Ok"
}
```
**Response**: `204 No Content`.

---

### 4.3 Catálogos de Referencia (`/api/v1/catalogos`)

Usar estos endpoints para poblar selects y formularios reactivos (incluso en el formulario público de solicitud):

| Método | Ruta | Acceso | Descripción |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/catalogos/categorias` | Público | Lista `5 estrellas..1 estrella`, `A`, `B`. |
| `GET` | `/api/v1/catalogos/tipos-establecimiento` | Público | Lista `Hotel`, `Apart Hotel`, `Hostal`, `Residencial`, `Alojamiento`. |
| `GET` | `/api/v1/catalogos/departamentos` | Público | Lista los 9 departamentos de Bolivia (`string[]`). |
| `GET` | `/api/v1/catalogos/estados-civiles` | Público | Lista `["SOLTERO", "CASADO", "DIVORCIADO", "VIUDO", "CONCUBINO"]`. |
| `GET` | `/api/v1/catalogos/nacionalidades` | Público | Lista nacionalidades (`id`, `nacionalidad`, `codificacion`). |
| `POST` | `/api/v1/catalogos/nacionalidades` | `ADMIN`, `GERENTE_PROPIETARIO`, `DEPENDIENTE` | Crea una nueva nacionalidad (`codificacion` 2–4 letras). |
| `GET` | `/api/v1/catalogos/profesiones` | Público | Lista profesiones (`id`, `profesion`). |
| `POST` | `/api/v1/catalogos/profesiones` | `ADMIN`, `GERENTE_PROPIETARIO`, `DEPENDIENTE` | Agrega una nueva profesión. |
| `GET` | `/api/v1/catalogos/tipos-habitaciones` | Público | Lista tipos de habitación (`id`, `tipo_habitacion`, `descripcion`). |
| `POST` | `/api/v1/catalogos/tipos-habitaciones` | `ADMIN`, `GERENTE_PROPIETARIO` | Crea un nuevo tipo de habitación. |

**Ejemplo `POST /api/v1/catalogos/nacionalidades` (`201 Created`):**
```json
{ "nacionalidad": "Suiza", "codificacion": "CHE" }
```

---

### 4.4 Flujo 1 — Solicitud de Alta y Aprobación Administrativa (`/api/v1/solicitudes`)

#### `POST /api/v1/solicitudes/registro` *(Público — Rate limit: 5/min)*
Permite a un gerente o propietario solicitar acceso al sistema enviando sus datos personales, contraseña inicial y los datos de su establecimiento. Tanto el usuario como el establecimiento se crean en estado `PENDIENTE`.

**Request:**
```json
{
  "gerente": {
    "nombres": "Luis",
    "ap_paterno": "Morales",
    "ap_materno": "Velez",
    "ci": "3456789",
    "celular": "75423974",
    "correo": "luis.morales@hotel.bo",
    "password": "Gerente#2026!Secure"
  },
  "establecimiento": {
    "nombre": "TORRE SUCRE HOTEL",
    "direccion": "Calle Sucre N 517 Esquina 6 de Octubre",
    "coordenadas": "-17.9698,-67.1145",
    "contacto": "25276320",
    "id_categoria": 1,
    "id_tipoestablecimiento": 1
  }
}
```
**Response `201 Created`:**
```json
{
  "mensaje": "Solicitud registrada correctamente. Un administrador del sistema revisará y habilitará su acceso.",
  "gerente": {
    "id": 1,
    "id_usuario": 2,
    "nombres": "Luis",
    "ap_paterno": "Morales",
    "ap_materno": "Velez",
    "ci": "3456789",
    "celular": "75423974",
    "correo": "luis.morales@hotel.bo"
  },
  "establecimiento": {
    "id": 1,
    "nombre": "TORRE SUCRE HOTEL",
    "direccion": "Calle Sucre N 517 Esquina 6 de Octubre",
    "coordenadas": "-17.9698,-67.1145",
    "contacto": "25276320",
    "id_categoria": 1,
    "id_tipoestablecimiento": 1,
    "id_gerentepropietario": 1,
    "estado": "PENDIENTE",
    "observacion_revision": null,
    "aprobado_en": null,
    "creado_en": "2026-12-17T21:05:00Z"
  }
}
```

#### `GET /api/v1/solicitudes` *(Solo `ADMIN`)*
Lista solicitudes de establecimientos. Query opcional: `?estado=PENDIENTE` (por defecto `PENDIENTE`; acepta `APROBADO`, `RECHAZADO`, `SUSPENDIDO`).

#### `POST /api/v1/solicitudes/{establecimiento_id}/aprobar` *(Solo `ADMIN`)*
Habilita el establecimiento (`APROBADO`) y activa la cuenta del gerente (`ACTIVO`).
```json
{ "observacion": "Licencia y documentación verificadas." }
```

#### `POST /api/v1/solicitudes/{establecimiento_id}/rechazar` *(Solo `ADMIN`)*
Rechaza la solicitud (`RECHAZADO`) y marca al usuario pendiente como `RECHAZADO`.
```json
{ "observacion": "Falta número de contacto válido o categoría incorrecta." }
```

---

### 4.5 Flujo 2 — Gestión de Establecimientos y Habitaciones

#### Establecimientos (`/api/v1/establecimientos`)
- `GET /api/v1/establecimientos?estado=APROBADO` (`ADMIN`: todos; `GERENTE_PROPIETARIO`: solo los suyos).
- `GET /api/v1/establecimientos/{establecimiento_id}` (`ADMIN`, `GERENTE_PROPIETARIO` dueño).
- `PATCH /api/v1/establecimientos/{establecimiento_id}` (`GERENTE_PROPIETARIO` dueño). Campos opcionales: `nombre`, `direccion`, `coordenadas`, `contacto`, `id_categoria`, `id_tipoestablecimiento` (revalida la regla Categoría/Tipo).
- `POST /api/v1/establecimientos/solicitar-adicional` (`GERENTE_PROPIETARIO`): permite a un gerente ya activo solicitar el alta de un segundo establecimiento (entra en estado `PENDIENTE` para aprobación del `ADMIN`).

#### Habitaciones y Piezas (`/api/v1/habitaciones`)
1. `GET /api/v1/habitaciones` (`ADMIN`, `GERENTE_PROPIETARIO`, `DEPENDIENTE`): catálogo base de habitaciones.
2. `POST /api/v1/habitaciones` (`ADMIN`, `GERENTE_PROPIETARIO`):
   ```json
   { "descripcion": "Habitación matrimonial con baño privado", "id_tipohabitacion": 2 }
   ```
3. `POST /api/v1/habitaciones/establecimiento/{establecimiento_id}` (`GERENTE_PROPIETARIO` dueño, `ADMIN`): asigna una habitación al establecimiento (requiere establecimiento `APROBADO`).
   ```json
   { "id_habitacion": 2, "nro_pieza": "16", "descripcion": "Segundo piso, vista a la calle" }
   ```
   > El `id` devuelto por este endpoint es el `id_habitacionestablecimiento` requerido al registrar una Parte Diaria.
4. `GET /api/v1/habitaciones/establecimiento/{establecimiento_id}` (`GERENTE_PROPIETARIO` dueño, `ADMIN`): lista las piezas configuradas del establecimiento.

---

### 4.6 Flujo 3 — Administración de Dependientes (`/api/v1/dependientes`)

#### `POST /api/v1/dependientes` *(Solo `GERENTE_PROPIETARIO`)*
Crea y activa inmediatamente un usuario `DEPENDIENTE` asociado a uno de los establecimientos aprobados del gerente.

**Request:**
```json
{
  "nombres": "Ana",
  "ap_paterno": "Quispe",
  "ap_materno": "Mamani",
  "ci": "7891234",
  "celular": "72300038",
  "correo": "ana.recepcion@hotel.bo",
  "password": "Dependiente#2026!",
  "id_establecimiento": 1
}
```
**Response `201 Created`:**
```json
{
  "id": 1,
  "id_usuario": 3,
  "nombres": "Ana",
  "ap_paterno": "Quispe",
  "ap_materno": "Mamani",
  "ci": "7891234",
  "celular": "72300038",
  "correo": "ana.recepcion@hotel.bo",
  "id_establecimiento": 1
}
```

#### `GET /api/v1/dependientes` *(`ADMIN`, `GERENTE_PROPIETARIO`)*
Lista dependientes (`ADMIN` ve todos; `GERENTE_PROPIETARIO` solo los de sus establecimientos).

#### `PATCH /api/v1/dependientes/{dependiente_id}/estado` *(`ADMIN`, `GERENTE_PROPIETARIO`)*
Habilita o suspende el acceso de un dependiente (`ACTIVO` o `SUSPENDIDO`):
```json
{ "estado": "SUSPENDIDO" }
```

---

### 4.7 Flujo 4 — Registro y Consulta de Partes Diarias (`/api/v1/partes-diarias`)

#### `POST /api/v1/partes-diarias` *(`DEPENDIENTE`, `GERENTE_PROPIETARIO`)*
Registra el ingreso de un huésped en una habitación perteneciente al establecimiento autorizado. Si `fecha_ingreso` u `hora_ingreso` se omiten, el backend asigna automáticamente la fecha/hora actual de Bolivia (`America/La_Paz`).

**Request (Ejemplo huésped boliviano):**
```json
{
  "nombre_completo": "Camila A. Soto Tangara",
  "procedencia": "Oruro",
  "nro_ci_pasaporte": "14803151-1A",
  "edad": 20,
  "estado_civil": "SOLTERO",
  "id_habitacionestablecimiento": 1,
  "id_nacionalidad": 1,
  "id_profesion": 1,
  "fecha_ingreso": "2026-12-02",
  "hora_ingreso": "14:30:00"
}
```

**Request (Ejemplo huésped extranjero con procedencia abierta u omitida):**
```json
{
  "nombre_completo": "Mateo Gomez",
  "procedencia": "Salta, Argentina",
  "nro_ci_pasaporte": "PAS-ARG-99887766",
  "edad": 29,
  "estado_civil": "CONCUBINO",
  "id_habitacionestablecimiento": 1,
  "id_nacionalidad": 2,
  "id_profesion": 2
}
```

**Response `201 Created`:**
```json
{
  "id": 10,
  "nombre_completo": "Camila A. Soto Tangara",
  "procedencia": "Oruro",
  "nro_ci_pasaporte": "14803151-1A",
  "edad": 20,
  "estado_civil": "SOLTERO",
  "id_habitacionestablecimiento": 1,
  "id_nacionalidad": 1,
  "id_profesion": 1,
  "fecha_ingreso": "2026-12-02",
  "hora_ingreso": "14:30:00",
  "fecha_salida": null,
  "hora_salida": null,
  "registrado_por": 3,
  "creado_en": "2026-12-02T18:30:05Z"
}
```

#### `PATCH /api/v1/partes-diarias/{parte_id}/salida` *(`DEPENDIENTE`, `GERENTE_PROPIETARIO`)*
Registra la salida del huésped. Si se envía `{}` vacío, usa la fecha y hora actuales de Bolivia.
```json
{
  "fecha_salida": "2026-12-03",
  "hora_salida": "09:15:00"
}
```

#### `GET /api/v1/partes-diarias` *(`ADMIN`, `GERENTE_PROPIETARIO`, `DEPENDIENTE`)*
Consulta filtrable (respetando aislamiento por rol):
- `establecimiento_id` (opcional)
- `fecha_ingreso` (`YYYY-MM-DD`, opcional)
- `id_nacionalidad` (opcional)
- `procedencia` (opcional)

#### `GET /api/v1/partes-diarias/resumen-diario` *(`ADMIN`, `GERENTE_PROPIETARIO`, `DEPENDIENTE`)*
Genera el reporte equivalente al formulario físico de **Partes Diarias** para una fecha específica:
- Query obligatorio: `fecha=YYYY-MM-DD`
- Query opcional: `establecimiento_id=1`

**Response `200 OK`:**
```json
{
  "fecha": "2026-12-02",
  "establecimiento_id": 1,
  "llegaron": [ /* ParteDiariaResponse[] con fecha_ingreso == fecha */ ],
  "salieron": [ /* ParteDiariaResponse[] con fecha_salida == fecha */ ],
  "permanecen": [ /* ParteDiariaResponse[] que ingresaron antes y siguen hospedados */ ]
}
```

---

## 5. Guía de Integración para Angular 22

### 5.1 Modelos TypeScript Recomendados (`src/app/core/models/sidh.models.ts`)

```ts
export type Rol = 'ADMIN' | 'GERENTE_PROPIETARIO' | 'DEPENDIENTE';
export type EstadoUsuario = 'PENDIENTE' | 'ACTIVO' | 'RECHAZADO' | 'SUSPENDIDO';
export type EstadoEstablecimiento = 'PENDIENTE' | 'APROBADO' | 'RECHAZADO' | 'SUSPENDIDO';
export type EstadoCivil = 'SOLTERO' | 'CASADO' | 'DIVORCIADO' | 'VIUDO' | 'CONCUBINO';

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

export interface ParteDiariaCreate {
  nombre_completo: string;
  procedencia?: string | null;
  nro_ci_pasaporte: string;
  edad: number;
  estado_civil: EstadoCivil;
  id_habitacionestablecimiento: number;
  id_nacionalidad: number;
  id_profesion: number;
  fecha_ingreso?: string | null;
  hora_ingreso?: string | null;
}

export interface ParteDiaria extends ParteDiariaCreate {
  id: number;
  fecha_ingreso: string;
  hora_ingreso: string;
  fecha_salida: string | null;
  hora_salida: string | null;
  registrado_por: number;
  creado_en: string;
}

export interface ResumenDiario {
  fecha: string;
  establecimiento_id: number | null;
  llegaron: ParteDiaria[];
  salieron: ParteDiaria[];
  permanecen: ParteDiaria[];
}
```

### 5.2 Interceptor Funcional JWT + Refresh (`auth.interceptor.ts`)

```ts
import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, switchMap, throwError } from 'rxjs';
import { AuthService } from '../services/auth.service';

export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const auth = inject(AuthService);
  const token = auth.accessToken();

  const authReq = token
    ? req.clone({ setHeaders: { Authorization: `Bearer ${token}` } })
    : req;

  return next(authReq).pipe(
    catchError((err: HttpErrorResponse) => {
      const isAuthEndpoint = req.url.includes('/auth/login') || req.url.includes('/auth/refresh');
      if (err.status === 401 && !isAuthEndpoint && auth.refreshToken()) {
        return auth.refresh().pipe(
          switchMap((tokens) =>
            next(req.clone({ setHeaders: { Authorization: `Bearer ${tokens.access_token}` } }))
          ),
          catchError((refreshErr) => {
            auth.clearSession();
            return throwError(() => refreshErr);
          })
        );
      }
      return throwError(() => err);
    })
  );
};
```

### 5.3 Recomendaciones de Rutas y Guards por Rol
- **Rutas Públicas**: `/login`, `/solicitud-registro` (consume `GET /catalogos/categorias`, `GET /catalogos/tipos-establecimiento` y `POST /solicitudes/registro`).
- **Módulo Admin (`rol === 'ADMIN'`)**: bandeja de solicitudes pendientes (`GET /solicitudes`, aprobar/rechazar), listado global de establecimientos y dependientes, consulta global de partes diarias y resumen diario.
- **Módulo Gerente/Propietario (`rol === 'GERENTE_PROPIETARIO'`)**: perfil de establecimientos, gestión de habitaciones/piezas, alta y habilitación/suspensión de dependientes, carga y resumen de partes diarias.
- **Módulo Dependiente (`rol === 'DEPENDIENTE'`)**: vista operativa simplificada de Partes Diarias (registrar ingreso, marcar salida y ver resumen diario del día).
