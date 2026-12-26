import {readBank} from './bank-api.js?v=1';
const WORD=/^[А-ЯЁ]{2,12}$/;
const MAX_WORDS=2000;
const sorted=words=>[...words].sort((a,b)=>a.length-b.length||a.localeCompare(b,'ru'));
const signature=words=>JSON.stringify(sorted(words));
export function lengths(words){
  const counts={};
  for(const word of words)counts[word.length]=(counts[word.length]||0)+1;
  return counts;
}
export function bankError(words){
  if(!Array.isArray(words)||words.some(w=>typeof w!=='string'||!WORD.test(w)))return 'Нужен JSON-массив русских слов из 2–12 букв, прописными буквами.';
  if(new Set(words).size!==words.length)return 'В списке есть повторяющиеся слова.';
  if(words.length<2)return 'Добавьте минимум два слова.';
  if(words.length>MAX_WORDS)return 'Максимум 2000 слов.';
  if(!Object.values(lengths(words)).some(n=>n>=2))return 'Для игры вдвоём нужна хотя бы одна пара слов равной длины.';
  return '';
}
export function addWords(current,input){
  const tokens=input.normalize('NFC').trim().toUpperCase().split(/[\s,;]+/).filter(Boolean);
  if(!tokens.length)throw Error('Введите слова.');
  const invalid=tokens.filter(w=>!WORD.test(w));
  if(invalid.length)throw Error('Исправьте слова: '+[...new Set(invalid)].slice(0,6).join(', ')+'. Разрешены только русские буквы (2–12).');
  const next=[...new Set([...current,...tokens])];
  if(next.length>MAX_WORDS)throw Error('Максимум 2000 слов.');
  return {words:next,added:next.length-current.length,skipped:tokens.length-(next.length-current.length)};
}
export async function fetchPublished(options={}){
  const words=await readBank('collect',options),error=bankError(words);
  if(error)throw Error(error);
  return {words,source:'серверной базы'};
}
export function mountGameWords({publish}={}){
  const $=id=>document.getElementById(id);
  const el=Object.fromEntries(['export','publish','reload','import','source','input','add','feedback','validation','total','search','length','summary','list','groups'].map(k=>[k,$('gw-'+k)]));
  let words=[],baseline=null,baselineData=null,lastExport=null,ready=false,loading=false,publishing=false,alive=true,controller=null;
  const busy=()=>loading||publishing;
  const unsaved=()=>ready&&signature(words)!==baseline&&signature(words)!==lastExport;
  const canLeave=()=>!publishing&&(!unsaved()||confirm('Изменения списка ещё не опубликованы. Покинуть редактор?'));
  const feedback=(message,error=false)=>{el.feedback.textContent=message;el.feedback.className='small '+(error?'danger':'muted')};
  function render(){
    const valid=ready&&!bankError(words),writable=ready&&!busy();
    el.export.disabled=!valid||busy();el.reload.disabled=busy();el.import.disabled=busy();
    el.publish.disabled=!publish||!valid||busy()||signature(words)===baseline;
    [el.input,el.add,el.search,el.length].forEach(node=>node.disabled=!writable);
    el.total.textContent=ready?String(words.length):'—';
    el.list.replaceChildren();
    if(!ready){el.summary.textContent=loading?'Загрузка…':'Загрузите файл, чтобы начать редактирование.';el.groups.textContent='';el.validation.textContent='';return}
    const counts=lengths(words),filter=el.length.value;
    el.length.replaceChildren(new Option('Все слова',''),...Object.keys(counts).map(n=>new Option(n+' букв ('+counts[n]+')',n)));
    el.length.value=Object.hasOwn(counts,filter)?filter:'';
    const q=el.search.value.trim().toUpperCase(),n=el.length.value;
    const items=sorted(words).filter(w=>(!q||w.includes(q))&&(!n||w.length===Number(n)));
    el.summary.textContent='Показано '+items.length+' из '+words.length;
    const fragment=document.createDocumentFragment();
    for(const word of items){
      const row=document.createElement('div');row.className='gw-word';
      const label=document.createElement('span');label.textContent=word;
      const remove=document.createElement('button');remove.type='button';remove.textContent='×';remove.disabled=!writable;
      remove.dataset.word=word;remove.setAttribute('aria-label','Удалить '+word);remove.title='Удалить '+word;
      row.append(label,remove);fragment.append(row);
    }
    el.list.append(fragment);
    if(!items.length){const p=document.createElement('p');p.className='muted small';p.textContent='Нет подходящих слов.';el.list.append(p)}
    el.groups.textContent=Object.entries(counts).map(([k,v])=>k+' букв: '+v).join(' · ');
    const error=bankError(words),singles=Object.keys(counts).filter(n=>counts[n]===1);
    el.validation.textContent=error|| (singles.length?'Слова одиночных длин ('+singles.join(', ')+') используются только в тренировке, пока не добавлена пара.':'');
    el.validation.className='small '+(error?'danger':'muted');
    // Publication state is intentionally distinct from exporting to a local file.
    if(publishing)el.source.textContent='Публикуем на сайте…';
    else if(baseline!==null&&signature(words)===baseline)el.source.textContent='Редактируется опубликованный список. Изменений нет.';
    else if(lastExport!==null&&signature(words)===lastExport)el.source.textContent='Резервная копия скачана. Изменения ещё не опубликованы.';
    else el.source.textContent='Есть неопубликованные изменения.';
  }
  async function load(){
    if(busy()||!canLeave())return;
    controller?.abort();controller=new AbortController();const request=controller;
    loading=true;feedback('');render();el.source.textContent='Загружаем опубликованный список…';
    try{
      const loaded=await fetchPublished({signal:request.signal});
      if(!alive||request.signal.aborted)return;
      words=loaded.words.slice();baselineData=words.slice();baseline=signature(words);lastExport=null;ready=true;
      feedback('Загружено '+words.length+' слов из '+loaded.source+'.');
    }catch(e){if(!alive||request.signal.aborted)return;feedback(e.message,true)}
    finally{if(alive&&request===controller){loading=false;render();if(!ready)el.source.textContent='Не удалось загрузить опубликованный список.'}}
  }
  el.reload.addEventListener('click',load);
  el.add.addEventListener('click',()=>{
    if(!ready||busy())return;
    try{const result=addWords(words,el.input.value);words=result.words;el.input.value='';render();feedback('Добавлено: '+result.added+'. Пропущено повторов: '+result.skipped+'.')}
    catch(e){feedback(e.message,true)}
  });
  el.list.addEventListener('click',e=>{
    if(!ready||busy())return;const button=e.target.closest('button[data-word]');if(!button)return;
    const word=button.dataset.word;words=words.filter(w=>w!==word);render();feedback('Слово «'+word+'» удалено из текущей копии.');
  });
  el.search.addEventListener('input',render);el.length.addEventListener('change',render);
  el.export.addEventListener('click',()=>{
    if(!ready||busy()||bankError(words))return;
    const blob=new Blob([JSON.stringify(sorted(words),null,2)+'\n'],{type:'application/json;charset=utf-8'});
    const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='words.json';document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),2000);
    lastExport=signature(words);render();feedback('Резервная копия скачана. Для публикации нажмите «Опубликовать для всех».');
  });
  el.publish.addEventListener('click',async()=>{
    if(!publish||!ready||busy()||bankError(words)||signature(words)===baseline)return;
    if(!confirm('Опубликовать список слов для всех игроков?'))return;
    publishing=true;controller?.abort();controller=new AbortController();const request=controller;
    render();feedback('');
    try{
      const payload=sorted(words);
      await publish('collect',payload,baselineData,{signal:request.signal});
      if(!alive)return;
      words=payload;baselineData=payload.slice();baseline=signature(words);lastExport=null;
      feedback('Список опубликован. Игроки получат изменения при новом открытии игры.');
    }catch(e){if(alive)feedback(e.name==='TimeoutError'||e.name==='TypeError'?'Не удалось связаться с базой. Повторите попытку.':e.message,true);}
    finally{if(alive){publishing=false;render();}}
  });
  el.import.addEventListener('change',async()=>{
    const file=el.import.files?.[0];el.import.value='';if(!file||!canLeave())return;
    try{
      if(file.size>300000)throw Error('Файл слишком большой.');
      const value=JSON.parse(await file.text()),error=bankError(value);
      if(error)throw Error(error);if(!alive||busy())return;
      words=value.slice();ready=true;lastExport=null;render();feedback('Загружено '+words.length+' слов из файла. Публикация ещё не выполнена.');
    }catch(e){if(alive)feedback(e.message,true)}
  });
  const beforeUnload=e=>{if(publishing||unsaved()){e.preventDefault();e.returnValue=''}};
  window.addEventListener('beforeunload',beforeUnload);
  void load();
  return {canLeave,cleanup(){alive=false;controller?.abort();window.removeEventListener('beforeunload',beforeUnload)}};
}
