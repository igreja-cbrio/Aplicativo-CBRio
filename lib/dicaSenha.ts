/**
 * Dica de senha do cadastro (30/11/2026, pedido do Matheus): pessoas têm
 * dificuldade com o erro de "senha muito comum". Em vez de só recusar depois,
 * a tela mostra COMO criar a senha e marca, enquanto a pessoa digita, o que já
 * está bom.
 *
 * ⚠️ O único item que BLOQUEIA é o tamanho mínimo (o mesmo que a tela cobra).
 * Os outros são recomendação: quem decide se a senha é comum demais é o servidor.
 */
export type ItemDicaSenha = { id: "tamanho" | "mistura" | "sequencia"; texto: string; ok: boolean };

const SEQUENCIAS_FRACAS = /^(?:123456\d*|12345678\d*|0123456\d*|111111\d*|000000\d*|abcdef\w*|qwerty\w*|senha\w*|password\w*)$/i;

export function itensDicaSenha(senha: string, minimo: number): ItemDicaSenha[] {
  const temLetra = /[A-Za-zÀ-ÿ]/.test(senha);
  const temNumero = /\d/.test(senha);
  return [
    { id: "tamanho", texto: `Pelo menos ${minimo} caracteres`, ok: senha.length >= minimo },
    { id: "mistura", texto: "Letras e números misturados", ok: temLetra && temNumero },
    { id: "sequencia", texto: "Sem sequência fácil (123456, senha, qwerty)", ok: senha.length > 0 && !SEQUENCIAS_FRACAS.test(senha) },
  ];
}
