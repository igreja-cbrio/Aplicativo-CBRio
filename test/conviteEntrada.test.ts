import {beforeEach,expect,it,vi} from 'vitest';
const storage=vi.hoisted(()=>new Map<string,string>());
vi.mock('@react-native-async-storage/async-storage',()=>({default:{getItem:async(k:string)=>storage.get(k)??null,setItem:async(k:string,v:string)=>{storage.set(k,v);},removeItem:async(k:string)=>{storage.delete(k);}}}));
const id='00000000-0000-4000-8000-000000000001';const plano=`cbrio://devocional-plano?planoId=${id}`;const token='a'.repeat(64);const supervisor=`cbrio://voluntariado?convite=${token}`;
beforeEach(()=>{storage.clear();vi.resetModules();});
it('supervisor novo substitui plano antigo e plano novo substitui supervisor',async()=>{
 const {guardarConviteDaEntrada:guardar}=await import('../lib/conviteEntrada');const p=await import('../lib/devocionalPlanoPendente');const s=await import('../lib/supervisorConvitePendente');
 await guardar(plano);await guardar(supervisor);expect(await p.lerPlanoCompartilhado()).toBeNull();expect(await s.lerConviteSupervisor()).toBe(token);
 await guardar(plano);expect(await p.lerPlanoCompartilhado()).toBe(id);expect(await s.lerConviteSupervisor()).toBeNull();
});
it('links concorrentes preservam o último recebido e link inválido não apaga destino',async()=>{
 const {guardarConviteDaEntrada:guardar}=await import('../lib/conviteEntrada');const p=await import('../lib/devocionalPlanoPendente');const s=await import('../lib/supervisorConvitePendente');
 await Promise.all([guardar(supervisor),guardar(plano),guardar('https://evil.test')]);expect(await p.lerPlanoCompartilhado()).toBe(id);expect(await s.lerConviteSupervisor()).toBeNull();
});
