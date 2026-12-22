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
    H --> J["4. Gerente o Dependiente carga Parte Diaria (detalles en lote o S/M)"]
    I --> J
    J --> K["Sube respaldo único JPG/PNG/WEBP/PDF (SHA-256 + sello HMAC)"]
    K --> L["5. Consulta, Resumen Diario y verificación de integridad del respaldo"]
    L --> M["Admin consulta reportes globales y audita integridad documental"]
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
Las habitaciones se vinculan **directamente** al catálogo `TipoHabitacion` (`Simple`, `Doble`, `Matrimonial`, `Triple`, `Cuádruple`, `Familiar`, `Múltiple`, `Suite`) con unicidad por `(id_establecimiento, nro_pieza)`. No requiere crear habitaciones intermedias.

1. `POST /api/v1/habitaciones/establecimiento/{establecimiento_id}` (`GERENTE_PROPIETARIO` dueño, `ADMIN`): registra **una** pieza en un establecimiento `APROBADO`, indicando `capacidad_maxima` (`1..50`, por defecto `1`). Inicia automáticamente en estado `LIBRE` con `ocupantes_actuales: 0`.
   ```json
   {
     "id_tipohabitacion": 1,
     "nro_pieza": "101",
     "capacidad_maxima": 1,
     "descripcion": "Primer piso, baño privado"
   }
   ```
2. `POST /api/v1/habitaciones/establecimiento/{establecimiento_id}/lote` (`GERENTE_PROPIETARIO` dueño, `ADMIN`): registra **múltiples piezas del mismo tipo y capacidad en un solo paso** (ideal para cargar ej. 3 simples `101`, `102`, `103` con capacidad `1`, o 3 dobles `201`, `202`, `203` con capacidad `2`).
   ```json
   {
     "id_tipohabitacion": 2,
     "nros_pieza": ["201", "202", "203"],
     "capacidad_maxima": 2,
     "descripcion": "Segundo piso"
   }
   ```
   **Response `201 Created`:** arreglo de `HabitacionEstablecimientoResponse`, cada uno incluyendo `capacidad_maxima`, `ocupantes_actuales`, `estado` (`LIBRE` | `OCUPADA`) y el objeto anidado `tipo_habitacion`:
   ```json
   [
     {
       "id": 1,
       "id_establecimiento": 1,
       "id_tipohabitacion": 2,
       "nro_pieza": "201",
       "capacidad_maxima": 2,
       "ocupantes_actuales": 0,
       "estado": "LIBRE",
       "descripcion": "Segundo piso",
       "tipo_habitacion": {
         "id": 2,
         "tipo_habitacion": "Doble",
         "descripcion": "Habitación para dos personas con camas individuales."
       }
     }
   ]
   ```
   > El `id` de cada elemento devuelto es el `id_habitacionestablecimiento` requerido en los detalles de una Parte Diaria (`LLEGO`, `SALIO` y `PERMANECE`).
3. `GET /api/v1/habitaciones/establecimiento/{establecimiento_id}?estado=OCUPADA` (`GERENTE_PROPIETARIO` dueño, `ADMIN`, `DEPENDIENTE` del establecimiento): lista las piezas configuradas ordenadas por `nro_pieza`, filtrable opcionalmente por `estado` (`LIBRE` o `OCUPADA`).
4. `PATCH /api/v1/habitaciones/{habitacion_id}` (`GERENTE_PROPIETARIO` dueño, `ADMIN`): actualiza `id_tipohabitacion`, `nro_pieza`, `capacidad_maxima`, `estado` o `descripcion`.
5. `DELETE /api/v1/habitaciones/{habitacion_id}` (`GERENTE_PROPIETARIO` dueño, `ADMIN`): elimina la pieza (`204 No Content`; bloqueado si está `OCUPADA`).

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

### 4.7 Flujo 4 — Registro Maestro-Detalle de Partes Diarias, S/M y Respaldo (`/api/v1/partes-diarias`)

