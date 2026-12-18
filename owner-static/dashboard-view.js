"use strict";
export function mountDashboard() {
  const d=window.SITE_DATA;
  const byId=id=>document.getElementById(id);
  const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const edit=(tab,id)=>"#editor?tab="+encodeURIComponent(tab)+(id?"&id="+encodeURIComponent(id):"");
  const normalize=v=>String(v??"").toLocaleLowerCase("ru").trim();
  const topics=new Map(d.topics.map(t=>[t.id,t]));
  const taskCounts=new Map(d.topics.map(t=>[t.id,0]));
  for(const t of d.tasks)taskCounts.set(t.topicId,(taskCounts.get(t.topicId)||0)+1);
  const typeNames={topics:"Учебная тема",tasks:"Задание",materials:"Материал",products:"Продукт"};
  const taskTypes={single:"Одиночный выбор",multi:"Множественный выбор",input:"Ввод ответа",gaps:"Заполнение пропусков",essay:"Ручная проверка"};
  const modelCount=ex=>Object.values(ex.numberModels||{}).reduce((total,grades)=>total+Object.values(grades).reduce((n,year)=>n+Object.keys(year).length,0),0);
  const metrics=[["Учебные темы",d.topics.length,"Правила и разборы","topics"],["Задания",d.tasks.length,"Единый банк","tasks"],["Материалы",d.materials.length,"Ученикам и учителям","materials"],["Продукты",d.products.length,"Авторские разработки","products"]];
  byId("dash-brand").textContent=d.site.author||d.site.title;
  if(d.site.author)byId("dash-owner").textContent=d.site.author+" · Обзор учебной базы и управление материалами";
  byId("metrics").innerHTML=metrics.map(([label,count,detail,tab])=>'<a class="dash-metric" href="'+edit(tab)+'"><span>'+esc(label)+'</span><strong>'+count+'</strong><small>'+esc(detail)+'</small></a>').join("");
  const records=[
    ...d.topics.map(t=>({type:"topics",id:t.id,title:t.title,detail:t.domain+" · "+(taskCounts.get(t.id)||0)+" заданий",preview:"https://ainurhadeev-ops.github.io/russian-language/#/topic/"+encodeURIComponent(t.id)})),
    ...d.tasks.map(t=>({type:"tasks",id:t.id,title:t.prompt,detail:(topics.get(t.topicId)?.title||"Тема не найдена")+" · "+(taskTypes[t.type]||t.type)})),
    ...d.materials.map(t=>({type:"materials",id:t.id,title:t.title,detail:t.audience==="teachers"?"Для учителей":"Для учеников",preview:t.audience==="teachers"?"https://ainurhadeev-ops.github.io/russian-language/#/teachers/"+encodeURIComponent(t.id):null})),
    ...d.products.map(t=>({type:"products",id:t.id,title:t.title,detail:t.description||"Авторский продукт",preview:"https://ainurhadeev-ops.github.io/russian-language/#/products/"+encodeURIComponent(t.id)}))
  ];
  const renderRecords=()=>{
    const type=byId("bank-type").value,q=normalize(byId("bank-search").value);
    const matches=records.filter(r=>(type==="all"||r.type===type)&&(!q||normalize([r.title,r.detail,r.id,typeNames[r.type]].join(" ")).includes(q)));
    byId("bank-count").textContent="Найдено: "+matches.length+" из "+records.length;
    byId("bank-list").innerHTML=matches.length?matches.map(r=>'<div class="dash-record"><div><strong>'+esc(r.title)+'</strong><small>'+esc(r.detail)+'</small><small>ID: '+esc(r.id)+'</small></div><div class="dash-record-type">'+esc(typeNames[r.type])+'</div><div class="dash-record-actions">'+(r.preview?'<a href="'+esc(r.preview)+'" aria-label="Открыть '+esc(r.title)+'">Открыть</a>':'')+'<a href="'+esc(edit(r.type,r.id))+'" aria-label="Редактировать '+esc(r.title)+'">Править</a></div></div>').join(""):'<div class="empty">Ничего не найдено. Измените условия поиска или добавьте материал через редактор.</div>';
  };
  byId("bank-search").addEventListener("input",renderRecords);
  byId("bank-type").addEventListener("change",renderRecords);
  renderRecords();
  byId("exam-overview").innerHTML=Object.entries(d.exams).map(([id,ex])=>{
    const linked=d.topics.filter(t=>t.exams.includes(id)),ids=new Set(linked.map(t=>t.id)),tasks=d.tasks.filter(t=>ids.has(t.topicId)).length,numbers=modelCount(ex);
    return '<article class="dash-panel"><h3 class="dash-exam-title">'+esc(ex.title)+' <a class="small" href="https://ainurhadeev-ops.github.io/russian-language/#/exam/'+encodeURIComponent(id)+'" aria-label="Открыть '+esc(ex.title)+'">→</a></h3><div class="dash-exam-stat"><span>Темы</span><strong>'+linked.length+'</strong></div><div class="dash-exam-stat"><span>Задания по темам</span><strong>'+tasks+'</strong></div><div class="dash-exam-stat"><span>Связи с номерами</span><strong>'+numbers+'</strong></div></article>';
  }).join("");
  const nonempty=v=>typeof v==="string"&&v.trim().length>0;
  const explanations=d.tasks.filter(t=>nonempty(t.explanation)).length,
        missingTheory=d.topics.filter(t=>!nonempty(t.theory)).length,
        orphan=d.tasks.filter(t=>!topics.has(t.topicId)).length,
        noTasks=d.topics.filter(t=>!(taskCounts.get(t.id)>0)).length,
        examLinks=Object.values(d.exams).reduce((n,ex)=>n+modelCount(ex),0);
  const checks=[
    ["Объяснения у заданий",explanations+" из "+d.tasks.length,explanations===d.tasks.length&&d.tasks.length>0?"ok":d.tasks.length?"warn":""],
    ["Темы без теории",String(missingTheory),missingTheory?"warn":"ok"],
    ["Темы без упражнений",String(noTasks),noTasks?"warn":"ok"],
    ["Задания без связанной темы",String(orphan),orphan?"warn":"ok"],
    ["Экзаменационные связи",String(examLinks),examLinks?"ok":"warn"]
  ];
  byId("quality-list").innerHTML=checks.map(([name,value,status])=>'<div class="dash-check"><span>'+esc(name)+'</span><span class="dash-value '+status+'">'+esc(value)+'</span></div>').join("");
  const domains=d.domains.map(n=>[n,d.topics.filter(t=>t.domain===n).length]),max=Math.max(1,...domains.map(x=>x[1]));
  byId("domain-list").innerHTML=domains.map(([n,v])=>'<div class="dash-domain"><span>'+esc(n)+'</span><div class="dash-domain-track" aria-hidden="true"><span style="width:'+Math.round(v/max*100)+'%"></span></div><strong>'+v+'</strong></div>').join("");
  byId("download-backup").addEventListener("click",()=>{
    const blob=new Blob([JSON.stringify(d,null,2)],{type:"application/json;charset=utf-8"}),url=URL.createObjectURL(blob),a=document.createElement("a");
    a.href=url;a.download="content-backup.json";document.body.appendChild(a);a.click();a.remove();
    setTimeout(()=>URL.revokeObjectURL(url),2000);
    byId("backup-status").textContent="Файл подготовлен к скачиванию. В нём только опубликованное учебное содержимое.";
  });
  const nav=[...document.querySelectorAll(".dash-sidebar nav a")];
  const mark=()=>{const hash=location.hash||"#overview";nav.forEach(a=>{if(a.getAttribute("href")===hash)a.setAttribute("aria-current","location");else a.removeAttribute("aria-current")})};
  window.addEventListener("hashchange",mark);mark();
  return ()=>window.removeEventListener("hashchange",mark);
}
