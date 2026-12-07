import { describe, expect, it } from 'vitest';
import { codigoDoQr } from '../lib/visitantesCulto';

// Mesmo vetor de casos do ERP (src/test/visitanteEntregaCulto.test.ts · "leitura do QR").
describe('leitura do QR do visitante', () => {
  it.each([
    ['https://www.cbrio.org/voluntarios/visitantes?codigo=ab2c3d', 'AB2C3D'],
    ['https://www.cbrio.org/voluntarios/visitantes?x=1&codigo=XYZ789', 'XYZ789'],
    ['XYZ789', 'XYZ789'],
    [' abc234 ', 'ABC234'],
  ])('%s → %s', (texto, cod) => expect(codigoDoQr(texto)).toBe(cod));
  it.each(['https://outro.site/?codigo=ABC2345', 'ABC12', 'qualquer texto', ''])('recusa %s', (t) => expect(codigoDoQr(t)).toBeNull());
});
