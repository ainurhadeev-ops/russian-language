"use strict";
const D=window.SITE_DATA, main=document.querySelector("#main"), navigation=document.querySelector("#navigation");
const E=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const enc=encodeURIComponent, href=(...a)=>"#/"+a.map(enc).join("/"), link=(label,...a)=>'<a href="'+href(...a)+'">'+E(label)+'</a>';
const nav=[["ОГЭ","exam","oge"],["ЕГЭ","exam","ege"],["ВПР","exam","vpr"],["Школьный курс","school"],["Справочник","library"],["Игры","games"],["Учителям","teachers"],["Мои продукты","products"],["Об авторе","about"],["Войти","account"]];
let quiz=null;
const brand=D.site.author||D.site.title; document.querySelector("#brand-name").textContent=brand;document.title=brand+" — русский язык";
function title(t,desc=""){return '<h1>'+E(t)+'</h1>'+(desc?'<p class="lead">'+E(desc)+'</p>':"")}
function btn(label,path,secondary=false){return '<a class="btn'+(secondary?' secondary':'')+'" href="'+path+'">'+E(label)+'</a>'}
function card(label,description,path){return '<a class="card card-link" href="'+path+'"><div class="card-top"><h3>'+E(label)+'</h3><span aria-hidden="true" class="arrow">→</span></div><p class="muted small">'+E(description)+'</p></a>'}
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
  navigation.innerHTML=nav.map(([l,...path])=>'<a href="'+href(...path)+'"'+(path.every((x,i)=>x===p[i])?' aria-current="page"':'')+'>'+E(l)+'</a>').join("");
  navigation.classList.remove("open");document.querySelector("#menu-button").setAttribute("aria-expanded","false");
  if(page!=="practice")quiz=null;
  if(!page){main.innerHTML=title(brand===D.site.title?D.site.title:brand,D.site.subtitle)+
    '<section class="section" style="margin-top:22px"><h2>Подготовка к экзаменам и ВПР</h2><div class="exam-grid">'+Object.entries(D.exams).map(([k,x])=>'<a class="exam-card" href="'+href("exam",k)+'"><small>'+E(x.caption)+'</small><strong>'+E(x.title)+'</strong><span class="arrow" aria-hidden="true">→</span></a>').join("")+'</div></section>'+
    section("Учебные материалы",grid([card("Школьный курс","Материалы по классам",href("school")),card("Тренажёры","Практика с объяснением каждого ответа",href("trainers")),card("Справочник","Правила, алгоритмы и примеры",href("library")),card("Игры","Учебные игры по русскому языку",href("games"))],"four"))+
    section("Авторские разработки",grid([card("Мои продукты","Курсы, пособия и интерактивные продукты",href("products")),card("Учителям","Методические материалы и разработки",href("teachers")),card("Об авторе","Информация о преподавателе",href("about"))],"three"))+
    section("Личный кабинет",'<div class="panel"><h3>Учитесь без регистрации</h3><p class="muted">В дальнейшем личный кабинет позволит сохранять результаты. Сейчас задания доступны всем без сохранения истории.</p>'+btn("Подробнее",href("account"),true)+'</div>');
  }else if(page==="exam"&&D.exams[a]){renderExam(a,b,c,d,e)}
  else if(page==="library"||page==="trainers"){renderLibrary(page)}
  else if(page==="games"){main.innerHTML=crumbs([["Игры",null]])+title("Игры","Учебные игры по русскому языку.")+grid([card("Бульдозер-словесник","Одиночная тренировка и дуэль: составь слово или вставь букву. Управление клавиатурой.","games/buldozer/index.html?v=5"),card("Шутер: Спряжения","Определи спряжение глаголов и причастий: избегай чужих слов, собирай свои. Клавиатура и мышь.","games/shooter/index.html?v=1"),card("Comma Wars! — Дуэль запятыми","Расставляй запятые, отправляй войска и сражайся с другом или ботом.","games/comma-wars/index.html?v=1")])}
  else if(page==="school"){const grades=[5,6,7,8,9,10,11];main.innerHTML=crumbs([["Школьный курс",a?href("school"):null],...(a?[[a+" класс",null]]:[])])+title(a?a+" класс":"Школьный курс",a?"Выберите учебную тему.":"Выберите класс.")+(a?listTopics(D.topics.filter(t=>t.grades.includes(Number(a)))):grid(grades.map(g=>card(g+" класс","Теория и практика",href("school",g))),"three"))}
  else if(page==="topic"&&topic(a)){renderTopic(topic(a),b)}
  else if(page==="practice"){renderPractice(a,b,c)}
  else if(page==="teachers"||page==="products"){const isTeacher=page==="teachers", items=isTeacher?D.materials.filter(m=>m.audience==="teachers"):D.products;main.innerHTML=crumbs([[isTeacher?"Учителям":"Мои продукты",a?href(page):null],...(a?[[items.find(x=>x.id===a)?.title||"Материал",null]]:[])])+title(a?(items.find(x=>x.id===a)?.title||"Материал"):(isTeacher?"Учителям":"Мои продукты"),a?"":isTeacher?"Методические разработки и учебные материалы.":"Авторские курсы, пособия и интерактивные разработки.")+(a?('<article class="panel prewrap content">'+E(items.find(x=>x.id===a)?.body||"Материал не найден.")+'</article>'):items.length?grid(items.map(m=>card(m.title,m.description||m.category||"",href(page,m.id)))):empty("Этот раздел пока не наполнен. Авторские материалы появятся здесь после публикации."))}
  else if(page==="about"){main.innerHTML=crumbs([["Об авторе",null]])+title("Об авторе")+'<div class="panel content">'+(D.site.author?'<h2>'+E(D.site.author)+'</h2>':'<p class="muted">Имя автора будет добавлено после согласования.</p>')+'<p>Персональный образовательный ресурс по русскому языку. Учебные материалы и продукты будут публиковаться здесь.</p></div>'}
  else if(page==="account"){renderAccount()}
  else{main.innerHTML=title("Раздел не найден")+btn("На главную",href())}
  main.focus({preventScroll:true});window.scrollTo(0,0);
}
function renderExam(id,b,c,d,e){
  const ex=D.exams[id];let grade=id==="vpr"&&b==="grade"?c:null;
  let mode=grade?d:b, year=grade?e:c;
  const root=context(id,grade), base=href(...root), cr=[[ex.title,mode||grade?href("exam",id):null]];
  if(grade)cr.push([grade+" класс",mode?base:null]);
  if(id==="vpr"&&!grade){main.innerHTML=crumbs(cr)+title("ВПР","Выберите класс для тематической подготовки.")+grid([4,5,6,7,8,9,10,11].map(g=>card(g+" класс","Учебные темы",href("exam","vpr","grade",g))),"three")+'<p class="note small">Это выбор учебных материалов по классу, а не утверждённый перечень участников ВПР конкретного года.</p>';return}
  if(!mode){
    const cards=[card("Задания по номерам","Экзаменационные модели по годам",href(...root,"numbers")),card("Тематическая практика","Упражнения по правилам русского языка",href(...root,"topics")),card("Пробные варианты","Тренировочная подборка из общего банка",href(...root,"variants"))];
    if(id==="oge")cards.push(card("Изложение","Алгоритмы, тексты и аудиоматериалы",href(...root,"presentation")));
    if(id!=="vpr")cards.push(card("Сочинение","Критерии, структура и практика",href(...root,"essay")));
    cards.push(card("Материалы "+ex.title,"Официальные документы",href(...root,"docs")));
    main.innerHTML=crumbs(cr)+title("Подготовка к "+ex.title+(grade?" · "+grade+" класс":""),"Выберите направление подготовки.")+grid(cards,"three");return;
  }
  const names={topics:"Тематическая практика",numbers:"Задания по номерам",variants:"Пробные варианты",essay:"Сочинение",presentation:"Изложение",docs:"Материалы "+ex.title};
  const pageTitle=names[mode]||"Подготовка";const ts=examTopics(id,grade);let body="";
  if(mode==="topics")body=listTopics(ts);
  else if(mode==="numbers"){
    const models=ex.numberModels[grade||"all"]||{},years=Object.keys(models).sort().reverse();
    if(!years.length)body=empty("Связи с номерами заданий ещё не внесены. Их добавим по официальной спецификации нужного года. Пока можно подготовиться по темам.")+'<div class="row section">'+btn("К темам",href(...root,"topics"))+'<a class="btn secondary" href="'+E(ex.official)+'" target="_blank" rel="noopener noreferrer">Официальные материалы</a></div>';
    else{const current=models[year]||models[years[0]];body='<div class="tabs">'+years.map(y=>'<a href="'+href(...root,"numbers",y)+'" class="'+(current===models[y]?"active":"")+'">'+E(y)+'</a>').join("")+'</div><div class="topic-list">'+Object.entries(current).map(([n,ids])=>'<div class="panel"><h3>Задание '+E(n)+'</h3>'+listTopics(ids.map(topic).filter(Boolean))+'</div>').join("")+'</div>'}
  }else if(mode==="variants")body='<div class="panel"><h3>Тренировочная подборка</h3><p>Задания из общей базы. Это не полный официальный экзаменационный вариант; номера, время и критерии экзамена не имитируются.</p>'+ (ts.length?'<div class="row">'+btn("С объяснениями",href("practice","exam-"+id+(grade?"-"+grade:""),"learning"))+btn("Проверка в конце",href("practice","exam-"+id+(grade?"-"+grade:""),"test"),true)+'</div>':empty("Пока нет заданий для выбранного класса."))+'</div>';
  else if(mode==="docs")body='<div class="panel"><p>Структуру, номера заданий и критерии необходимо сверять с документами соответствующего года.</p><a class="btn secondary" target="_blank" rel="noopener noreferrer" href="'+E(ex.official)+'">Официальный источник ↗</a></div>';
  else{const materials=D.materials.filter(m=>m.audience==="students"&&m.exam===id&&m.category===mode);body=materials.length?materials.map(m=>'<article class="panel content"><h2>'+E(m.title)+'</h2><p class="prewrap">'+E(m.body)+'</p></article>').join(""):empty("Авторские материалы для этого раздела пока не опубликованы.")}
  main.innerHTML=crumbs([...cr,[pageTitle,null]])+title(pageTitle)+body;
}
function renderLibrary(page){let isTrainer=page==="trainers";main.innerHTML=crumbs([[isTrainer?"Тренажёры":"Справочник",null]])+title(isTrainer?"Тренажёры":"Справочник",isTrainer?"Выберите тему для практики с объяснениями.":"Единая база правил и учебных тем.")+'<div class="panel"><label class="field">Найти тему<input id="search" placeholder="Например, приставки" type="search"></label><label class="field">Раздел<select id="domain"><option value="">Все разделы</option>'+D.domains.map(x=>'<option>'+E(x)+'</option>').join("")+'</select></label></div><div id="library-list" class="section"></div>';
  const search=document.querySelector("#search"),domain=document.querySelector("#domain"),out=document.querySelector("#library-list");
  const update=()=>{const q=search.value.toLocaleLowerCase("ru").trim();let items=D.topics.filter(t=>(!domain.value||t.domain===domain.value)&&([t.title,t.domain,t.intro].join(" ").toLocaleLowerCase("ru").includes(q)));out.innerHTML=items.length?'<div class="topic-list">'+items.map(t=>'<a href="'+(isTrainer?href("practice",t.id,"learning"):href("topic",t.id))+'"><span><strong>'+E(t.title)+'</strong><br><span class="small muted">'+E(t.domain)+'</span></span><span aria-hidden="true">→</span></a>').join("")+'</div>':empty("Подходящих тем пока нет.")};
  search.addEventListener("input",update);domain.addEventListener("change",update);update();
}
function renderTopic(t,tab){tab=["theory","examples","practice"].includes(tab)?tab:"theory";
  const tabs=[["theory","Теория"],["examples","Разбор"],["practice","Практика"]];
  let body=tab==="theory"?'<div class="panel content"><h2>Правило</h2><p class="prewrap">'+E(t.theory)+'</p><h2>Алгоритм</h2><p class="prewrap">'+E(t.algorithm)+'</p></div>':tab==="examples"?'<div class="panel content"><h2>Примеры</h2><p class="prewrap">'+E(t.examples)+'</p><h2>Типичные ошибки</h2><p class="prewrap">'+E(t.errors)+'</p></div>':'<div class="panel"><p>Доступно заданий: '+D.tasks.filter(x=>x.topicId===t.id).length+'</p><div class="row">'+btn("Начать тренировку",href("practice",t.id,"learning"))+btn("Проверка в конце",href("practice",t.id,"test"),true)+'</div></div>';
  main.innerHTML=crumbs([["Справочник",href("library")],[t.title,null]])+title(t.title,t.intro)+'<div class="tabs" aria-label="Учебный модуль">'+tabs.map(([k,l])=>'<a class="'+(k===tab?'active':'')+'" href="'+href("topic",t.id,k)+'">'+l+'</a>').join("")+'</div>'+body;
}
function chooseTasks(key){if(key.startsWith("exam-")){const [,ex,grade]=key.split("-");const ids=new Set(examTopics(ex,grade).map(x=>x.id));return D.tasks.filter(t=>ids.has(t.topicId))}return D.tasks.filter(x=>x.topicId===key)}
function normalize(x){return String(x??"").toLocaleLowerCase("ru").trim().replace(/\s+/g," ")}
function correct(task,value){if(task.type==="multi"){return Array.isArray(value)&&value.length===task.answer.length&&task.answer.every(x=>value.includes(String(x)))}if(task.type==="gaps")return Array.isArray(value)&&value.length===task.answer.length&&task.answer.every((x,i)=>normalize(x)===normalize(value[i]));return normalize(value)===normalize(task.answer)}
function answerText(t){if(t.type==="single"||t.type==="multi"){return (Array.isArray(t.answer)?t.answer:[t.answer]).map(x=>t.options[Number(x)-1]).join("; ")}return Array.isArray(t.answer)?t.answer.join(", "):t.answer}
function userAnswerText(t,v){if(t.type==="single"||t.type==="multi"){return (Array.isArray(v)?v:[v]).map(x=>t.options[Number(x)-1]).join("; ")}return Array.isArray(v)?v.join(", "):v}
function renderPractice(key,mode,extra){
  mode=mode==="test"?"test":"learning"; if(!key){main.innerHTML=title("Тренажёр")+btn("Выбрать тему",href("trainers"));return}
  const pool=chooseTasks(key).filter(x=>["single","multi","input","gaps"].includes(x.type)); if(!pool.length){main.innerHTML=crumbs([["Тренажёры",href("trainers")]])+title("Практика")+empty("В этом разделе пока нет автоматически проверяемых заданий.")+btn("К тренажёрам",href("trainers"));return}
  if(!quiz||quiz.key!==key||quiz.mode!==mode){quiz={key,mode,pool,i:0,answers:[],checked:false}}
  const q=quiz,titleText=topic(key)?.title||"Тренировочная подборка",back=topic(key)?href("topic",key,"practice"):href("trainers");
  const header=crumbs([["Тренажёры",href("trainers")],[titleText,null]])+title(titleText,mode==="test"?"Проверка в конце · без сохранения результата":"Тренировка с объяснениями");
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
document.querySelector("#menu-button").addEventListener("click",()=>{const open=navigation.classList.toggle("open");document.querySelector("#menu-button").setAttribute("aria-expanded",String(open))});
document.querySelector(".skip").addEventListener("click",event=>{event.preventDefault();main.focus();main.scrollIntoView()});
window.addEventListener("hashchange",render);render();

