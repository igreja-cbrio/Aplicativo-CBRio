import { describe, expect, it } from 'vitest';
import { planoDaUrl, destinoPlanoCompartilhado, validarConvitePlano, textoConvitePlano } from '../lib/devocionalPlanoLink';
import fs from 'node:fs';
const id='00000000-0000-4000-8000-000000000001';
const url=`https://www.cbrio.org/devocional-plano?planoId=${id}`;
const convite={id,titulo:'Quarta com Deus',descricao:null,url};
describe('link do plano completo',()=>{
 it('aceita HTTPS oficial e scheme e abre o plano, não um dia',()=>{
  expect(planoDaUrl(url)).toBe(id);expect(planoDaUrl(`cbrio://devocional-plano?planoId=${id}`)).toBe(id);
  expect(destinoPlanoCompartilhado(id)).toBe(`/devocional-plano?planoId=${id}`);
  const texto=textoConvitePlano(validarConvitePlano(convite,id));expect(texto).toContain('plano completo');expect(texto).toContain(url);expect(texto).not.toContain('itemId');
 });
 it.each(['https://evil.test/devocional-plano?planoId='+id,'https://www.cbrio.org.evil.test/devocional-plano?planoId='+id,'http://www.cbrio.org/devocional-plano?planoId='+id,`https://u:p@www.cbrio.org/devocional-plano?planoId=${id}`,url+'&planoId='+id,'cbrio://devocional-plano?planoId=../../perfil','cbrio://perfil?planoId='+id])('recusa link arbitrário %s',(u)=>expect(planoDaUrl(u)).toBeNull());
 it('recusa resposta de outro plano ou endereço não oficial',()=>{
  expect(()=>validarConvitePlano({...convite,url:'https://evil.test'},id)).toThrow();expect(()=>validarConvitePlano({...convite,id:'errado'},id)).toThrow();expect(destinoPlanoCompartilhado('https://evil.test')).toBeNull();
 });
 it('associa somente a rota do plano em iOS e Android',()=>{
  const config=JSON.parse(fs.readFileSync('app.json','utf8')).expo;
  expect(config.ios.associatedDomains).toContain('applinks:www.cbrio.org');
  expect(config.android.intentFilters).toContainEqual({action:'VIEW',autoVerify:true,data:[{scheme:'https',host:'www.cbrio.org',path:'/devocional-plano'}],category:['BROWSABLE','DEFAULT']});
 });
});
