import { useCallback, useState } from "react";
import { useFocusEffect } from "expo-router";
import { cultoAoVivo, getCulto } from "./cultos";

// ============================================================================
// CULTO AO VIVO NO APP (29/11/2026 · pedido do Matheus por áudio)
//
// Até aqui "assistir ao vivo" era sempre uma SAÍDA do app: o card vermelho, o
// Modo Culto e o culto-detalhe abriam o YouTube no navegador/app do YouTube.
// O pedido é assistir DENTRO do app, com três portas novas:
//   1. push "o culto começa em 5 minutos" (notify-lembretes) abrindo a live;
//   2. card na faixa de avisos da Home enquanto houver live rolando;
//   3. live em andamento fixada no topo de Conteúdo > Pregações.
// Tudo navega para a rota `/live` (app/(app)/(principal)/live.tsx).
//
// ⚠️ QUEM DIZ "TEM LIVE AGORA?" É O BACKEND (`/app/culto/agora`, janela do
// cultoDeAgora: [hora − 30min, hora + 3h]). O app não reinventa a régua.
// O `youtube_video_id` vem da tabela `cultos` (getCulto) e é preenchido pelo
// monitor de live do ERP; enquanto ele estiver nulo a tela cai no embed da
// live do CANAL (live_stream?channel=…), então a porta funciona mesmo sem o
// vídeo linkado — ver o comentário em `htmlDoYouTubeLive`.
// ============================================================================

/** Canal do YouTube da igreja (mesmo fallback do ERP em routes/app.js). */
export const CANAL_YOUTUBE_ID = "UCfjMVzaYlCS_VE3JuEJj2vQ";

export type LiveAtual = {
  aoVivo: boolean;
  cultoId: string | null;
  cultoNome: string | null;
  /** Vídeo linkado ao culto; null = cair no embed da live do canal. */
  videoId: string | null;
};

const DESLIGADA: LiveAtual = { aoVivo: false, cultoId: null, cultoNome: null, videoId: null };

/**
 * "Tem live rolando AGORA?" — poll leve enquanto a tela está em foco.
 * Sem cache de propósito (mesma razão de `cultoAoVivo`): servir "ao vivo"
 * velho é pior do que não mostrar nada.
 */
export function useCultoAoVivo(pollMs = 60_000): LiveAtual {
  const [estado, setEstado] = useState<LiveAtual>(DESLIGADA);
  useFocusEffect(
    useCallback(() => {
      let ativo = true;
      async function checar() {
        const r = await cultoAoVivo();
        if (!ativo) return;
        if (!r?.ao_vivo || !r.culto?.id) {
          setEstado(DESLIGADA);
          return;
        }
        const det = await getCulto(r.culto.id).catch(() => null);
        if (!ativo) return;
        setEstado({
          aoVivo: true,
          cultoId: r.culto!.id,
          cultoNome: r.culto!.nome,
          videoId: det?.youtube_video_id ?? null,
        });
      }
      void checar();
      const id = setInterval(checar, pollMs);
      return () => {
        ativo = false;
        clearInterval(id);
      };
    }, [pollMs])
  );
  return estado;
}

/** Formato do id de vídeo do YouTube (11 chars na prática; folga pro futuro). */
function videoIdSeguro(id: string | null | undefined): string | null {
  const s = String(id ?? "").trim();
  return /^[A-Za-z0-9_-]{6,20}$/.test(s) ? s : null;
}

/**
 * Página do player do YouTube, mesmo desenho do `htmlDoVimeo`
 * (lib/conteudos.ts): id validado antes de entrar no HTML, iframe ocupa tudo,
 * fundo preto.
 *
 * ⚠️ FALLBACK DA LIVE DO CANAL: sem `videoId`, o src é
 * `live_stream?channel=…` — o embed oficial "o que estiver ao vivo agora no
 * canal". É o que mantém a porta aberta enquanto o monitor do ERP não linka
 * o vídeo do culto (29/11/2026: os 3 cultos do dia ficaram com
 * youtube_video_id nulo). Antes de a transmissão começar, o próprio YouTube
 * mostra o cartaz de "aguarde" dentro do player.
 */
export function htmlDoYouTubeLive(videoId: string | null, o: { tocar?: boolean } = {}): string {
  const vid = videoIdSeguro(videoId);
  const canal = /^UC[A-Za-z0-9_-]{10,40}$/.test(CANAL_YOUTUBE_ID) ? CANAL_YOUTUBE_ID : null;
  const src = vid
    ? `https://www.youtube-nocookie.com/embed/${vid}?autoplay=${o.tocar === false ? 0 : 1}&playsinline=1&rel=0`
    : canal
      ? `https://www.youtube-nocookie.com/embed/live_stream?channel=${canal}&autoplay=${o.tocar === false ? 0 : 1}&playsinline=1`
      : null;
  if (!src) return '<!doctype html><html><body style="background:#000"></body></html>';
  return `<!doctype html><html><head>
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1">
<style>html,body{margin:0;height:100%;background:#000;overflow:hidden}iframe{width:100%;height:100%;border:0;background:#000}</style>
</head><body>
<iframe src="${src}" allow="autoplay; fullscreen; encrypted-media; picture-in-picture" allowfullscreen></iframe>
</body></html>`;
}

/** Mesma régua do player do Vimeo: o frame principal não sai da página. */
export function navegacaoYouTubePermitida(url: string, isTopFrame: boolean | undefined): boolean {
  if (isTopFrame === false) return true;
  return url === "about:blank" || url.startsWith("https://www.youtube-nocookie.com/");
}
