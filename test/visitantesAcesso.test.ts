import React from 'react';
import { act,create,type ReactTestRenderer } from 'react-test-renderer';
import { beforeEach,afterEach,expect,it,vi } from 'vitest';
const mock=vi.hoisted(()=>({acesso:vi.fn(),estado:null as null|((s:string)=>void)}));
vi.mock('react-native',()=>({AppState:{addEventListener:(_e:string,cb:(s:string)=>void)=>{mock.estado=cb;return {remove:vi.fn()};}}}));
vi.mock('@/lib/visitantes',()=>({visitantes:{acesso:mock.acesso}}));
import {useAcessoVisitantes} from '@/lib/useAcessoVisitantes';
(globalThis as {IS_REACT_ACT_ENVIRONMENT?:boolean}).IS_REACT_ACT_ENVIRONMENT=true;
let tree:ReactTestRenderer;let atual:ReturnType<typeof useAcessoVisitantes>;
function Probe({id='a',visible=true}:{id?:string;visible?:boolean}){atual=useAcessoVisitantes(id,visible);return null;}
const render=async(id='a',visible=true)=>{await act(async()=>{const e=React.createElement(Probe,{id,visible});tree?tree.update(e):tree=create(e);});};
beforeEach(()=>{vi.clearAllMocks();mock.acesso.mockResolvedValue({nome:'Pessoa',gerenciar:false});});
afterEach(async()=>{if(tree)await act(async()=>tree.unmount());tree=undefined as unknown as ReactTestRenderer;});
it('só autoriza após resposta positiva; falha remove acesso',async()=>{mock.acesso.mockRejectedValueOnce(new Error('403'));await render();expect(atual.acesso).toBeNull();expect(atual.carregando).toBe(false);await act(async()=>atual.atualizar());expect(atual.acesso?.gerenciar).toBe(false);mock.acesso.mockRejectedValueOnce(new Error('rede'));await act(async()=>atual.atualizar());expect(atual.acesso).toBeNull();});
it('reabre o menu e volta do segundo plano revalidando',async()=>{await render();await render('a',false);expect(atual.acesso).toBeNull();await render('a',true);expect(mock.acesso).toHaveBeenCalledTimes(2);await act(async()=>mock.estado?.('background'));expect(atual.acesso?.nome).toBe('Pessoa');await act(async()=>mock.estado?.('active'));expect(mock.acesso).toHaveBeenCalledTimes(3);expect(atual.acesso?.nome).toBe('Pessoa');});
it('troca de conta descarta resposta anterior mesmo se chegar por último',async()=>{let resolver!:(r:unknown)=>void;mock.acesso.mockImplementationOnce(()=>new Promise(r=>{resolver=r;}));await render('a');expect(atual.acesso).toBeNull();mock.acesso.mockRejectedValueOnce(new Error('sem acesso'));await render('b');await act(async()=>resolver({nome:'Antigo',gerenciar:true}));expect(atual.acesso).toBeNull();expect(atual.erro).toBe('sem acesso');});
// Pergunta de permissão da câmera tira o app do primeiro plano: o acesso não pode piscar, senão o leitor de QR fecha sozinho (17/12/2026).
it('segundo plano e volta não derrubam o acesso em nenhum instante',async()=>{await render();const vistos:unknown[]=[];let resolver!:(r:unknown)=>void;mock.acesso.mockImplementationOnce(()=>new Promise(r=>{resolver=r;}));await act(async()=>mock.estado?.('background'));vistos.push(atual.acesso);await act(async()=>mock.estado?.('active'));vistos.push(atual.acesso,atual.carregando);await act(async()=>resolver({nome:'Pessoa',gerenciar:true}));expect(vistos).toEqual([{nome:'Pessoa',gerenciar:false},{nome:'Pessoa',gerenciar:false},false]);expect(atual.acesso?.gerenciar).toBe(true);});
it('volta do segundo plano com acesso negado derruba o acesso',async()=>{await render();await act(async()=>mock.estado?.('background'));mock.acesso.mockRejectedValueOnce(new Error('403'));await act(async()=>mock.estado?.('active'));expect(atual.acesso).toBeNull();expect(atual.erro).toBe('403');});
it('resposta pedida antes de sair do primeiro plano é descartada',async()=>{let resolver!:(r:unknown)=>void;mock.acesso.mockImplementationOnce(()=>new Promise(r=>{resolver=r;}));await render();await act(async()=>mock.estado?.('background'));await act(async()=>resolver({nome:'Antigo',gerenciar:true}));expect(atual.acesso).toBeNull();await act(async()=>mock.estado?.('active'));expect(atual.acesso?.nome).toBe('Pessoa');});
