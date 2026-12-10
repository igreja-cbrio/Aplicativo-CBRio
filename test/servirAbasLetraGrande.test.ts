import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';

// Relato de 10/12/2026: com a letra grande, "Disponibilidade" (uma palavra só)
// não cabia na sub-aba de Servir e quebrava no meio da palavra / vazava.
// A tela inteira é pesada demais para montar aqui; a guarda olha a legenda da aba.
const fonte = readFileSync(join(__dirname, '..', 'app', '(app)', '(principal)', 'voluntariado.tsx'), 'utf8');

it('legenda das sub-abas de Servir fica em uma linha e encolhe para caber', () => {
  const legenda = fonte.split('\n').find((l) => l.includes('styles.abaTxt'));
  expect(legenda).toBeDefined();
  expect(legenda).toContain('numberOfLines={1}');
  expect(legenda).toContain('adjustsFontSizeToFit');
  expect(legenda).toMatch(/minimumFontScale=\{0\.\d+\}/);
});
