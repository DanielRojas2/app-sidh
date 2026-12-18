export const environment = {
  production: false,
  apiUrl: '/api/v1',
  healthUrl: '/health',
  sessionIdleTimeoutMs: 15 * 60 * 1000, // 15 minutos (PISI)
  sessionWarningBeforeMs: 60 * 1000, // Aviso 60 segundos antes
  maxRespaldoSizeMb: 10,
};
