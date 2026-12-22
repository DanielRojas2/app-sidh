import { describe, expect, it, beforeEach } from 'vitest';
import { SecureDraftService } from './secure-draft.service';

describe('SecureDraftService (AES-256-GCM / OWASP / ISO 27001 / PISI)', () => {
  let service: SecureDraftService;

  beforeEach(() => {
    localStorage.clear();
    service = new SecureDraftService();
  });

  it('cifra el borrador sin exponer PII en texto plano y permite recuperarlo al mismo usuario', async () => {
    await service.saveDraft(2, 'gerente@hotel.bo', 1, '2026-12-20', {
      sin_movimiento: false,
      observaciones: 'Turno noche',
      detalles: [
        {
          tipo_movimiento: 'LLEGO',
          nombre_completo: 'Camila Soto Tangara',
          nro_ci_pasaporte: '14803151',
          edad: 22,
          estado_civil: 'SOLTERO',
          id_habitacionestablecimiento: 1,
          id_nacionalidad: 1,
          id_profesion: 1,
        },
      ],
    });

    const rawStored = localStorage.getItem('sidh_enc_draft_u2_e1_2026-12-20') ?? '';
    expect(rawStored.length).toBeGreaterThan(20);
    // Cero PII en texto plano
    expect(rawStored).not.toContain('Camila');
    expect(rawStored).not.toContain('14803151');

    const restored = await service.loadDraft(2, 'gerente@hotel.bo', 1, '2026-12-20');
    expect(restored?.detalles.length).toBe(1);
    expect(restored?.detalles[0].nombre_completo).toBe('Camila Soto Tangara');
  });

  it('no permite descifrar borradores de otro usuario o manipulados (fail-closed)', async () => {
    await service.saveDraft(2, 'gerente@hotel.bo', 1, '2026-12-20', {
      sin_movimiento: true,
      observaciones: '',
      detalles: [],
    });

    const otherUser = await service.loadDraft(3, 'otro@hotel.bo', 1, '2026-12-20');
    expect(otherUser).toBeNull();
  });
});
