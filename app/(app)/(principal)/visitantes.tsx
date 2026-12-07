import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Keyboard, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { useIsFocused } from '@react-navigation/native';
import { Text } from '@/components/ui/Typography';
import { ScrollView, FlatList } from '@/components/navigation/DockContent';
import { TecladoSeguro } from '@/components/ui/TecladoSeguro';
import { useDialogo } from '@/components/ui/Dialogo';
import { useAuth } from '@/contexts/AuthContext';
import { useColors } from '@/contexts/ThemeContext';
import { useT } from '@/lib/i18n';
import { useAcessoVisitantes } from '@/lib/useAcessoVisitantes';
import { codigoVisitante, visitantes, type ContaEntrega, type PessoaEntrega, type VoucherVisitante, type BuscaVisitantes, type CandidatoVisitante } from '@/lib/visitantes';
import type { ErroApi } from '@/lib/api';
import type { Palette } from '@/constants/theme';
import { LeitorQrVisitante } from '@/components/visitantes/LeitorQrVisitante';
import { PainelCultoVisitantes } from '@/components/visitantes/PainelCultoVisitantes';

const EXEMPLO_CODIGO = 'ABC123';
interface AcaoVisitantes { (geracao: number): Promise<void>; }

export default function VisitantesScreen() {
  const c=useColors(),t=useT(),{user}=useAuth(),foco=useIsFocused(),dlg=useDialogo();
  const {acesso,erro:erroAcesso,carregando,atualizar}=useAcessoVisitantes(user?.id,foco);
  const s=useMemo(()=>styles(c),[c]); const [equipe,setEquipe]=useState(false);
  const [codigo,setCodigo]=useState(''),[voucher,setVoucher]=useState<VoucherVisitante|null>(null),[sucesso,setSucesso]=useState(false);
  const [modo,setModo]=useState<'codigo'|'nome'|'telefone'>('codigo'),[termo,setTermo]=useState(''),[busca,setBusca]=useState<BuscaVisitantes|null>(null);
  const [equipeCarregada,setEquipeCarregada]=useState(false);
  const [aba,setAba]=useState<'entrega'|'culto'>('entrega'),[leitor,setLeitor]=useState(false);
  const [adicionar,setAdicionar]=useState(false);
  const [email,setEmail]=useState(''),[conta,setConta]=useState<ContaEntrega|null>(null),[pessoas,setPessoas]=useState<PessoaEntrega[]>([]);
  const [ocupado,setOcupado]=useState(false),[erro,setErro]=useState(''),[aviso,setAviso]=useState('');
  const trava=useRef(false),geracao=useRef(0),input=useRef<TextInput>(null);
  useEffect(()=>{geracao.current++;dlg.cancelar();setVoucher(null);setCodigo('');setSucesso(false);setBusca(null);setTermo('');setModo('codigo');setAdicionar(false);setConta(null);setPessoas([]);setEquipeCarregada(false);setEquipe(false);setAba('entrega');setLeitor(false);setErro('');setAviso('');return()=>{geracao.current++;dlg.cancelar();};},[user?.id,!!acesso,dlg.cancelar]);
  async function executar(fn:AcaoVisitantes){
    if(trava.current||!acesso)return;const g=geracao.current;trava.current=true;setOcupado(true);setErro('');setAviso('');
    try{await fn(g);}catch(e){if(g===geracao.current)setErro(e instanceof Error?e.message:t('Não foi possível concluir.'));}
    finally{trava.current=false;setOcupado(false);}
  }
  function alterar(v:string){if(trava.current)return;setCodigo(codigoVisitante(v));setVoucher(null);setSucesso(false);setErro('');}
  function mudarBusca(tipo:'codigo'|'nome'|'telefone') {
    if(trava.current)return;setModo(tipo);setTermo('');setBusca(null);alterar('');
  }
  function alterarTermo(v:string){if(trava.current)return;setTermo(v);setBusca(null);setVoucher(null);setSucesso(false);setErro('');}
  async function pesquisar(g:number){
    if(modo==='codigo')return;Keyboard.dismiss();setBusca(null);setVoucher(null);setSucesso(false);
    const r=await visitantes.pesquisar(modo,termo);if(g===geracao.current)setBusca(r);
  }
  async function selecionar(g:number,pessoa:CandidatoVisitante){
    setVoucher(null);setSucesso(false);const r=await visitantes.consultar(pessoa.voucher_codigo);
    if(g===geracao.current){setVoucher(r);setBusca(null);setCodigo(pessoa.voucher_codigo);}
  }
  async function consultar(g:number){Keyboard.dismiss();setVoucher(null);setSucesso(false);const r=await visitantes.consultar(codigo);if(g===geracao.current)setVoucher(r);}
  async function entregar(g:number){
    if(voucher?.voucher_status!=='emitido')return;const consultado=voucher;
    try{const r=await visitantes.entregar(consultado.voucher_codigo);if(!r.resgatado_agora||r.visita?.voucher_status!=='resgatado')throw new Error('Confirmação indisponível.');if(g===geracao.current){setVoucher(r.visita);setSucesso(true);}}
    catch(e){if(g!==geracao.current)return;const err=e as ErroApi;if(err.status===409&&err.corpo?.visita){setVoucher({...consultado,...err.corpo.visita});throw new Error(t('Este código já foi usado ou não está disponível. Não faça outra entrega.'));}setVoucher(null);throw new Error(t('Não foi possível confirmar. Consulte o código novamente antes de entregar.'));}
  }
  // QR lido: a entrega é registrada na hora (07/12/2026). O servidor recusa código já usado (409).
  async function entregarPorQr(g:number,cod:string){
    Keyboard.dismiss();setVoucher(null);setSucesso(false);setBusca(null);setCodigo(cod);
    try{const r=await visitantes.entregar(cod);if(!r.resgatado_agora||r.visita?.voucher_status!=='resgatado')throw new Error(t('Confirmação indisponível.'));if(g===geracao.current){setVoucher(r.visita);setSucesso(true);}}
    catch(e){if(g!==geracao.current)return;const err=e as ErroApi;if(err.status===409&&err.corpo?.visita){setVoucher({...err.corpo.visita,voucher_codigo:cod});throw new Error(t('Este código já foi usado ou não está disponível. Não faça outra entrega.'));}if(err.status===404||err.status===400)throw e;throw new Error(t('Não foi possível confirmar. Consulte o código novamente antes de entregar.'));}
  }
  async function carregarEquipe(g:number){setEquipeCarregada(false);setPessoas([]);const r=await visitantes.equipe();if(g===geracao.current){setPessoas(r);setEquipeCarregada(true);}}
  const botao=(label:string,onPress:()=>void,disabled=false,secundario=false)=><Pressable accessibilityRole="button" accessibilityState={{disabled:disabled||ocupado}} disabled={disabled||ocupado} onPress={onPress} style={[s.button,secundario?s.secondary:s.primary,(disabled||ocupado)&&s.disabled]}><Text style={[s.buttonText,{color:secundario?c.text:'#fff'}]}>{label}</Text></Pressable>;
  const avisos=<>{ocupado&&<ActivityIndicator accessibilityLabel={t('Aguarde')} color={c.primary}/>}{!!erro&&<Text accessibilityRole="alert" style={s.error}>{t(erro)}</Text>}{!!aviso&&<Text accessibilityRole="alert" style={s.success}>{t(aviso)}</Text>}</>;
  if(!acesso)return <View style={s.block}><Text style={s.title}>{t('Visitantes')}</Text>{carregando?<ActivityIndicator accessibilityLabel={t('Verificando acesso')} color={c.primary}/>:<><Text accessibilityRole="alert" style={s.body}>{t(erroAcesso||'Você não tem autorização para acessar Visitantes.')}</Text>{botao(t('Verificar novamente'),()=>void atualizar(),false,true)}</>}</View>;
  const cabecalho=<View style={s.heading}><Text style={s.title}>{t('Visitantes')}</Text><Text style={s.body}>{t('Leia o QR code do visitante e registre a entrega da caneca.')}</Text><View style={s.tabs}>{botao(t('Entrega'),()=>{setEquipe(false);setAba('entrega');setErro('');setAviso('');},false,equipe||aba!=='entrega')}{botao(t('Por culto'),()=>{setEquipe(false);setAba('culto');setErro('');setAviso('');},false,equipe||aba!=='culto')}{acesso.gerenciar&&botao(t('Equipe'),()=>{setEquipe(true);void executar(carregarEquipe);},false,!equipe)}</View></View>;
  const formularioEquipe=<View style={s.content}><View style={s.card}><Text style={s.subtitle}>{t('Autorizar voluntário')}</Text><Text style={s.body}>{t('Informe o e-mail que a pessoa já usa no aplicativo de membresia.')}</Text><Text style={s.label}>{t('E-mail de login')}</Text><TextInput accessibilityLabel={t('E-mail de login')} value={email} onChangeText={v=>{setEmail(v);setConta(null);}} editable={!ocupado} autoCapitalize="none" keyboardType="email-address" autoCorrect={false} placeholder={t("nome@exemplo.com")} placeholderTextColor={c.textMuted} style={s.input}/>{botao(t('Buscar conta'),()=>void executar(async g=>{Keyboard.dismiss();setConta(null);const r=await visitantes.buscar(email);if(g===geracao.current)setConta(r);}),!email.trim())}
    {conta&&<View style={s.result}><Text style={s.subtitle}>{conta.name}</Text><Text style={s.body}>{conta.email}</Text><Text style={s.body}>{t('Confira a conta antes de autorizar a entrega.')}</Text>{botao(t('Autorizar entrega'),()=>void executar(async g=>{const r=conta;const ok=await dlg.confirmar({titulo:t('Autorizar entrega?'),mensagem:r.name+'\n'+r.email,acao:t('Autorizar')});if(!ok||g!==geracao.current)return;await visitantes.autorizar(r.id);if(g!==geracao.current)return;setConta(null);setEmail('');setAdicionar(false);await carregarEquipe(g);if(g===geracao.current)setAviso(t('Acesso autorizado. Visitantes aparecerá no menu dessa pessoa.'));}))}</View>}
  </View></View>;
  return <TecladoSeguro style={s.root}>
    {equipe&&acesso.gerenciar?<FlatList data={pessoas} keyExtractor={p=>p.id} keyboardShouldPersistTaps="handled" contentContainerStyle={s.list} ListHeaderComponent={<View style={s.content}>{cabecalho}{avisos}<Text style={s.subtitle}>{t('Equipe autorizada')}</Text><Text style={s.body}>{t('Para remover um voluntário, toque em Retirar acesso na conta dele.')}</Text>{botao(t(adicionar?'Fechar autorização':'Autorizar voluntário'),()=>{setAdicionar(!adicionar);setConta(null);setEmail('');},false,true)}{adicionar&&formularioEquipe}{equipeCarregada&&pessoas.length===0&&!ocupado&&<Text style={s.body}>{t('Nenhum voluntário autorizado nesta lista.')}</Text>}</View>} renderItem={({item:p})=><View style={[s.card,s.person]}><Text style={s.subtitle}>{p.perfil?.name||t('Conta indisponível')}</Text><Text style={s.body}>{p.perfil?.email}</Text><Text style={s.label}>{p.papel==='gestor'?t('Gestão da equipe e entrega'):t('Entrega')}</Text>{p.papel==='gestor'&&<Text style={s.body}>{t('Acesso de gestão. Alterações são feitas pela administração no sistema.')}</Text>}{p.papel==='operador'&&botao(t('Retirar acesso'),()=>void executar(async g=>{const ok=await dlg.confirmar({titulo:t('Retirar acesso?'),mensagem:(p.perfil?.name||'')+'\n'+t('A conta da membresia continuará funcionando.'),acao:t('Retirar acesso'),perigo:true});if(!ok||g!==geracao.current)return;await visitantes.revogar(p.id);await carregarEquipe(g);if(g===geracao.current)setAviso(t('Autorização retirada.'));}),false,true)}</View>}/>:<ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={s.content}>
      {cabecalho}{aba==='culto'?<PainelCultoVisitantes ativo={foco&&aba==='culto'&&!equipe} confirmar={dlg.confirmar}/>:<>{botao(t('Ler QR code'),()=>{setErro('');setAviso('');setLeitor(true);})}<View style={s.tabs}>{botao(t('Código'),()=>mudarBusca('codigo'),false,modo!=='codigo')}{botao(t('Nome'),()=>mudarBusca('nome'),false,modo!=='nome')}{botao(t('Telefone'),()=>mudarBusca('telefone'),false,modo!=='telefone')}</View>
      {modo==='codigo'?<View style={s.card}><Text style={s.label}>{t('Código do visitante')}</Text><TextInput ref={input} accessibilityLabel={t('Código do visitante')} value={codigo} onChangeText={alterar} editable={!ocupado} autoCapitalize="characters" autoCorrect={false} placeholder={EXEMPLO_CODIGO} placeholderTextColor={c.textMuted} returnKeyType="search" onSubmitEditing={()=>{if(codigo.length===6)void executar(consultar);}} style={[s.input,s.code]}/>{botao(t('Consultar código'),()=>void executar(consultar),codigo.length!==6)}</View>:<View style={s.card}><Text style={s.label}>{t(modo==='nome'?'Nome do visitante':'Telefone com DDD')}</Text><TextInput accessibilityLabel={t(modo==='nome'?'Nome do visitante':'Telefone com DDD')} value={termo} onChangeText={alterarTermo} editable={!ocupado} maxLength={120} keyboardType={modo==='telefone'?'phone-pad':'default'} autoCapitalize={modo==='nome'?'words':'none'} autoCorrect={false} style={s.input}/>{botao(t('Buscar visitante'),()=>void executar(pesquisar),!termo.trim())}<Text style={s.body}>{t('Peça que a pessoa diga o nome e confira o cadastro antes de selecionar.')}</Text></View>}{avisos}
      {busca&&<View style={s.card}><Text style={s.subtitle}>{t('Visitantes encontrados')}</Text><Text style={s.body}>{t(busca.refinar?'Há muitos resultados. Digite um nome mais completo ou busque pelo telefone.':busca.resultados.length===0?'Nenhum visitante encontrado. Confira os dados informados.':'Confira os dados e selecione a pessoa certa. A seleção ainda não registra a entrega.')}</Text>{busca.resultados.map(p=><View key={p.id} style={s.result}><Text style={s.subtitle}>{p.nome}</Text>{!!p.telefone_final&&<Text style={s.body}>{t('Telefone final')}: {p.telefone_final}</Text>}{!!p.culto_data&&<Text style={s.body}>{t('Data da visita')}: {p.culto_data.split('-').reverse().join('/')}</Text>}{!!p.created_at&&<Text style={s.body}>{t('Registrado em')}: {new Date(p.created_at).toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo'})}</Text>}{!!p.culto_nome&&<Text style={s.body}>{p.culto_nome}</Text>}{!!p.local&&<Text style={s.body}>{p.local}</Text>}<Text style={s.label}>{t(p.voucher_status==='emitido'?'Código disponível':p.voucher_status==='resgatado'?'Este código já foi utilizado.':'Este código não está disponível para entrega.')}</Text>{botao(t('Consultar este visitante'),()=>void executar(g=>selecionar(g,p)),false,true)}</View>)}</View>}
      {voucher&&<View style={s.card}><Text style={s.subtitle}>{voucher.nome}</Text><Text style={s.label}>{t('Código')}: {voucher.voucher_codigo}</Text>{sucesso?<Text accessibilityRole="alert" style={s.success}>{t('Entrega confirmada')}</Text>:voucher.voucher_status==='emitido'?<><Text style={s.body}>{t('Código disponível. Confira o nome e confirme ao entregar.')}</Text>{botao(t('Confirmar entrega'),()=>void executar(entregar))}</>:<Text accessibilityRole="alert" style={s.body}>{t(voucher.voucher_status==='resgatado'?'Este código já foi utilizado.':'Este código não está disponível para entrega.')}</Text>}
      {!!voucher.voucher_resgatado_em&&<Text style={s.body}>{new Date(voucher.voucher_resgatado_em).toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo'})}{voucher.voucher_resgatado_por_nome?' · '+voucher.voucher_resgatado_por_nome:''}</Text>}
      {voucher.voucher_status!=='emitido'&&botao(t('Próximo visitante'),()=>{alterar('');setTermo('');setBusca(null);if(modo==='codigo')input.current?.focus();},false,true)}</View>}
      <LeitorQrVisitante aberto={leitor} onFechar={()=>setLeitor(false)} onLido={cod=>{setLeitor(false);void executar(g=>entregarPorQr(g,cod));}}/></>}
    </ScrollView>}
    {dlg.conteudo}
  </TecladoSeguro>;
}
const styles=(c:Palette)=>StyleSheet.create({
  root:{flex:1,backgroundColor:c.background},block:{padding:24,gap:20},content:{padding:20,gap:18,paddingBottom:32},list:{paddingBottom:32},heading:{gap:12},title:{fontSize:30,fontWeight:'700',color:c.text},subtitle:{fontSize:20,fontWeight:'600',color:c.text},body:{fontSize:16,lineHeight:24,color:c.textMuted},label:{fontSize:14,fontWeight:'600',color:c.text},card:{backgroundColor:c.surface,borderColor:c.border,borderWidth:1,borderRadius:18,padding:20,gap:15},person:{marginHorizontal:20,marginBottom:14},result:{gap:12,paddingTop:12,borderTopWidth:1,borderColor:c.border},input:{minHeight:54,borderWidth:1,borderColor:c.border,borderRadius:10,padding:14,fontSize:17,color:c.text,backgroundColor:c.background},code:{fontSize:30,letterSpacing:5},button:{minHeight:52,borderRadius:12,padding:14,alignItems:'center',justifyContent:'center'},primary:{backgroundColor:c.primary},secondary:{backgroundColor:c.surfaceAlt,borderWidth:1,borderColor:c.border},buttonText:{fontSize:16,fontWeight:'600'},disabled:{opacity:.45},error:{fontSize:16,lineHeight:24,color:c.danger},success:{fontSize:17,lineHeight:24,color:c.success,fontWeight:'600'},tabs:{flexDirection:'row',flexWrap:'wrap',gap:12},
});
