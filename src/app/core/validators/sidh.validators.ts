import { AbstractControl, ValidationErrors, ValidatorFn } from '@angular/forms';
import { Categoria, TipoEstablecimiento } from '../models/sidh.models';

export interface PasswordRulesStatus {
  minLength: boolean;
  hasUpper: boolean;
  hasLower: boolean;
  hasDigit: boolean;
  hasSpecial: boolean;
  isValid: boolean;
}

/**
 * Evalúa la política de contraseñas PISI (mínimo 10 caracteres,
 * 1 mayúscula, 1 minúscula, 1 dígito y 1 carácter especial).
 */
export function evaluatePisiPassword(value: string): PasswordRulesStatus {
  const pwd = value ?? '';
  const minLength = pwd.length >= 10;
  const hasUpper = /[A-Z]/.test(pwd);
  const hasLower = /[a-z]/.test(pwd);
  const hasDigit = /\d/.test(pwd);
  const hasSpecial = /[^A-Za-z0-9\s]/.test(pwd);
  return {
    minLength,
    hasUpper,
    hasLower,
    hasDigit,
    hasSpecial,
    isValid: minLength && hasUpper && hasLower && hasDigit && hasSpecial,
  };
}

export function pisiPasswordValidator(): ValidatorFn {
  return (control: AbstractControl): ValidationErrors | null => {
    const val = String(control.value ?? '');
    if (!val) return null;
    const status = evaluatePisiPassword(val);
    return status.isValid ? null : { pisiPassword: status };
  };
}

export function matchFieldsValidator(fieldA: string, fieldB: string): ValidatorFn {
  return (group: AbstractControl): ValidationErrors | null => {
    const a = group.get(fieldA)?.value;
    const b = group.get(fieldB)?.value;
    if (!a || !b) return null;
    return a === b ? null : { fieldsMismatch: true };
  };
}

export function celularBoValidator(): ValidatorFn {
  return (control: AbstractControl): ValidationErrors | null => {
    const val = String(control.value ?? '').trim();
    if (!val) return null;
    return /^\d{8}$/.test(val) ? null : { celularBo: true };
  };
}

/**
 * Obtiene la etiqueta visible de una categoría o tipo de establecimiento
 * independientemente de si el backend usa `categoria`/`nombre` o `tipo_establecimiento`/`nombre`.
 */
export function getCategoriaLabel(cat: Categoria): string {
  return (cat.categoria ?? cat.nombre ?? `Categoría ${cat.id}`).trim();
}

export function getTipoEstablecimientoLabel(tipo: TipoEstablecimiento): string {
  return (tipo.tipo_establecimiento ?? tipo.nombre ?? `Tipo ${tipo.id}`).trim();
}

/**
 * Regla de negocio SIDH:
 * - Si el tipo de establecimiento es "Alojamiento" -> solo categorías "A" y "B".
 * - Para Hotel, Apart Hotel, Hostal, Residencial -> solo "5 estrellas" a "1 estrella".
 */
export function filterCategoriasByTipo(
  categorias: Categoria[],
  tipo: TipoEstablecimiento | undefined | null
): Categoria[] {
  if (!tipo) return categorias;
  const labelTipo = getTipoEstablecimientoLabel(tipo).toLowerCase();
  const esAlojamiento = labelTipo.includes('alojamiento');

  return categorias.filter((c) => {
    const lbl = getCategoriaLabel(c).trim().toUpperCase();
    const esLetra = lbl === 'A' || lbl === 'B';
    return esAlojamiento ? esLetra : !esLetra;
  });
}
