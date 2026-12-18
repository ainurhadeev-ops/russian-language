import {test} from 'node:test';
import assert from 'node:assert/strict';
import {makeAPI,selectFactor,hasOtherVerified} from '../owner-static/auth-api.js';
const f='11111111-1111-4111-8111-111111111111',c='22222222-2222-4222-8222-222222222222';
function mock({nonowner=false,fail=false}={}){
 const calls=[];
 const fetcher=async(url,o)=>{
  const p=new URL(url).pathname,b=o.body?JSON.parse(o.body):null,t=o.headers.Authorization;
  calls.push({p,b,t,headers:o.headers});
  const reply=(value,status=200)=>new Response(status===204?null:JSON.stringify(value),{status});
  if(p==='/auth/v1/token')return b.password==='fake'?reply({access_token:'aal1',expires_in:3600,refresh_token:'mock'}):reply({},400);
  if(p==='/rest/v1/rpc/site_owner_status')return fail?reply({},503):reply(nonowner?'not_owner':t==='Bearer aal2'?'owner':'owner_mfa_required');
  if(p==='/auth/v1/user')return reply({id:'fake',factors:[]});
  if(p==='/auth/v1/factors')return reply({id:f,totp:{secret:'fake'}});
  if(p.endsWith('/challenge'))return reply({id:c});
  if(p.endsWith('/verify'))return b.challenge_id===c&&b.code==='123456'?reply({access_token:'aal2',expires_in:3600}):reply({},400);
  if(p==='/auth/v1/logout')return reply(null,204);
  throw Error('unexpected path');
 };
 return {api:makeAPI({url:'https://test.example',key:'sb_publishable_fake'},fetcher),calls};
}
test('rejects private keys and non-HTTPS endpoints',()=>{
 assert.throws(()=>makeAPI({url:'https://test.example',key:'sb_secret_no'}));
 assert.throws(()=>makeAPI({url:'http://test.example',key:'sb_publishable_fake'}));
});
test('password login must remain AAL1 until server validates factor',async()=>{
 const {api,calls}=mock();
 const a=await api.login('fake@example.test','fake');assert.equal(await api.status(a.access_token),'owner_mfa_required');
 const list=await api.factors(a.access_token);assert.equal(selectFactor(list),null);
 const factor=await api.enroll(a.access_token);assert.equal(factor.id,f);
 await assert.rejects(api.verify(a.access_token,f,'123455'));
 const b=await api.verify(a.access_token,f,'123456');assert.equal(await api.status(b.access_token),'owner');
 await api.signout(b.access_token);
 assert.equal(calls.at(-1).p,'/auth/v1/logout');
});
test('denies nonowner and status failure',async()=>{
 const {api}=mock({nonowner:true});const a=await api.login('fake@example.test','fake');assert.equal(await api.status(a.access_token),'not_owner');
 const b=mock({fail:true});await assert.rejects(b.api.status('aal1'));
});
test('requires a valid UUID and six-digit code',async()=>{
 const {api,calls}=mock();await assert.rejects(api.verify('aal1','bad','123456'));await assert.rejects(api.verify('aal1',f,'12345'));assert.equal(calls.length,0);
});
test('selects only verified TOTP and detects unsupported verified factors',()=>{
 assert.equal(selectFactor([{id:f,factor_type:'totp',status:'unverified'}]),null);
 assert.equal(selectFactor([{id:f,factor_type:'totp',status:'verified'}]),f);
 assert.equal(hasOtherVerified([{id:f,factor_type:'phone',status:'verified'}]),true);
});
