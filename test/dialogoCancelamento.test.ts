import React from 'react';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { expect, it, vi } from 'vitest';
vi.mock('@/components/navigation/DockContent',()=>({Modal:'Modal'}));
vi.mock('@/components/ui/Typography',()=>({Text:'Text'}));
vi.mock('react-native',()=>({Pressable:'Button',View:'View',StyleSheet:{create:(x:unknown)=>x}}));
vi.mock('@/contexts/ThemeContext',()=>({useColors:()=>({})}));
vi.mock('@/lib/i18n',()=>({useT:()=>(x:string)=>x}));
import {useDialogo} from '../components/ui/Dialogo';
(globalThis as {IS_REACT_ACT_ENVIRONMENT?:boolean}).IS_REACT_ACT_ENVIRONMENT=true;
it('cancelamento estável resolve pendência e desmontagem não deixa promessa aberta',async()=>{
  let dlg!:ReturnType<typeof useDialogo>,tree!:ReactTestRenderer;
  function Harness(){dlg=useDialogo();return null;}
  await act(async()=>{tree=create(React.createElement(Harness));});
  const cancelar=dlg.cancelar;
  let resultado!:Promise<boolean>;
  await act(async()=>{resultado=dlg.confirmar({titulo:'Confirmar?'});});
  expect(dlg.cancelar).toBe(cancelar);
  await act(async()=>dlg.cancelar());
  await expect(resultado).resolves.toBe(false);
  await act(async()=>{resultado=dlg.confirmar({titulo:'Outro pedido'});});
  await act(async()=>tree.unmount());
  await expect(resultado).resolves.toBe(false);
});

it('contêineres do diálogo deixam os botões acessíveis individualmente',async()=>{
  let dlg!:ReturnType<typeof useDialogo>,tree!:ReactTestRenderer;
  function Harness(){dlg=useDialogo();return dlg.conteudo;}
  await act(async()=>{tree=create(React.createElement(Harness));});
  await act(async()=>{void dlg.confirmar({titulo:'Autorizar?',acao:'Autorizar'});});
  const containers=tree.root.findAllByType('Button' as never).filter(n=>n.props.accessibilityRole!=='button');
  expect(containers).toHaveLength(2);
  expect(containers.every(n=>n.props.accessible===false)).toBe(true);
  await act(async()=>tree.unmount());
});
it('mantém o mesmo Modal ao abrir confirmações consecutivas',async()=>{
  let dlg!:ReturnType<typeof useDialogo>,tree!:ReactTestRenderer;
  function Harness(){dlg=useDialogo();return dlg.conteudo;}
  await act(async()=>{tree=create(React.createElement(Harness));});
  const modal=tree.root.findByType('Modal' as never);
  await act(async()=>{void dlg.confirmar({titulo:'Autorizar?'});});
  expect(tree.root.findByType('Modal' as never)).toBe(modal);
  await act(async()=>dlg.cancelar());
  await act(async()=>{void dlg.confirmar({titulo:'Retirar?'});});
  expect(tree.root.findByType('Modal' as never)).toBe(modal);
  expect(modal.props.visible).toBe(true);
  await act(async()=>tree.unmount());
});
