import {parseSentence,validateBanks,splitEntries} from './sentence-bank-utils.js';
const PUBLIC='https://ainurhadeev-ops.github.io/russian-language/games/comma-wars/sentence-banks.json';
const RAW='https://raw.githubusercontent.com/ainurhadeev-ops/russian-language/main/games/comma-wars/sentence-banks.json';
export async function fetchBanks({fetcher=globalThis.fetch,signal}={}){
  for(const url of [PUBLIC,RAW]){
    if(signal?.aborted)throw Error('Загрузка остановлена.');
    try{
      const timeout=AbortSignal.timeout(8000);
      const response=await fetcher(url,{cache:'no-cache',credentials:'omit',referrerPolicy:'no-referrer',signal:signal?AbortSignal.any([signal,timeout]):timeout});
      if(!response.ok)throw Error('Файл недоступен');
      const banks=await response.json(),error=validateBanks(banks);
      if(error)throw Error(error);
      return banks;
    }catch(e){if(signal?.aborted)throw e;}
  }
  throw Error('Не удалось загрузить банки с GitHub. Загрузите файл вручную или повторите попытку.');
}
const serialize=value=>JSON.stringify(value);
export function mountSentenceBanks(){
  const $=id=>document.getElementById('sb-'+id);
  const el=Object.fromEntries(['export','reload','import','source','new','select','title','sentences','delete','form','validation','preview','summary','feedback'].map(k=>[k,$(k)]));
  let banks=[],selected='',baseline=null,exported=null,ready=false,loading=false,alive=true,controller=null;
  const bank=()=>banks.find(b=>b.id===selected);
  const dirty=()=>ready&&serialize(banks)!==baseline&&serialize(banks)!==exported;
  const canLeave=()=>!dirty()||confirm('Изменения банков ещё не выгружены. Покинуть редактор?');
  const feedback=(message,error=false)=>{el.feedback.textContent=message;el.feedback.className='small '+(error?'danger':'muted');};
  function render(refreshFields=false){
    const current=bank(),valid=ready&&!validateBanks(banks),writable=ready&&!loading;
    el.export.disabled=!valid||loading;el.reload.disabled=loading;el.import.disabled=loading;
    el.new.disabled=!writable||banks.length>=60;el.select.disabled=!writable;
    el.form.hidden=!current;
    el.delete.disabled=!writable||banks.length<=1;
    el.title.disabled=!writable;el.sentences.disabled=!writable;
    el.select.replaceChildren(...banks.map(b=>new Option(b.name.trim()||'Без названия',b.id)));
    el.select.value=selected;
    if(refreshFields&&current){el.title.value=current.name;el.sentences.value=current.sentences.join('\n');}
    el.preview.replaceChildren();
    if(current){
      el.summary.textContent=current.sentences.length+' заданий в банке';
      for(const entry of current.sentences.slice(0,8)){
        const gap=parseSentence(entry),item=document.createElement('span');
        item.className='ib-entry'+(gap?'':' ib-invalid');
        item.textContent=gap?gap.words.join(' ')+' · запятых: '+gap.slots.filter(s=>s.correct).length:entry;
        el.preview.appendChild(item);
      }
      if(current.sentences.length>8){
        const more=document.createElement('span');more.className='small muted';more.textContent='Ещё '+(current.sentences.length-8)+' заданий';el.preview.appendChild(more);
      }
    }else el.summary.textContent=loading?'Загрузка…':'Загрузите банки, чтобы начать.';
    const error=ready?validateBanks(banks):'';
    el.validation.textContent=error||'';
    if(loading)el.source.textContent='Загружаем банки из GitHub…';
    else if(!ready)el.source.textContent='Банки не загружены.';
    else if(serialize(banks)===baseline)el.source.textContent='Опубликованная версия GitHub. Изменений нет.';
    else if(serialize(banks)===exported)el.source.textContent='Файл выгружен. Передайте его ChatGPT для публикации.';
    else el.source.textContent='Есть неопубликованные изменения.';
  }
  function apply(value,isPublished){
    banks=value.map(b=>({id:b.id,name:b.name,sentences:[...b.sentences]}));
    ready=true;selected=banks[0]?.id||'';exported=null;
    if(isPublished)baseline=serialize(banks);
    render(true);
  }
  async function load(){
    if(loading||!canLeave())return;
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
  el.select.addEventListener('change',()=>{selected=el.select.value;render(true);});
  el.title.addEventListener('input',()=>{const current=bank();if(!current||loading)return;current.name=el.title.value;render();});
  el.sentences.addEventListener('input',()=>{const current=bank();if(!current||loading)return;current.sentences=splitEntries(el.sentences.value);render();});
  el.new.addEventListener('click',()=>{
    if(!ready||loading||banks.length>=60)return;
    let n=1,name='Новый банк';while(banks.some(b=>b.name===name))name='Новый банк '+(++n);
    const id='bank-'+crypto.randomUUID();banks.push({id,name,sentences:[]});selected=id;
    render(true);el.title.focus();
  });
  el.delete.addEventListener('click',()=>{
    const current=bank();if(!current||loading||banks.length<=1||!confirm('Удалить банк «'+current.name+'» из текущей копии?'))return;
    banks=banks.filter(b=>b.id!==selected);selected=banks[0].id;render(true);
  });
  el.export.addEventListener('click',()=>{
    if(!ready||loading||validateBanks(banks))return;
    const blob=new Blob([JSON.stringify(banks,null,2)+'\n'],{type:'application/json;charset=utf-8'});
    const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='sentence-banks.json';document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),2000);
    exported=serialize(banks);render();feedback('Прикрепите sentence-banks.json в чат. Изменения вступят в силу после публикации.');
  });
  el.import.addEventListener('change',async()=>{
    const file=el.import.files?.[0];el.import.value='';if(!file||!canLeave())return;
    try{
      if(file.size>10000000)throw Error('Файл слишком большой.');
      const data=JSON.parse(await file.text()),error=validateBanks(data);
      if(error)throw Error(error);
      if(!alive)return;
      apply(data,false);feedback('Банки загружены из файла. Они ещё не опубликованы.');
    }catch(e){if(alive)feedback(e.message,true);}
  });
  const beforeUnload=e=>{if(dirty()){e.preventDefault();e.returnValue='';}};
  window.addEventListener('beforeunload',beforeUnload);void load();
  return {canLeave,cleanup(){alive=false;controller?.abort();window.removeEventListener('beforeunload',beforeUnload);}};
}
