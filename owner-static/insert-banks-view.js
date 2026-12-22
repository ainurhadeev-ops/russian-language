import {parseGap,bankValidation} from './insert-bank-utils.js';
const PUBLIC='https://ainurhadeev-ops.github.io/russian-language/games/buldozer/insert-banks.json';
const RAW='https://raw.githubusercontent.com/ainurhadeev-ops/russian-language/main/games/buldozer/insert-banks.json';
const API='https://api.github.com/repos/ainurhadeev-ops/russian-language/contents/games/buldozer/insert-banks.json';
export const DRAFT_KEY='buldozer.insert-banks.draft.v1';
export async function fetchBanks({fetcher=globalThis.fetch,signal}={}){
  for(const url of [RAW,PUBLIC]){
    if(signal?.aborted)throw Error('Загрузка остановлена.');
    try{
      const timeout=AbortSignal.timeout(8000);
      const response=await fetcher(url+'?v='+Date.now(),{cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',signal:signal?AbortSignal.any([signal,timeout]):timeout});
      if(!response.ok)throw Error('Файл недоступен');
      const banks=await response.json(),error=bankValidation(banks);
      if(error)throw Error(error);
      return banks;
    }catch(e){if(signal?.aborted)throw e;}
  }
  throw Error('Не удалось загрузить банки с GitHub. Загрузите файл вручную или повторите попытку.');
}
export function splitEntries(value){return value.normalize('NFC').trim().split(/[\s,;]+/u).filter(Boolean);}
function clone(value){return value.map(b=>({id:b.id,name:b.name,words:[...b.words]}));}
const serialize=value=>JSON.stringify(clone(value));
function draftShape(value){
  return Array.isArray(value)&&value.length>=1&&value.length<=60&&value.every(b=>b&&typeof b.id==='string'&&typeof b.name==='string'&&Array.isArray(b.words)&&b.words.every(w=>typeof w==='string'));
}
export function readDraft(storage){
  try{
    const raw=storage.getItem(DRAFT_KEY);
    if(!raw)return null;
    const d=JSON.parse(raw);
    if(!draftShape(d.banks)||!(d.baseline===null||typeof d.baseline==='string')||typeof d.selected!=='string')return null;
    return {...d,raw};
  }catch{return null;}
}
function encode(value){
  const bytes=new TextEncoder().encode(value);
  let str='';for(const byte of bytes)str+=String.fromCharCode(byte);
  return btoa(str);
}
function decode(value){return new TextDecoder().decode(Uint8Array.from(atob(value.replace(/\s/g,'')),c=>c.charCodeAt(0)));}
function apiError(status){
  if(status===401)return 'GitHub не принял ключ. Проверьте срок действия и значение.';
  if(status===403||status===404)return 'Нет доступа к репозиторию или записи файла. Проверьте разрешение Contents: Read and write.';
  if(status===409||status===422)return 'GitHub отклонил изменение: возможно, файл уже обновился. Черновик сохранён.';
  return 'GitHub не принял запрос (код '+status+'). Черновик не удалён.';
}
export async function publishBanks(banks,baseline,token,{fetcher=globalThis.fetch,signal}={}){
  const error=bankValidation(banks);if(error)throw Error(error);
  if(!token)throw Error('Введите ключ доступа GitHub.');
  const headers={Accept:'application/vnd.github+json',Authorization:'Bearer '+token,'X-GitHub-Api-Version':'2022-11-28'};
  const options={headers,cache:'no-store',credentials:'omit',redirect:'error',referrerPolicy:'no-referrer'};
  const timeout=()=>signal?AbortSignal.any([signal,AbortSignal.timeout(20000)]):AbortSignal.timeout(20000);
  const old=await fetcher(API+'?ref=main&v='+Date.now(),{...options,signal:timeout()});
  if(!old.ok)throw Error(apiError(old.status));
  const file=await old.json();
  if(file.encoding!=='base64'||typeof file.sha!=='string'||typeof file.content!=='string')throw Error('Не удалось проверить актуальный файл GitHub.');
  const current=JSON.parse(decode(file.content));
  if(bankValidation(current))throw Error('Опубликованный файл GitHub не прошёл проверку.');
  if(serialize(current)===serialize(banks))return {unchanged:true};
  if(baseline!==serialize(current))throw Error('Банки уже изменились в GitHub. Скачайте резервную копию черновика, загрузите актуальные банки и перенесите изменения, чтобы не потерять чужую работу.');
  const response=await fetcher(API,{...options,signal:timeout(),method:'PUT',headers:{...headers,'Content-Type':'application/json'},body:JSON.stringify({message:'Обновить банки слов Букводозера',content:encode(JSON.stringify(banks,null,2)+'\n'),sha:file.sha,branch:'main'})});
  if(!response.ok)throw Error(apiError(response.status));
  const result=await response.json();
  if(!result.commit?.sha)throw Error('GitHub не подтвердил публикацию. Повторите попытку для проверки.');
  return {sha:result.commit.sha};
}
export function mountInsertBanks(){
  const $=id=>document.getElementById('ib-'+id);
  const el=Object.fromEntries(['export','reload','import','source','new','select','title','words','delete','form','validation','preview','summary','feedback','save','save-bottom','publish','publish-bottom','auth','token','confirm','cancel'].map(k=>[k,$(k)]));
  let banks=[],selected='',baseline=null,ready=false,loading=false,publishing=false,alive=true,controller=null,saved=false,lastRaw=null;
  let storage;try{storage=window.localStorage;lastRaw=storage.getItem(DRAFT_KEY)}catch{}
  const initialDraft=storage?readDraft(storage):null;
  const bank=()=>banks.find(b=>b.id===selected);
  const dirty=()=>ready&&serialize(banks)!==baseline;
  const busy=()=>loading||publishing;
  const canLeave=()=>!publishing&&(!dirty()||saved||confirm('Черновик не удалось сохранить в браузере. Покинуть редактор?'));
  const feedback=(message,error=false)=>{el.feedback.textContent=message;el.feedback.className='small '+(error?'danger':'muted');};
  function keep(){
    if(!ready)return false;
    try{
      if(!storage||storage.getItem(DRAFT_KEY)!==lastRaw)throw Error('other tab');
      if(dirty()){
        const raw=JSON.stringify({banks,baseline,selected});
        storage.setItem(DRAFT_KEY,raw);lastRaw=raw;
      }else if(lastRaw!==null){storage.removeItem(DRAFT_KEY);lastRaw=null;}
      saved=true;
    }catch{saved=false;}
    return saved;
  }
  function closeAuth(){el.token.value='';el.auth.hidden=true;}
  function render(refreshFields=false){
    const current=bank(),valid=ready&&!bankValidation(banks),writable=ready&&!busy();
    el.export.disabled=!valid||busy();el.reload.disabled=busy();el.import.disabled=busy();
    el.new.disabled=!writable||banks.length>=60;el.select.disabled=!writable;
    el.form.hidden=!current;
    el.delete.disabled=!writable||banks.length<=1;
    el.title.disabled=!writable;el.words.disabled=!writable;
    el.save.disabled=el['save-bottom'].disabled=!writable;
    el.publish.disabled=el['publish-bottom'].disabled=!valid||busy()||!dirty();
    el.confirm.disabled=!valid||busy()||!dirty();el.cancel.disabled=publishing;el.token.disabled=publishing;
    el.select.replaceChildren(...banks.map(b=>new Option(b.name.trim()||'Без названия',b.id)));
    el.select.value=selected;
    if(refreshFields&&current){el.title.value=current.name;el.words.value=current.words.join('\n');}
    el.preview.replaceChildren();
    if(current){
      el.summary.textContent=current.words.length+' слов в банке';
      for(const entry of current.words.slice(0,30)){
        const gap=parseGap(entry),item=document.createElement('span');
        item.className='ib-entry'+(gap?'':' ib-invalid');
        item.textContent=gap?gap.mask.toLowerCase()+' → '+gap.letter:entry;
        el.preview.appendChild(item);
      }
      if(current.words.length>30){
        const more=document.createElement('span');more.className='small muted';more.textContent='Ещё '+(current.words.length-30)+' слов';el.preview.appendChild(more);
      }
    }else el.summary.textContent=loading?'Загрузка…':'Загрузите банки, чтобы начать.';
    el.validation.textContent=ready?(bankValidation(banks)||''):'';
    if(publishing)el.source.textContent='Публикуем в GitHub…';
    else if(loading)el.source.textContent='Загружаем банки из GitHub…';
    else if(!ready)el.source.textContent='Банки не загружены.';
    else if(!dirty())el.source.textContent='Опубликованная версия GitHub. Изменений нет.';
    else if(saved)el.source.textContent='Черновик сохранён на этом устройстве. Ещё не опубликован.';
    else el.source.textContent='Черновик не сохранился (хранилище недоступно или изменено в другой вкладке). Не закрывайте страницу.';
  }
  function changed(refresh=false){keep();render(refresh);feedback('');}
  function apply(value,isPublished){
    banks=clone(value);ready=true;selected=banks[0]?.id||'';
    if(isPublished)baseline=serialize(banks);
    keep();render(true);
  }
  async function load(){
    if(busy()||dirty()&&!confirm('Заменить черновик актуальными банками GitHub? Неопубликованные правки будут удалены.'))return;
    controller?.abort();controller=new AbortController();const request=controller;
    loading=true;closeAuth();feedback('');render();
    try{
      const value=await fetchBanks({signal:request.signal});
      if(!alive||request.signal.aborted)return;
      apply(value,true);feedback('Загружено банков: '+value.length+'.');
    }catch(e){if(alive&&!request.signal.aborted)feedback(e.message,true);}
    finally{if(alive&&request===controller){loading=false;render();}}
  }
  el.reload.addEventListener('click',load);
  el.select.addEventListener('change',()=>{selected=el.select.value;changed(true);});
  el.title.addEventListener('input',()=>{const current=bank();if(!current||busy())return;current.name=el.title.value;changed();});
  el.words.addEventListener('input',()=>{const current=bank();if(!current||busy())return;current.words=splitEntries(el.words.value);changed();});
  el.new.addEventListener('click',()=>{
    if(!ready||busy()||banks.length>=60)return;
    let n=1,name='Новый банк';while(banks.some(b=>b.name===name))name='Новый банк '+(++n);
    const id='bank-'+crypto.randomUUID();banks.push({id,name,words:[]});selected=id;
    changed(true);el.title.focus();
  });
  el.delete.addEventListener('click',()=>{
    const current=bank();if(!current||busy()||banks.length<=1||!confirm('Удалить банк «'+current.name+'» из черновика?'))return;
    banks=banks.filter(b=>b.id!==selected);selected=banks[0].id;changed(true);
  });
  for(const button of [el.save,el['save-bottom']])button.addEventListener('click',()=>{
    if(!ready||busy())return;
    const ok=keep();render();feedback(ok?'Сохранено на этом устройстве. Для всех игроков нажмите «Опубликовать для всех».':'Черновик не удалось сохранить. Не закрывайте страницу.',!ok);
  });
  for(const button of [el.publish,el['publish-bottom']])button.addEventListener('click',()=>{
    if(!ready||busy()||bankValidation(banks)||!dirty())return;
    el.auth.hidden=false;el.token.focus();el.auth.scrollIntoView({block:'nearest'});
  });
  el.cancel.addEventListener('click',closeAuth);
  el.confirm.addEventListener('click',async()=>{
    if(!ready||busy()||!dirty()||bankValidation(banks))return;
    const token=el.token.value.trim();el.token.value='';
    if(!token){feedback('Введите ключ доступа GitHub.',true);el.token.focus();return;}
    keep();publishing=true;controller?.abort();controller=new AbortController();const request=controller;
    render();feedback('');
    try{
      await publishBanks(banks,baseline,token,{signal:request.signal});
      if(!alive)return;
      baseline=serialize(banks);keep();closeAuth();
      feedback('Банки опубликованы в GitHub. На всех устройствах они появятся после обновления GitHub Pages и перезапуска игры (обычно в течение 10 минут).');
    }catch(e){if(alive){feedback(e.name==='TimeoutError'||e.name==='TypeError'?'Не удалось связаться с GitHub. Повторите попытку; черновик не удалён.':e.message,true);}}
    finally{if(alive){publishing=false;render();}}
  });
  el.token.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();el.confirm.click();}});
  el.export.addEventListener('click',()=>{
    if(!ready||busy()||bankValidation(banks))return;
    const blob=new Blob([JSON.stringify(banks,null,2)+'\n'],{type:'application/json;charset=utf-8'});
    const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='insert-banks.json';document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),2000);
    feedback('Резервная копия скачана. Публикация не выполнена.');
  });
  el.import.addEventListener('change',async()=>{
    const file=el.import.files?.[0];el.import.value='';if(!file||busy()||dirty()&&!confirm('Заменить текущий черновик содержимым файла?'))return;
    try{
      if(file.size>500000)throw Error('Файл слишком большой.');
      const data=JSON.parse(await file.text()),error=bankValidation(data);
      if(error)throw Error(error);
      if(!alive||busy())return;
      apply(data,false);feedback('Банки загружены из файла. Они ещё не опубликованы.');
    }catch(e){if(alive)feedback(e.message,true);}
  });
  const beforeUnload=e=>{if(publishing||dirty()&&!saved){e.preventDefault();e.returnValue='';}};
  const storageChange=e=>{if((e.key===DRAFT_KEY||e.key===null)&&storage){try{if(storage.getItem(DRAFT_KEY)!==lastRaw){saved=false;render();feedback('Черновик изменён в другой вкладке. Скачайте резервную копию или откройте редактор заново.',true);}}catch{}}};
  window.addEventListener('beforeunload',beforeUnload);window.addEventListener('storage',storageChange);
  if(initialDraft){
    banks=clone(initialDraft.banks);baseline=initialDraft.baseline;selected=banks.some(b=>b.id===initialDraft.selected)?initialDraft.selected:banks[0].id;
    ready=true;saved=true;render(true);feedback('Восстановлен черновик с этого устройства.');
  }else void load();
  return {canLeave,cleanup(){alive=false;controller?.abort();closeAuth();window.removeEventListener('beforeunload',beforeUnload);window.removeEventListener('storage',storageChange);}};
}
