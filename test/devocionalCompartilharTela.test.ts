import React from 'react';
import {act,create,type ReactTestRenderer} from 'react-test-renderer';
import {afterEach,beforeEach,expect,it,vi} from 'vitest';
const m=vi.hoisted(()=>({get:vi.fn(),open:vi.fn(),share:vi.fn(),image:vi.fn(),copy:vi.fn(),shareImage:vi.fn(),available:vi.fn(),remove:vi.fn(),alert:vi.fn()}));
vi.mock('react-native',()=>({Alert:{alert:m.alert},Image:'Image',Linking:{openURL:m.open},Modal:'Modal',Pressable:'Pressable',ScrollView:'ScrollView',Share:{share:m.share},View:'View'}));
vi.mock('react-native-safe-area-context',()=>({SafeAreaView:'SafeAreaView'}));
vi.mock('@expo/vector-icons',()=>({Ionicons:'Ionicons'}));
vi.mock('expo-sharing',()=>({isAvailableAsync:m.available,shareAsync:m.shareImage}));
vi.mock('expo-clipboard',()=>({setStringAsync:m.copy}));
vi.mock('expo-file-system/legacy',()=>({deleteAsync:m.remove}));
vi.mock('@/components/ui/Typography',()=>({Text:'Text'}));vi.mock('@/components/ui/Button',()=>({Button:'Button'}));
vi.mock('@/contexts/ThemeContext',()=>({useColors:()=>({})}));vi.mock('@/lib/i18n',()=>({useT:()=>((s:string)=>s)}));
vi.mock('@/lib/api',()=>({apiGet:m.get}));vi.mock('@/lib/devocionalPlanoImagem',()=>({gerarImagemPlano:m.image}));
import {CompartilharPlano} from '../components/devocional/CompartilharPlano';
const id='00000000-0000-4000-8000-000000000001';const url=`https://www.cbrio.org/devocional-plano?planoId=${id}`;
let tree:ReactTestRenderer;
async function click(title:string){await act(async()=>{await tree.root.findByProps({title}).props.onPress();});}
beforeEach(async()=>{(globalThis as any).IS_REACT_ACT_ENVIRONMENT=true;vi.resetAllMocks();m.get.mockResolvedValue({id,url,titulo:'Quarta com Deus',descricao:null});m.open.mockResolvedValue(undefined);m.share.mockResolvedValue({});m.available.mockResolvedValue(true);m.image.mockResolvedValue('file:///teste.png');m.remove.mockResolvedValue(undefined);await act(async()=>{tree=create(React.createElement(CompartilharPlano,{planoId:id}));});});
afterEach(async()=>{await act(async()=>tree.unmount());});
it('WhatsApp recebe convite de todo o plano; sem WhatsApp abre seletor nativo',async()=>{
 await click('WhatsApp');expect(decodeURIComponent(m.open.mock.calls[0][0])).toContain(url);expect(m.share).not.toHaveBeenCalled();
 m.open.mockRejectedValue(new Error('não instalado'));await click('WhatsApp');expect(m.share.mock.calls[0][0].message).toContain(url);
});
it('outros apps recebem URL no texto, inclusive Android',async()=>{await click('Outros aplicativos');expect(m.share).toHaveBeenCalledWith({message:expect.stringContaining(url)});});
it('Stories gera arte do plano e copia link antes de compartilhar',async()=>{
 await click('Criar imagem para Stories');expect(m.image).toHaveBeenCalledWith(expect.objectContaining({id,url}));
 expect(JSON.stringify(tree.toJSON())).toContain('figurinha Link');await click('Copiar link e compartilhar imagem');expect(m.copy).toHaveBeenCalledWith(url);expect(m.shareImage).toHaveBeenCalledWith('file:///teste.png',expect.objectContaining({mimeType:'image/png'}));expect(m.copy.mock.invocationCallOrder[0]).toBeLessThan(m.shareImage.mock.invocationCallOrder[0]);
 await click('Fechar');expect(m.remove).toHaveBeenCalledWith('file:///teste.png',{idempotent:true});
});
it('falha ou link malicioso não abre destino externo',async()=>{
 m.get.mockRejectedValueOnce(new Error('indisponível'));await click('WhatsApp');expect(m.open).not.toHaveBeenCalled();expect(m.alert).toHaveBeenCalled();
 m.get.mockResolvedValue({id,url:'https://evil.test',titulo:'Teste'});await click('WhatsApp');expect(m.open).not.toHaveBeenCalled();
});
it('cliques repetidos geram um único compartilhamento',async()=>{
 let done:any;m.get.mockImplementation(()=>new Promise(r=>{done=r;}));const p=tree.root.findByProps({title:'WhatsApp'}).props.onPress;
 await act(async()=>{void p();void p();});expect(m.get).toHaveBeenCalledTimes(1);await act(async()=>{done({id,url,titulo:'Quarta',descricao:null});});expect(m.open).toHaveBeenCalledTimes(1);
});
