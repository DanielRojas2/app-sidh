import { describe, expect, it } from 'vitest';
import {
  evaluatePisiPassword,
  filterCategoriasByTipo,
} from './sidh.validators';
import { Categoria } from '../models/sidh.models';

describe('SIDH Validators (PISI & Reglas de Negocio)', () => {
  it('valida política PISI de contraseñas (10+ chars, mayús, minús, dígito, especial)', () => {
    expect(evaluatePisiPassword('corta1A!').isValid).toBe(false);
    expect(evaluatePisiPassword('SinEspecial2026').isValid).toBe(false);
    expect(evaluatePisiPassword('Gerente#2026!Secure').isValid).toBe(true);
  });

  it('filtra categorías A/B para Alojamiento y estrellas para Hotel/Hostal', () => {
    const categorias: Categoria[] = [
      { id: 1, categoria: '5 estrellas' },
      { id: 2, categoria: '3 estrellas' },
      { id: 6, categoria: 'A' },
      { id: 7, categoria: 'B' },
    ];

    const paraAlojamiento = filterCategoriasByTipo(categorias, {
      id: 5,
      tipo_establecimiento: 'Alojamiento',
    });
    expect(paraAlojamiento.map((c) => c.categoria)).toEqual(['A', 'B']);

    const paraHotel = filterCategoriasByTipo(categorias, {
      id: 1,
      tipo_establecimiento: 'Hotel',
    });
    expect(paraHotel.map((c) => c.categoria)).toEqual(['5 estrellas', '3 estrellas']);
  });
});
