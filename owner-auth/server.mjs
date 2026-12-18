import http from 'node:http';
import { randomBytes } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const ROOT=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const COOKIE='__Host-owner_session';
const TEN_MIN=600_000, THIRTY_MIN=1_800_000;
const SITE_URL='https://ainurhadeev-ops.github.io/russian-language/';
const PUBLIC=new Set(['/style.css']);
const PRIVATE=new Set(['/dashboard.html','/dashboard.css','/dashboard.js','/editor.html','/editor.js','/content.js']);
const MIMES={html:'text/html; charset=utf-8',js:'application/javascript; charset=utf-8',css:'text/css; charset=utf-8'};
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ESC=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const headers={
  'Cache-Control':'no-store, private',
  'Content-Security-Policy':"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'",
  'Strict-Transport-Security':'max-age=31536000',
  'X-Content-Type-Options':'nosniff',
  'X-Frame-Options':'DENY',
  'Referrer-Policy':'no-referrer',
  'Permissions-Policy':'camera=(), microphone=(), geolocation=()'
};
const logoutForm='<form method="post" action="/logout"><button type="submit" class="btn quiet">Выйти</button></form>';
const page=(title,body)=>'<!doctype html><html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>'+ESC(title)+' — Русский язык</title><link rel="stylesheet" href="/style.css"></head><body><header class="header"><div class="shell header-inner"><a class="brand" href="'+SITE_URL+'"><span class="brand-mark">Аа</span><strong>Русский язык</strong></a><a href="'+SITE_URL+'">На сайт →</a></div></header><main class="shell main"><div class="panel" style="max-width:460px;margin:12px auto"><h1 style="font-size:30px">'+ESC(title)+'</h1>'+body+'</div></main></body></html>';
const message=s=>s?'<p class="status bad" role="alert">'+ESC(s)+'</p>':'';
const loginPage=error=>page('Вход владельца','<p class="lead">Вход только для владельца платформы. Учебные материалы доступны без регистрации.</p>'+message(error)+'<form method="post" action="/login"><label class="field">Электронная почта<input type="email" name="email" autocomplete="username" maxlength="254" required></label><label class="field">Пароль<input type="password" name="password" autocomplete="current-password" maxlength="1024" required></label><button class="btn" type="submit" style="width:100%">Продолжить</button></form>');
const inactive=()=>page('Кабинет автора','<p class="lead">Защищённый вход ещё не запущен. Учебные материалы открыты.</p><a class="btn secondary" href="'+SITE_URL+'">Вернуться на сайт</a>');
const verifyPage=(session,error)=>page(session.pending?'Подключение второго фактора':'Подтверждение входа',message(error)+(session.pending?'<p>Открой приложение-аутентификатор и добавь новую учётную запись вручную: тип — по времени (TOTP), название — «Русский язык». Введи этот секрет только в приложение:</p><p class="note prewrap" style="user-select:all;word-break:break-all">'+ESC(session.pending.secret)+'</p><p class="small danger">Никому не сообщай этот секрет и не отправляй скриншоты. После настройки введи код из приложения.</p>':'<p class="lead">Введи текущий шестизначный код из приложения-аутентификатора.</p>')+'<form method="post" action="/mfa/verify"><label class="field">Код подтверждения<input name="code" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{6}" maxlength="6" required></label><button class="btn" type="submit" style="width:100%">Подтвердить</button></form><div class="section">'+logoutForm+'</div>');
const enrollPage=()=>page('Двухфакторная аутентификация','<p class="lead">Чтобы открыть панель владельца, необходимо подключить приложение-аутентификатор. Это потребуется один раз.</p><form method="post" action="/mfa/enroll"><button class="btn" type="submit">Настроить второй фактор</button></form><div class="section">'+logoutForm+'</div>');
const unavailable=()=>page('Вход недоступен','<p role="alert">Сервер авторизации временно недоступен или проверка прав не пройдена. Попробуй снова позже.</p><a href="/login">Вернуться к входу</a>');
function out(res,status,body='',type='text/html; charset=utf-8',extra={}){res.writeHead(status,{...headers,'Content-Type':type,...extra});res.end(body)}
function redirect(res,path,cookie){out(res,303,'','text/plain; charset=utf-8',{Location:path,...(cookie?{'Set-Cookie':cookie}:{})})}
const cookie=(id,age)=>COOKIE+'='+id+'; Path=/; Max-Age='+age+'; Secure; HttpOnly; SameSite=Strict';
const clearCookie=cookie('',0);
function readCookie(req){return (req.headers.cookie||'').split(';').map(x=>x.trim()).find(x=>x.startsWith(COOKIE+'='))?.slice(COOKIE.length+1)||''}
async function form(req){
  if(!(req.headers['content-type']||'').toLowerCase().startsWith('application/x-www-form-urlencoded'))throw Error('form');
  let size=0;const chunks=[];
  for await(const part of req){const b=Buffer.from(part);size+=b.length;if(size>8192)throw Error('limit');chunks.push(b)}
  return new URLSearchParams(Buffer.concat(chunks).toString('utf8'));
}
function configuration(env){
  if(env.OWNER_AUTH_ENABLED!=='true')return {enabled:false};
  const origin=new URL(env.APP_ORIGIN||'');
  const db=new URL(env.SUPABASE_URL||'');
  if(origin.protocol!=='https:'||db.protocol!=='https:'||origin.href!==origin.origin+'/'||db.href!==db.origin+'/'||
     /(^|\.)github\.io$/i.test(origin.hostname)||!env.SUPABASE_PUBLISHABLE_KEY?.startsWith('sb_publishable_'))throw Error('unsafe configuration');
  return {enabled:true,origin:origin.origin,db:db.origin,key:env.SUPABASE_PUBLISHABLE_KEY};
}
export function createHandler({env=process.env,fetcher=globalThis.fetch,now=Date.now}={}){
  const cfg=configuration(env), sessions=new Map(), buckets=new Map();
  function prune(){const t=now();for(const [id,s] of sessions)if(s.expires<=t)sessions.delete(id);for(const [id,b] of buckets)if(b.until<=t)buckets.delete(id)}
  function throttle(key,cap,windowMs){const t=now(),b=buckets.get(key)||{n:0,until:t+windowMs};if(b.n>=cap)return false;b.n++;buckets.set(key,b);return true}
  function session(req){prune();const id=readCookie(req);if(!/^[a-f0-9]{64}$/.test(id))return null;const item=sessions.get(id);return item?{id,item}:null}
  function makeSession(token,duration,expiresIn,oldId){
    if(oldId)sessions.delete(oldId);prune();
    if(sessions.size>=500)throw Error('capacity');
    const limit=Number(expiresIn)*1000;
    if(typeof token!=='string'||!token||!Number.isFinite(limit)||limit<=0)throw Error('session');
    const ttl=Math.min(duration,limit),id=randomBytes(32).toString('hex'),item={token,expires:now()+ttl};
    sessions.set(id,item);
    return {id,item,cookie:cookie(id,Math.max(1,Math.floor(ttl/1000)))};
  }
  async function api(path,{method='GET',token,body}={}){
    const res=await fetcher(cfg.db+path,{method,headers:{apikey:cfg.key,...(token?{Authorization:'Bearer '+token}:{}),...(body===undefined?{}:{'Content-Type':'application/json'})},...(body===undefined?{}:{body:JSON.stringify(body)}),redirect:'error',signal:AbortSignal.timeout(12_000)});
    if(!res.ok)throw Error('auth request');
    return res.status===204?null:await res.json();
  }
  const status=async token=>{const s=await api('/rest/v1/rpc/site_owner_status',{method:'POST',token,body:{}});if(!['owner','owner_mfa_required','not_owner'].includes(s))throw Error('status');return s};
  const user=token=>api('/auth/v1/user',{token});
  async function factors(token){const u=await user(token);if(!u?.id)throw Error('user');if(u.factors!=null&&!Array.isArray(u.factors))throw Error('factors');return u.factors||[]}
  const verified=items=>items.find(f=>f.factor_type==='totp'&&f.status==='verified'&&UUID.test(f.id));
  const otherVerified=items=>items.some(f=>f.status==='verified'&&f.factor_type!=='totp');
  const revoke=async token=>{try{await api('/auth/v1/logout?scope=local',{method:'POST',token})}catch{/* local session is removed regardless */}};
  async function serve(res,path,protectedRoute){
    const file=path.slice(1);const ext=file.split('.').pop();
    let data=await readFile(resolve(ROOT,file));
    if(protectedRoute&&ext==='html'){
      let html=data.toString('utf8').replaceAll('href="index.html','href="'+SITE_URL);
      if(file==='dashboard.html'){
        html=html.replace('Открыть сайт ↗</a>','Открыть сайт ↗</a>'+logoutForm).replace('Это открытая редакционная панель. Сведения о школьниках здесь не хранятся.','Вход владельца подтверждён сервером и вторым фактором. Сведения о школьниках здесь пока не хранятся.');
      }else if(file==='editor.html'){
        html=html.replace('На сайт →</a>','На сайт →</a>'+logoutForm);
      }
      data=html;
    }else if(file==='dashboard.js'){
      data=data.toString('utf8').replaceAll('index.html',SITE_URL);
    }
    out(res,200,data,MIMES[ext]);
  }
  return async function handle(req,res){
    try{
      const path=new URL(req.url,'http://local.invalid').pathname,method=req.method;
      prune();
      if(method==='GET'&&path==='/')return redirect(res,'/dashboard.html');
      if(method==='GET'&&path==='/index.html')return redirect(res,SITE_URL);
      if(method==='GET'&&PUBLIC.has(path))return await serve(res,path,false);
      if(method==='GET'&&path==='/health')return out(res,200,'ok','text/plain; charset=utf-8');
      const isAuthPath=path==='/login'||path==='/logout'||path==='/mfa'||path==='/mfa/enroll'||path==='/mfa/verify'||PRIVATE.has(path);
      if(!isAuthPath)return out(res,404,page('Страница не найдена','<a href="'+SITE_URL+'">На сайт</a>'));
      if(!cfg.enabled)return out(res,503,inactive());
      if(method!=='GET'&&method!=='POST')return out(res,405,'','text/plain; charset=utf-8');
      // Reject cross-origin form submissions, including login CSRF.
      if(method==='POST'&&req.headers.origin!==cfg.origin)return out(res,403,page('Запрос отклонён','<a href="/login">Начать снова</a>'));
      const s=session(req);
      if(method==='GET'&&path==='/login')return out(res,200,loginPage());
      if(method==='POST'&&path==='/login'){
        if(!throttle('login-total',20,TEN_MIN))return out(res,429,loginPage('Слишком много попыток. Попробуй позже.'));
        let fields;
        try{fields=await form(req)}catch{return out(res,400,loginPage('Проверь данные формы.'))}
        const email=(fields.get('email')||'').trim(),password=fields.get('password')||'';
        if(!email||email.length>254||!password||password.length>1024)return out(res,400,loginPage('Заполни оба поля.'));
        let token;
        try{token=await api('/auth/v1/token?grant_type=password',{method:'POST',body:{email,password}});
          const role=await status(token.access_token);
          if(role!=='owner'&&role!=='owner_mfa_required'){await revoke(token.access_token);return out(res,403,loginPage('Нет доступа владельца.'))}
          const next=makeSession(token.access_token,role==='owner'?THIRTY_MIN:TEN_MIN,token.expires_in,s?.id);
          return redirect(res,role==='owner'?'/dashboard.html':'/mfa',next.cookie);
        }catch{if(token?.access_token)await revoke(token.access_token);return out(res,401,loginPage('Не удалось войти. Проверь данные или попробуй позже.'))}
      }
      if(method==='POST'&&path==='/logout'){
        if(s){sessions.delete(s.id);await revoke(s.item.token)}
        return redirect(res,'/login',clearCookie);
      }
      if(!s)return redirect(res,'/login',clearCookie);
      let role;
      try{role=await status(s.item.token)}catch{sessions.delete(s.id);return out(res,503,unavailable(),'text/html; charset=utf-8',{'Set-Cookie':clearCookie})}
      if(role==='not_owner'){sessions.delete(s.id);await revoke(s.item.token);return out(res,403,loginPage('Нет доступа владельца.'),'text/html; charset=utf-8',{'Set-Cookie':clearCookie})}
      if(method==='GET'&&PRIVATE.has(path))return role==='owner'?await serve(res,path,true):redirect(res,'/mfa');
      if(role==='owner'&&path.startsWith('/mfa'))return redirect(res,'/dashboard.html');
      if(!path.startsWith('/mfa'))return out(res,405,'','text/plain; charset=utf-8');
      if(method==='GET'&&path==='/mfa'){
        const list=await factors(s.item.token),factor=verified(list);
        if(factor){s.item.factor=factor.id;delete s.item.pending;return out(res,200,verifyPage(s.item))}
        if(otherVerified(list))return out(res,403,page('Другой способ подтверждения','<p>Для этого аккаунта настроен иной второй фактор. Обратись к администратору базы.</p>'+logoutForm));
        if(s.item.pending)return out(res,200,verifyPage(s.item));
        return out(res,200,enrollPage());
      }
      if(method==='POST'&&path==='/mfa/enroll'){
        if(!throttle('enroll:'+s.id,2,TEN_MIN))return out(res,429,page('Подожди','<p>Слишком много попыток настройки.</p>'+logoutForm));
        const list=await factors(s.item.token);
        if(verified(list)||otherVerified(list)||s.item.pending)return redirect(res,'/mfa');
        // Explicit enrollment request. Never remove previously enrolled factors automatically.
        const f=await api('/auth/v1/factors',{method:'POST',token:s.item.token,body:{factor_type:'totp',friendly_name:'Русский язык — владелец'}});
        if(!UUID.test(f?.id||'')||typeof f?.totp?.secret!=='string'||!f.totp.secret)throw Error('enrollment');
        s.item.factor=f.id;s.item.pending={secret:f.totp.secret};
        return redirect(res,'/mfa');
      }
      if(method==='POST'&&path==='/mfa/verify'){
        if(!throttle('mfa:'+s.id,6,TEN_MIN)||!throttle('mfa-total',30,TEN_MIN))return out(res,429,verifyPage(s.item,'Слишком много попыток. Попробуй позже.'));
        const fields=await form(req),code=fields.get('code')||'';
        if(!/^\d{6}$/.test(code)||!UUID.test(s.item.factor||''))return out(res,400,verifyPage(s.item,'Введи шестизначный код или начни настройку заново.'));
        let result;
        try{
          const base='/auth/v1/factors/'+s.item.factor;
          const challenge=await api(base+'/challenge',{method:'POST',token:s.item.token,body:{}});
          if(!UUID.test(challenge?.id||''))throw Error('challenge');
          result=await api(base+'/verify',{method:'POST',token:s.item.token,body:{challenge_id:challenge.id,code}});
          if(await status(result.access_token)!=='owner')throw Error('not owner');
          const next=makeSession(result.access_token,THIRTY_MIN,result.expires_in,s.id);
          return redirect(res,'/dashboard.html',next.cookie);
        }catch{
          if(result?.access_token){sessions.delete(s.id);await revoke(result.access_token);return out(res,403,unavailable(),'text/html; charset=utf-8',{'Set-Cookie':clearCookie})}
          return out(res,401,verifyPage(s.item,'Код не принят. Проверь время на телефоне и попробуй новый код.'));
        }
      }
      return out(res,404,page('Страница не найдена','<a href="'+SITE_URL+'">На сайт</a>'));
    }catch{return out(res,503,unavailable())}
  }
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  try{const server=http.createServer({requestTimeout:20_000,headersTimeout:10_000},createHandler());server.listen(Number(process.env.PORT||3000),'0.0.0.0',()=>console.log('Site server ready'))}
  catch{console.error('Invalid server configuration. Owner access not started.');process.exitCode=1}
}
