import { Text } from "@/components/ui/Typography";
// ============================================================================
// COMPLETAR CADASTRO · a porta de entrada de PESSOA no app (Marcos · 04/08/2026)
//
// Por que existe: entrar só com e-mail deixava a conta pendurada num cadastro
// fantasma criado pelo gatilho de auth.users — sem passar pelo matcher, sem
// exigir campo nenhum (13 dos 21 tinham nome = prefixo do e-mail, e já houve 1
// duplicata de pessoa real). Os líderes de grupo são os primeiros a usar o app,
// e o Marcos quer aproveitar pra fechar o cadastro de quem falta.
//
// Dois caminhos, o MESMO destino (um cadastro real, pelo matcher do sistema):
//   RÁPIDO  · digita o CPF → o servidor acha a pessoa → manda código pro
//             E-MAIL QUE JÁ ESTÁ NO CADASTRO → confirma. ⚠️ CPF não é senha:
//             quem prova posse daquela caixa é que é vinculado. (Canal é
//             e-mail porque a Meta recusou template de autenticação pra nossa
//             conta do WhatsApp Business — 04/08.)
//   COMPLETO · nome, telefone, nascimento, CPF e sexo → matcher canônico.
//
// ⚠️ FICHA FECHADA NA ENTRADA (Marcos · 05/08/2026) — com UMA exceção medida no
// mesmo dia: **SEXO é obrigatório; CPF é pedido com destaque mas NÃO bloqueia**.
// Sem CPF o `POST /app/inscricoes` recusa qualquer inscrição (50 das 75 contas
// entravam "completas" pra serem barradas depois), então o certo seria exigir —
// mas as contas de revisão da Apple travariam nesta tela e o revisor não tem CPF
// brasileiro pra digitar, que é a rejeição clássica de "não passamos do
// registro". Quem não põe CPF aqui é levado a completar quando tenta se
// inscrever (`grupo-detalhe` já faz isso). Ligar o gate junto do `exigirCpf` do
// backend, depois da aprovação do build iOS. A validação real está no submit —
// se este comentário divergir dela, a validação é que manda.
// Os campos que o cadastro JÁ TEM vêm preenchidos — ninguém digita duas vezes.
// ============================================================================

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { Input } from "@/components/ui/Input";
import { Button } from "@/components/ui/Button";
import { useAuth } from "@/contexts/AuthContext";
import { useTheme } from "@/contexts/ThemeContext";
import { useMembro } from "@/lib/useMembro";
import { useT } from "@/lib/i18n";
import { font, radius, spacing, type Palette } from "@/constants/theme";
import { completarCadastroApp, confirmarCodigoIdentidade, entregaCodigoIdentidade, identidadePorCpf, statusIdentidade, type IdentidadePorCpf } from "@/lib/api";
import { trackEvento, trackEventoJa } from "@/lib/telemetria";
import { useAbandonoCadastro } from "@/lib/useAbandonoCadastro";
import { erroNomeCompleto } from "@/lib/nomeCompleto";
import { consumirFichaPendente, consumirRecusaCadastro, pedeConfirmacaoPorCodigo, recusaDoErro, type FichaPendente } from "@/lib/recusaCadastro";
import { guardarCodigoAberto, lerCodigoAberto, limparCodigoAberto, montarCodigoAberto } from "@/lib/codigoAberto";
import {
  avisoDeEntrega, CONFERIR_ENTREGA_MS, passoDepoisDoCpf,
  type AvisoEntrega, type CanalCodigo, type OpcaoCanal,
} from "@/lib/canalCodigo";
// Réguas de campo do app (as MESMAS das outras telas) — esta tela
// reimplementava versões mais fracas, que só o servidor recusava.
import { isValidCPF, mascaraDataBR, nascimentoBRParaISO } from "@/lib/validators";
import { TecladoSeguro } from "@/components/ui/TecladoSeguro";
import { abrirFichaCadastro, fecharFichaCadastro } from "@/lib/cadastroAberto";
import { mascararCpf } from "@/lib/cpf";
import { EVENTO_PASSO, EVENTO_SAIU, nomeDoProvedor, nomeParaPreencher, propsDoPasso, provedorDaConta, textoDeEntrada } from "@/lib/entradaSocial";
import { FormularioRolavel } from "@/components/ui/FormularioRolavel";

const soDigitos = (s: string) => s.replace(/\D/g, "");

// ⚠️ A máscara MUDOU DE CASA (25/08/2026) pra `lib/cpf` — a tela de "Adicionar
// pessoa" do grupo passou a precisar dela, e uma 3ª cópia de máscara de CPF é
// exatamente o que a lei do Contrato de Inscrição proíbe. Zero-diff: o corpo é
// byte a byte o que estava aqui.
const mascaraCpf = mascararCpf;

