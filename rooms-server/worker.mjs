/* Password-gated lobby and signaling, no game-state relay or TatNet access. */
const DEFAULT_ORIGIN='https://ainurhadeev-ops.github.io';
const enc=new TextEncoder();
const roomKey=v=>typeof v==='string'?v.normalize('NFKC').trim().replace(/\s+/gu,' ').toLocaleLowerCase('ru'):'';
const label=v=>typeof v==='string'?v.normalize('NFKC').trim().replace(/\s+/gu,' '):'';
const small=(v,min,max)=>typeof v==='string'&&v.length>=min&&v.length<=max&&!/[\x00-\x1f\x7f]/.test(v);
const json=(value,status=200)=>new Response(JSON.stringify(value),{status,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'}});
function send(ws,value){try{ws.send(JSON.stringify(value));}catch{}}
async function hmac(secret,msg){
  const key=await crypto.subtle.importKey('raw',enc.encode(secret),{name:'HMAC',hash:'SHA-256'},false,['sign']);
  return new Uint8Array(await crypto.subtle.sign('HMAC',key,enc.encode(msg)));
}
function hex(bytes){return Array.from(bytes,x=>x.toString(16).padStart(2,'0')).join('');}
function equal(a,b){if(typeof a!=='string'||typeof b!=='string'||a.length!==b.length)return false;let d=0;for(let i=0;i<a.length;i++)d|=a.charCodeAt(i)^b.charCodeAt(i);return d===0;}
async function authorized(request,env){
  const token=(request.headers.get('Authorization')||'').replace(/^Bearer /,'');
  if(!small(env.ROOMS_ADMIN_KEY,20,256)||!small(token,20,256))return false;
  return equal(hex(await hmac(env.ROOMS_ADMIN_KEY,token)),hex(await hmac(env.ROOMS_ADMIN_KEY,env.ROOMS_ADMIN_KEY)));
}
function originAllowed(request,env){
  const origin=request.headers.get('Origin');
  return origin===DEFAULT_ORIGIN||(env.ALLOWED_ORIGIN&&origin===env.ALLOWED_ORIGIN);
}
export default {
  async fetch(request,env){
    const url=new URL(request.url);
    const origin=request.headers.get('Origin'),ok=originAllowed(request,env);
    if(origin&&!ok)return json({error:'Origin not allowed'},403);
    const cors={'Access-Control-Allow-Origin':origin||DEFAULT_ORIGIN,'Access-Control-Allow-Methods':'GET,POST,OPTIONS',
      'Access-Control-Allow-Headers':'Content-Type,Authorization','Access-Control-Max-Age':'600','Vary':'Origin'};
    if(request.method==='OPTIONS')return new Response(null,{status:204,headers:cors});
    // A configured backend is necessary for room creation and joining.
    if(!small(env.ROOMS_ADMIN_KEY,20,256)||!small(env.ROOMS_PASSWORD_PEPPER,20,256)){
      const r=json({error:'Rooms service is not configured'},503);for(const [k,v] of Object.entries(cors))r.headers.set(k,v);return r;
    }
    const stub=env.LOBBY.get(env.LOBBY.idFromName('comma-wars'));
    if(url.pathname==='/ws'&&request.headers.get('Upgrade')?.toLowerCase()==='websocket'&&ok)return stub.fetch(request);
    if(!['/health','/rooms'].includes(url.pathname))return json({error:'Not found'},404);
    if(url.pathname==='/rooms'&&request.method!=='POST')return json({error:'Method not allowed'},405);
    const r=await stub.fetch(request),out=new Response(r.body,r);
    for(const [k,v] of Object.entries(cors))out.headers.set(k,v);
    return out;
  }
};
export class RoomLobby {
  constructor(ctx,env){this.ctx=ctx;this.env=env;this.attempts=new Map();}
  sockets(){return this.ctx.getWebSockets().filter(ws=>ws.readyState===undefined||ws.readyState===1);}
  state(ws){return ws.deserializeAttachment()||{};}
  set(ws,state){try{ws.serializeAttachment(state);}catch{}}
  lookup(id){return this.sockets().find(s=>this.state(s).id===id);}
  list(room){
    return this.sockets().map(ws=>this.state(ws)).filter(s=>s.room===room)
      .map(({id,nick,queue,match})=>({id,nick,waiting:!!queue,busy:!!match}));
  }
  broadcast(room){
    if(!room)return;const players=this.list(room);
    for(const ws of this.sockets())if(this.state(ws).room===room)send(ws,{type:'lobby',players});
  }
  async fetch(request){
    const path=new URL(request.url).pathname;
    if(path==='/health')return json({ok:true});
    if(path==='/rooms'){
      if(!await authorized(request,this.env))return json({error:'Неверный ключ администратора.'},401);
      if(Number(request.headers.get('content-length'))>8192)return json({error:'Слишком большой запрос.'},413);
      let body;try{const raw=await request.text();if(raw.length>8192)throw Error();body=JSON.parse(raw);}catch{return json({error:'Неверные данные.'},400);}
      const name=label(body.name),key=roomKey(name),password=body.password,bank=body.bank||'mix';
      if(!small(name,2,48)||!small(password,4,96)||typeof bank!=='string'||!/^([a-z0-9-]{1,60}|mix)$/.test(bank))return json({error:'Название: 2–48 символов, пароль: 4–96 символов.'},400);
      const storageKey='room:'+key;
      if(await this.ctx.storage.get(storageKey))return json({error:'Комната уже существует.'},409);
      const rooms=await this.ctx.storage.list({prefix:'room:',limit:100});if(rooms.size>=100)return json({error:'Достигнут лимит комнат.'},409);
      const salt=crypto.randomUUID(),digest=hex(await hmac(this.env.ROOMS_PASSWORD_PEPPER,salt+'\n'+password));
      // Recheck inside a transaction so concurrent requests cannot overwrite a room.
      const created=await this.ctx.storage.transaction(async tx=>{
        if(await tx.get(storageKey))return false;
        await tx.put(storageKey,{name,bank,salt,digest});return true;
      });
      return created?json({name,bank},201):json({error:'Комната уже существует.'},409);
    }
    if(path!=='/ws'||this.sockets().length>=300)return json({error:'Лобби заполнено.'},503);
    const [client,server]=Object.values(new WebSocketPair());
    this.ctx.acceptWebSocket(server);
    const clientKey=hex(await hmac(this.env.ROOMS_PASSWORD_PEPPER,(request.headers.get('CF-Connecting-IP')||'unknown').slice(0,64)));
    this.set(server,{id:crypto.randomUUID(),clientKey,tries:0,last:0});
    return new Response(null,{status:101,webSocket:client});
  }
  async webSocketMessage(ws,raw){
    if(typeof raw!=='string'||raw.length>100000){ws.close(1009,'Message too large');return;}
    let m;try{m=JSON.parse(raw);}catch{return;}
    if(!m||typeof m!=='object')return;
    let st=this.state(ws);const now=Date.now();
    // Basic per-connection rate limit and small login-attempt cap.
    if(['join','queue','unqueue'].includes(m.type)&&now-(st.last||0)<100)return;
    st.last=now;this.set(ws,st);
    if(!st.room){
      if(m.type!=='join')return;
      st.tries=(st.tries||0)+1;this.set(ws,st);
      if(st.tries>5){ws.close(1008,'Too many attempts');return;}
      for(const [k,v] of this.attempts)if(v.until<now)this.attempts.delete(k);
      const bucket=st.clientKey,attempt=this.attempts.get(bucket)||{count:0,until:now+60000};
      if(now>attempt.until){attempt.count=0;attempt.until=now+60000;}
      if(attempt.count>=15){send(ws,{type:'error',message:'Слишком много попыток. Подождите минуту.'});return;}
      const key=roomKey(m.room),password=m.password,nick=label(m.nick);
      if(!small(key,2,48)||!small(password,4,96)||!small(nick,1,24)){send(ws,{type:'error',message:'Проверь название, пароль и псевдоним.'});return;}
      // All clients receive the same error, hiding the existence of a private room.
      const room=await this.ctx.storage.get('room:'+key);
      const digest=hex(await hmac(this.env.ROOMS_PASSWORD_PEPPER,(room?.salt||'missing')+'\n'+password));
      if(!room||!equal(digest,room.digest)){
        attempt.count++;if(this.attempts.size<1000||this.attempts.has(bucket))this.attempts.set(bucket,attempt);
        send(ws,{type:'error',message:'Неверное название комнаты или пароль.'});return;
      }
      if(this.list(key).length>=50){send(ws,{type:'error',message:'Комната заполнена.'});return;}
      st={...st,room:key,nick,bank:room.bank,queue:false,match:null,partner:null,role:null};this.set(ws,st);
      send(ws,{type:'joined',name:room.name,id:st.id});this.broadcast(key);return;
    }
    if(m.type==='queue'){
      if(st.match)return;
      st.queue=true;this.set(ws,st);
      const rival=this.sockets().find(other=>other!==ws&&this.state(other).room===st.room&&this.state(other).queue&&!this.state(other).match);
      if(!rival){this.broadcast(st.room);return;}
      const r=this.state(rival),match=crypto.randomUUID();
      this.set(rival,{...r,queue:false,match,partner:st.id,role:'host'});
      this.set(ws,{...st,queue:false,match,partner:r.id,role:'guest'});
      send(rival,{type:'match',match,role:'host',bank:r.bank,rival:st.nick});
      send(ws,{type:'match',match,role:'guest',bank:st.bank,rival:r.nick});
      this.broadcast(st.room);return;
    }
    if(m.type==='unqueue'&&!st.match){st.queue=false;this.set(ws,st);this.broadcast(st.room);return;}
    if(m.type==='signal'&&st.match===m.match&&st.partner&&small(m.code,5,90000)&&m.code.startsWith('CW1.')){
      const other=this.lookup(st.partner),r=other&&this.state(other);
      if(r?.match===st.match&&r.partner===st.id)send(other,{type:'signal',match:st.match,code:m.code});return;
    }
    if(m.type==='release'&&st.match&&m.match===st.match)this.release(ws);
  }
  release(ws){
    const st=this.state(ws);if(!st.room)return;
    const match=st.match;
    this.set(ws,{...st,queue:false,match:null,partner:null,role:null});
    if(st.partner){
      const other=this.lookup(st.partner),r=other&&this.state(other);
      if(r?.match===match&&r.partner===st.id){
        this.set(other,{...r,queue:false,match:null,partner:null,role:null});
        send(other,{type:'released',match});
      }
    }
    this.broadcast(st.room);
  }
  webSocketClose(ws){const st=this.state(ws);this.release(ws);this.set(ws,{id:st.id});this.broadcast(st.room);try{ws.close();}catch{}}
  webSocketError(ws){this.webSocketClose(ws);}
}
