import {test} from 'node:test';
import assert from 'node:assert/strict';
import {makeRemember,REMEMBER_KEY,MAX_AGE} from '../owner-static/remember-session.js';
import {makeAPI} from '../owner-static/auth-api.js';
const state=()=>{
  const values=new Map();
  const storage={getItem:k=>values.get(k)??null,setItem:(k,v)=>values.set(k,v),removeItem:k=>values.delete(k)};
  let time=1_000_000_000,chain=Promise.resolve(),role='owner',current='r1',num=1,calls=[],id=0;
  const locks={request:(key,fn)=>{const task=chain.then(fn);chain=task.catch(()=>{});return task}};
  const api={status:async()=>role,refresh:async token=>{
    calls.push(['refresh',token]);assert.equal(token,current);
    current='r'+(++num);return {access_token:'a'+num,refresh_token:current,expires_in:3600}
  },signout:async t=>calls.push(['signout',t])};
  const options={storage,locks,randomId:()=>String(++id),now:()=>time};
  const remember=makeRemember(api,options);
  return {remember,storage,api,options,calls,get time(){return time},advance:n=>time+=n,role:r=>role=r};
};
const verified={access_token:'a1',refresh_token:'r1',expires_in:3600};
test('no remembered record before opt-in; disabled without storage or browser lock',async()=>{
  const a=state();assert.equal(await a.remember.resume(),null);
  assert.equal(makeRemember(a.api,{...a.options,locks:null}).available(),false);
  assert.equal(makeRemember(a.api,{...a.options,storage:null}).available(),false);
});
test('MFA and owner rights required to save, no password/access token persisted',async()=>{
  const a=state();a.role('owner_mfa_required');
  await assert.rejects(a.remember.save(verified,a.time));assert.equal(a.remember.read(),null);
  a.role('not_owner');await assert.rejects(a.remember.save(verified,a.time));
  a.role('owner');const saved=await a.remember.save(verified,a.time);
  assert.equal(saved.until,a.time+MAX_AGE);assert.deepEqual(Object.keys(a.remember.read()).sort(),['id','refreshToken','until']);
});
test('new tab restores after browser reopen, same absolute deadline, rotated token',async()=>{
  const a=state();const saved=await a.remember.save(verified,a.time);a.advance(60_000);
  const reopened=makeRemember(a.api,a.options);const restored=await reopened.resume();
  assert.equal(restored.id,saved.id);assert.equal(restored.until,saved.until);assert.equal(restored.session.access_token,'a2');
  assert.equal(reopened.read().refreshToken,'r2');
});
test('multiple tabs serialize token rotation',async()=>{
  const a=state();const saved=await a.remember.save(verified,a.time);
  const other=makeRemember(a.api,a.options);
  const restored=await Promise.all([a.remember.resume(saved.id),other.resume(saved.id)]);
  assert.deepEqual(restored.map(x=>x.session.refresh_token),['r2','r3']);
  assert.equal(a.remember.read().refreshToken,'r3');
});
test('seven days is an absolute cutoff, no refresh after expiry',async()=>{
  const a=state();await a.remember.save(verified,a.time);a.advance(MAX_AGE);
  assert.equal(await a.remember.resume(),null);assert.equal(a.remember.read(),null);assert.equal(a.calls.length,0);
});
test('role revoked or lower MFA after refresh clears browser session and denies access',async()=>{
  for(const role of ['not_owner','owner_mfa_required']){
    const a=state();await a.remember.save(verified,a.time);a.role(role);
    assert.equal(await a.remember.resume(),null);assert.equal(a.remember.read(),null);
    assert.deepEqual(a.calls,[['refresh','r1'],['signout','a2']]);
  }
});
test('logout removes record and revokes most recent token; other tab cannot resume',async()=>{
  const a=state();const saved=await a.remember.save(verified,a.time);
  await a.remember.resume(saved.id);await a.remember.end(saved.id,'a1');
  assert.equal(a.remember.read(),null);assert.equal(await a.remember.resume(),null);
  assert.deepEqual(a.calls,[['refresh','r1'],['refresh','r2'],['signout','a3']]);
});
test('logout still forgets when offline; never removes a newer remembered record',async()=>{
  const a=state();const old=await a.remember.save(verified,a.time);const newer=await a.remember.save(verified,a.time);
  await a.remember.end(old.id,'a1');assert.equal(a.remember.read().id,newer.id);
  a.api.refresh=async()=>{throw Error('offline')};await a.remember.end(newer.id,'a1');assert.equal(a.remember.read(),null);
});
test('invalid or malformed records never authenticate',async()=>{
  const a=state();a.storage.setItem(REMEMBER_KEY,'{garbage');
  assert.equal(await a.remember.resume(),null);assert.equal(a.storage.getItem(REMEMBER_KEY),null);
  a.storage.setItem(REMEMBER_KEY,JSON.stringify({id:'invalid',refreshToken:'r1',until:a.time+MAX_AGE+10}));
  assert.equal(await a.remember.resume(),null);assert.equal(a.calls.length,0);
});
test('refresh endpoint sends only refresh token, validates rotating token',async()=>{
  const calls=[];
  const api=makeAPI({url:'https://test.example',key:'sb_publishable_fake'},async(url,o)=>{
    calls.push([url,JSON.parse(o.body),o.credentials]);
    return new Response(JSON.stringify({access_token:'access',refresh_token:'rotated',expires_in:3600}));
  });
  const result=await api.refresh('old');assert.equal(result.refresh_token,'rotated');
  assert.deepEqual(calls,[['https://test.example/auth/v1/token?grant_type=refresh_token',{refresh_token:'old'},'omit']]);
});
