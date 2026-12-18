import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Readable } from 'node:stream';
import { createHandler } from './server.mjs';

const origin='https://owner.example.test';
const env={OWNER_AUTH_ENABLED:'true',APP_ORIGIN:origin,SUPABASE_URL:'https://db.example.test',SUPABASE_PUBLISHABLE_KEY:'sb_publishable_fake'};
const factor='11111111-1111-4111-8111-111111111111';
const challenge='22222222-2222-4222-8222-222222222222';
function mock({nonowner=false,existing=false}={}){
  const calls=[];let enrolled=existing,confirmed=existing,revoked=false,failStatus=false;
  async function fetcher(url,opts){
    const u=new URL(url),p=u.pathname,b=opts.body?JSON.parse(opts.body):null,t=opts.headers.Authorization?.slice(7);
    calls.push({p,t,b,method:opts.method});
    const reply=(value,status=200)=>new Response(status===204?null:JSON.stringify(value),{status,headers:{'Content-Type':'application/json'}});
    if(p==='/auth/v1/token'){
      if(b.password!=='fake-password')return reply({},400);
      return reply({access_token:'token-aal1',expires_in:3600,refresh_token:'never-in-browser'});
    }
    if(p==='/rest/v1/rpc/site_owner_status'){
      if(failStatus)return reply({},503);
      return reply(nonowner||revoked?'not_owner':t==='token-aal2'?'owner':'owner_mfa_required');
    }
    if(p==='/auth/v1/user')return reply({id:'fake-user',factors:enrolled?[{id:factor,factor_type:'totp',status:confirmed?'verified':'unverified'}]:[]});
    if(p==='/auth/v1/factors'){enrolled=true;return reply({id:factor,totp:{secret:'FAKE-TOTP-SECRET'}})}
    if(p.endsWith('/challenge'))return reply({id:challenge});
    if(p.endsWith('/verify')){
      if(b.challenge_id!==challenge||b.code!=='123456')return reply({},400);
      confirmed=true;return reply({access_token:'token-aal2',expires_in:3600,refresh_token:'never-in-browser'});
    }
    if(p==='/auth/v1/logout')return reply(null,204);
    throw Error('unexpected path '+p);
  }
  return {fetcher,calls,revoke:()=>{revoked=true},fail:()=>{failStatus=true}};
}
async function request(handler,path,{method='GET',body='',session='',requestOrigin=origin}={}){
  const req=Readable.from(body?[Buffer.from(body)]:[]);
  Object.assign(req,{url:path,method,headers:{'content-type':'application/x-www-form-urlencoded',origin:requestOrigin,cookie:session}});
  const r={status:null,headers:null,body:''};const res={writeHead(status,headers){r.status=status;r.headers=headers},end(data){r.body=String(data??'')}};
  await handler(req,res);
  r.cookie=r.headers['Set-Cookie']?.split(';')[0];return r;
}
const post=(h,p,body,session='',requestOrigin=origin)=>request(h,p,{method:'POST',body,session,requestOrigin});
const logIn=(h)=>post(h,'/login','email=owner%40example.test&password=fake-password');
test('default disabled: no real login or protected files; public site remains on GitHub',async()=>{
  const h=createHandler({env:{}});
  assert.equal((await request(h,'/')).headers.Location,'/dashboard.html');
  assert.equal((await request(h,'/index.html')).headers.Location,'https://ainurhadeev-ops.github.io/russian-language/');
  assert.equal((await request(h,'/app.js')).status,404);
  assert.equal((await request(h,'/login')).status,503);
  assert.equal((await request(h,'/dashboard.html')).status,503);
  assert.equal((await request(h,'/owner-auth/server.mjs')).status,404);
});
test('refuses GitHub Pages as protected deployment and secret keys',()=>{
  assert.throws(()=>createHandler({env:{...env,APP_ORIGIN:'https://example.github.io'}}));
  assert.throws(()=>createHandler({env:{...env,SUPABASE_PUBLISHABLE_KEY:'sb_secret_no'}}));
});
test('guests cannot open protected pages or scripts; cross-origin posts rejected',async()=>{
  const m=mock(),h=createHandler({env,fetcher:m.fetcher});
  for(const path of ['/dashboard.html','/editor.html','/editor.js','/dashboard.js','/content.js']){
    const r=await request(h,path);assert.equal(r.status,303);assert.equal(r.headers.Location,'/login');
  }
  assert.equal((await post(h,'/login','email=x&password=x','','https://evil.example')).status,403);
  assert.equal(m.calls.length,0);
});
test('invalid password and valid non-owner both fail closed',async()=>{
  const m=mock(),h=createHandler({env,fetcher:m.fetcher});
  const bad=await post(h,'/login','email=x&password=incorrect');assert.equal(bad.status,401);assert.equal(bad.cookie,undefined);
  const m2=mock({nonowner:true}),h2=createHandler({env,fetcher:m2.fetcher});
  const r=await logIn(h2);assert.equal(r.status,403);assert.equal(r.cookie,undefined);
});
test('new MFA enrollment; role check each request; wrong code; rotation; logout',async()=>{
  const m=mock(),h=createHandler({env,fetcher:m.fetcher});
  const a=await logIn(h);assert.equal(a.status,303);assert.equal(a.headers.Location,'/mfa');
  assert.match(a.headers['Set-Cookie'],/Secure; HttpOnly; SameSite=Strict/);
  assert.doesNotMatch(JSON.stringify(a),/token-aal1|never-in-browser|fake-password/);
  const s=a.cookie;
  assert.equal((await request(h,'/dashboard.html',{session:s})).headers.Location,'/mfa');
  assert.match((await request(h,'/mfa',{session:s})).body,/Настроить второй фактор/);
  assert.equal((await post(h,'/mfa/enroll','',s)).status,303);
  const prepare=await request(h,'/mfa',{session:s});assert.match(prepare.body,/FAKE-TOTP-SECRET/);
  assert.equal(prepare.headers['Cache-Control'],'no-store, private');
  const fail=await post(h,'/mfa/verify','code=123455',s);assert.equal(fail.status,401);
  const ok=await post(h,'/mfa/verify','code=123456',s);
  assert.equal(ok.headers.Location,'/dashboard.html');assert.notEqual(s,ok.cookie);
  assert.equal((await request(h,'/dashboard.html',{session:s})).headers.Location,'/login');
  const dash=await request(h,'/dashboard.html',{session:ok.cookie});
  assert.equal(dash.status,200);assert.match(dash.body,/Вход владельца подтверждён сервером/);
  assert.match(dash.body,/https:\/\/ainurhadeev-ops.github.io\/russian-language\//);
  assert.equal((await request(h,'/editor.html?tab=tasks',{session:ok.cookie})).status,200);
  assert.doesNotMatch(dash.body,/token-aal2|FAKE-TOTP-SECRET|never-in-browser/);
  const signout=await post(h,'/logout','',ok.cookie);assert.equal(signout.status,303);assert.match(signout.headers['Set-Cookie'],/Max-Age=0/);
  assert.equal((await request(h,'/editor.html',{session:ok.cookie})).headers.Location,'/login');
});
test('existing factor not re-enrolled, server outage or permission change denies access',async()=>{
  const m=mock({existing:true}),h=createHandler({env,fetcher:m.fetcher});
  const a=await logIn(h);assert.doesNotMatch((await request(h,'/mfa',{session:a.cookie})).body,/FAKE-TOTP-SECRET/);
  const b=await post(h,'/mfa/verify','code=123456',a.cookie);assert.equal(b.headers.Location,'/dashboard.html');
  assert.equal(m.calls.some(x=>x.p==='/auth/v1/factors'&&x.method==='POST'),false);
  m.fail();assert.equal((await request(h,'/dashboard.html',{session:b.cookie})).status,503);
  const next=mock({existing:true}),h2=createHandler({env,fetcher:next.fetcher});
  const x=await logIn(h2);await request(h2,'/mfa',{session:x.cookie});
  const y=await post(h2,'/mfa/verify','code=123456',x.cookie);next.revoke();
  assert.equal((await request(h2,'/dashboard.html',{session:y.cookie})).status,403);
});
test('pending session expires after ten minutes',async()=>{
  let t=1_000_000;const m=mock(),h=createHandler({env,fetcher:m.fetcher,now:()=>t});
  const a=await logIn(h);t+=600_001;
  assert.equal((await request(h,'/dashboard.html',{session:a.cookie})).headers.Location,'/login');
});