Cada establecimiento registra **una única Parte Diaria por fecha** (`UNIQUE(id_establecimiento, fecha)`) en arquitectura **Maestro-Detalle**:
- **Cabecera (`partes_diarias`)**: `id_establecimiento`, `fecha`, `sin_movimiento` (`true` = `S/M`), `observaciones` y los campos de seguridad del archivo `respaldo`.
- **Detalle (`partes_diarias_detalle`)**: arreglo `detalles[]` con todos los movimientos del día (`LLEGO`, `SALIO`, `PERMANECE`).

#### `POST /api/v1/partes-diarias` *(`DEPENDIENTE`, `GERENTE_PROPIETARIO`)*
Carga atómica de la Parte Diaria completa del día (con su lista de `detalles` o marcada como **Sin Movimiento `S/M`**).

**Request (Ejemplo con movimientos `LLEGO`, `SALIO`, `PERMANECE`):**
```json
{
  "id_establecimiento": 1,
  "fecha": "2026-12-02",
  "sin_movimiento": false,
  "detalles": [
    {
      "tipo_movimiento": "LLEGO",
      "hora_movimiento": "14:00:00",
      "nombre_completo": "Camila A. Soto Tangara",
      "procedencia": "Oruro",
      "nro_ci_pasaporte": "14803151-1A",
      "edad": 20,
      "estado_civil": "SOLTERO",
      "id_habitacionestablecimiento": 1,
      "id_nacionalidad": 1,
      "id_profesion": 1
    },
    {
      "tipo_movimiento": "SALIO",
      "hora_movimiento": "09:00:00",
      "nombre_completo": "Araceli Salome Chinche",
      "id_habitacionestablecimiento": 1
    },
    {
      "tipo_movimiento": "PERMANECE",
      "nombre_completo": "David J. Bravo Mendizabal",
      "id_habitacionestablecimiento": 1,
      "id_nacionalidad": 1
    }
  ]
}
```

**Request (Ejemplo día Sin Movimiento — `S/M`):**
```json
{
  "id_establecimiento": 1,
  "fecha": "2026-11-30",
  "sin_movimiento": true,
  "detalles": []
}
```
*(Si `sin_movimiento=true` y `observaciones` se omite, el backend guarda automáticamente `"S/M"`).*

**Campos obligatorios por `tipo_movimiento`:**
- `LLEGO`: `nombre_completo`, `nro_ci_pasaporte`, `edad`, `estado_civil`, `id_habitacionestablecimiento`, `id_nacionalidad`, `id_profesion` (`procedencia` y `hora_movimiento` opcionales).
- `PERMANECE`: `nombre_completo`, `id_habitacionestablecimiento`, `id_nacionalidad`.
- `SALIO`: `nombre_completo`, **`id_habitacionestablecimiento`** (`hora_movimiento` opcional).

**Validación de capacidad y automatización al guardar (`POST /api/v1/partes-diarias`):**
- Si se envía `"autocompletar_permanecen": true`, el backend genera automáticamente las filas `PERMANECE` para todos los huéspedes que seguían en el establecimiento según la última Parte Diaria y no fueron marcados en `SALIO`.
- El backend valida que el total de ocupantes activos (`LLEGO` + `PERMANECE`) en cada habitación **no supere `capacidad_maxima`** (si excede devuelve `422 BUSINESS_RULE_VIOLATION`).
- Al guardar, actualiza automáticamente el estado de cada habitación (`OCUPADA` / `LIBRE`) y su contador `ocupantes_actuales`.

#### `GET /api/v1/partes-diarias/estado-habitaciones/{establecimiento_id}` *(`ADMIN`, `GERENTE_PROPIETARIO`, `DEPENDIENTE`)*
Devuelve las habitaciones actualmente **`OCUPADA`** (con la lista de `huespedes_actuales` dentro de cada pieza) y las habitaciones **`LIBRE`**, listo para que el frontend muestre de dónde pueden salir los huéspedes.

