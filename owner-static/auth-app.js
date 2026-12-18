import {config} from './config.js';
import {makeAPI,selectFactor,hasOtherVerified} from './auth-api.js';
import {mountDashboard} from './dashboard-view.js';
import {mountEditor} from './editor-view.js';
const app=document.getElementById('app');
// Never present a password form on GitHub Pages or non-HTTPS origins.
// The trial cabinet is deployed only at TatNet's technical HTTPS domain.
if(location.protocol!=='https:'||!location.hostname.endsWith('.tatnet.app')){
  app.innerHTML='<main class="shell main"><h1>Кабинет автора</h1><p>Защищённый вход доступен только на настроенном адресе TatNet. Учебный сайт остаётся открытым.</p><a href="https://ainurhadeev-ops.github.io/russian-language/">На сайт →</a></main>';
  throw Error('Login disabled on this origin');
}
const api=makeAPI(config);
const SITE='https://ainurhadeev-ops.github.io/russian-language/';
const E=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let session=null,phase='login',factor=null,pending=null,busy=false,disposer=null,currentEditor=false,currentHash='#overview',run=0;
const now=()=>Date.now(),valid=()=>session&&session.until>now();
function setSession(s,role){session={token:s.access_token,until:now()+Math.min(Number(s.expires_in)*1000,role==='owner'?1_800_000:600_000)};phase=role==='owner'?'owner':'mfa'}
function clearView(){if(disposer){disposer.cleanup?.();disposer=null}currentEditor=false;document.body.classList.remove('dashboard')}
const alert=s=>s?'<p class="status bad" role="alert">'+E(s)+'</p>':'';
const signout='<button class="btn quiet" type="button" data-logout>Выйти</button>';
function panel(title,content){
  clearView();
  app.innerHTML='<header class="header"><div class="shell header-inner"><a class="brand" href="'+SITE+'"><span class="brand-mark">Аа</span><strong>Русский язык</strong></a><a href="'+SITE+'">На сайт →</a></div></header><main class="shell main"><div class="panel" style="max-width:460px;margin:12px auto"><h1 style="font-size:30px">'+E(title)+'</h1>'+content+'</div></main>';
}
function showLogin(error=''){
  phase='login';panel('Вход владельца','<p class="lead">Учебные материалы доступны без регистрации. Кабинет предназначен только для владельца.</p>'+alert(error)+'<form id="login-form" method="post"><label class="field">Электронная почта<input id="email" type="email" autocomplete="username" maxlength="254" required></label><label class="field">Пароль<input id="password" type="password" autocomplete="current-password" maxlength="1024" required></label><button class="btn" type="submit" style="width:100%">Продолжить</button></form><p class="small muted" style="margin-top:16px">Пробный запуск. Регистрация школьников отключена; кабинет пока работает только с открытыми учебными материалами.</p>');
  document.getElementById('login-form').addEventListener('submit',async e=>{
    e.preventDefault();if(busy)return;
    const email=document.getElementById('email').value.trim(),input=document.getElementById('password'),password=input.value;input.value='';
    await action(e.target,async()=>{
      let result;
      try{
        result=await api.login(email,password);
        const role=await api.status(result.access_token);
        if(role==='not_owner'){await api.signout(result.access_token);showLogin('У этой учётной записи нет доступа владельца.');return}
        setSession(result,role);
        if(role==='owner')await enterOwner();else await prepareMFA();
      }catch{if(result?.access_token)await api.signout(result.access_token);reset('Не удалось войти. Проверь почту, пароль и подключение к серверу.')}
    });
  });
}
async function action(form,execute){
  if(busy)return;busy=true;const buttons=[...form.querySelectorAll('button')];buttons.forEach(b=>b.disabled=true);
  try{await execute()}finally{busy=false;buttons.forEach(b=>b.disabled=false)}
}
function reset(error=''){
  run++;session=null;factor=null;pending=null;phase='login';busy=false;
  history.replaceState(null,'',location.pathname+location.search);showLogin(error);
}
async function logout(){
  if(disposer?.canLeave&&!disposer.canLeave())return;
  const token=session?.token;reset();if(token)await api.signout(token);
}
async function roleCheck(expected){
  if(!valid())return false;
  const token=session.token,r=run;
  try{return await api.status(token)===expected&&r===run&&valid()}catch{return false}
}
async function prepareMFA(){
  if(!await roleCheck('owner_mfa_required')){reset('Сессия истекла или проверка прав не пройдена.');return}
  try{
    const list=await api.factors(session.token);factor=selectFactor(list);
    if(factor){pending=null;showCode();return}
    if(hasOtherVerified(list)){panel('Другой способ подтверждения','<p>Для аккаунта настроен другой второй фактор. Обратись к администратору базы.</p>'+signout);return}
    if(pending){factor=pending.id;showCode();return}
    panel('Подключение второго фактора','<p class="lead">Один раз добавь аккаунт владельца в приложение-аутентификатор.</p><form id="enroll-form" method="post"><button class="btn" type="submit">Настроить второй фактор</button></form><div class="section">'+signout+'</div>');
    document.getElementById('enroll-form').addEventListener('submit',e=>{e.preventDefault();action(e.target,async()=>{
      if(!await roleCheck('owner_mfa_required')){reset('Сессия истекла.');return}
      try{pending=await api.enroll(session.token);factor=pending.id;showCode()}catch{panel('Не удалось подключить второй фактор','<p>Возможно, уже есть незавершенная настройка или MFA недоступна на сервере. Выйди и проверь параметры учётной записи в Studio.</p>'+signout)}
    })});
  }catch{reset('Не удалось проверить настройки двухфакторной аутентификации.')}
}
function showCode(error=''){
  panel(pending?'Настройка приложения-аутентификатора':'Подтверждение входа',alert(error)+(pending?'<p>В приложении добавь учётную запись вручную: тип по времени (TOTP), имя «Русский язык». Вставь или введи этот секрет:</p><p class="note prewrap" style="word-break:break-all;user-select:all">'+E(pending.secret)+'</p><p class="small danger">Не присылай этот секрет и не делись скриншотом. Затем введи текущий код приложения.</p>':'<p class="lead">Введи текущий шестизначный код из приложения.</p>')+'<form id="mfa-form" method="post"><label class="field">Код<input id="mfa-code" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{6}" maxlength="6" required></label><button class="btn" type="submit" style="width:100%">Подтвердить</button></form><div class="section">'+signout+'</div>');
  document.getElementById('mfa-form').addEventListener('submit',e=>{e.preventDefault();const code=document.getElementById('mfa-code').value;action(e.target,async()=>{
    if(!await roleCheck('owner_mfa_required')){reset('Сессия истекла.');return}
    let result;
    try{result=await api.verify(session.token,factor,code);
      if(await api.status(result.access_token)!=='owner'){await api.signout(result.access_token);reset('Сервер не подтвердил права владельца.');return}
      setSession(result,'owner');pending=null;factor=null;await enterOwner();
    }catch{if(result?.access_token)await api.signout(result.access_token);if(result)reset('Проверка прав завершилась ошибкой.');else showCode('Код не принят. Проверь время на телефоне и попробуй новый код.')}
  })});
}
async function enterOwner(){
  if(!await roleCheck('owner')){reset('Сервер не подтвердил полный доступ.');return}
  phase='owner';history.replaceState(null,'',location.pathname+location.search+'#overview');await renderRoute();
}
async function renderRoute(){
  if(phase!=='owner')return;
  const hash=location.hash||'#overview',editor=hash.startsWith('#editor');
  if(currentEditor&&hash!==currentHash&&disposer?.canLeave&&!disposer.canLeave()){history.replaceState(null,'',currentHash);return}
  if(!await roleCheck('owner')){reset('Вход истёк или права отозваны. Войди снова.');return}
  if(!editor&&!currentEditor&&disposer){currentHash=hash;document.getElementById(hash.slice(1))?.scrollIntoView();return}
  clearView();app.replaceChildren(document.getElementById(editor?'editor-template':'dashboard-template').content.cloneNode(true));
  currentEditor=editor;currentHash=hash;
  if(editor)disposer=mountEditor(new URLSearchParams(hash.split('?')[1]||''));
  else{document.body.classList.add('dashboard');disposer={cleanup:mountDashboard()};document.getElementById(hash.slice(1))?.scrollIntoView()}
  window.scrollTo(0,0);
}
app.addEventListener('click',e=>{if(e.target.closest('[data-logout]')){e.preventDefault();if(!busy)logout()}});
window.addEventListener('hashchange',()=>{if(phase==='owner')renderRoute()});
window.addEventListener('pagehide',()=>{session=null;pending=null;factor=null;run++});
window.addEventListener('pageshow',e=>{if(e.persisted&&!valid())reset('Войди снова.');});
setInterval(async()=>{if(phase==='owner'&&!busy&&!await roleCheck('owner'))reset('Сеанс завершён или права отозваны. Войди снова.');else if(phase==='mfa'&&!valid()&&!busy)reset('Сеанс настройки истёк. Войди снова.')},30_000);
showLogin();
