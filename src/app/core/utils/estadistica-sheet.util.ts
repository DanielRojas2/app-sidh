import {
  EstadisticaDatosCalculados,
  EstadisticaHotelera,
  HabitacionEstablecimiento,
  Nacionalidad,
  ParteDiaria,
} from '../models/sidh.models';

export interface DynamicCountryColumn {
  key: string;
  label: string;
  isBolivia: boolean;
  totalI: number;
  totalP: number;
}

export interface DynamicHabitacionTipo {
  tipo: string;
  cantidad: number;
  plazas: number;
}

export interface ParsedEstadisticaSheet {
  numeroFormulario: string;
  seccionA: {
    mes: string;
    anio: number;
    ciudad: string;
    nombre: string;
    direccion: string;
    categoria: string;
  };
  seccionB: {
    permanentes: number;
    eventuales: number;
    total: number;
  };
  seccionC: {
    /** Tipos de habitación reales del establecimiento (incluyendo tipos extra) */
    tipos: DynamicHabitacionTipo[];
    totalHabitaciones: number;
    totalPlazas: number;
  };
  /** Columnas dinámicas: únicamente países/nacionalidades con movimiento real */
  columnas: DynamicCountryColumn[];
  /** Filas dinámicas: únicamente días con movimiento real (crece según los registros) */
  filasDias: Array<{ dia: number; celdas: Array<{ i: number; p: number }> }>;
  resumen: {
    nalsIngreso: number;
    extrIngreso: number;
    totalIngreso: number;
    nalsPermanencia: number;
    extrPermanencia: number;
    totalPermanencia: number;
    nalsTotal: number;
    extrTotal: number;
    granTotal: number;
  };
}

const COUNTRY_LABELS: Record<string, string> = {
  bol: 'BOLIVIA',
  bolivia: 'BOLIVIA',
  arg: 'ARGENTINA',
  argentina: 'ARGENTINA',
  bra: 'BRASIL',
  brasil: 'BRASIL',
  brazil: 'BRASIL',
  col: 'COLOMBIA',
  colombia: 'COLOMBIA',
  chl: 'CHILE',
  chi: 'CHILE',
  chile: 'CHILE',
  ecu: 'ECUADOR',
  ecuador: 'ECUADOR',
  pry: 'PARAGUAY',
  par: 'PARAGUAY',
  paraguay: 'PARAGUAY',
  per: 'PERÚ',
  peru: 'PERÚ',
  ury: 'URUGUAY',
  uru: 'URUGUAY',
  uruguay: 'URUGUAY',
  ven: 'VENEZUELA',
  venezuela: 'VENEZUELA',
  mex: 'MÉXICO',
  mexico: 'MÉXICO',
  can: 'CANADÁ',
  canada: 'CANADÁ',
  usa: 'EE.UU.',
  eeuu: 'EE.UU.',
  deu: 'ALEMANIA',
  ger: 'ALEMANIA',
  ale: 'ALEMANIA',
  alemania: 'ALEMANIA',
  esp: 'ESPAÑA',
  espana: 'ESPAÑA',
  fra: 'FRANCIA',
  francia: 'FRANCIA',
  gbr: 'INGLATERRA',
  uk: 'INGLATERRA',
  inglaterra: 'INGLATERRA',
  ita: 'ITALIA',
  italia: 'ITALIA',
  che: 'SUIZA',
  suiza: 'SUIZA',
  nld: 'HOLANDA',
  holanda: 'HOLANDA',
  swe: 'SUECIA',
  suecia: 'SUECIA',
  jpn: 'JAPÓN',
  japon: 'JAPÓN',
  isr: 'ISRAEL',
  israel: 'ISRAEL',
  aus: 'AUSTRALIA',
  oceania: 'OCEANÍA',
  otros_america: 'OTROS AMÉRICA',
  otros_europa: 'OTROS EUROPA',
  otros_asia: 'OTROS ASIA',
  otros: 'OTROS',
};

function norm(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9_\s]/g, '')
    .trim();
}

function resolveCountryLabel(
  rawKey: string,
  catalog: Nacionalidad[]
): { label: string; isBolivia: boolean } {
  const n = norm(rawKey);
  const fromCatalog = catalog.find(
    (c) => norm(c.codificacion) === n || norm(c.nacionalidad) === n
  );
  if (fromCatalog) {
    const label = fromCatalog.nacionalidad.toUpperCase();
    return {
      label,
      isBolivia: fromCatalog.codificacion.toUpperCase() === 'BOL' || norm(label).includes('boliv'),
    };
  }
  if (COUNTRY_LABELS[n]) {
    const label = COUNTRY_LABELS[n];
    return { label, isBolivia: label === 'BOLIVIA' };
  }
  const clean = rawKey.replace(/_/g, ' ').trim().toUpperCase();
  return { label: clean || 'OTROS', isBolivia: norm(clean).includes('boliv') };
}

