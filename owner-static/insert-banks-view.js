import {parseGap,bankValidation} from './insert-bank-utils.js';
import {readBank} from './bank-api.js?v=1';
export const DRAFT_KEY='buldozer.insert-banks.draft.v1';
export async function fetchBanks(options={}){
  const banks=await readBank('insert',options);
  const error=bankValidation(banks);if(error)throw Error(error);
  return banks;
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
export function mountInsertBanks({publish}={}){
  const $=id=>document.getElementById('ib-'+id);
  const el=Object.fromEntries(['export','reload','import','source','new','select','title','words','delete','form','validation','preview','summary','feedback','save','save-bottom','publish','publish-bottom'].map(k=>[k,$(k)]));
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
  function render(refreshFields=false){
    const current=bank(),valid=ready&&!bankValidation(banks),writable=ready&&!busy();
    el.export.disabled=!valid||busy();el.reload.disabled=busy();el.import.disabled=busy();
    el.new.disabled=!writable||banks.length>=60;el.select.disabled=!writable;
    el.form.hidden=!current;
    el.delete.disabled=!writable||banks.length<=1;
    el.title.disabled=!writable;el.words.disabled=!writable;
    el.save.disabled=el['save-bottom'].disabled=!writable;
    el.publish.disabled=el['publish-bottom'].disabled=!publish||!valid||busy()||!dirty();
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
    if(publishing)el.source.textContent='Публикуем на сайте…';
    else if(loading)el.source.textContent='Загружаем опубликованные банки…';
    else if(!ready)el.source.textContent='Банки не загружены.';
    else if(!dirty())el.source.textContent='Опубликованная версия. Изменений нет.';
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
    if(busy()||dirty()&&!confirm('Заменить черновик актуальными опубликованными банками? Неопубликованные правки будут удалены.'))return;
    controller?.abort();controller=new AbortController();const request=controller;
    loading=true;feedback('');render();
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
    const ok=keep();render();feedback(ok?(publish?'Сохранено на этом устройстве. Для всех игроков нажмите «Опубликовать для всех».':'Сохранено на этом устройстве. Для публикации откройте кабинет автора и загрузите резервную копию.'):'Черновик не удалось сохранить. Не закрывайте страницу.',!ok);
  });
  for(const button of [el.publish,el['publish-bottom']])button.addEventListener('click',async()=>{
    if(!publish||!ready||busy()||!dirty()||bankValidation(banks))return;
    if(!confirm('Опубликовать текущие банки для всех игроков?'))return;
    keep();publishing=true;controller?.abort();controller=new AbortController();const request=controller;
    render();feedback('');
    try{
      const payload=clone(banks);
      // The old editor's saved baseline was the serialized GitHub data; the seed preserves it.
      await publish('insert',payload,baseline===null?null:JSON.parse(baseline),{signal:request.signal});
      if(!alive)return;
      baseline=serialize(payload);keep();
      feedback('Банки опубликованы. Игроки получат изменения при новом открытии игры.');
    }catch(e){if(alive){feedback(e.name==='TimeoutError'||e.name==='TypeError'?'Не удалось связаться с базой. Повторите попытку; черновик не удалён.':e.message,true);}}
    finally{if(alive){publishing=false;render();}}
  });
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
  return {canLeave,cleanup(){alive=false;controller?.abort();window.removeEventListener('beforeunload',beforeUnload);window.removeEventListener('storage',storageChange);}};
}
