import { describe, expect, it } from 'vitest';


import { pedirPermissaoCamera } from '../lib/visitantesCulto';

describe('permissão da câmera do leitor de QR', () => {
  it('usa Camera.requestCameraPermissionsAsync (export real do expo-camera 17)', async () => {
    const r = await pedirPermissaoCamera({ Camera: { requestCameraPermissionsAsync: async () => ({ granted: true }) } });
    expect(r.granted).toBe(true);
  });
  it('erro síncrono vira "negado", não derruba a tela', async () => {
    const r = await pedirPermissaoCamera({ Camera: { requestCameraPermissionsAsync: () => { throw new Error('x'); } } });
    expect(r.granted).toBe(false);
  });
  it('o módulo real exporta Camera.requestCameraPermissionsAsync e não o export de topo', async () => {
    const fonte = (await import('node:fs')).readFileSync('node_modules/expo-camera/build/index.js', 'utf8');
    expect(fonte).toMatch(/export const Camera = \{[^}]*requestCameraPermissionsAsync/s);
    expect(fonte).not.toMatch(/export (async )?function requestCameraPermissionsAsync/);
  });
});
