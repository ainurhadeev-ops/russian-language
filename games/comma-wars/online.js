/* Manual WebRTC signaling. Codes are copied privately, not stored on a server. */
(function(){
  'use strict';
  const FLAG='CW1.';
  const LIMIT=1800000;
  const MAX_BUFFER=160000;
  function encode(desc){
    const bytes=new TextEncoder().encode(JSON.stringify({type:desc.type,sdp:desc.sdp}));
    let bin='';for(let i=0;i<bytes.length;i+=8192)bin+=String.fromCharCode(...bytes.subarray(i,i+8192));
    return FLAG+btoa(bin).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
  }
  function decode(code,type){
    code=String(code||'').trim().replace(/\s+/g,'');
    if(!code.startsWith(FLAG)||code.length>90000)throw Error('Неверный код подключения.');
    try{
      const payload=code.slice(FLAG.length).replace(/-/g,'+').replace(/_/g,'/');
      const obj=JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(payload),c=>c.charCodeAt(0))));
      if(obj.type!==type||typeof obj.sdp!=='string'||obj.sdp.length>60000)throw Error();
      return {type:obj.type,sdp:obj.sdp};
    }catch{throw Error('Проверь код: нужен '+(type==='offer'?'код первого игрока.':'ответ второго игрока.'));}
  }
  function gathering(pc){
    if(pc.iceGatheringState==='complete')return Promise.resolve();
    return new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>finish(new Error('Не удалось собрать адреса подключения. Попробуй ещё раз.')),17000);
      function finish(error){
        clearTimeout(timer);pc.removeEventListener('icegatheringstatechange',check);
        error?reject(error):resolve();
      }
      function check(){if(pc.iceGatheringState==='complete')finish();}
      pc.addEventListener('icegatheringstatechange',check);check();
    });
  }
  class Peer{
    constructor(callbacks={}){
      if(!window.RTCPeerConnection)throw Error('Этот браузер не поддерживает WebRTC. Открой игру в современном браузере.');
      this.callbacks=callbacks;this.closed=false;this.channel=null;this.sequence=0;this.parts=null;this.timer=null;
      this.pc=new RTCPeerConnection({iceServers:[{urls:'stun:stun.l.google.com:19302'}]});
      this.pc.ondatachannel=e=>{if(!this.channel&&e.channel.label==='comma-wars')this.attach(e.channel);else e.channel.close();};
      this.pc.onconnectionstatechange=()=>{
        if(this.closed)return;
        const state=this.pc.connectionState;
        if(state==='failed'||state==='closed')this.fail('Соединение не установлено или потеряно. Возможно, сеть требует TURN-сервер.');
        else if(state==='disconnected'){
          this.callbacks.status?.('Связь прервалась, ждём восстановления…');
          clearTimeout(this.timer);this.timer=setTimeout(()=>this.fail('Связь потеряна. Создайте новое подключение.'),12000);
        }else if(state==='connected'){clearTimeout(this.timer);this.callbacks.status?.('Связь установлена.');}
      };
    }
    attach(ch){
      this.channel=ch;
      ch.onopen=()=>{if(!this.closed){clearTimeout(this.timer);this.callbacks.open?.();}};
      ch.onclose=()=>{if(!this.closed)this.fail('Второй игрок отключился.');};
      ch.onerror=()=>{if(!this.closed)this.fail('Ошибка сетевого соединения.');};
      ch.onmessage=e=>this.receive(e.data);
    }
    async offer(){
      this.attach(this.pc.createDataChannel('comma-wars',{ordered:true}));
      await this.pc.setLocalDescription(await this.pc.createOffer());
      await gathering(this.pc);return encode(this.pc.localDescription);
    }
    async answer(code){
      await this.pc.setRemoteDescription(decode(code,'offer'));
      await this.pc.setLocalDescription(await this.pc.createAnswer());
      await gathering(this.pc);return encode(this.pc.localDescription);
    }
    async finish(code){
      await this.pc.setRemoteDescription(decode(code,'answer'));
      if(this.channel?.readyState!=='open'){
        clearTimeout(this.timer);this.timer=setTimeout(()=>this.fail('Не удалось соединиться напрямую. Проверь интернет обоих игроков; в некоторых сетях нужен TURN.'),25000);
      }
    }
    send(message,priority=false){
      const ch=this.channel;if(this.closed||ch?.readyState!=='open')return false;
      if(!priority&&ch.bufferedAmount>MAX_BUFFER)return false;
      if(ch.bufferedAmount>LIMIT*2)return false;
      try{
        const data=JSON.stringify(message,(_k,v)=>typeof v==='number'&&Number.isFinite(v)?Math.round(v*100)/100:v);
        if(data.length>LIMIT)return false;
        const id=++this.sequence,total=Math.max(1,Math.ceil(data.length/10000));
        for(let i=0;i<total;i++)ch.send(JSON.stringify({id,i,total,data:data.slice(i*10000,(i+1)*10000)}));
        return true;
      }catch{return false;}
    }
    receive(raw){
      if(this.closed||typeof raw!=='string'||raw.length>45000)return;
      try{
        const frame=JSON.parse(raw);
        if(!Number.isSafeInteger(frame.id)||!Number.isInteger(frame.i)||!Number.isInteger(frame.total)||
          frame.total<1||frame.total>180||frame.i<0||frame.i>=frame.total||typeof frame.data!=='string'||frame.data.length>10000)return;
        if(frame.i===0)this.parts={id:frame.id,total:frame.total,data:[]};
        const p=this.parts;
        if(!p||p.id!==frame.id||p.total!==frame.total||frame.i!==p.data.length)return;
        p.data.push(frame.data);
        if(p.data.length===p.total){this.parts=null;this.callbacks.message?.(JSON.parse(p.data.join('')));}
      }catch{}
    }
    fail(message){if(this.closed)return;this.close();this.callbacks.fail?.(message);}
    close(){
      if(this.closed)return;
      this.closed=true;clearTimeout(this.timer);this.parts=null;
      try{this.channel?.close();}catch{}try{this.pc.close();}catch{}
    }
  }
  window.CommaPeer=Peer;
})();