#### `POST /api/v1/partes-diarias/previsualizar-movimientos/{establecimiento_id}` *(`ADMIN`, `GERENTE_PROPIETARIO`, `DEPENDIENTE`)*
Mientras el usuario registra salidas en el formulario, envía las salidas marcadas y el backend calcula automáticamente qué habitaciones siguen con permanencia, qué huéspedes pasan a `PERMANECE` y qué habitaciones quedan `LIBRE`:
```json
{
  "salidas": [
    { "id_habitacionestablecimiento": 2, "nombre_completo": "Maria Flores" }
  ]
}
```
**Response `200 OK`:**
```json
{
  "id_establecimiento": 1,
  "habitaciones_ocupadas": [ /* habitaciones ocupadas antes de aplicar salidas */ ],
  "habitaciones_con_permanencia": [ /* habitaciones que permanecen OCUPADA */ ],
  "habitaciones_que_quedan_libres": [ /* habitaciones que pasan a LIBRE */ ],
  "permanecen_sugeridos": [ /* huéspedes que permanecerán automáticamente */ ]
}
```

#### `GET /api/v1/partes-diarias/borrador/{establecimiento_id}` *(`ADMIN`, `GERENTE_PROPIETARIO`, `DEPENDIENTE`)*
**Flujo Colaborativo Multi-Turno + Caché (06:00 AM a 06:00 AM / Cierre hasta las 11:59:59 AM del día siguiente)**:
- Si se omite `?fecha=YYYY-MM-DD`, calcula automáticamente la jornada operativa actual (`06:00 AM` del día `D` hasta las `05:59:59 AM` del día `D+1`).
- Persiste el borrador en PostgreSQL (`estado: "BORRADOR"`) con aceleración mediante **caché TTL en memoria** e invalidación inmediata en cada cambio.
- Permite que **2 o más dependientes en distintos turnos** continúen exactamente donde dejó el turno anterior sin perder datos ni pisarse entre sí (cada fila guarda `registrado_por` y la cabecera mantiene `version` para **concurrencia optimista**).
- Devuelve `ventana_inicio`, `ventana_fin`, `plazo_limite_envio` (`11:59:59 AM` del día siguiente), `en_plazo`, `segundos_restantes`, `desde_cache` y `parte_diaria`.

#### `POST /api/v1/partes-diarias/borrador/{establecimiento_id}/movimientos` *(`DEPENDIENTE`, `GERENTE_PROPIETARIO`)*
Agrega **atómicamente** una fila (`LLEGO`, `SALIO` o `PERMANECE`) al borrador de la jornada sin sobrescribir los registros de otros dependientes. Valida capacidad máxima y plazo `< 12:00 PM` del día siguiente (rechaza con `422 PLAZO_VENCIDO` si expiró). Query opcional: `?fecha=YYYY-MM-DD`.

#### `DELETE /api/v1/partes-diarias/borrador/{establecimiento_id}/movimientos/{detalle_id}` *(`DEPENDIENTE`, `GERENTE_PROPIETARIO`)*
Elimina una fila específica del borrador (solo si sigue en `BORRADOR` y dentro del plazo).

#### `PATCH /api/v1/partes-diarias/borrador/{establecimiento_id}` *(`DEPENDIENTE`, `GERENTE_PROPIETARIO`)*
Actualiza `sin_movimiento` (`S/M`) u `observaciones`. Acepta `"version_esperada"` para **concurrencia optimista** (si otro dependiente modificó el borrador, devuelve `409 VERSION_CONFLICT` para que Angular recargue).

#### `POST /api/v1/partes-diarias/borrador/{establecimiento_id}/enviar` *(`DEPENDIENTE`, `GERENTE_PROPIETARIO`)*
Cierra y sella definitivamente el borrador (`BORRADOR` → `ENVIADA`) antes de las `12:00 PM` del día siguiente, sincroniza el estado `LIBRE`/`OCUPADA` de todas las habitaciones e invalida la caché:
```json
{
  "fecha": "2026-12-21",
  "version_esperada": 2,
  "autocompletar_permanecen": true,
  "requerir_respaldo": true
}
```
> El respaldo físico puede adjuntarse mediante `POST /api/v1/partes-diarias/{parte_id}/respaldo` mientras el registro está en `BORRADOR` y luego llamar a `/enviar` con `"requerir_respaldo": true`.

