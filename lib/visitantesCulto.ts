// Painel da caneca por culto e leitura do QR do visitante (07/12/2026).
// Espelho de backend/utils/visitanteEntregaCulto.js (ERP): o servidor monta a
// lista; aqui só os tipos, a leitura do QR e os textos de status.
export type StatusCaneca = 'pendente' | 'recebeu' | 'ja_tinha' | 'sem_voucher';
export type PessoaCulto = { id: string; nome: string; status: StatusCaneca; codigo: string | null; registrado_em: string; recebido_em: string | null; recebido_por: string | null };
export type CultoEntrega = { culto_id: string | null; nome: string; hora: string | null; total: number; receberam: number; faltam: number; ja_tinham: number; pessoas: PessoaCulto[] };
export type EntregaDoDia = { dia: string; totais: { total: number; receberam: number; faltam: number; ja_tinham: number }; cultos: CultoEntrega[] };

/** Código de 6 caracteres de um QR: o link do voucher (`?codigo=`) ou o código puro. Mesma régua do ERP. */
export function codigoDoQr(texto: string): string | null {
  const s = String(texto || '').trim();
  const m = /[?&]codigo=([A-Za-z0-9]{6})(?![A-Za-z0-9])/.exec(s);
  if (m) return m[1].toUpperCase();
  if (/^[A-Za-z0-9]{6}$/.test(s)) return s.toUpperCase();
  return null;
}

export const ROTULO_STATUS: Record<StatusCaneca, string> = {
  pendente: 'Falta pegar',
  recebeu: 'Recebeu',
  ja_tinha: 'Já tinha recebido antes',
  sem_voucher: 'Sem caneca',
};


const semAcento = (v: string) => v.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/** Busca da lista "Por culto" pelo nome (sem acento, qualquer parte) ou pelo código. Vazio = todos. */
export function filtrarPessoasCulto<T extends { nome: string; codigo: string | null }>(pessoas: T[], termo: string): T[] {
  const q = semAcento(String(termo || '').trim());
  if (!q) return pessoas;
  const palavras = q.split(/\s+/).filter(Boolean);
  return pessoas.filter((p) => {
    const nome = semAcento(p.nome || '');
    return (p.codigo ? semAcento(p.codigo).includes(q) : false) || palavras.every((w) => nome.includes(w));
  });
}

/** Pede a permissão da câmera sem deixar erro síncrono escapar para o ErrorBoundary. */
export function pedirPermissaoCamera(m: { Camera: { requestCameraPermissionsAsync(): Promise<{ granted: boolean }> } }): Promise<{ granted: boolean }> {
  try {
    return Promise.resolve(m.Camera.requestCameraPermissionsAsync());
  } catch {
    return Promise.resolve({ granted: false });
  }
}
