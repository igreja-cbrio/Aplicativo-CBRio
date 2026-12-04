import { beforeEach, expect, it, vi } from 'vitest';
const storage=vi.hoisted(()=>({getItem:vi.fn(),setItem:vi.fn(),removeItem:vi.fn()}));
vi.mock('@react-native-async-storage/async-storage',()=>({default:storage}));
const id='00000000-0000-4000-8000-000000000001';
beforeEach(()=>{vi.resetModules();vi.clearAllMocks();storage.getItem.mockResolvedValue(null);storage.setItem.mockResolvedValue(undefined);storage.removeItem.mockResolvedValue(undefined);});
it('preserva plano no login e consome ao chegar ao destino',async()=>{
 const p=await import('../lib/devocionalPlanoPendente');await p.guardarPlanoCompartilhado(id);expect(await p.lerPlanoCompartilhado()).toBe(id);
 expect(JSON.parse(storage.setItem.mock.calls[0][1]).id).toBe(id);await p.limparPlanoCompartilhado();expect(await p.lerPlanoCompartilhado()).toBeNull();
});
it('recupera após reiniciar e ignora dados inválidos ou expirados',async()=>{
 storage.getItem.mockResolvedValue(JSON.stringify({id,expira:Date.now()+10000}));let p=await import('../lib/devocionalPlanoPendente');expect(await p.lerPlanoCompartilhado()).toBe(id);
 vi.resetModules();storage.getItem.mockResolvedValue(JSON.stringify({id,expira:1}));p=await import('../lib/devocionalPlanoPendente');expect(await p.lerPlanoCompartilhado()).toBeNull();
 await p.guardarPlanoCompartilhado('https://evil.test');expect(storage.setItem).not.toHaveBeenCalled();
});
it('sem storage ainda retoma na mesma sessão',async()=>{
 storage.setItem.mockRejectedValue(new Error('offline'));const p=await import('../lib/devocionalPlanoPendente');await expect(p.guardarPlanoCompartilhado(id)).rejects.toThrow();expect(await p.lerPlanoCompartilhado()).toBe(id);
});
it('não consome um convite mais novo ao concluir um plano anterior',async()=>{
 const p=await import('../lib/devocionalPlanoPendente');const outro='00000000-0000-4000-8000-000000000002';await p.guardarPlanoCompartilhado(outro);await p.limparPlanoCompartilhado(id);expect(await p.lerPlanoCompartilhado()).toBe(outro);expect(storage.removeItem).not.toHaveBeenCalled();
});
