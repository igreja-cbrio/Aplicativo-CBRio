import React from 'react';
import { act,create,type ReactTestRenderer } from 'react-test-renderer';
import {beforeEach,afterEach,expect,it,vi} from 'vitest';
const m=vi.hoisted(()=>({acesso:{nome:'Pessoa',gerenciar:false} as any,consultar:vi.fn(),pesquisar:vi.fn(),entregar:vi.fn(),equipe:vi.fn(),buscar:vi.fn(),autorizar:vi.fn(),revogar:vi.fn(),confirmar:vi.fn(),cancelar:vi.fn()}));
vi.mock('react-native',()=>({View:'View',Pressable:'Button',TextInput:'Input',ActivityIndicator:'Spinner',Keyboard:{dismiss:vi.fn()},StyleSheet:{create:(x:any)=>x}}));
vi.mock('@react-navigation/native',()=>({useIsFocused:()=>true}));
vi.mock('@/components/ui/Typography',()=>({Text:'Text'}));
vi.mock('@/components/navigation/DockContent',()=>({ScrollView:'Scroll',FlatList:(p:any)=>React.createElement('List',null,p.ListHeaderComponent,...p.data.map((item:any)=>React.createElement(React.Fragment,{key:item.id},p.renderItem({item}))))}));
vi.mock('@/components/ui/TecladoSeguro',()=>({TecladoSeguro:'Keyboard'}));
vi.mock('@/components/ui/Dialogo',()=>({useDialogo:()=>({confirmar:m.confirmar,cancelar:m.cancelar,conteudo:null,Dialogo:()=>null})}));
vi.mock('@/contexts/AuthContext',()=>({useAuth:()=>({user:{id:'conta'}})}));
vi.mock('@/contexts/ThemeContext',()=>({useColors:()=>({})}));
vi.mock('@/lib/i18n',()=>({useT:()=>(x:string)=>x}));
vi.mock('@/lib/useAcessoVisitantes',()=>({useAcessoVisitantes:()=>({acesso:m.acesso,carregando:false,erro:'Sem autorização',atualizar:vi.fn()})}));
vi.mock('@/components/visitantes/LeitorQrVisitante',()=>({LeitorQrVisitante:(p:any)=>React.createElement('Leitor',p)}));
vi.mock('@/components/visitantes/PainelCultoVisitantes',()=>({PainelCultoVisitantes:(p:any)=>React.createElement('PainelCulto',p)}));
vi.mock('@/lib/visitantes',()=>({codigoVisitante:(v:string)=>v.toUpperCase().replace(/[^A-Z0-9]/g,'').slice(0,6),visitantes:m}));
import Screen from '../app/(app)/(principal)/visitantes';
(globalThis as {IS_REACT_ACT_ENVIRONMENT?:boolean}).IS_REACT_ACT_ENVIRONMENT=true;
let tree:ReactTestRenderer;
const botao=(s:string)=>tree.root.findAllByType('Button' as never).find(n=>n.findAllByType('Text' as never).some(x=>x.props.children===s));
const input=(s:string)=>tree.root.findAllByType('Input' as never).find(n=>n.props.accessibilityLabel===s)!;
const montar=async()=>{await act(async()=>{tree=create(React.createElement(Screen));});};
const consultar=async()=>{await act(async()=>input('Código do visitante').props.onChangeText('abc123'));await act(async()=>botao('Consultar código')!.props.onPress());};
const v={id:'v',nome:'Visitante',voucher_codigo:'ABC123',voucher_status:'emitido'};
beforeEach(()=>{vi.clearAllMocks();m.acesso={nome:'Pessoa',gerenciar:false};m.consultar.mockResolvedValue(v);m.equipe.mockResolvedValue([]);m.confirmar.mockResolvedValue(true);});
afterEach(async()=>{if(tree)await act(async()=>tree.unmount());});
it('sem autorização não mostra consulta, equipe nem dados',async()=>{m.acesso=null;await montar();expect(botao('Consultar código')).toBeUndefined();expect(botao('Equipe')).toBeUndefined();expect(m.consultar).not.toHaveBeenCalled();});
it('operador consulta mas não gerencia; editar código limpa confirmação',async()=>{await montar();expect(botao('Equipe')).toBeUndefined();await consultar();expect(botao('Confirmar entrega')).toBeDefined();await act(async()=>input('Código do visitante').props.onChangeText('XYZ456'));expect(botao('Confirmar entrega')).toBeUndefined();});
it('duplo toque envia uma baixa e exige confirmação real',async()=>{await montar();await consultar();let resolver!:(r:unknown)=>void;m.entregar.mockImplementationOnce(()=>new Promise(r=>{resolver=r;}));await act(async()=>{botao('Confirmar entrega')!.props.onPress();botao('Confirmar entrega')!.props.onPress();});expect(m.entregar).toHaveBeenCalledTimes(1);await act(async()=>resolver({resgatado_agora:true,visita:{...v,voucher_status:'resgatado'}}));expect(botao('Próximo visitante')).toBeDefined();expect(botao('Confirmar entrega')).toBeUndefined();});
it('falha incerta limpa resultado; conflito nunca confirma sucesso',async()=>{await montar();await consultar();m.entregar.mockRejectedValueOnce(new Error('timeout'));await act(async()=>botao('Confirmar entrega')!.props.onPress());expect(botao('Confirmar entrega')).toBeUndefined();await consultar();m.entregar.mockRejectedValueOnce(Object.assign(new Error('duplicado'),{status:409,corpo:{visita:{...v,voucher_status:'resgatado'}}}));await act(async()=>botao('Confirmar entrega')!.props.onPress());expect(tree.root.findAllByType('Text' as never).some(n=>n.props.children==='Entrega confirmada')).toBe(false);});
it('gestor confirma conta existente e autoriza apenas entrega',async()=>{m.acesso={nome:'Gestor',gerenciar:true};m.buscar.mockResolvedValue({id:'perfil-escolhido',name:'Pessoa',email:'p@example.test'});await montar();await act(async()=>botao('Equipe')!.props.onPress());await act(async()=>botao('Autorizar voluntário')!.props.onPress());await act(async()=>input('E-mail de login').props.onChangeText('p@example.test'));await act(async()=>botao('Buscar conta')!.props.onPress());await act(async()=>botao('Autorizar entrega')!.props.onPress());expect(m.confirmar).toHaveBeenCalledTimes(1);expect(m.autorizar).toHaveBeenCalledWith('perfil-escolhido');});
it('revogar exige confirmação e não oferece botão para gestores',async()=>{m.acesso={nome:'Gestor',gerenciar:true};m.equipe.mockResolvedValue([{id:'gestor',papel:'gestor',perfil:{name:'Gestor'}},{id:'operador',papel:'operador',perfil:{name:'Operador'}}]);await montar();await act(async()=>botao('Equipe')!.props.onPress());expect(tree.root.findAllByType('Button' as never).filter(n=>n.findAllByType('Text' as never).some(x=>x.props.children==='Retirar acesso'))).toHaveLength(1);m.confirmar.mockResolvedValueOnce(false);await act(async()=>botao('Retirar acesso')!.props.onPress());expect(m.revogar).not.toHaveBeenCalled();m.confirmar.mockResolvedValueOnce(true);await act(async()=>botao('Retirar acesso')!.props.onPress());expect(m.revogar).toHaveBeenCalledWith('operador');});

