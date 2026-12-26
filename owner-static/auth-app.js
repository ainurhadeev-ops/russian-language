import {config} from './config.js';
import {makeAPI,selectFactor,hasOtherVerified} from './auth-api.js';
import {makeRemember,REMEMBER_KEY} from './remember-session.js';
import {mountDashboard} from './dashboard-view.js';
import {mountEditor} from './editor-view.js';
import {mountGameWords} from './game-words-view.js?v=bankdb1';
import {writeBank} from './bank-api.js?v=1';
import {mountInsertBanks} from './insert-banks-view.js?v=bankdb1';
import {mountSentenceBanks} from './sentence-banks-view.js';
const app=document.getElementById('app');
// Never present a password form on GitHub Pages or non-HTTPS origins.
// The trial cabinet is deployed only at TatNet's technical HTTPS domain.
if(location.protocol!=='https:'||!location.hostname.endsWith('.tatnet.app')){
  app.innerHTML='<main class="shell main"><h1>Кабинет автора</h1><p>Защищённый вход доступен только на настроенном адресе TatNet. Учебный сайт остаётся открытым.</p><a href="https://ainurhadeev-ops.github.io/russian-language/">На сайт →</a></main>';
  throw Error('Login disabled on this origin');
}
const api=makeAPI(config);
let browserStorage;
try{browserStorage=window.localStorage}catch{}
const remember=makeRemember(api,{storage:browserStorage,locks:navigator.locks,randomId:typeof crypto.randomUUID==='function'?()=>crypto.randomUUID():null});
const SITE='https://ainurhadeev-ops.github.io/russian-language/';
const E=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let session=null,phase='login',factor=null,pending=null,busy=false,disposer=null,currentEditor=false,currentHash='#overview',run=0;
let rememberRequested=false,loginStartedAt=0,remembered=null,refreshFlight=null,rememberWarning=false;
const now=()=>Date.now(),valid=()=>session&&session.until>now();
function setSession(s,role){
  const until=now()+Math.min(Number(s.expires_in)*1000,role==='owner'?1_800_000:600_000);
  session={token:s.access_token,until:remembered?Math.min(until,remembered.until):until};phase=role==='owner'?'owner':'mfa'
}
async function rememberAfterMFA(s){
  if(!rememberRequested)return;
  try{remembered=await remember.save(s,loginStartedAt)}catch{remembered=null}
  rememberWarning=!remembered;rememberRequested=false;
}
async function refreshOwner(){
  if(!remembered||remembered.until<=now())return false;
  if(refreshFlight)return refreshFlight;
  const r=run,id=remembered.id;
  const flight=(async()=>{
    let restored;
    try{restored=await remember.resume(id)}catch{return false}
    if(r!==run||!restored)return false;
    remembered={id:restored.id,until:restored.until};
    setSession(restored.session,'owner');
    return valid();
  })();
  refreshFlight=flight;
  try{return await flight}finally{if(refreshFlight===flight)refreshFlight=null}
}
function clearView(){if(disposer){disposer.cleanup?.();disposer=null}currentEditor=false;document.body.classList.remove('dashboard')}
const alert=s=>s?'<p class="status bad" role="alert">'+E(s)+'</p>':'';
const signout='<button class="btn quiet" type="button" data-logout>Выйти</button>';
function panel(title,content){
  clearView();
  app.innerHTML='<header class="header"><div class="shell header-inner"><a class="brand" href="'+SITE+'"><span class="brand-mark">Аа</span><strong>Русский язык</strong></a><a href="'+SITE+'">На сайт →</a></div></header><main class="shell main"><div class="panel" style="max-width:460px;margin:12px auto"><h1 style="font-size:30px">'+E(title)+'</h1>'+content+'</div></main>';
}
function showLogin(error=''){
  phase='login';panel('Вход владельца','<p class="lead">Учебные материалы доступны без регистрации. Кабинет предназначен только для владельца.</p>'+alert(error)+'<form id="login-form" method="post"><label class="field">Электронная почта<input id="email" type="email" autocomplete="username" maxlength="254" required></label><label class="field">Пароль<input id="password" type="password" autocomplete="current-password" maxlength="1024" required></label>'+(remember.available()?'<label class="remember-choice"><input id="remember-device" type="checkbox" autocomplete="off"><span><strong>Запомнить меня на этом компьютере</strong><small>До 7 дней. Только для личного, защищённого компьютера.</small></span></label>':'<p class="small muted">В этом браузере сохранение входа недоступно.</p>')+'<button class="btn" type="submit" style="width:100%">Продолжить</button></form><p class="small muted" style="margin-top:16px">Пробный запуск. Регистрация школьников отключена; кабинет пока работает только с открытыми учебными материалами.</p>');
  document.getElementById('login-form').addEventListener('submit',async e=>{
    e.preventDefault();if(busy)return;
    const email=document.getElementById('email').value.trim(),input=document.getElementById('password'),password=input.value;input.value='';
    rememberRequested=!!document.getElementById('remember-device')?.checked;loginStartedAt=now();
    await action(e.target,async()=>{
      let result;
      try{
        result=await api.login(email,password);
        const role=await api.status(result.access_token);
        if(role==='not_owner'){await api.signout(result.access_token);showLogin('У этой учётной записи нет доступа владельца.');return}
        setSession(result,role);
        if(role==='owner'){await rememberAfterMFA(result);setSession(result,role);await enterOwner()}else await prepareMFA();
      }catch{if(result?.access_token)await api.signout(result.access_token);reset('Не удалось войти. Проверь почту, пароль и подключение к серверу.')}
    });
  });
}
async function action(form,execute){
  if(busy)return;busy=true;const buttons=[...form.querySelectorAll('button')];buttons.forEach(b=>b.disabled=true);
  try{await execute()}finally{busy=false;buttons.forEach(b=>b.disabled=false)}
}
function reset(error=''){
  const previous=remembered,token=session?.token;
  run++;session=null;factor=null;pending=null;phase='login';busy=false;remembered=null;rememberRequested=false;loginStartedAt=0;refreshFlight=null;rememberWarning=false;
  if(previous)void remember.end(previous.id,token).catch(()=>{});
  history.replaceState(null,'',location.pathname+location.search);showLogin(error);
}
async function logout(){
  if(disposer?.canLeave&&!disposer.canLeave())return;
  const token=session?.token,previous=remembered;remembered=null;reset();
  if(previous)await remember.end(previous.id,token).catch(()=>{});else if(token)await api.signout(token);
}
async function roleCheck(expected){
  const r=run;
  if(expected==='owner'&&remembered){
    if(remembered.until<=now()||remember.read()?.id!==remembered.id)return false;
    if(!valid()||session.until-now()<60_000){if(!await refreshOwner())return false}
  }
  if(r!==run||!valid())return false;
  const token=session.token;
  try{return await api.status(token)===expected&&r===run&&valid()}catch{return false}
}
async function publishBuldozerBank(kind,banks,expected,options={}){
  const r=run;
  if(phase!=='owner'||!await roleCheck('owner')||r!==run||!valid())throw Error('Сеанс истёк. Войдите в кабинет снова.');
  return writeBank(kind,banks,expected,session.token,options);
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
      await rememberAfterMFA(result);setSession(result,'owner');pending=null;factor=null;await enterOwner();
    }catch{if(result?.access_token)await api.signout(result.access_token);if(result)reset('Проверка прав завершилась ошибкой.');else showCode('Код не принят. Проверь время на телефоне и попробуй новый код.')}
  })});
}
async function enterOwner(){
  const r=run;const allowed=await roleCheck('owner');if(r!==run)return;
  if(!allowed){reset('Сервер не подтвердил полный доступ.');return}
  phase='owner';history.replaceState(null,'',location.pathname+location.search+(['#game-words','#insert-banks','#sentence-banks'].includes(location.hash)?location.hash:'#overview'));await renderRoute();
}
async function renderRoute(){
  if(phase!=='owner')return;
  const hash=location.hash||'#overview',gameWords=hash==='#game-words',insertBanks=hash==='#insert-banks',sentenceBanks=hash==='#sentence-banks',editor=hash.startsWith('#editor')||gameWords||insertBanks||sentenceBanks;
  if(currentEditor&&hash!==currentHash&&disposer?.canLeave&&!disposer.canLeave()){history.replaceState(null,'',currentHash);return}
  const r=run,allowed=await roleCheck('owner');if(r!==run||phase!=='owner'||hash!==(location.hash||'#overview'))return;
  if(!allowed){reset('Вход истёк или права отозваны. Войди снова.');return}
  if(!editor&&!currentEditor&&disposer){currentHash=hash;document.getElementById(hash.slice(1))?.scrollIntoView();return}
  clearView();app.replaceChildren(document.getElementById(sentenceBanks?'sentence-banks-template':insertBanks?'insert-banks-template':gameWords?'game-words-template':editor?'editor-template':'dashboard-template').content.cloneNode(true));
  currentEditor=editor;currentHash=hash;
  if(sentenceBanks)disposer=mountSentenceBanks();
  else if(insertBanks)disposer=mountInsertBanks({publish:publishBuldozerBank});
  else if(gameWords)disposer=mountGameWords({publish:publishBuldozerBank});
  else if(editor)disposer=mountEditor(new URLSearchParams(hash.split('?')[1]||''));
  else{
    document.body.classList.add('dashboard');disposer={cleanup:mountDashboard()};
    if(remembered||rememberWarning){
      const info=document.createElement('p');info.className='small';
      info.textContent=remembered?'Вход запомнен в этом браузере до '+new Date(remembered.until).toLocaleString('ru-RU',{dateStyle:'long',timeStyle:'short'})+'.':'Не удалось запомнить вход в этом браузере. Текущий сеанс работает без сохранения.';
      document.querySelector('.dash-notice')?.append(info);
    }
    document.getElementById(hash.slice(1))?.scrollIntoView()
  }
  window.scrollTo(0,0);
}
app.addEventListener('click',e=>{if(e.target.closest('[data-logout]')){e.preventDefault();if(!busy)logout()}});
window.addEventListener('hashchange',()=>{if(phase==='owner')renderRoute()});
window.addEventListener('storage',e=>{
  if((e.key===REMEMBER_KEY||e.key===null)&&remembered&&remember.read()?.id!==remembered.id){
    remembered=null;reset('Сохранённый вход завершён в другой вкладке.');
  }
});
window.addEventListener('pagehide',()=>{session=null;pending=null;factor=null;remembered=null;rememberRequested=false;run++});
window.addEventListener('pageshow',e=>{if(e.persisted&&!valid())void start();});
async function checkActiveSession(){
  if(busy)return;
  const r=run;
  if(phase==='owner'){
    const allowed=await roleCheck('owner');
    if(r===run&&phase==='owner'&&!allowed)reset('Сеанс завершён или права отозваны. Войди снова.');
  }else if(phase==='mfa'&&!valid())reset('Сеанс настройки истёк. Войди снова.');
}
setInterval(checkActiveSession,30_000);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)void checkActiveSession()});
async function start(){
  const r=++run;
  phase='restoring';busy=true;session=null;remembered=null;rememberWarning=false;
  panel('Вход владельца','<p role="status">Проверяем сохранённый вход…</p>');
  try{
    const restored=await remember.resume();
    if(r!==run)return;
    if(restored){
      remembered={id:restored.id,until:restored.until};setSession(restored.session,'owner');
      await enterOwner();
    }else showLogin();
  }catch{if(r===run)reset('Не удалось восстановить вход. Войди снова.')}
  finally{if(r===run)busy=false}
}
void start();