#### `POST /api/v1/partes-diarias/{parte_id}/respaldo` *(`DEPENDIENTE`, `GERENTE_PROPIETARIO`)*
Adjunta el archivo de respaldo físico escaneado/fotografiado mediante **`multipart/form-data`** (campo `file`).

- **Formatos permitidos**: `.jpg`, `.jpeg`, `.png`, `.webp`, `.pdf` (validados por **magic bytes** reales y tamaño máximo configurado en `MAX_RESPALDO_SIZE_MB`).
- **Control anti-duplicado**: calcula `SHA-256` del contenido; si ese archivo ya fue subido en otra Parte Diaria (incluso renombrado), devuelve **`409 Conflict`**.
- **Control anti-alteración**: genera un sello criptográfico **`HMAC-SHA256`** vinculando `(id_establecimiento, fecha, sha256, tamano_bytes, mime_type)` y guarda `respaldo_metadatos` (dimensiones/EXIF/versión PDF y marca de tiempo). Una vez sellado, el respaldo es inmutable.

**Response `200 OK`:** devuelve el objeto `ParteDiariaResponse` completo con `respaldo`, `respaldo_sha256`, `respaldo_hmac`, `respaldo_mime_type`, `respaldo_tamano_bytes` y `respaldo_metadatos`.

#### `GET /api/v1/partes-diarias/{parte_id}/respaldo` *(`ADMIN`, `GERENTE_PROPIETARIO`, `DEPENDIENTE`)*
Devuelve el archivo binario original (imagen JPG/PNG/WEBP o PDF) con `Content-Type` real, `Content-Disposition: inline` y cabecera `X-Respaldo-SHA256` para previsualización directa en Angular (usando `HttpClient.get(url, { responseType: 'blob' })` + `URL.createObjectURL(blob)` con el interceptor JWT). Respeta aislamiento por establecimiento (anti-BOLA).

#### `GET /api/v1/partes-diarias/{parte_id}/verificar-respaldo` *(`ADMIN`, `GERENTE_PROPIETARIO`)*
Recalcula en tiempo real el `SHA-256`, la firma binaria y el sello `HMAC-SHA256` del archivo almacenado para auditar que no haya sido alterado ni a nivel de bytes ni de metadatos.
```json
{
  "parte_id": 1,
  "integro": true,
  "respaldo_sha256": "8b1a9953c4611296a827abf8c47804d7...",
  "motivos": []
}
```

#### `GET /api/v1/partes-diarias` *(`ADMIN`, `GERENTE_PROPIETARIO`, `DEPENDIENTE`)*
Lista las Partes Diarias con sus `detalles` y metadatos de respaldo (con aislamiento por rol). Queries opcionales: `establecimiento_id`, `fecha` (`YYYY-MM-DD`), `sin_movimiento` (`true`/`false`).

#### `GET /api/v1/partes-diarias/{parte_id}` *(`ADMIN`, `GERENTE_PROPIETARIO`, `DEPENDIENTE`)*
Obtiene el detalle completo de una Parte Diaria específica.

#### `GET /api/v1/partes-diarias/resumen-diario` *(`ADMIN`, `GERENTE_PROPIETARIO`, `DEPENDIENTE`)*
Genera el reporte equivalente al formulario físico para una fecha y establecimiento específicos:
- Queries obligatorios: `fecha=YYYY-MM-DD` y `establecimiento_id=1`

**Response `200 OK`:**
```json
{
  "id_partediaria": 1,
  "fecha": "2026-12-02",
  "id_establecimiento": 1,
  "sin_movimiento": false,
  "observaciones": null,
  "respaldo": "est_1/a9c1...png",
  "respaldo_sha256": "8b1a9953...",
  "llegaron": [ /* ParteDiariaDetalleResponse[] */ ],
  "salieron": [ /* ParteDiariaDetalleResponse[] */ ],
  "permanecen": [ /* ParteDiariaDetalleResponse[] */ ]
}
```

### 4.8 Flujo 5 — Estadísticas Hoteleras Mensuales (`/api/v1/estadisticas-hoteleras`)