function resolveCountryById(
  idNacionalidad: number | null | undefined,
  catalog: Nacionalidad[]
): { label: string; isBolivia: boolean } {
  if (idNacionalidad) {
    const found = catalog.find((c) => c.id === Number(idNacionalidad));
    if (found) {
      const label = found.nacionalidad.toUpperCase();
      return {
        label,
        isBolivia: found.codificacion.toUpperCase() === 'BOL' || norm(label).includes('boliv'),
      };
    }
  }
  return { label: 'BOLIVIA', isBolivia: true };
}

function readCellIP(cell: unknown): { i: number; p: number } {
  if (!cell || typeof cell !== 'object') return { i: 0, p: 0 };
  const c = cell as Record<string, unknown>;
  const i = Number(c['i'] ?? c['I'] ?? c['ingreso'] ?? c['ingresos'] ?? 0) || 0;
  const p = Number(c['p'] ?? c['P'] ?? c['permanencia'] ?? c['permanencias'] ?? 0) || 0;
  return { i, p };
}

/**
 * Construye la hoja dinámica de Estadísticas Hoteleras:
 * 1. Usa todas las Partes Diarias del mes (LLEGO → I, PERMANECE → P) para construir
 *    la matriz exacta día × nacionalidad. Si no se recibieron partes, intenta leer
 *    la matriz de `datos_calculados`.
 * 2. Agrupa todos los tipos de habitación reales del establecimiento (incluyendo tipos extra).
 * 3. Muestra el número de formulario registrado por el usuario.
 */
