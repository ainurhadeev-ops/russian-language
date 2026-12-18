"use strict";
export function mountEditor(params){
let data=structuredClone(window.SITE_DATA), current="topics", selected="", dirty=false;
const E=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const kinds={topics:"Учебные темы",tasks:"Задания",materials:"Материалы",products:"Продукты",models:"Экзаменационные связи",site:"Автор"};
const types={single:"Одиночный выбор",multi:"Множественный выбор",input:"Ввод ответа",gaps:"Заполнение пропусков",essay:"Развёрнутый ответ (ручная проверка)"};
const el=id=>document.getElementById(id);
function note(t){el("notice").textContent=t}
function label(name,label,value="",type="text",required=false,help=""){return '<label class="field">'+E(label)+(help?'<small>'+E(help)+'</small>':'')+(type==="textarea"?'<textarea name="'+name+'" '+(required?"required":"")+'>'+E(value)+'</textarea>':'<input name="'+name+'" type="'+type+'" value="'+E(value)+'" '+(required?"required":"")+'>')+'</label>'}
function select(name,title,values,value,required=false){return '<label class="field">'+E(title)+'<select name="'+name+'" '+(required?"required":"")+'><option value="">Не выбрано</option>'+values.map(([id,n])=>'<option value="'+E(id)+'" '+(String(id)===String(value)?"selected":"")+'>'+E(n)+'</option>').join("")+'</select></label>'}
function boxes(name,title,values,selected=[]){return '<fieldset style="margin-bottom:14px"><legend>'+E(title)+'</legend><div class="row">'+values.map(([id,n])=>'<label class="choice" style="padding:8px;margin:0"><input type="checkbox" name="'+name+'" value="'+E(id)+'" '+(selected.map(String).includes(String(id))?"checked":"")+'>'+E(n)+'</label>').join("")+'</div></fieldset>'}
function idFor(prefix){return prefix+"-"+(globalThis.crypto?.randomUUID?.()||Date.now().toString(36)+Math.random().toString(36).slice(2,8))}
function titleOf(x){return x.title||x.prompt||x.id}
function render(){
  el("editor-tabs").innerHTML=Object.entries(kinds).map(([id,t])=>'<button class="btn '+(id===current?"":"quiet")+'" data-kind="'+id+'">'+t+'</button>').join("");
  el("editor-tabs").querySelectorAll("[data-kind]").forEach(b=>b.onclick=()=>{current=b.dataset.kind;selected="";render()});
  const area=el("editor-area");
  if(current==="site"){
    area.innerHTML='<form class="panel" id="edit-form"><h2>Информация об авторе</h2>'+label("author","Имя и фамилия",data.site.author)+label("title","Временное название сайта",data.site.title,"text",true)+label("subtitle","Описание",data.site.subtitle,"textarea",true)+'<button class="btn" type="submit">Применить изменения</button></form>';
    el("edit-form").onsubmit=e=>{e.preventDefault();const f=new FormData(e.target);data.site={author:f.get("author").trim(),title:f.get("title").trim(),subtitle:f.get("subtitle").trim()};changed()};return;
  }
  if(current==="models"){renderModels();return}
  const list=data[current], item=list.find(x=>x.id===selected)||{};
  area.innerHTML='<div class="panel"><div class="row editor-controls">'+select("record","Выбрать существующую запись",list.map(x=>[x.id,titleOf(x)]),selected)+'<button class="btn secondary" id="new" type="button">Новая запись</button></div><p class="small muted" style="margin:10px 0 0">Всего записей: '+list.length+'</p></div><form id="edit-form" class="panel section" style="margin-top:12px"><h2>'+(selected?"Редактирование":"Добавление")+'</h2><p class="small muted">'+(selected?"ID: "+E(selected):"Новый идентификатор создаётся автоматически.")+'</p><div id="fields">'+formFields(item)+'</div><div class="row"><button type="submit" class="btn">Сохранить в текущей базе</button>'+(selected?'<button type="button" class="btn quiet" id="delete">Удалить запись</button>':'')+'</div><p id="error" class="danger small" role="alert"></p></form>';
  area.querySelector("[name=record]").onchange=e=>{selected=e.target.value;render()};
  el("new").onclick=()=>{selected="";render()};
  if(current==="tasks"){
    const input=area.querySelector("[name=type]");input.onchange=()=>{el("task-extra").innerHTML=taskExtra({type:input.value})};
  }
  el("edit-form").onsubmit=saveRecord;
  if(selected)el("delete").onclick=()=>{if(current==="topics"&&(data.tasks.some(t=>t.topicId===selected)||Object.values(data.exams).some(ex=>Object.values(ex.numberModels).some(gr=>Object.values(gr).some(yr=>Object.values(yr).some(ids=>ids.includes(selected))))))){el("error").textContent="Удалить тему нельзя, пока с ней связаны задания или экзаменационные номера.";return}if(!confirm("Удалить запись из редактируемой копии?"))return;data[current]=list.filter(x=>x.id!==selected);selected="";changed();render()}
}
function formFields(x){
  if(current==="topics")return select("domain","Раздел",data.domains.map(x=>[x,x]),x.domain,true)+label("title","Название темы",x.title,"text",true)+label("intro","Краткое описание",x.intro)+label("theory","Теория",x.theory,"textarea",true)+label("algorithm","Алгоритм",x.algorithm,"textarea")+label("examples","Разбор примеров",x.examples,"textarea")+label("errors","Типичные ошибки",x.errors,"textarea")+boxes("exam","Применимость (тематическая, не номера экзамена)",Object.entries(data.exams).map(([k,v])=>[k,v.title]),x.exams)+boxes("grade","Классы",Array.from({length:8},(_,i)=>[i+4,(i+4)+" класс"]),x.grades);
  if(current==="tasks")return select("topicId","Учебная тема",data.topics.map(t=>[t.id,t.title]),x.topicId,true)+select("type","Формат",Object.entries(types),x.type||"single",true)+label("prompt","Формулировка",x.prompt,"textarea",true)+'<div id="task-extra">'+taskExtra(x)+'</div>'+label("explanation","Объяснение ответа",x.explanation,"textarea",true)+label("source","Источник или автор",x.source);
  if(current==="materials")return label("title","Название материала",x.title,"text",true)+label("description","Краткое описание",x.description)+select("audience","Для кого",[["teachers","Учителям"],["students","Ученикам"]],x.audience||"teachers",true)+select("exam","Экзамен (для сочинения и изложения)",Object.entries(data.exams).map(([k,v])=>[k,v.title]),x.exam)+select("category","Категория",[["method","Методические материалы"],["essay","Сочинение"],["presentation","Изложение"]],x.category||"method",true)+label("body","Содержание",x.body,"textarea",true);
  return label("title","Название продукта",x.title,"text",true)+label("description","Краткое описание",x.description)+label("body","Описание и содержание продукта",x.body,"textarea",true);
}
function taskExtra(x){const type=x.type||"single";
  if(type==="single"||type==="multi")return label("options","Варианты ответа (каждый с новой строки)",(x.options||[]).join("\n"),"textarea",true)+label("answer",type==="single"?"Номер правильного ответа":"Номера правильных ответов через запятую",Array.isArray(x.answer)?x.answer.join(", "):x.answer,"text",true);
  if(type==="gaps")return label("items","Фразы с пропусками (по одной на строку)",(x.items||[]).join("\n"),"textarea",true)+label("answer","Ответы в том же порядке, каждый с новой строки",(Array.isArray(x.answer)?x.answer:[]).join("\n"),"textarea",true);
  return label("answer",type==="essay"?"Критерии ручной проверки":"Правильный ответ",x.answer||"",type==="essay"?"textarea":"text",true);
}
function saveRecord(e){
 e.preventDefault();const f=new FormData(e.target),get=k=>String(f.get(k)||"").trim(), lines=k=>get(k).split(/\r?\n/).map(x=>x.trim()).filter(Boolean),old=data[current].find(x=>x.id===selected),item={...old,id:selected||idFor(current.slice(0,-1))};
 const fail=t=>{el("error").textContent=t};
 if(current==="topics"){Object.assign(item,{domain:get("domain"),title:get("title"),intro:get("intro"),theory:get("theory"),algorithm:get("algorithm"),examples:get("examples"),errors:get("errors"),exams:f.getAll("exam"),grades:f.getAll("grade").map(Number)});if(!item.title||!item.theory)return fail("Заполните название и теорию.")}
 else if(current==="tasks"){Object.assign(item,{topicId:get("topicId"),type:get("type"),prompt:get("prompt"),explanation:get("explanation"),source:get("source")});delete item.options;delete item.items;if(!item.prompt||!item.explanation)return fail("Формулировка и объяснение обязательны.");
   if(["single","multi"].includes(item.type)){item.options=lines("options");let ans=get("answer").split(/[\s,;]+/).filter(Boolean);if(item.options.length<2||!ans.length||ans.some(x=>!/^\d+$/.test(x)||Number(x)<1||Number(x)>item.options.length))return fail("Нужны минимум два варианта и корректные номера ответов.");ans=[...new Set(ans.map(x=>String(Number(x))))];if(item.type==="single"&&ans.length!==1)return fail("Для одиночного выбора нужен один номер.");item.answer=item.type==="single"?ans[0]:ans}
   else if(item.type==="gaps"){item.items=lines("items");item.answer=lines("answer");if(!item.items.length||item.items.length!==item.answer.length)return fail("Число пропусков и ответов должно совпадать.")}
   else{item.answer=get("answer");if(!item.answer)return fail("Укажите ответ или критерии.")}
 }
 else {Object.assign(item,{title:get("title"),description:get("description"),body:get("body")});if(current==="materials")Object.assign(item,{audience:get("audience"),exam:get("exam"),category:get("category")});if(!item.title||!item.body)return fail("Название и содержание обязательны.");if(current==="materials"&&item.audience==="students"&&(!item.exam||!["essay","presentation"].includes(item.category)))return fail("Для учебного материала выберите экзамен и категорию «Сочинение» или «Изложение».");if(item.category==="presentation"&&item.exam!=="oge"&&item.audience==="students")return fail("Раздел изложения предусмотрен в ОГЭ.");if(item.category==="essay"&&item.exam==="vpr"&&item.audience==="students")return fail("Для ВПР отдельный раздел сочинения пока не предусмотрен.")}
 if(old)data[current]=data[current].map(x=>x.id===selected?item:x);else data[current].push(item);selected=item.id;changed();render();
}
function changed(){dirty=true;note("Изменения внесены в текущую копию. Выгрузите content.js для публикации.")}
function renderModels(){
 const all=[];
 for(const [exam,ex] of Object.entries(data.exams))for(const [grade,models] of Object.entries(ex.numberModels))for(const [year,map] of Object.entries(models))for(const [n,ids] of Object.entries(map))all.push({exam,grade,year,n,ids});
 el("editor-area").innerHTML='<div class="panel"><h2>Связи с номерами</h2><p class="muted small">Только после проверки официальной спецификации. Одна тема может относиться к разным номерам и годам.</p><form id="model-form">'+select("exam","Экзамен",Object.entries(data.exams).map(([k,v])=>[k,v.title]),"oge",true)+select("grade","Класс ВПР (для ОГЭ и ЕГЭ оставьте «Все»)",[["all","Все"],...Array.from({length:8},(_,i)=>[i+4,(i+4)+" класс"])],"all",true)+label("year","Год модели","","number",true)+label("number","Номер задания","","text",true)+boxes("topics","Связанные темы",data.topics.map(t=>[t.id,t.title]))+'<button class="btn">Сохранить связь</button><p id="error" class="danger" role="alert"></p></form></div><div class="section"><h2>Сохранённые связи</h2>'+(all.length?all.map((x,i)=>'<div class="panel row" style="margin-bottom:8px"><div style="flex:1"><strong>'+E(data.exams[x.exam].title+' · '+x.year+' · '+(x.grade==="all"?"":x.grade+" класс · ")+"№ "+x.n)+'</strong><p class="small muted">'+E(x.ids.map(id=>data.topics.find(t=>t.id===id)?.title||id).join(", "))+'</p></div><button class="btn quiet" data-remove="'+i+'">Удалить</button></div>').join(""):'<p class="muted">Связей пока нет.</p>')+'</div>';
 el("model-form").onsubmit=e=>{e.preventDefault();const f=new FormData(e.target),ex=f.get("exam"),grade=f.get("grade"),year=f.get("year"),n=String(f.get("number")).trim(),ids=f.getAll("topics");if(!/^20\d\d$/.test(year)||!/^\d+(?:\.\d+)?$/.test(n)||!ids.length||(ex==="vpr"?grade==="all":grade!=="all")){el("error").textContent="Укажите год, номер, тему и подходящий класс.";return}const m=data.exams[ex].numberModels;m[grade]??={};m[grade][year]??={};m[grade][year][n]=ids;changed();renderModels()};
 el("editor-area").querySelectorAll("[data-remove]").forEach(b=>b.onclick=()=>{const x=all[Number(b.dataset.remove)];if(!confirm("Удалить связь?"))return;const m=data.exams[x.exam].numberModels;delete m[x.grade][x.year][x.n];if(!Object.keys(m[x.grade][x.year]).length)delete m[x.grade][x.year];if(!Object.keys(m[x.grade]).length)delete m[x.grade];changed();renderModels()});
}
function download(name,text,mime){const url=URL.createObjectURL(new Blob([text],{type:mime}));const a=document.createElement("a");a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),2000)}
el("export").onclick=()=>{download("content.js","/* Общая база материалов */\nwindow.SITE_DATA = "+JSON.stringify(data,null,2)+";\n","text/javascript;charset=utf-8");dirty=false;note("Файл content.js выгружен. Замените им одноимённый файл в GitHub.")};
el("backup").onclick=()=>{download("content-backup.json",JSON.stringify(data,null,2),"application/json");note("Резервная копия выгружена.")};
function valid(d){return d&&d.version===1&&d.site&&typeof d.site.title==="string"&&Array.isArray(d.domains)&&d.exams&&["oge","ege","vpr"].every(k=>d.exams[k]&&d.exams[k].numberModels&&/^https:\/\//.test(d.exams[k].official))&&["topics","tasks","materials","products"].every(k=>Array.isArray(d[k])&&d[k].every(x=>x&&typeof x.id==="string")&&new Set(d[k].map(x=>x.id)).size===d[k].length)&&d.topics.every(t=>typeof t.title==="string"&&Array.isArray(t.exams)&&Array.isArray(t.grades))&&d.tasks.every(t=>d.topics.some(x=>x.id===t.topicId)&&types[t.type]&&typeof t.prompt==="string"&&typeof t.explanation==="string"&&t.explanation.trim()&&(t.type==="single"||t.type==="multi"?Array.isArray(t.options)&&t.options.length>1:t.type==="gaps"?Array.isArray(t.items)&&Array.isArray(t.answer)&&t.items.length===t.answer.length:true))}
el("import").onchange=async e=>{const file=e.target.files[0];if(!file)return;try{const next=JSON.parse(await file.text());if(!valid(next))throw Error("Некорректная структура резервной копии.");if(dirty&&!confirm("Заменить текущую редактируемую копию?"))return;data=next;selected="";dirty=true;note("Резервная копия загружена. Изменения не опубликованы.");render()}catch(error){note("Ошибка импорта: "+error.message)}finally{e.target.value=""}};
const warn=e=>{if(dirty){e.preventDefault();e.returnValue=""}};
window.addEventListener("beforeunload",warn);
// Прямые переходы из дэшборда автора в нужную вкладку и запись.

const requestedTab=params.get("tab"), requestedId=params.get("id");
if(Object.hasOwn(kinds,requestedTab))current=requestedTab;
if(Array.isArray(data[current])&&requestedId&&data[current].some(x=>x.id===requestedId))selected=requestedId;
render();

return {canLeave:()=>!dirty||confirm("Несохранённые изменения пропадут. Продолжить?"),cleanup:()=>window.removeEventListener("beforeunload",warn)};
}