Genera automáticamente el formulario oficial mensual **Estadísticas Hoteleras** (Secciones A, B, C, Matriz `Días 1..31 × Nacionalidades [I/P]` y cuadro `RESUMEN` Nacionales vs. Extranjeros) a partir de las **Partes Diarias `ENVIADA`** y la capacidad de habitaciones (`total_plazas_camas`) del establecimiento.

- **Plazo límite legal**: hasta el **día 5 del mes siguiente a las `23:59:59`** (hora `America/La_Paz`). Pasada esa fecha/hora devuelve `422 PLAZO_VENCIDO`.
- **Seguridad del respaldo**: mismas garantías criptográficas (`magic bytes`, `SHA-256` único global cruzado con Partes Diarias, `HMAC-SHA256` y metadatos).

| Método | Ruta | Acceso | Descripción |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/estadisticas-hoteleras/previsualizar/{establecimiento_id}?anio=2026&mes=8` | `ADMIN`, `GERENTE_PROPIETARIO`, `DEPENDIENTE` | Calcula en tiempo real la matriz completa, `plazo_limite_entrega`, `en_plazo` y `segundos_restantes` antes de confirmar. |
| `POST` | `/api/v1/estadisticas-hoteleras` | `GERENTE_PROPIETARIO`, `DEPENDIENTE` | Genera y guarda el snapshot mensual (`1` por establecimiento/año/mes). Solo requiere `id_establecimiento`, `anio`, `mes`, `ciudad`, `empleados_permanentes`, `empleados_eventuales`. |
| `POST` | `/api/v1/estadisticas-hoteleras/{id}/respaldo` | `GERENTE_PROPIETARIO`, `DEPENDIENTE` | Adjunta respaldo físico (`multipart/form-data`, campo `file`: JPG/PNG/WEBP/PDF) con SHA-256 + HMAC. |
| `GET` | `/api/v1/estadisticas-hoteleras/{id}/respaldo` | `ADMIN`, `GERENTE_PROPIETARIO`, `DEPENDIENTE` | Descarga/previsualiza el archivo binario original (`responseType: 'blob'`). |
| `GET` | `/api/v1/estadisticas-hoteleras/{id}/verificar-respaldo` | `ADMIN`, `GERENTE_PROPIETARIO` | Audita la integridad criptográfica (`integro: true/false`). |
| `GET` | `/api/v1/estadisticas-hoteleras` | `ADMIN`, `GERENTE_PROPIETARIO`, `DEPENDIENTE` | Lista estadísticas generadas (filtros: `establecimiento_id`, `anio`, `mes`). |
| `GET` | `/api/v1/estadisticas-hoteleras/{id}` | `ADMIN`, `GERENTE_PROPIETARIO`, `DEPENDIENTE` | Obtiene una estadística mensual completa con `datos_calculados`. |

---

## 5. Guía de Integración para Angular 22

### 5.1 Modelos TypeScript Recomendados (`src/app/core/models/sidh.models.ts`)

```ts
export type Rol = 'ADMIN' | 'GERENTE_PROPIETARIO' | 'DEPENDIENTE';
export type EstadoUsuario = 'PENDIENTE' | 'ACTIVO' | 'RECHAZADO' | 'SUSPENDIDO';
export type EstadoEstablecimiento = 'PENDIENTE' | 'APROBADO' | 'RECHAZADO' | 'SUSPENDIDO';
export type EstadoCivil = 'SOLTERO' | 'CASADO' | 'DIVORCIADO' | 'VIUDO' | 'CONCUBINO';
export type TipoMovimiento = 'LLEGO' | 'SALIO' | 'PERMANECE';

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

export interface TipoHabitacion {
  id: number;
  tipo_habitacion: string;
  descripcion: string | null;
}

export interface HabitacionEstablecimientoCreate {
  id_tipohabitacion: number;
  nro_pieza: string;
  descripcion?: string | null;
}

export interface HabitacionEstablecimientoLoteCreate {
  id_tipohabitacion: number;
  nros_pieza: string[];
  descripcion?: string | null;
}

export interface HabitacionEstablecimiento {
  id: number;
  id_establecimiento: number;
  id_tipohabitacion: number;
  nro_pieza: string;
  descripcion: string | null;
  tipo_habitacion: TipoHabitacion | null;
}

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
