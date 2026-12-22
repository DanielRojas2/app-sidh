import { describe, expect, it } from 'vitest';
import {
  buildParteDiariaPayload,
  sanitizeDetalleForApi,
} from './partes-diarias.service';

describe('PartesDiariasService — Anti-BOPLA payload builder', () => {
  it('limpia campos sobrantes para SALIO, incluye id_habitacionestablecimiento y normaliza hora', () => {
    const out = sanitizeDetalleForApi({
      tipo_movimiento: 'SALIO',
      hora_movimiento: '09:00',
      nombre_completo: '  Araceli Salome Chinche  ',
      id_habitacionestablecimiento: 2,
      edad: 30,
      nro_ci_pasaporte: '999999',
    });

    expect(out).toEqual({
      tipo_movimiento: 'SALIO',
      hora_movimiento: '09:00:00',
      nombre_completo: 'Araceli Salome Chinche',
      id_habitacionestablecimiento: 2,
    });
  });

  it('envía detalles vacíos cuando sin_movimiento es true (S/M)', () => {
    const payload = buildParteDiariaPayload({
      id_establecimiento: 1,
      fecha: '2026-12-18',
      sin_movimiento: true,
      detalles: [
        {
          tipo_movimiento: 'SALIO',
          nombre_completo: 'No debe incluirse',
        },
      ],
    });

    expect(payload).toEqual({
      id_establecimiento: 1,
      fecha: '2026-12-18',
      sin_movimiento: true,
      detalles: [],
    });
  });
});