const mascaraTelefone = (v: string) => {
  const d = soDigitos(v).slice(0, 11);
  if (d.length <= 2) return d;
  if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
  if (d.length <= 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
};

// ⚠️ A máscara MUDOU DE CASA (15/09/2026) pra `lib/validators` — a tela de
// "Adicionar pessoa" do grupo passou a precisar dela, e uma 2ª cópia de máscara
// de data é a mesma doença que a de CPF teve (resolvida em 25/08).
const mascaraData = mascaraDataBR;

// dd/mm/aaaa → ISO válido, ou null. A régua vive em `lib/validators.ts`
// (`nascimentoBRParaISO`), no PORTÃO: aqui dentro do .tsx ela não seria testada,
// e a versão que morava aqui aceitava 31/02 — a pessoa só descobria no 400 do
// servidor, na porta que todo mundo atravessa pra entrar no app.
const dataParaIso = (br: string) => nascimentoBRParaISO(br);

// ⚠️ Não existe mais o passo "escolha" (02/12/2026 · Fase 5): a tela começa pelo
// CPF e o servidor decide o caminho. Ver lib/entradaSocial.ts.
type Passo = "cpf" | "canal" | "codigo" | "form";

/** O servidor manda CHAVES em `falta` ('nascimento', 'sexo'…). Mostrar a chave
 *  crua faria a tela dizer "falta sexo" com cara de erro de sistema. */
const ROTULO_FALTA: Record<string, string> = {
  nome: "seu nome completo",
  telefone: "seu telefone",
  nascimento: "sua data de nascimento",
  cpf: "seu CPF",
  sexo: "seu sexo",
};

export default function CompletarCadastroScreen() {
  const { user, signOut } = useAuth();
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const router = useRouter();
  // Pra onde volto ao concluir (a tela que me mandou pra cá). Sem isso o
  // cadastro sempre despejava na Home.
  const { retorno } = useLocalSearchParams<{ retorno?: string }>();
  const t = useT();
  const { reload } = useMembro();

  // ⚠️ Enquanto esta tela está montada, o portão de atualização não cobra —
  // reiniciar o app aqui apaga o que a pessoa digitou, e no caminho rápido ela
  // PRECISA sair do app pra ler o código no e-mail (ver lib/cadastroAberto.ts).
  useEffect(() => {
    abrirFichaCadastro();
    return () => { fecharFichaCadastro(); };
  }, []);

  const [passo, setPasso] = useState<Passo>("cpf");
  // Por onde a pessoa entrou (Google, Apple ou e-mail): muda o texto do topo e
  // vai na medição de cada passo.
  const provedor = provedorDaConta(user);
  const entrada = textoDeEntrada(provedor, !!user?.email);
  // Cada passo que aparece na tela deixa rastro (antes só o formulário deixava).
  useEffect(() => {
    trackEvento(EVENTO_PASSO, propsDoPasso(passo, provedor));
  }, [passo, provedor]);
  // Em que campo a pessoa parou quando largou o formulário (27/11/2026). Só
  // conta enquanto o passo do formulário está na tela.
  const abandono = useAbandonoCadastro("completar", passo === "form");
  const [erro, setErro] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  // ⚠️ RECUSA QUE VEIO DO CADASTRO (26/11/2026). Quem criou a conta por e-mail e
  // teve a ficha recusada pelo servidor chega aqui com o motivo guardado
  // (lib/recusaCadastro). Abre direto no formulário, com o motivo no aviso, em
  // vez da tela de CPF sem explicação. Consome uma vez só.
  //
  // ⚠️ QUEM JÁ TEM CADASTRO CONFIRMA POR CÓDIGO (27/11/2026). Quando a recusa é
  // `confirmar_por_codigo`, a pessoa não volta ao formulário: vai direto para o
  // código, com o CPF que ela acabou de digitar. A ficha preenchida espera em
  // `fichaRef` e é reenviada depois da confirmação.
  const fichaRef = useRef<FichaPendente | null>(null);
  useEffect(() => {
    const recusa = consumirRecusaCadastro();
    if (!recusa) return;
    if (pedeConfirmacaoPorCodigo(recusa)) {
      const ficha = consumirFichaPendente();
      fichaRef.current = ficha;
      setAviso(t("Você já tem cadastro na igreja. Para entrar, confirme com o código que enviamos para o contato desse cadastro."));
      const cpfDaFicha = soDigitos(ficha?.cpf || "");
      if (cpfDaFicha.length === 11) {
        setCpf(mascaraCpf(cpfDaFicha));
        void buscarPorCpf(cpfDaFicha);
      } else {
        setPasso("cpf");
      }
      return;
    }
    setPasso("form");
    setAviso(recusa.mensagem);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ⚠️ O PASSO DO CÓDIGO SOBREVIVE A SAIR DO APP (27/11/2026). No Android, ler
  // o código no e-mail ou no WhatsApp mata o processo; a tela voltava ao CPF e
  // o código recebido não tinha onde ser digitado (lib/codigoAberto.ts).
  useEffect(() => {
    let vivo = true;
    lerCodigoAberto(user?.id).then((aberto) => {
      if (!vivo || !aberto) return;
      setCpf(mascaraCpf(aberto.cpf));
      setAchado({
        encontrado: true, pode_confirmar: true, verificacao_id: aberto.verificacaoId,
        canal: aberto.canal, destino_mascarado: aberto.destino, nome_mascarado: aberto.nome,
      });
      setPasso((atual) => (atual === "cpf" ? "codigo" : atual));
    });
    return () => { vivo = false; };
  }, [user?.id]);

  // caminho rápido
  const [cpf, setCpf] = useState("");
  const [achado, setAchado] = useState<IdentidadePorCpf | null>(null);
  // Canais que o servidor disse que servem para este cadastro (e-mail, WhatsApp).
  const [canais, setCanais] = useState<OpcaoCanal[]>([]);
  const [codigo, setCodigo] = useState("");
  // O WhatsApp aceita o envio e só depois avisa que não entregou. Enquanto a
  // pessoa espera nesta tela, a gente pergunta ao servidor e mostra o que fazer.
  const [naoEntregou, setNaoEntregou] = useState<AvisoEntrega | null>(null);
  const [pedidos, setPedidos] = useState(0); // reenvio do mesmo código confere de novo
  useEffect(() => {
    setNaoEntregou(null);
    const id = achado?.verificacao_id;
    if (passo !== "codigo" || achado?.canal !== "whatsapp" || !id) return;
    let vivo = true;
    const relogios = CONFERIR_ENTREGA_MS.map((ms) => setTimeout(() => {
      entregaCodigoIdentidade(id)
        .then((r) => { const a = avisoDeEntrega(r); if (vivo && a) setNaoEntregou(a); })
        .catch(() => {});
    }, ms));
    return () => { vivo = false; relogios.forEach(clearTimeout); };
  }, [passo, achado?.verificacao_id, achado?.canal, pedidos]);

  // formulário completo
  const { membro } = useMembro();
  const [nome, setNome] = useState("");
  const [telefone, setTelefone] = useState("");
  const [nascimento, setNascimento] = useState("");
  const [cpfForm, setCpfForm] = useState("");
  const [sexo, setSexo] = useState<"masculino" | "feminino" | "">("");
  // O servidor diz se o CPF é obrigatório (default: SIM — fail-closed, senão uma
  // falha de rede viraria porta aberta pra entrar sem cadastro).
  const [exigeCpf, setExigeCpf] = useState(true);

  // ⚠️⚠️ PRÉ-PREENCHER DADO HERDADO É "CONFIRMAR" O QUE A PESSOA NÃO FORNECEU
  // (Marcos · 05/08): "qual CPF de Pedro Paiva que cadastrou no app? Data de
  // nascimento, Sexo? Só tem email e nome". O gatilho de auth liga por e-mail +
  // nome, então o cadastro encontrado pode ter CPF/nascimento de um import — ou
  // de outra pessoa. Enquanto o servidor não disser que ESTA conta já confirmou
  // (`pode_preencher_com_vinculo`), o formulário traz **só o nome** (que veio do
  // provedor do login) e a pessoa digita o resto. Depois de confirmar, o prefill
  // volta a valer: aí é ela editando a própria ficha.
  const [podeUsarVinculo, setPodeUsarVinculo] = useState<boolean | null>(null);
  const prefilled = useRef(false);
  useEffect(() => {
    if (prefilled.current || !membro || podeUsarVinculo === null) return;
    prefilled.current = true;
    // Nunca o pedaço do e-mail: era o que abria aqui para quem entra pela Apple.
    const nomeInicial = nomeParaPreencher({ nomeProvedor: nomeDoProvedor(user), nomePerfil: membro.nome, email: user?.email });
    if (nomeInicial) setNome(nomeInicial);
    if (!podeUsarVinculo) return; // 1ª confirmação: só o nome
    if (membro.telefone) setTelefone(mascaraTelefone(membro.telefone));
    if (membro.cpf) setCpfForm(mascaraCpf(membro.cpf));
    if (membro.dataNascimento) {
      const [a, m, d] = String(membro.dataNascimento).slice(0, 10).split("-");
      if (a && m && d) setNascimento(`${d}/${m}/${a}`);
    }
  }, [membro, podeUsarVinculo, user]);

  // O nome da Apple chega um instante DEPOIS do login (é gravado na conta em
  // seguida). Se o campo ainda está vazio quando ele chega, preenche.
  useEffect(() => {
    const doProvedor = nomeParaPreencher({ nomeProvedor: nomeDoProvedor(user), email: user?.email });
    if (doProvedor) setNome((atual) => atual || doProvedor);
  }, [user]);

  // ⚠️ Quem decide se o CPF é obrigatório é o SERVIDOR (`exige_cpf`). Falha de
  // rede mantém o default TRUE (fail-closed): sem isso, ficar offline viraria
  // porta pra entrar sem cadastro — o oposto do que o gate existe pra fazer.
  useEffect(() => {
    let vivo = true;
    statusIdentidade()
      .then((s) => {
        if (!vivo) return;
        if (s.exige_cpf === false) setExigeCpf(false);
        // ⚠️ Default FALSE (não pré-preenche) quando o servidor não responde: na
        // dúvida, a pessoa digita. O contrário faria uma falha de rede virar
        // caminho pra confirmar dado herdado — o oposto do que o gate quer.
        setPodeUsarVinculo(s.pode_preencher_com_vinculo === true);
      })
      .catch(() => { if (vivo) setPodeUsarVinculo(false); });
    return () => {
      vivo = false;
    };
  }, []);

  // ⚠️⚠️ NÃO SAIR DAQUI PARA SER REBATIDO (conserto do LOOP · 10/08/2026).
  //
  // O relato: "preencho e volta pra mesma tela; não consigo entrar no app".
  // Medido em produção: uma pessoa viu esta tela 9 VEZES e confirmou 3.
  //
  // Eram duas causas somadas. No servidor, o que a pessoa digitava era validado
  // e DESCARTADO quando o matcher achava o cadastro dela (corrigido em
  // appIdentidade.js). E aqui: `concluir()` navegava embora sem conferir nada —
  // o portão então recalculava, achava campo faltando e devolvia a pessoa pra
  // esta tela, que recomeça no passo do CPF. Ela tentava o caminho rápido de
  // novo, confirmava de novo, e voltava de novo.
  //
  // Agora a tela PERGUNTA antes de sair. Se ainda falta algo, ela não entrega a
  // pessoa a um portão que vai recusá-la: fica aqui, abre o formulário e DIZ o
  // que falta. Sair para ser rebatido é o loop; ficar e pedir o campo é a saída.
  const concluir = useCallback(async () => {
    await reload();

    try {
      const s = await statusIdentidade();
      if (s.completo === false) {
        const faltando = (s.falta || []).map((f) => ROTULO_FALTA[f] || f);
        setPasso("form");
        setAviso(
          faltando.length
            ? `${t("Falta só")} ${faltando.join(", ")}.`
            : t("Ainda falta completar seu cadastro."),
        );
        return;
      }
    } catch {
      // Erro de rede aqui NÃO prende a pessoa: o portão faz a própria conferência
      // e, se de fato faltar algo, ela volta pra cá com o aviso. Travar numa tela
      // por falha de conexão é o defeito que este conserto existe para tirar.
    }

    // ⚠️ `retorno` traz a pessoa de volta pra onde ela ESTAVA (ex.: o evento em
    // que ela ia se inscrever) em vez de despejá-la na Home — completar o
    // cadastro é um desvio no meio de uma tarefa, não a tarefa.
    // Só aceitamos caminho interno começando por "/": `retorno` vem da URL e
    // um `http://` ali viraria porta de navegação pra fora do app.
    if (typeof retorno === "string" && retorno.startsWith("/") && !retorno.startsWith("//")) {
      router.replace(retorno as never);
      return;
    }
    router.replace("/");
  }, [reload, router, retorno, t]);

  // `cpfDireto`: o CPF veio do formulário (a pessoa não passou pela tela do
  // CPF). Nesse caso o aviso que explica o código fica na tela.
  async function buscarPorCpf(cpfDireto?: string) {
    const cpfUsado = cpfDireto ?? soDigitos(cpf);
    setErro(null);
    if (!cpfDireto) setAviso(null);
    if (cpfUsado.length !== 11) { setErro(t("Digite os 11 números do CPF.")); return; }
    setEnviando(true);
    try {
      // ⚠️ `consultar`: o servidor lista por onde dá para confirmar (e-mail,
      // WhatsApp) SEM enviar nada. A régua do próximo passo mora em
      // lib/canalCodigo.ts. Servidor antigo ignora o `consultar` e já envia.
      const r = await identidadePorCpf(cpfUsado, { consultar: true });
      trackEvento("identidade_cpf", {
        // `reason` está na whitelist do backend; `encontrado`/`pode` não estavam
        // e iam pro lixo em silêncio.
        reason: r.encontrado ? (r.pode_confirmar ? "encontrado" : `encontrado_${r.motivo || "sem_canal"}`) : "nao_encontrado",
      });
      const proximo = passoDepoisDoCpf(r);
      if (proximo.tipo === "codigo") {
        setAchado(r); setCanais([]); setPasso("codigo");
        void guardarCodigoAberto(user?.id, montarCodigoAberto(r, cpfUsado));
      } else if (proximo.tipo === "pedir") {
        setAchado(r); setCanais([]);
        await pedirCodigo(proximo.canal, cpfUsado);
      } else if (proximo.tipo === "escolher") {
        setAchado(r); setCanais(proximo.canais); setPasso("canal");
      } else if (r.encontrado && r.motivo === "telefone_compartilhado") {
        setAviso(t("Esse celular é usado por mais de uma pessoa da família, então não dá pra confirmar por ele. Preencha seus dados — leva um minuto."));
        setPasso("form");
      } else if (r.encontrado && (r.motivo === "sem_email" || r.motivo === "sem_telefone")) {
        // Achamos a pessoa, mas o cadastro não tem contato pra provar posse.
        setAviso(t("Achamos seu cadastro, mas ele está sem e-mail. Preencha seus dados que a gente completa."));
        setPasso("form");
      } else if (r.encontrado && r.motivo === "email_compartilhado") {
        // E-mail em 2+ cadastros (família) não prova que é você — o formulário
        // resolve pelo matcher e cai no SEU cadastro.
        setAviso(t("Esse e-mail é usado por mais de uma pessoa da família, então não dá pra confirmar por ele. Preencha seus dados — leva um minuto."));
        setPasso("form");
      } else if (r.encontrado && r.motivo === "sem_canal") {
        setAviso(t("Não conseguimos enviar o código agora. Preencha seus dados que a equipe confere."));
        setPasso("form");
      } else {
        setAviso(t("Não encontramos esse CPF. Preencha seus dados — é rápido."));
        setCpfForm(mascaraCpf(cpf));
        setPasso("form");
      }
    } catch (e) {
      setErro(e instanceof Error ? e.message : t("Não foi possível verificar agora."));
    } finally {
      setEnviando(false);
    }
  }

  // Pede o código pelo canal escolhido. Chamar de novo com o mesmo canal
  // reenvia o MESMO código (o servidor não invalida o anterior).
  async function pedirCodigo(canal: CanalCodigo, cpfDireto?: string) {
    const cpfUsado = cpfDireto ?? soDigitos(cpf);
    setErro(null);
    setEnviando(true);
    try {
      const r = await identidadePorCpf(cpfUsado, { canal });
      trackEvento("identidade_codigo_pedido", { label: canal });
      if (r.encontrado && r.pode_confirmar && r.verificacao_id) {
        setAchado(r); setCodigo(""); setPasso("codigo"); setPedidos((n) => n + 1);
        void guardarCodigoAberto(user?.id, montarCodigoAberto(r, cpfUsado));
      } else {
        setErro(t("Não conseguimos enviar o código agora. Tente de novo ou preencha seus dados."));
      }
    } catch (e) {
      setErro(e instanceof Error ? e.message : t("Não foi possível verificar agora."));
    } finally {
      setEnviando(false);
    }
  }

  async function confirmar() {
    setErro(null);
    if (soDigitos(codigo).length !== 6) { setErro(t("O código tem 6 números.")); return; }
    setEnviando(true);
    try {
      await confirmarCodigoIdentidade(achado?.verificacao_id || "", soDigitos(codigo));
      trackEvento("identidade_confirmada", {});
      await limparCodigoAberto(user?.id);
      // A ficha que a pessoa preencheu antes do código completa o cadastro
      // agora que a posse está provada. Se falhar, o portão pede o que faltar.
      const ficha = fichaRef.current;
      fichaRef.current = null;
      if (ficha) {
        try { await completarCadastroApp(ficha); } catch { /* o portão confere */ }
      }
      await concluir();
    } catch (e) {
      setErro(e instanceof Error ? e.message : t("Não foi possível confirmar agora."));
    } finally {
      setEnviando(false);
    }
  }

  async function salvarForm() {
    setErro(null);
    const iso = dataParaIso(nascimento);
    // Mesma régua do servidor (lib/nomeCompleto.ts): 2 palavras, sem abreviação.
    const erroNome = erroNomeCompleto(nome);
    if (erroNome) { abandono.invalido("nome"); setErro(t(erroNome)); return; }
    if (soDigitos(telefone).length < 10) { abandono.invalido("telefone"); setErro(t("Informe seu telefone com DDD.")); return; }
    if (!iso) { abandono.invalido("nascimento"); setErro(t("Informe sua data de nascimento (dd/mm/aaaa).")); return; }
    const cpfDig = soDigitos(cpfForm);
    // ⚠️⚠️ CPF OBRIGATÓRIO (decisão do Marcos · 05/08/2026): "todas as pessoas
    // que entrarem no sistema devem completar o cadastro antes; após completar
    // elas acessam normalmente". Sem CPF a pessoa entrava e era barrada na
    // primeira inscrição (o `POST /app/inscricoes` recusa) — 50 das 75 contas.
    // ⚠️ Quem manda é o SERVIDOR: `exige_cpf` vem do `/identidade/status` e é
    // false SÓ pra conta de revisão de loja (o revisor não tem CPF brasileiro e
    // travaria aqui → build recusado). O app não decide isso sozinho.
    // ⚠️ DV do CPF conferido AQUI (06/08/2026): o servidor exige CPF válido
    // (`validarCamposPadrao` → `normalizarCpf`), então sem esta checagem a
    // pessoa só descobria o dígito errado depois de enviar, num 400 seco. É a
    // MESMA régua do resto do app (`lib/validators.ts`).
    if (exigeCpf && !isValidCPF(cpfDig)) {
      abandono.invalido("cpf");
      setErro(
        cpfDig.length !== 11
          ? t("Informe seu CPF (11 números) para continuar.")
          : t("Esse CPF não é válido. Confira os números."),
      );
      return;
    }
    if (!exigeCpf && cpfDig && !isValidCPF(cpfDig)) {
      abandono.invalido("cpf");
      setErro(t("Esse CPF não é válido (ou deixe em branco)."));
      return;
    }
    if (!sexo) { abandono.invalido("sexo"); setErro(t("Selecione masculino ou feminino.")); return; }
    setEnviando(true);
    abandono.enviar();
    const ficha: FichaPendente = {
      nome_completo: nome.trim().replace(/\s+/g, " "),
      telefone: soDigitos(telefone),
      data_nascimento: iso,
      email: user?.email || undefined,
      cpf: cpfDig || undefined,
      sexo,
    };
    try {
      const r = await completarCadastroApp(ficha);
      trackEvento("identidade_completada", { reason: r.criado ? "criado" : "vinculado" });
      await concluir();
    } catch (e) {
      const recusa = recusaDoErro(e);
      trackEventoJa("ficha_recusada", recusa
        ? { reason: recusa.codigo, label: recusa.campo ?? "sem_campo", status_code: recusa.status }
        : { reason: "sem_resposta" });
      // CPF que já tem cadastro: em vez de erro, o passo do código. A ficha
      // espera e é reenviada depois da confirmação.
      if (pedeConfirmacaoPorCodigo(recusa) && cpfDig.length === 11) {
        fichaRef.current = ficha;
        setCpf(mascaraCpf(cpfDig));
        setAviso(t("Você já tem cadastro na igreja. Para entrar, confirme com o código que enviamos para o contato desse cadastro."));
        await buscarPorCpf(cpfDig);
        return;
      }
      setErro(e instanceof Error ? e.message : t("Não foi possível salvar agora."));
      abandono.reabrir();
    } finally {
      setEnviando(false);
    }
  }

  return (
    <SafeAreaView style={styles.safe} edges={["top", "left", "right"]}>
      <Stack.Screen options={{ headerShown: false, gestureEnabled: false }} />
      {/* ⚠️ Esta é a porta OBRIGATÓRIA do app e estava sem KeyboardAvoidingView
          nenhum — nem no iPhone (varredura de 07/08). `padding` nas duas
          plataformas: o cálculo do RN é auto-corretivo. */}
      <TecladoSeguro style={{ flex: 1 }}>
      {/* ⚠️ FormularioRolavel, não ScrollView (23/09): "quando a pessoa está
          dizendo quem é, quando o teclado sobe fica difícil de ver". Ganhar
          foco rola até o campo — ver components/ui/FormularioRolavel.tsx. */}
      <FormularioRolavel
        automaticallyAdjustKeyboardInsets
        contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={styles.hero}>
          <Ionicons name="person-circle-outline" size={44} color={colors.brandMid} />
          <Text style={styles.titulo}>{t(entrada.titulo)}</Text>
          {/* A explicação fala do CPF: só faz sentido no passo do CPF. */}
          {passo === "cpf" && (
            <Text style={styles.sub}>
              {t(entrada.explicacao).replace("{email}", user?.email ?? "")}
            </Text>
          )}
        </View>

        {!!aviso && (
          <View style={styles.avisoBox}>
            <Ionicons name="information-circle-outline" size={16} color={colors.brandMid} />
            <Text style={styles.avisoTxt}>{aviso}</Text>
          </View>
        )}

        {passo === "cpf" && (
          <View style={styles.bloco}>
            <Input
              label={t("Seu CPF")}
              value={cpf}
              onChangeText={(v: string) => setCpf(mascaraCpf(v))}
              keyboardType="number-pad"
              placeholder="000.000.000-00"
            />
            <Text style={styles.nota}>
              {t("Vamos enviar um código pro e-mail ou pro WhatsApp que já está no seu cadastro — é assim que confirmamos que é você.")}
            </Text>
            {!!erro && <Text style={styles.erro}>{erro}</Text>}
            <Button title={t("Continuar")} onPress={() => buscarPorCpf()} disabled={enviando} />
            <Pressable onPress={() => { setPasso("form"); setErro(null); }}>
              <Text style={styles.link}>{t("Prefiro preencher meus dados")}</Text>
            </Pressable>
          </View>
        )}

        {passo === "canal" && (
          <View style={styles.bloco}>
            <Text style={styles.confereTxt}>
              {t("Achamos o cadastro de")} <Text style={styles.forte}>{achado?.nome_mascarado}</Text>.{"\n"}
              {t("Por onde você quer receber o código?")}
            </Text>
            {canais.map((op) => (
              <Pressable
                key={op.canal}
                style={styles.opcao}
                onPress={() => pedirCodigo(op.canal)}
                disabled={enviando}
                accessibilityRole="button"
              >
                <Ionicons name={op.canal === "email" ? "mail-outline" : "logo-whatsapp"} size={22} color={colors.brandMid} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.opcaoTitulo}>{op.canal === "email" ? t("Por e-mail") : t("Pelo WhatsApp")}</Text>
                  {!!op.destino_mascarado && <Text style={styles.opcaoSub}>{op.destino_mascarado}</Text>}
                </View>
                <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
              </Pressable>
            ))}
            {enviando && <ActivityIndicator color={colors.brandMid} />}
            {!!erro && <Text style={styles.erro}>{erro}</Text>}
            <Pressable onPress={() => { setPasso("form"); setErro(null); }}>
              <Text style={styles.link}>{t("Prefiro preencher meus dados")}</Text>
            </Pressable>
          </View>
        )}

        {passo === "codigo" && (
          <View style={styles.bloco}>
            <Text style={styles.confereTxt}>
              {t("Achamos o cadastro de")} <Text style={styles.forte}>{achado?.nome_mascarado}</Text>.{"\n"}
              {achado?.canal === "whatsapp" ? t("Enviamos um código pro WhatsApp") : t("Enviamos um código pro e-mail")}{" "}
              <Text style={styles.forte}>{achado?.destino_mascarado || achado?.email_mascarado || achado?.telefone_mascarado}</Text>.
            </Text>
            <Input
              label={t("Código de 6 números")}
              value={codigo}
              onChangeText={(v: string) => setCodigo(soDigitos(v).slice(0, 6))}
              keyboardType="number-pad"
              placeholder="000000"
            />
            {!!naoEntregou && (
              <Text style={styles.erro}>
                {naoEntregou.outroCanal
                  ? t("O WhatsApp não conseguiu entregar o código nesse número. Receba por e-mail:")
                  : t("O WhatsApp não conseguiu entregar o código nesse número. Fale com a coordenação para atualizar seu contato.")}
              </Text>
            )}
            {!!naoEntregou?.outroCanal && (
              <Pressable
                style={styles.opcao}
                onPress={() => pedirCodigo("email")}
                disabled={enviando}
                accessibilityRole="button"
              >
                <Ionicons name="mail-outline" size={22} color={colors.brandMid} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.opcaoTitulo}>{t("Enviar por e-mail")}</Text>
                  {!!naoEntregou.outroCanal.destino_mascarado && <Text style={styles.opcaoSub}>{naoEntregou.outroCanal.destino_mascarado}</Text>}
                </View>
              </Pressable>
            )}
            {!!erro && <Text style={styles.erro}>{erro}</Text>}
            <Button title={t("Confirmar")} onPress={confirmar} disabled={enviando} />
            <Pressable onPress={() => { void limparCodigoAberto(user?.id); setPasso(canais.length > 1 ? "canal" : "cpf"); setCodigo(""); setErro(null); }}>
              <Text style={styles.link}>{canais.length > 1 ? t("Não recebi o código (escolher outro jeito)") : t("Não recebi o código")}</Text>
            </Pressable>
            <Text style={styles.nota}>
              {achado?.canal === "whatsapp"
                ? t("Esse número não é seu? Fale com a coordenação — a gente atualiza seu cadastro.")
                : t("Esse e-mail não é seu? Fale com a coordenação — a gente atualiza seu cadastro.")}
            </Text>
          </View>
        )}

        {passo === "form" && (
          <View style={styles.bloco}>
            <Input
              label={t("Nome completo")}
              value={nome}
              onChangeText={setNome}
              onFocus={() => abandono.tocar("nome")}
              autoCapitalize="words"
              placeholder={t("Como está no seu documento")}
            />
            <Input
              label={t("Celular com DDD")}
              value={telefone}
              onChangeText={(v: string) => setTelefone(mascaraTelefone(v))}
              onFocus={() => abandono.tocar("telefone")}
              keyboardType="phone-pad"
              placeholder="(21) 99999-9999"
            />
            <Input
              label={t("Data de nascimento")}
              value={nascimento}
              onChangeText={(v: string) => setNascimento(mascaraData(v))}
              onFocus={() => abandono.tocar("nascimento")}
              keyboardType="number-pad"
              placeholder="dd/mm/aaaa"
            />
            <Input
              label={exigeCpf ? t("CPF *") : t("CPF (recomendado)")}
              value={cpfForm}
              onChangeText={(v: string) => setCpfForm(mascaraCpf(v))}
              onFocus={() => abandono.tocar("cpf")}
              keyboardType="number-pad"
              placeholder="000.000.000-00"
            />
            <Text style={styles.nota}>
              {t("O CPF é o que liga você ao seu cadastro na igreja e o que permite se inscrever em grupos, batismo e NEXT.")}
            </Text>

            {/* ⚠️ Sexo: só masculino/feminino — é o que o Contrato de Inscrição
                do sistema aceita (`masculino|feminino`, NUNCA "outro"), e é o
                que a inscrição de batismo/apresentação precisa ter na ficha
                pra não perguntar de novo. */}
            <View style={{ gap: spacing.xs }}>
              <Text style={styles.campoLabel}>{t("Sexo")}</Text>
              <View style={styles.sexoRow}>
                {(["masculino", "feminino"] as const).map((v) => {
                  const sel = sexo === v;
                  return (
                    <Pressable
                      key={v}
                      onPress={() => { abandono.tocar("sexo"); setSexo(v); }}
                      style={[styles.sexoPill, sel && styles.sexoPillSel]}
                      accessibilityRole="button"
                      accessibilityState={{ selected: sel }}
                    >
                      <Text style={[styles.sexoTxt, sel && styles.sexoTxtSel]}>
                        {v === "masculino" ? t("Masculino") : t("Feminino")}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            {!!erro && <Text style={styles.erro}>{erro}</Text>}
            <Button title={t("Salvar e entrar")} onPress={salvarForm} disabled={enviando} />
            <Pressable onPress={() => { setPasso("cpf"); setErro(null); }}>
              <Text style={styles.link}>{t("Voltar")}</Text>
            </Pressable>
          </View>
        )}

        {enviando && <ActivityIndicator color={colors.brandMid} style={{ marginTop: spacing.md }} />}

        <Pressable
          onPress={() => {
            // Sair daqui deixa a conta criada e sem liberar: precisa aparecer na medição.
            trackEventoJa(EVENTO_SAIU, propsDoPasso(passo, provedor));
            signOut();
          }}
          style={styles.sair}
        >
          <Text style={styles.sairTxt}>{t("Sair da conta")}</Text>
        </Pressable>
      </FormularioRolavel>
      </TecladoSeguro>
    </SafeAreaView>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
    safe: { flex: 1, backgroundColor: colors.background },
    content: { padding: spacing.lg, gap: spacing.lg, paddingBottom: 60 },
    hero: { alignItems: "center", gap: spacing.sm, marginTop: spacing.xl },
    titulo: { color: colors.text, fontSize: font.size.xl, fontWeight: "800", textAlign: "center" },
    sub: { color: colors.textMuted, fontSize: font.size.sm, textAlign: "center", lineHeight: 20 },
    bloco: { gap: spacing.md },
    opcao: {
      flexDirection: "row", alignItems: "center", gap: spacing.md,
      padding: spacing.lg, borderRadius: radius.lg,
      backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border,
    },
    opcaoTitulo: { color: colors.text, fontSize: font.size.md, fontWeight: "700" },
    opcaoSub: { color: colors.textMuted, fontSize: font.size.sm, marginTop: 2 },
    campoLabel: { color: colors.textMuted, fontSize: font.size.sm, fontWeight: "700" },
    sexoRow: { flexDirection: "row", gap: spacing.sm },
    sexoPill: { flex: 1, alignItems: "center", paddingVertical: 12, borderRadius: radius.full, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
    sexoPillSel: { backgroundColor: colors.primary, borderColor: colors.primary },
    sexoTxt: { color: colors.text, fontSize: font.size.md, fontWeight: "600" },
    sexoTxtSel: { color: "#fff" },
    nota: { color: colors.textMuted, fontSize: font.size.sm, lineHeight: 19 },
    confereTxt: { color: colors.text, fontSize: font.size.md, lineHeight: 22 },
    forte: { fontWeight: "800" },
    erro: { color: colors.danger, fontSize: font.size.sm },
    link: { color: colors.brandMid, fontSize: font.size.sm, textAlign: "center", fontWeight: "600" },
    avisoBox: {
      flexDirection: "row", gap: spacing.sm, alignItems: "flex-start",
      padding: spacing.md, borderRadius: radius.md, backgroundColor: colors.surfaceAlt,
    },
    avisoTxt: { flex: 1, color: colors.text, fontSize: font.size.sm, lineHeight: 19 },
    sair: { alignItems: "center", paddingTop: spacing.lg },
    sairTxt: { color: colors.textMuted, fontSize: font.size.sm },
  });
