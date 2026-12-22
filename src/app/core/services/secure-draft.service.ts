import { Injectable } from '@angular/core';
import { ParteDiariaDetalleCreate } from '../models/sidh.models';

export interface ParteDiariaDraft {
  sin_movimiento: boolean;
  observaciones: string;
  detalles: ParteDiariaDetalleCreate[];
  updatedAt: number;
}

interface EncryptedEnvelope {
  v: 1;
  iv: string;
  salt: string;
  ciphertext: string;
  expiresAt: number;
}

const DRAFT_PREFIX = 'sidh_enc_draft_';
const DRAFT_TTL_MS = 24 * 60 * 60 * 1000; // 24 horas (cubre jornada + envío matutino hasta 12:00)

/**
 * Servicio de persistencia segura de borradores de Partes Diarias.
 * Cumplimiento: OWASP 2025 (A04/A08), ISO/IEC 27001, PISI, PIGE y PISLEA (Web Crypto API estándar).
 * - Cifrado autenticado AES-256-GCM en reposo (cero PII en texto plano).
 * - Aislamiento estricto por usuario + establecimiento + fecha.
 * - Expiración automática (TTL 24h) y purga ante alteración (fail-closed).
 */
@Injectable({ providedIn: 'root' })
export class SecureDraftService {
  private buildStorageKey(userId: number, estId: number, fecha: string): string {
    return `${DRAFT_PREFIX}u${userId}_e${estId}_${fecha}`;
  }

  async saveDraft(
    userId: number,
    userEmail: string,
    estId: number,
    fecha: string,
    draft: Omit<ParteDiariaDraft, 'updatedAt'>
  ): Promise<void> {
    if (!this.hasWebCrypto()) return;
    try {
      const payload: ParteDiariaDraft = { ...draft, updatedAt: Date.now() };
      const salt = crypto.getRandomValues(new Uint8Array(16));
      const iv = crypto.getRandomValues(new Uint8Array(12));
      const key = await this.deriveKey(userId, userEmail, estId, fecha, salt);
      const encoded = new TextEncoder().encode(JSON.stringify(payload));
      const encrypted = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, encoded);

      const envelope: EncryptedEnvelope = {
        v: 1,
        iv: this.toBase64(iv),
        salt: this.toBase64(salt),
        ciphertext: this.toBase64(new Uint8Array(encrypted)),
        expiresAt: Date.now() + DRAFT_TTL_MS,
      };

      localStorage.setItem(this.buildStorageKey(userId, estId, fecha), JSON.stringify(envelope));
    } catch {
      // Fail-safe silencioso si el almacenamiento está lleno o bloqueado
    }
  }

  async loadDraft(
    userId: number,
    userEmail: string,
    estId: number,
    fecha: string
  ): Promise<ParteDiariaDraft | null> {
    if (!this.hasWebCrypto()) return null;
    const keyName = this.buildStorageKey(userId, estId, fecha);

    try {
      const raw = localStorage.getItem(keyName);
      if (!raw) return null;

      const envelope = JSON.parse(raw) as EncryptedEnvelope;
      if (envelope.v !== 1 || !envelope.expiresAt || Date.now() > envelope.expiresAt) {
        localStorage.removeItem(keyName);
        return null;
      }

      const salt = this.fromBase64(envelope.salt);
      const iv = this.fromBase64(envelope.iv);
      const ciphertext = this.fromBase64(envelope.ciphertext);
      const key = await this.deriveKey(userId, userEmail, estId, fecha, salt);

      const decrypted = await crypto.subtle.decrypt(
        { name: 'AES-GCM', iv: iv as BufferSource },
        key,
        ciphertext as BufferSource
      );
      const json = new TextDecoder().decode(decrypted);
      return JSON.parse(json) as ParteDiariaDraft;
    } catch {
      // OWASP A08/A10: si el borrador fue alterado o la clave no coincide, descartar
      localStorage.removeItem(keyName);
      return null;
    }
  }

  clearDraft(userId: number, estId: number, fecha: string): void {
    try {
      localStorage.removeItem(this.buildStorageKey(userId, estId, fecha));
    } catch {
      // noop
    }
  }

  purgeExpiredDrafts(): void {
    try {
      const now = Date.now();
      const toDelete: string[] = [];
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (!k?.startsWith(DRAFT_PREFIX)) continue;
        try {
          const env = JSON.parse(localStorage.getItem(k) ?? '{}') as Partial<EncryptedEnvelope>;
          if (!env.expiresAt || now > env.expiresAt) {
            toDelete.push(k);
          }
        } catch {
          toDelete.push(k);
        }
      }
      toDelete.forEach((k) => localStorage.removeItem(k));
    } catch {
      // noop
    }
  }

  private hasWebCrypto(): boolean {
    return typeof crypto !== 'undefined' && !!crypto.subtle;
  }

  private async deriveKey(
    userId: number,
    userEmail: string,
    estId: number,
    fecha: string,
    salt: Uint8Array
  ): Promise<CryptoKey> {
    const origin = typeof window !== 'undefined' ? window.location.origin : 'sidh-local';
    const secretMaterial = `sidh:v1:${origin}:u${userId}:${userEmail.toLowerCase()}:e${estId}:${fecha}`;
    const baseKey = await crypto.subtle.importKey(
      'raw',
      new TextEncoder().encode(secretMaterial),
      { name: 'PBKDF2' },
      false,
      ['deriveKey']
    );
    return crypto.subtle.deriveKey(
      {
        name: 'PBKDF2',
        salt: salt as BufferSource,
        iterations: 100000,
        hash: 'SHA-256',
      },
      baseKey,
      { name: 'AES-GCM', length: 256 },
      false,
      ['encrypt', 'decrypt']
    );
  }

  private toBase64(bytes: Uint8Array): string {
    let bin = '';
    for (let i = 0; i < bytes.length; i++) {
      bin += String.fromCharCode(bytes[i]);
    }
    return btoa(bin);
  }

  private fromBase64(b64: string): Uint8Array {
    const bin = atob(b64);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) {
      out[i] = bin.charCodeAt(i);
    }
    return out;
  }
}
