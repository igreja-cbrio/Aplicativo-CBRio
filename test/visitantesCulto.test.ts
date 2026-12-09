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

import { filtrarPessoasCulto } from '../lib/visitantesCulto';
import { describe as d2, it as i2, expect as e2 } from 'vitest';
d2('filtrarPessoasCulto', () => {
  const l = [{ nome: 'João da Conceição', codigo: 'ABC123' }, { nome: 'Maria Silva', codigo: null }];
  i2('vazio devolve todos', () => e2(filtrarPessoasCulto(l, ' ')).toHaveLength(2));
  i2('nome sem acento e parcial', () => e2(filtrarPessoasCulto(l, 'conceicao joao').map((p) => p.nome)).toEqual(['João da Conceição']));
  i2('código', () => e2(filtrarPessoasCulto(l, 'abc1')).toHaveLength(1));
  i2('sem resultado', () => e2(filtrarPessoasCulto(l, 'zzz')).toHaveLength(0));
});