it('perda de acesso cancela confirmação pendente e libera nova verificação',async()=>{
  m.acesso={nome:'Gestor',gerenciar:true};
  m.equipe.mockResolvedValue([{id:'operador',papel:'operador',perfil:{name:'Operador'}}]);
  await montar();await act(async()=>botao('Equipe')!.props.onPress());
  let resolver!:(v:boolean)=>void;
  m.confirmar.mockImplementationOnce(()=>new Promise(r=>{resolver=r;}));
  m.cancelar.mockImplementation(()=>resolver?.(false));
  await act(async()=>botao('Retirar acesso')!.props.onPress());
  m.acesso=null;await act(async()=>tree.update(React.createElement(Screen)));
  expect(m.revogar).not.toHaveBeenCalled();
  expect(botao('Verificar novamente')!.props.disabled).toBe(false);
});
it('não renderiza texto solto fora dos componentes nativos de texto',async()=>{
  await montar();
  function conferir(node:any):void {
    if(!node||typeof node==='string')return;
    if(Array.isArray(node)){node.forEach(conferir);return;}
    for(const child of node.children||[]){if(typeof child==='string')expect(node.type).toBe('Text');else conferir(child);}
  }
  conferir(tree.toJSON());
});

it('buscar nome lista candidatos, exige seleção e consulta fresca antes da baixa',async()=>{
 m.pesquisar.mockResolvedValue({refinar:false,resultados:[{...v,telefone_final:'1234',created_at:'2026-12-03T12:30:00Z'},{...v,id:'v2',voucher_codigo:'XYZ456'}]});
 await montar();await act(async()=>botao('Nome')!.props.onPress());await act(async()=>input('Nome do visitante').props.onChangeText('João'));
 await act(async()=>botao('Buscar visitante')!.props.onPress());expect(m.pesquisar).toHaveBeenCalledWith('nome','João');expect(tree.root.findAllByType('Text' as never).some(n=>String(n.props.children).includes('03/12/2026'))).toBe(true);expect(m.entregar).not.toHaveBeenCalled();expect(botao('Confirmar entrega')).toBeUndefined();
 await act(async()=>botao('Consultar este visitante')!.props.onPress());expect(m.consultar).toHaveBeenCalledWith('ABC123');expect(botao('Confirmar entrega')).toBeDefined();expect(m.entregar).not.toHaveBeenCalled();
 await act(async()=>input('Nome do visitante').props.onChangeText('outra pessoa'));expect(botao('Confirmar entrega')).toBeUndefined();
});
it('trocar modo limpa candidatos e telefone usado não permite nova entrega',async()=>{
 m.pesquisar.mockResolvedValue({refinar:false,resultados:[{...v,voucher_status:'resgatado'}]});m.consultar.mockResolvedValue({...v,voucher_status:'resgatado'});
 await montar();await act(async()=>botao('Telefone')!.props.onPress());await act(async()=>input('Telefone com DDD').props.onChangeText('21999991234'));await act(async()=>botao('Buscar visitante')!.props.onPress());
 expect(m.pesquisar).toHaveBeenCalledWith('telefone','21999991234');await act(async()=>botao('Consultar este visitante')!.props.onPress());expect(botao('Confirmar entrega')).toBeUndefined();
 await act(async()=>botao('Nome')!.props.onPress());expect(botao('Consultar este visitante')).toBeUndefined();expect(botao('Próximo visitante')).toBeUndefined();
});
it('equipe mostra remoção sem abrir formulário e cancela sem mudar autorização',async()=>{
 m.acesso={nome:'Gestor',gerenciar:true};m.equipe.mockResolvedValue([{id:'operador',papel:'operador',perfil:{name:'Pessoa'}}]);await montar();await act(async()=>botao('Equipe')!.props.onPress());
 expect(input('E-mail de login')).toBeUndefined();expect(botao('Retirar acesso')).toBeDefined();m.confirmar.mockResolvedValue(false);await act(async()=>botao('Retirar acesso')!.props.onPress());expect(m.revogar).not.toHaveBeenCalled();
});