export function buildDynamicEstadisticaSheet(
  raw: EstadisticaDatosCalculados | null | undefined,
  active: EstadisticaHotelera | null,
  partesDelMes: ParteDiaria[],
  habitaciones: HabitacionEstablecimiento[],
  nacionalidades: Nacionalidad[],
  fallback: {
    numeroFormulario: string;
    mesNombre: string;
    anio: number;
    ciudad: string;
    nombre: string;
    direccion: string;
    categoria: string;
    permanentes: number;
    eventuales: number;
  }
): ParsedEstadisticaSheet {
  const r = (raw ?? {}) as Record<string, unknown>;
  const secA = (r['seccion_a'] as Record<string, unknown>) ?? {};
  const secB = (r['seccion_b'] as Record<string, unknown>) ?? {};
  const secC = (r['seccion_c'] as Record<string, unknown>) ?? {};

  const dayCountryMap = new Map<number, Map<string, { i: number; p: number }>>();
  const countryMeta = new Map<
    string,
    { label: string; isBolivia: boolean; totalI: number; totalP: number }
  >();

  const registerResolvedCell = (
    dia: number,
    resolved: { label: string; isBolivia: boolean },
    ip: { i: number; p: number }
  ) => {
    if ((ip.i <= 0 && ip.p <= 0) || dia < 1 || dia > 31) return;
    const key = resolved.label;

    let meta = countryMeta.get(key);
    if (!meta) {
      meta = { label: resolved.label, isBolivia: resolved.isBolivia, totalI: 0, totalP: 0 };
      countryMeta.set(key, meta);
    }
    meta.totalI += ip.i;
    meta.totalP += ip.p;

    let dMap = dayCountryMap.get(dia);
    if (!dMap) {
      dMap = new Map();
      dayCountryMap.set(dia, dMap);
    }
    const prev = dMap.get(key) ?? { i: 0, p: 0 };
    dMap.set(key, { i: prev.i + ip.i, p: prev.p + ip.p });
  };

  // 1A. Fuente principal: TODAS las Partes Diarias registradas del mes (garantiza precisión total)
  const targetAnio = active?.anio ?? fallback.anio;
  const targetMes = active?.mes ?? 0;

  let loadedFromPartes = false;
  for (const parte of partesDelMes) {
    if (!parte.fecha || parte.sin_movimiento) continue;
    const parts = parte.fecha.slice(0, 10).split('-').map(Number);
    if (parts.length !== 3) continue;
    const [pAnio, pMes, pDia] = parts;
    if (pAnio !== targetAnio || (targetMes > 0 && pMes !== targetMes)) continue;

    for (const det of parte.detalles ?? []) {
      if (det.tipo_movimiento === 'LLEGO') {
        const resolved = resolveCountryById(det.id_nacionalidad, nacionalidades);
        registerResolvedCell(pDia, resolved, { i: 1, p: 0 });
        loadedFromPartes = true;
      } else if (det.tipo_movimiento === 'PERMANECE') {
        const resolved = resolveCountryById(det.id_nacionalidad, nacionalidades);
        registerResolvedCell(pDia, resolved, { i: 0, p: 1 });
        loadedFromPartes = true;
      }
    }
  }

  // 1B. Fallback: si las partes aún no trajeron detalles, intentar leer matriz de datos_calculados
  if (!loadedFromPartes) {
    const matrizSource = r['matriz'] ?? r['filas'] ?? r['dias'];
    if (Array.isArray(matrizSource)) {
      matrizSource.forEach((row: unknown, idx) => {
        if (!row || typeof row !== 'object') return;
        const obj = row as Record<string, unknown>;
        const diaNum = Number(obj['dia'] ?? obj['day'] ?? idx + 1);
        const container = (obj['nacionalidades'] ??
          obj['paises'] ??
          obj['valores'] ??
          obj['columnas'] ??
          obj) as Record<string, unknown>;
        if (container && typeof container === 'object' && !Array.isArray(container)) {
          Object.entries(container).forEach(([k, val]) => {
            if (['dia', 'day', 'fecha', 'total', 'totales'].includes(norm(k))) return;
            registerResolvedCell(diaNum, resolveCountryLabel(k, nacionalidades), readCellIP(val));
          });
        }
      });
    } else if (matrizSource && typeof matrizSource === 'object') {
      Object.entries(matrizSource as Record<string, unknown>).forEach(([dayKey, dayVal]) => {
        const diaNum = Number(dayKey);
        if (!dayVal || typeof dayVal !== 'object') return;
        Object.entries(dayVal as Record<string, unknown>).forEach(([countryKey, cellVal]) => {
          registerResolvedCell(
            diaNum,
            resolveCountryLabel(countryKey, nacionalidades),
            readCellIP(cellVal)
          );
        });
      });
    }
  }

  // Ordenar columnas dinámicas: BOLIVIA primero si existe, luego el resto alfabéticamente
  const columnas: DynamicCountryColumn[] = [...countryMeta.entries()]
    .map(([key, m]) => ({ key, ...m }))
    .sort((a, b) => {
      if (a.isBolivia && !b.isBolivia) return -1;
      if (!a.isBolivia && b.isBolivia) return 1;
      return a.label.localeCompare(b.label, 'es');
    });

  // Ordenar filas dinámicas por número de día ascendente
  const filasDias = [...dayCountryMap.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([dia, dMap]) => ({
      dia,
      celdas: columnas.map((col) => dMap.get(col.key) ?? { i: 0, p: 0 }),
    }));

  // 2. Cuadro RESUMEN (si tenemos partes del mes, usamos los totales reales de la matriz para 100% coherencia)
  const calcNalsI = columnas.filter((c) => c.isBolivia).reduce((s, c) => s + c.totalI, 0);
  const calcNalsP = columnas.filter((c) => c.isBolivia).reduce((s, c) => s + c.totalP, 0);
  const calcExtrI = columnas.filter((c) => !c.isBolivia).reduce((s, c) => s + c.totalI, 0);
  const calcExtrP = columnas.filter((c) => !c.isBolivia).reduce((s, c) => s + c.totalP, 0);

  const resObj = (r['resumen'] as Record<string, Record<string, number>>) ?? {};
  const nalsIngreso = loadedFromPartes
    ? calcNalsI
    : (resObj['ingreso']?.['nacionales'] ??
      resObj['ingreso']?.['nals'] ??
      resObj['nacionales']?.['ingreso'] ??
      calcNalsI);
  const extrIngreso = loadedFromPartes
    ? calcExtrI
    : (resObj['ingreso']?.['extranjeros'] ??
      resObj['ingreso']?.['extr'] ??
      resObj['extranjeros']?.['ingreso'] ??
      calcExtrI);
  const nalsPermanencia = loadedFromPartes
    ? calcNalsP
    : (resObj['permanencia']?.['nacionales'] ??
      resObj['permanencia']?.['nals'] ??
      resObj['nacionales']?.['permanencia'] ??
      calcNalsP);
  const extrPermanencia = loadedFromPartes
    ? calcExtrP
    : (resObj['permanencia']?.['extranjeros'] ??
      resObj['permanencia']?.['extr'] ??
      resObj['extranjeros']?.['permanencia'] ??
      calcExtrP);

  // 3. Sección C dinámica: habitaciones reales del establecimiento (incluyendo tipos extra)
  const tiposMap = new Map<string, DynamicHabitacionTipo>();
  if (habitaciones.length > 0) {
    habitaciones.forEach((hab) => {
      const tipoLabel = hab.tipo_habitacion?.tipo_habitacion?.trim() || 'Habitación';
      const existing = tiposMap.get(tipoLabel) ?? { tipo: tipoLabel, cantidad: 0, plazas: 0 };
      existing.cantidad += 1;
      existing.plazas += Number(hab.capacidad_maxima ?? 1);
      tiposMap.set(tipoLabel, existing);
    });
  } else {
    const habTiposRaw = (secC['habitaciones_por_tipo'] ?? secC['por_tipo'] ?? secC['tipos']) as
      | Record<string, number>
      | Array<{ tipo?: string; tipo_habitacion?: string; cantidad?: number; plazas?: number }>
      | undefined;

    if (Array.isArray(habTiposRaw)) {
      habTiposRaw.forEach((h) => {
        const tipo = h.tipo ?? h.tipo_habitacion ?? 'Habitación';
        tiposMap.set(tipo, {
          tipo,
          cantidad: Number(h.cantidad ?? 0),
          plazas: Number(h.plazas ?? 0),
        });
      });
    } else if (habTiposRaw && typeof habTiposRaw === 'object') {
      Object.entries(habTiposRaw).forEach(([k, val]) => {
        if (typeof val === 'number' && val > 0) {
          tiposMap.set(k, { tipo: k, cantidad: val, plazas: 0 });
        }
      });
    }
  }

  const tipos = [...tiposMap.values()].sort((a, b) => a.tipo.localeCompare(b.tipo, 'es'));
  const sumHabs = tipos.reduce((s, t) => s + t.cantidad, 0);
  const sumPlazas = tipos.reduce((s, t) => s + t.plazas, 0);

  const totalHabitaciones =
    Number(secC['total_habitaciones'] ?? active?.total_habitaciones ?? 0) || sumHabs;
  const totalPlazas =
    Number(secC['total_plazas_camas'] ?? secC['total_plazas'] ?? active?.total_plazas_camas ?? 0) ||
    sumPlazas;

  const permanentes = Number(
    secB['empleados_permanentes'] ?? active?.empleados_permanentes ?? fallback.permanentes
  );
  const eventuales = Number(
    secB['empleados_eventuales'] ?? active?.empleados_eventuales ?? fallback.eventuales
  );

  // Priorizar el número de formulario ingresado por el usuario
  const rawNum =
    fallback.numeroFormulario.trim() ||
    active?.numero_formulario?.trim() ||
    (typeof secA['numero_formulario'] === 'string' ? secA['numero_formulario'].trim() : '');

  const numeroFormulario = rawNum
    ? rawNum.toUpperCase().startsWith('N°')
      ? rawNum
      : `N° ${rawNum}`
    : active?.id
      ? `N° ${String(active.id).padStart(6, '0')}`
      : 'SIN N°';

  return {
    numeroFormulario,
    seccionA: {
      mes: String(secA['mes_nombre'] ?? secA['mes'] ?? fallback.mesNombre),
      anio: Number(secA['anio'] ?? active?.anio ?? fallback.anio),
      ciudad: String(secA['ciudad'] ?? active?.ciudad ?? fallback.ciudad),
      nombre: String(secA['nombre_establecimiento'] ?? secA['nombre'] ?? fallback.nombre),
      direccion: String(secA['direccion'] ?? fallback.direccion),
      categoria: String(secA['categoria'] ?? fallback.categoria),
    },
    seccionB: {
      permanentes,
      eventuales,
      total: Number(secB['total_empleados'] ?? permanentes + eventuales),
    },
    seccionC: {
      tipos,
      totalHabitaciones,
      totalPlazas,
    },
    columnas,
    filasDias,
    resumen: {
      nalsIngreso,
      extrIngreso,
      totalIngreso: nalsIngreso + extrIngreso,
      nalsPermanencia,
      extrPermanencia,
      totalPermanencia: nalsPermanencia + extrPermanencia,
      nalsTotal: nalsIngreso + nalsPermanencia,
      extrTotal: extrIngreso + extrPermanencia,
      granTotal: nalsIngreso + extrIngreso + nalsPermanencia + extrPermanencia,
    },
  };
}
