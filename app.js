"use strict";
const D=window.SITE_DATA, main=document.querySelector("#main");
const E=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const enc=encodeURIComponent, href=(...a)=>"#/"+a.map(enc).join("/"), link=(label,...a)=>'<a href="'+href(...a)+'">'+E(label)+'</a>';
let quiz=null;
const brand=D.site.brandTitle||D.site.author||D.site.title; document.querySelector("#brand-name").textContent=brand;document.title=brand;
function title(t,desc=""){return '<h1>'+E(t)+'</h1>'+(desc?'<p class="lead">'+E(desc)+'</p>':"")}
function btn(label,path,secondary=false){return '<a class="btn'+(secondary?' secondary':'')+'" href="'+path+'">'+E(label)+'</a>'}
function card(label,description,path,poster=""){const details='<div class="card-top"><h3>'+E(label)+'</h3><span aria-hidden="true" class="arrow">→</span></div><p class="muted small">'+E(description)+'</p>';return '<a class="card card-link'+(poster?' card-with-poster':'')+'" href="'+path+'">'+(poster?'<img class="card-poster" src="'+E(poster)+'" alt="" width="1672" height="941" decoding="async"><div class="card-details">'+details+'</div>':details)+'</a>'}
function coloringCard(m){
  if(!m.image)return card(m.title,m.description||"",href("materials","colorings",m.id));
  const size=m.width&&m.height?m.width+" × "+m.height:"";
  const meta=[m.pdf?"PDF · А4, альбомный · поля 5 мм":"",size,m.pdfSizeBytes?Math.round(m.pdfSizeBytes/1024)+" КБ":""].filter(Boolean).join(" · ");
  const src=E(m.image),titleText=E(m.title);
  const image='<img src="'+src+'" alt="'+titleText+'" width="'+E(m.width||1536)+'" height="'+E(m.height||1024)+'" loading="lazy" decoding="async">';
  const preview=m.pdf?'<a class="coloring-preview" href="'+E(m.pdf)+'" target="_blank" rel="noopener" aria-label="Открыть PDF: '+titleText+'">'+image+'</a>':'<div class="coloring-preview">'+image+'</div>';
  const pdf=m.pdf?'<a class="btn" href="'+E(m.pdf)+'" download="'+E(m.pdfFilename||m.title+".pdf")+'" aria-label="Скачать PDF: '+titleText+'">Скачать PDF</a>':'';
  return '<article class="card coloring-card">'+preview+'<div class="coloring-info"><h3>'+titleText+'</h3><p class="muted small">'+E(meta)+'</p><div class="coloring-actions">'+pdf+'</div></div></article>';
}
function grid(cards,classes=""){return '<div class="grid '+classes+'">'+cards.join("")+'</div>'}
function empty(text){return '<div class="empty">'+E(text)+'</div>'}
function crumbs(parts){return '<nav class="breadcrumb" aria-label="Ваш путь">'+link("Главная") + parts.map(([label,path])=>' <span aria-hidden="true">/</span> '+(path?'<a href="'+path+'">'+E(label)+'</a>':'<span aria-current="page">'+E(label)+'</span>')).join("")+'</nav>'}
function topic(id){return D.topics.find(t=>t.id===id)}
function listTopics(ts){return ts.length?'<div class="topic-list">'+ts.map(t=>'<a href="'+href("topic",t.id)+'"><span><strong>'+E(t.title)+'</strong><br><span class="muted small">'+E(t.domain)+'</span></span><span aria-hidden="true">→</span></a>').join("")+'</div>':empty("Материалы для этого раздела пока не добавлены.")}
function section(title,html){return '<section class="section"><h2>'+E(title)+'</h2>'+html+'</section>'}
function context(exam,grade){return grade?["exam",exam,"grade",grade]:["exam",exam]}
function examTopics(exam,grade){return D.topics.filter(t=>t.exams.includes(exam)&&(!grade||t.grades.includes(Number(grade))))}
function readRoute(){try{return location.hash.replace(/^#\/?/,"").split("/").filter(Boolean).map(decodeURIComponent)}catch{return []}}
function render(){
  const p=readRoute(), [page,a,b,c,d,e]=p;
  if(page!=="practice")quiz=null;
  // These sections are temporarily unpublished; keep their content and renderers for later.
  if(["trainers","library","products","teachers","account"].includes(page)){location.replace(href());return}
  if(!page){
    const tiles=[
      ["ОГЭ",href("exam","oge")],
      ["ЕГЭ",href("exam","ege")],
      ["ВПР",href("exam","vpr")],
      ["Игры",href("games")],
      ["Школьный курс",href("school")],
      ["Об авторе",href("about")],
      ["Дополнительные материалы",href("materials")]
    ];
    main.innerHTML='<nav class="home-grid" aria-label="Разделы сайта">'+tiles.map(([label,path])=>'<a class="home-tile" href="'+path+'"><span>'+E(label)+'</span><span class="home-arrow" aria-hidden="true">→</span></a>').join("")+'</nav>';
  }else if(page==="exam"&&D.exams[a]){renderExam(a,b,c,d,e)}
  else if(page==="trainers"){renderTrainers()}
  else if(page==="games"){main.innerHTML=crumbs([["Игры",null]])+title("Игры")+grid([card("Букводозер","Одиночная тренировка и дуэль: составь слово или вставь букву. Сенсорное управление в одиночной игре, клавиатура в обоих режимах.","games/buldozer/index.html?v=githubrestore1","games/buldozer/poster.webp"),card("Шутер: Спряжения","Определи спряжение глаголов и причастий: избегай чужих слов, собирай свои. Клавиатура и мышь.","games/shooter/index.html?v=3","games/shooter/poster.webp"),card("Comma Wars! — Дуэль запятыми","Расставляй запятые, отправляй войска и сражайся с другом или ботом.","games/comma-wars/index.html?v=4","games/comma-wars/poster_with_text.webp"),card("5 Keys to Escape","Пройди пять уровней, собери ключи и найди выход. Сенсорное управление и клавиатура.","games/escape/index.html?v=7","games/escape/poster.webp"),card("Square Jump","Прыгай по платформам как можно выше, используй пружины и отскакивай от врагов сверху. Сенсорное управление, наклон телефона или клавиатура.","games/square-jump/index.html?v=wrap-stomp-1","games/square-jump/poster.webp")])}
  else if(page==="school"){const grades=[5,6,7,8,9,10,11];main.innerHTML=crumbs([["Школьный курс",a?href("school"):null],...(a?[[a+" класс",null]]:[])])+title(a?a+" класс":"Школьный курс",a?"Выберите учебную тему.":"Выберите класс.")+(a?listTopics(D.topics.filter(t=>t.grades.includes(Number(a)))):grid(grades.map(g=>card(g+" класс","Теория и практика",href("school",g))),"three"))}
  else if(page==="topic"&&topic(a)){renderTopic(topic(a),b)}
  else if(page==="practice"){renderPractice(a,b,c)}
  else if(page==="teachers"||page==="products"){const isTeacher=page==="teachers", items=isTeacher?D.materials.filter(m=>m.audience==="teachers"):D.products;main.innerHTML=crumbs([[isTeacher?"Учителям":"Мои продукты",a?href(page):null],...(a?[[items.find(x=>x.id===a)?.title||"Материал",null]]:[])])+title(a?(items.find(x=>x.id===a)?.title||"Материал"):(isTeacher?"Учителям":"Мои продукты"),a?"":isTeacher?"Методические разработки и учебные материалы.":"Авторские курсы, пособия и интерактивные разработки.")+(a?('<article class="panel prewrap content">'+E(items.find(x=>x.id===a)?.body||"Материал не найден.")+'</article>'):items.length?grid(items.map(m=>card(m.title,m.description||m.category||"",href(page,m.id)))):empty("Этот раздел пока не наполнен. Авторские материалы появятся здесь после публикации."))}
  else if(page==="materials"){
    const items=(D.materials||[]).filter(m=>m.audience==="additional");
    const colorings=items.filter(m=>m.category==="Раскраски");
    const other=items.filter(m=>m.category!=="Раскраски");
    if(a==="colorings"){
      const item=b?colorings.find(m=>m.id===b):null;
      const path=[["Дополнительные материалы",href("materials")],["Раскраски",b?href("materials","colorings"):null]];
      if(b)main.innerHTML=crumbs([...path,[item?.title||"Материал",null]])+title(item?.title||"Материал не найден")+(item?item.image?grid([coloringCard(item)],"coloring-grid"):'<article class="panel prewrap content">'+E(item.body||"")+'</article>':empty("Материал не найден."));
      else main.innerHTML=crumbs(path)+title("Раскраски")+(colorings.length?'<div class="row" style="margin-bottom:16px"><a class="btn" href="materials/colorings/all-colorings.pdf?v=a4-5mm-1" download="Все раскраски.pdf">Скачать все раскраски одним PDF</a></div>'+grid(colorings.map(coloringCard),"coloring-grid"):empty("Раскраски пока не добавлены."));
    }else if(a){
      const item=other.find(m=>m.id===a);
      main.innerHTML=crumbs([["Дополнительные материалы",href("materials")],[item?.title||"Материал",null]])+title(item?.title||"Материал не найден")+(item?'<article class="panel prewrap content">'+E(item.body||"")+'</article>':empty("Материал не найден."));
    }else{
      main.innerHTML=crumbs([["Дополнительные материалы",null]])+title("Дополнительные материалы")+grid([card("Раскраски","",href("materials","colorings")),...other.map(m=>card(m.title,m.description||m.category||"",href("materials",m.id)))]);
    }
  }
  else if(page==="about"){main.innerHTML=crumbs([["Об авторе",null]])+title("Об авторе")+'<div class="panel content">'+(D.site.author?'<h2>'+E(D.site.author)+'</h2>':'<p class="muted">Имя автора будет добавлено после согласования.</p>')+'<p>Персональный образовательный ресурс по русскому языку. Учебные материалы и продукты будут публиковаться здесь.</p><a class="btn secondary" href="https://t.me/aivasteach" target="_blank" rel="noopener noreferrer" style="gap:8px"><svg aria-hidden="true" focusable="false" width="25" height="25" viewBox="0 0 24 24" style="flex:none"><circle cx="12" cy="12" r="12" fill="#229ED9"/><path fill="#fff" d="M5.2 11.6l12.6-4.9c.6-.2 1.1.1.9.9l-2.1 10c-.2.7-.5.9-1.1.5l-3.3-2.4-1.6 1.5c-.2.2-.3.3-.6.3l.2-3.4 6.1-5.5c.3-.2-.1-.4-.4-.2l-7.5 4.7-3.2-1c-.7-.2-.7-.6 0-.9z"/></svg>Telegram-канал</a></div>'}
  else if(page==="account"){renderAccount()}
  else{main.innerHTML=title("Раздел не найден")+btn("На главную",href())}
  main.focus({preventScroll:true});window.scrollTo(0,0);
}
const egePublished={
      "12":{label:"Правописание личных окончаний глаголов и суффиксов причастий",trainers:[{title:"Тренажёр 1223",description:"20 заданий на правописание личных окончаний глаголов и суффиксов причастий.",path:"ege/12/trainer-1223.html"}]},
      "13":{label:"НЕ и НИ с частями речи",theory:{title:"Теория",description:"Алгоритм выполнения, правила написания НЕ и НИ и сложные случаи.",path:"ege/13/theory.html"},trainers:[{title:"Тренажёр 13.1",description:"5 заданий на слитное и раздельное написание НЕ.",path:"ege/13/trainer-13-1.html"},{title:"Тренажёр 13.2",description:"36 заданий на слитное и раздельное написание НЕ и НИ.",path:"ege/13/trainer-13-2.html"}]}
    };
function renderExam(id,b,c,d,e){
  const ex=D.exams[id];let grade=id==="vpr"&&b==="grade"?c:null;
  let mode=grade?d:b, year=grade?e:c;
  const root=context(id,grade), base=href(...root), cr=[[ex.title,mode||grade?href("exam",id):null]];
  if(grade)cr.push([grade+" класс",mode?base:null]);
  if(id==="vpr"&&!grade){main.innerHTML=crumbs(cr)+title("ВПР","Выберите класс для тематической подготовки.")+grid([4,5,6,7,8,9,10,11].map(g=>card(g+" класс","Учебные темы",href("exam","vpr","grade",g))),"three")+'<p class="note small">Это выбор учебных материалов по классу, а не утверждённый перечень участников ВПР конкретного года.</p>';return}
  if(!mode){
    const cards=[card("Задания по номерам",id==="ege"?"Тренажёры по заданиям ЕГЭ":"Экзаменационные модели по годам",href(...root,"numbers")),card("Тематическая практика","Упражнения по правилам русского языка",href(...root,"topics")),card("Пробные варианты","Тренировочная подборка из общего банка",href(...root,"variants"))];
    if(id==="ege")cards.splice(1,0,card("Теория","Правила и алгоритмы выполнения заданий ЕГЭ",href(...root,"theory")));
    if(id==="oge")cards.push(card("Изложение","Алгоритмы, тексты и аудиоматериалы",href(...root,"presentation")));
    if(id!=="vpr")cards.push(card("Сочинение","Критерии, структура и практика",href(...root,"essay")));
    cards.push(card("Материалы "+ex.title,"Официальные документы",href(...root,"docs")));
    main.innerHTML=crumbs(cr)+title("Подготовка к "+ex.title+(grade?" · "+grade+" класс":""),"Выберите направление подготовки.")+grid(cards,"three");return;
  }
  const names={theory:"Теория",topics:"Тематическая практика",numbers:"Задания по номерам",variants:"Пробные варианты",essay:"Сочинение",presentation:"Изложение",docs:"Материалы "+ex.title};
  const pageTitle=names[mode]||"Подготовка";const ts=examTopics(id,grade);let body="";
  if(mode==="theory"&&id==="ege"){
    const entries=Object.entries(egePublished).filter(([,entry])=>entry.theory);
    body=entries.length?grid(entries.map(([n,entry])=>card("Задание "+n,entry.label,entry.theory.path)),"three"):empty("Теория пока не добавлена.");
  }else if(mode==="topics")body=listTopics(ts);
  else if(mode==="numbers"){
    const published=id==="ege"?egePublished:{};
    const numbers=Object.keys(published);
    if(year&&Object.hasOwn(published,year)){
      main.innerHTML=crumbs([...cr,[pageTitle,href(...root,"numbers")],[year,null]])+title("Задание "+year)+grid(published[year].trainers.map(t=>card(t.title,t.description,t.path)));
      return;
    }
    const numberCards=numbers.length?grid(numbers.map(n=>card(n,published[n].label,href(...root,"numbers",n))),"three"):"";
    const models=ex.numberModels[grade||"all"]||{},years=Object.keys(models).sort().reverse();
    if(!years.length)body=numberCards||empty("Связи с номерами заданий ещё не внесены. Их добавим по официальной спецификации нужного года. Пока можно подготовиться по темам.")+'<div class="row section">'+btn("К темам",href(...root,"topics"))+'<a class="btn secondary" href="'+E(ex.official)+'" target="_blank" rel="noopener noreferrer">Официальные материалы</a></div>';
    else{const current=models[year]||models[years[0]];body=numberCards+'<div class="tabs">'+years.map(y=>'<a href="'+href(...root,"numbers",y)+'" class="'+(current===models[y]?"active":"")+'">'+E(y)+'</a>').join("")+'</div><div class="topic-list">'+Object.entries(current).map(([n,ids])=>'<div class="panel"><h3>Задание '+E(n)+'</h3>'+listTopics(ids.map(topic).filter(Boolean))+'</div>').join("")+'</div>'}
  }else if(mode==="variants")body='<div class="panel"><h3>Тренировочная подборка</h3><p>Задания из общей базы. Это не полный официальный экзаменационный вариант; номера, время и критерии экзамена не имитируются.</p>'+ (ts.length?'<div class="row">'+btn("С объяснениями",href("practice","exam-"+id+(grade?"-"+grade:""),"learning"))+btn("Проверка в конце",href("practice","exam-"+id+(grade?"-"+grade:""),"test"),true)+'</div>':empty("Пока нет заданий для выбранного класса."))+'</div>';
  else if(mode==="docs")body='<div class="panel"><p>Структуру, номера заданий и критерии необходимо сверять с документами соответствующего года.</p><a class="btn secondary" target="_blank" rel="noopener noreferrer" href="'+E(ex.official)+'">Официальный источник ↗</a></div>';
  else{const materials=D.materials.filter(m=>m.audience==="students"&&m.exam===id&&m.category===mode);body=materials.length?materials.map(m=>'<article class="panel content"><h2>'+E(m.title)+'</h2><p class="prewrap">'+E(m.body)+'</p></article>').join(""):empty("Авторские материалы для этого раздела пока не опубликованы.")}
  main.innerHTML=crumbs([...cr,[pageTitle,null]])+title(pageTitle)+body;
}
function renderTrainers(){main.innerHTML=crumbs([["Тренажёры",null]])+title("Тренажёры","Выберите тему для практики с объяснениями.")+'<div class="panel"><label class="field">Найти тему<input id="search" placeholder="Например, приставки" type="search"></label><label class="field">Раздел<select id="domain"><option value="">Все разделы</option>'+D.domains.map(x=>'<option>'+E(x)+'</option>').join("")+'</select></label></div><div id="library-list" class="section"></div>';
  const search=document.querySelector("#search"),domain=document.querySelector("#domain"),out=document.querySelector("#library-list");
  const update=()=>{const q=search.value.toLocaleLowerCase("ru").trim();let items=D.topics.filter(t=>(!domain.value||t.domain===domain.value)&&([t.title,t.domain,t.intro].join(" ").toLocaleLowerCase("ru").includes(q)));out.innerHTML=items.length?'<div class="topic-list">'+items.map(t=>'<a href="'+href("practice",t.id,"learning")+'"><span><strong>'+E(t.title)+'</strong><br><span class="small muted">'+E(t.domain)+'</span></span><span aria-hidden="true">→</span></a>').join("")+'</div>':empty("Подходящих тем пока нет.")};
  search.addEventListener("input",update);domain.addEventListener("change",update);update();
}
function renderTopic(t,tab){tab=["theory","examples","practice"].includes(tab)?tab:"theory";
  const tabs=[["theory","Теория"],["examples","Разбор"],["practice","Практика"]];
  let body=tab==="theory"?'<div class="panel content"><h2>Правило</h2><p class="prewrap">'+E(t.theory)+'</p><h2>Алгоритм</h2><p class="prewrap">'+E(t.algorithm)+'</p></div>':tab==="examples"?'<div class="panel content"><h2>Примеры</h2><p class="prewrap">'+E(t.examples)+'</p><h2>Типичные ошибки</h2><p class="prewrap">'+E(t.errors)+'</p></div>':'<div class="panel"><p>Доступно заданий: '+D.tasks.filter(x=>x.topicId===t.id).length+'</p><div class="row">'+btn("Начать тренировку",href("practice",t.id,"learning"))+btn("Проверка в конце",href("practice",t.id,"test"),true)+'</div></div>';
  main.innerHTML=crumbs([["Школьный курс",href("school")],[t.title,null]])+title(t.title,t.intro)+'<div class="tabs" aria-label="Учебный модуль">'+tabs.map(([k,l])=>'<a class="'+(k===tab?'active':'')+'" href="'+href("topic",t.id,k)+'">'+l+'</a>').join("")+'</div>'+body;
}
function chooseTasks(key){if(key.startsWith("exam-")){const [,ex,grade]=key.split("-");const ids=new Set(examTopics(ex,grade).map(x=>x.id));return D.tasks.filter(t=>ids.has(t.topicId))}return D.tasks.filter(x=>x.topicId===key)}
function normalize(x){return String(x??"").toLocaleLowerCase("ru").trim().replace(/\s+/g," ")}
function correct(task,value){if(task.type==="multi"){return Array.isArray(value)&&value.length===task.answer.length&&task.answer.every(x=>value.includes(String(x)))}if(task.type==="gaps")return Array.isArray(value)&&value.length===task.answer.length&&task.answer.every((x,i)=>normalize(x)===normalize(value[i]));return normalize(value)===normalize(task.answer)}
function answerText(t){if(t.type==="single"||t.type==="multi"){return (Array.isArray(t.answer)?t.answer:[t.answer]).map(x=>t.options[Number(x)-1]).join("; ")}return Array.isArray(t.answer)?t.answer.join(", "):t.answer}
function userAnswerText(t,v){if(t.type==="single"||t.type==="multi"){return (Array.isArray(v)?v:[v]).map(x=>t.options[Number(x)-1]).join("; ")}return Array.isArray(v)?v.join(", "):v}
function renderPractice(key,mode,extra){
  mode=mode==="test"?"test":"learning"; if(!key){main.innerHTML=title("Практика")+btn("Выбрать тему",href("school"));return}
  const [,exam,grade]=key.split("-");
  const examPractice=key.startsWith("exam-")&&D.exams[exam];
  const returnPath=examPractice?href(...context(exam,grade),"variants"):topic(key)?href("topic",key,"practice"):href("school");
  const parentCrumb=examPractice?[D.exams[exam].title,href(...context(exam,grade))]:["Школьный курс",href("school")];
  const pool=chooseTasks(key).filter(x=>["single","multi","input","gaps"].includes(x.type)); if(!pool.length){main.innerHTML=crumbs([parentCrumb])+title("Практика")+empty("В этом разделе пока нет автоматически проверяемых заданий.")+btn("Назад",returnPath);return}
  if(!quiz||quiz.key!==key||quiz.mode!==mode){quiz={key,mode,pool,i:0,answers:[],checked:false}}
  const q=quiz,titleText=topic(key)?.title||"Тренировочная подборка",back=returnPath;
  const header=crumbs([parentCrumb,[titleText,null]])+title(titleText,mode==="test"?"Проверка в конце · без сохранения результата":"Тренировка с объяснениями");
  if(q.i>=pool.length){
    const good=q.answers.filter(x=>x.ok).length;main.innerHTML=header+'<div class="panel"><h2>Результат: '+good+' из '+pool.length+'</h2><p>Правильных ответов: '+Math.round(good/pool.length*100)+'%. Результат не сохраняется после выхода.</p><div class="row"><button id="restart" class="btn">Пройти заново</button>'+btn("Назад",back,true)+'</div></div>'+section("Разбор ответов",q.answers.map((x,i)=>'<div class="panel compact"><h3>'+(i+1)+'. '+E(x.task.prompt)+'</h3><p><strong>'+(x.ok?"Верно":"Неверно")+'</strong> · Ваш ответ: '+E(userAnswerText(x.task,x.value))+'</p><p>Правильный ответ: '+E(answerText(x.task))+'</p><p class="prewrap">'+E(x.task.explanation)+'</p>'+link("Повторить правило","topic",x.task.topicId)+'</div>').join('<div style="height:10px"></div>'));
    document.querySelector("#restart").onclick=()=>{quiz=null;renderPractice(key,mode);window.scrollTo(0,0)};return;
  }
  const t=pool[q.i], old=q.checked?q.answers[q.i]:null;
  let fields="";
  if(t.type==="single"||t.type==="multi")fields=t.options.map((x,i)=>{const v=String(i+1),yes=old&&(Array.isArray(old.value)?old.value.includes(v):old.value===v), expected=old&&(Array.isArray(t.answer)?t.answer.includes(v):t.answer===v);return '<label class="choice'+(expected?' correct':yes&&!expected?' wrong':'')+'"><input type="'+(t.type==="single"?'radio':'checkbox')+'" name="option" value="'+v+'" '+(yes?'checked ':'')+(old?'disabled':'')+'><span>'+E(x)+'</span></label>'}).join("");
  else if(t.type==="gaps")fields=t.items.map((x,i)=>'<label class="field">'+E(x)+'<input name="gap" required autocomplete="off" value="'+E(old?.value[i]||"")+'" '+(old?'disabled':'')+'></label>').join("");
  else fields='<label class="field">Ваш ответ<input name="answer" required autocomplete="off" value="'+E(old?.value||"")+'" '+(old?'disabled':'')+'></label>';
  main.innerHTML=header+'<div class="panel content"><div class="row" style="justify-content:space-between"><span class="muted small">Задание '+(q.i+1)+' из '+pool.length+'</span><span class="muted small">'+E(topic(t.topicId)?.domain||"")+'</span></div><div class="progress"><span style="width:'+((q.i+1)/pool.length*100)+'%"></span></div><form id="exercise"><fieldset><legend>'+E(t.prompt)+'</legend>'+fields+'</fieldset><p id="validation" class="danger small" role="alert"></p>'+(!old?'<button class="btn" type="submit">'+(mode==="test"?"Далее":"Проверить ответ")+'</button>':'')+'</form>'+(old?'<div class="status '+(old.ok?'ok':'bad')+'" role="status"><h3>'+(old.ok?"Верно!":"Ответ неверный")+'</h3><p>Правильный ответ: <strong>'+E(answerText(t))+'</strong></p><p class="prewrap">'+E(t.explanation)+'</p></div><div class="row section" style="margin-top:16px"><button class="btn" id="next">'+(q.i===pool.length-1?"Посмотреть результат":"Следующее задание")+'</button>'+'</div><details class="section" style="margin-top:12px"><summary>Повторить правило</summary><p class="prewrap">'+E(topic(t.topicId)?.theory||"")+'</p></details>':'')+'</div>';
  const form=document.querySelector("#exercise");
  if(!old)form.onsubmit=event=>{event.preventDefault();const fd=new FormData(form);let v=t.type==="single"?fd.get("option"):t.type==="multi"?fd.getAll("option"):t.type==="gaps"?fd.getAll("gap"):fd.get("answer");if(!v||(Array.isArray(v)?!v.length||v.some(x=>!String(x).trim()):!String(v).trim())){document.querySelector("#validation").textContent="Введите или выберите ответ.";return}q.answers.push({task:t,value:v,ok:correct(t,v)});if(mode==="learning"){q.checked=true}else q.i++;renderPractice(key,mode);window.scrollTo(0,0)};
  if(old)document.querySelector("#next").onclick=()=>{q.i++;q.checked=false;renderPractice(key,mode);window.scrollTo(0,0)};
}
function renderAccount(){main.innerHTML=crumbs([["Личный кабинет",null]])+title("Личный кабинет","Регистрация будет добровольной. Все учебные материалы доступны без аккаунта.")+'<div class="split"><div class="panel content"><h2>Вход и регистрация</h2><p>Подключение аккаунтов запланировано. Пока сайт не отправляет и не сохраняет личные данные, пароли и статистику.</p><fieldset disabled><label class="field">Логин<input autocomplete="off" placeholder="После подключения"></label><label class="field">Пароль<input type="password" placeholder="После подключения"></label><label class="field">ФИО (необязательно)<input placeholder="После подключения"></label><label class="field">Класс<select><option>Выберите класс</option></select></label><label class="field">Город (необязательно)<input placeholder="После подключения"></label><button class="btn" disabled>Создать аккаунт</button></fieldset></div><div class="panel"><h2>Для зарегистрированных пользователей</h2><ul><li>История выполненных заданий</li><li>Результаты тренировок</li><li>Статистика по учебным темам</li><li>Работа над ошибками</li></ul><p class="note small">Эти функции появятся после подключения защищённого серверного сервиса. Сейчас доступны тренировочные результаты в рамках открытой страницы.</p>'+btn("Продолжить без регистрации",href(),true)+'</div></div><p class="small" style="margin-top:24px"><a href="https://russian-language.tatnet.app/">Кабинет автора</a></p>'}
document.querySelector(".skip").addEventListener("click",event=>{event.preventDefault();main.focus();main.scrollIntoView()});
window.addEventListener("hashchange",render);render();