it('falha na equipe não afirma lista vazia',async()=>{
 m.acesso={nome:'Gestor',gerenciar:true};m.equipe.mockRejectedValueOnce(new Error('Falha de conexão'));
 await montar();await act(async()=>botao('Equipe')!.props.onPress());
 expect(tree.root.findAllByType('Text' as never).some(n=>n.props.children==='Nenhum voluntário autorizado nesta lista.')).toBe(false);
 expect(tree.root.findAllByType('Text' as never).some(n=>n.props.children==='Falha de conexão')).toBe(true);
});
it('QR lido registra a entrega na hora, sem segundo toque',async()=>{await montar();await act(async()=>botao('Ler QR code')!.props.onPress());const leitor=tree.root.findByType('Leitor' as never);expect(leitor.props.aberto).toBe(true);m.entregar.mockResolvedValueOnce({resgatado_agora:true,visita:{...v,voucher_status:'resgatado'}});await act(async()=>leitor.props.onLido('ABC123'));expect(m.entregar).toHaveBeenCalledWith('ABC123');expect(m.consultar).not.toHaveBeenCalled();expect(tree.root.findAllByType('Text' as never).some(n=>n.props.children==='Entrega confirmada')).toBe(true);});
it('QR de código já usado não confirma entrega',async()=>{await montar();m.entregar.mockRejectedValueOnce(Object.assign(new Error('duplicado'),{status:409,corpo:{visita:{...v,voucher_status:'resgatado'}}}));await act(async()=>tree.root.findByType('Leitor' as never).props.onLido('ABC123'));expect(tree.root.findAllByType('Text' as never).some(n=>n.props.children==='Entrega confirmada')).toBe(false);expect(tree.root.findAllByType('Text' as never).some(n=>n.props.children==='Este código já foi usado ou não está disponível. Não faça outra entrega.')).toBe(true);});
it('aba Por culto aparece para qualquer voluntário autorizado',async()=>{await montar();expect(tree.root.findAllByType('PainelCulto' as never)).toHaveLength(0);await act(async()=>botao('Por culto')!.props.onPress());expect(tree.root.findByType('PainelCulto' as never).props.ativo).toBe(true);expect(botao('Consultar código')).toBeUndefined();});
