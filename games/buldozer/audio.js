/* Original sound design for Bukvodozer. No remote audio services or samples. */
(function(){
    'use strict';
    const clamp01=v=>Math.max(0,Math.min(1,Number(v)||0));
    const key='bukvodozer-audio-v2';
    let settings={music:.18,effects:.72};
    try {
        const current=localStorage.getItem(key);
        const saved=JSON.parse(current||localStorage.getItem('bukvodozer-audio-v1')||'null');
        if(saved){
            // Lower the previous saved music level once, keeping the effects and mute preference.
            if(Number.isFinite(saved.music))settings.music=clamp01(saved.music*(current?1:.5));
            if(Number.isFinite(saved.effects))settings.effects=clamp01(saved.effects);
            if(!current)localStorage.setItem(key,JSON.stringify(settings));
        }
    }catch{}
    let ctx=null,fxBus=null,musicBus=null,noise=null,media=null;
    let active=false,unlocked=false,playingPromise=null,blocked=false,pageOpen=true;
    const engines=[];
    const music=new Audio();
    music.preload='none';music.loop=true;music.volume=settings.music;music.src='./springy-gear.mp3';
    function wanted(){return pageOpen&&settings.music>0&&!document.hidden;}
    function smooth(param,value,seconds=.055){
        if(!ctx||!param)return;
        const t=ctx.currentTime;
        param.setTargetAtTime(value,t,seconds);
    }
    function syncMusic(force=false){
        if(!wanted()){
            if(!music.paused||playingPromise)music.pause();
            return;
        }
        if(!music.paused||(!force&&(playingPromise||blocked)))return;
        try{
            const pending=music.play();
            if(pending&&typeof pending.then==='function'){
                playingPromise=pending;
                pending.then(()=>{
                    if(playingPromise===pending)playingPromise=null;
                    if(!wanted())music.pause();
                },()=>{
                    if(playingPromise===pending){playingPromise=null;blocked=true;}
                });
            }
        }catch{blocked=true;}
    }
    function makeNoise(){
        const buffer=ctx.createBuffer(1,ctx.sampleRate*2,ctx.sampleRate);
        const data=buffer.getChannelData(0);
        let seed=45103;
        for(let i=0;i<data.length;i++){
            seed=(seed*1664525+1013904223)>>>0;
            data[i]=(seed/2147483648)-1;
        }
        return buffer;
    }
    function init(){
        if(ctx)return true;
        const AudioContext=window.AudioContext||window.webkitAudioContext;
        if(!AudioContext)return false;
        try{
            ctx=new AudioContext();
            fxBus=ctx.createGain();fxBus.gain.value=settings.effects;
            fxBus.connect(ctx.destination);
            noise=makeNoise();
            // The gain node also works on mobile browsers that ignore media.volume.
            try{
                musicBus=ctx.createGain();musicBus.gain.value=settings.music;
                media=ctx.createMediaElementSource(music);
                media.connect(musicBus);musicBus.connect(ctx.destination);music.volume=1;
            }catch{musicBus=null;media=null;music.volume=settings.music;}
            return true;
        }catch{
            try{ctx?.close()?.catch(()=>{});}catch{}
            ctx=null;fxBus=null;noise=null;return false;
        }
    }
    function resume(){
        if(init()&&ctx.state!=='running')try{ctx.resume()?.catch(()=>{});}catch{}
    }
    function unlock(){
        unlocked=true;blocked=false;
        if(settings.effects>0||settings.music>0)resume();
        syncMusic(true);
    }
    function start(){
        active=true;
        unlock();
    }
    function engine(){
        const output=ctx.createGain();output.gain.value=0;output.connect(fxBus);
        const filter=ctx.createBiquadFilter();filter.type='lowpass';filter.frequency.value=350;filter.Q.value=.7;
        filter.connect(output);
        const pulse=ctx.createOscillator();pulse.type='sawtooth';pulse.frequency.value=42;
        const pulseGain=ctx.createGain();pulseGain.gain.value=.18;pulse.connect(pulseGain);pulseGain.connect(filter);
        const bass=ctx.createOscillator();bass.type='triangle';bass.frequency.value=42;
        const bassGain=ctx.createGain();bassGain.gain.value=.28;bass.connect(bassGain);bassGain.connect(filter);
        // Wideband grit, shaped into a mechanical track rattle.
        const tread=ctx.createBufferSource();tread.buffer=noise;tread.loop=true;
        const band=ctx.createBiquadFilter();band.type='bandpass';band.frequency.value=530;band.Q.value=.8;
        const treadGain=ctx.createGain();treadGain.gain.value=.01;
        tread.connect(band);band.connect(treadGain);treadGain.connect(output);
        const tremolo=ctx.createOscillator();tremolo.type='sine';tremolo.frequency.value=16;
        const mod=ctx.createGain();mod.gain.value=.006;tremolo.connect(mod);mod.connect(treadGain.gain);
        pulse.start();bass.start();tread.start();tremolo.start();
        return {output,filter,pulse,bass,band,treadGain,tremolo,mod,last:-1};
    }
    function setEngine(e,moving,enabled){
        const speed=enabled?clamp01(moving):0;
        const target=enabled?speed:-1;
        if(Math.abs(e.last-target)<.015)return;
        e.last=target;
        smooth(e.output.gain,enabled ? .045+speed*.19 : 0,.075);
        smooth(e.pulse.frequency,42+speed*31,.09);smooth(e.bass.frequency,42+speed*31,.09);
        smooth(e.filter.frequency,275+speed*570,.10);
        smooth(e.band.frequency,410+speed*460,.10);
        smooth(e.treadGain.gain,.012+speed*.18,.075);
        smooth(e.mod.gain,.004+speed*.055,.08);smooth(e.tremolo.frequency,14+speed*18,.1);
    }
    function update(isActive,players=[]){
        const changed=active!==!!isActive;active=!!isActive;
        if(changed){
            if(active&&unlocked&&ctx?.state!=='running'&&(settings.effects>0||settings.music>0))resume();
        }
        if(!ctx)return;
        try{
            const playing=active&&unlocked&&settings.effects>0&&!document.hidden;
            if(playing&&ctx.state==='running')while(engines.length<Math.min(2,players.length))engines.push(engine());
            for(let i=0;i<engines.length;i++)setEngine(engines[i],players[i]?.audioSpeed||0,playing&&i<players.length);
        }catch{}
    }
    function tone({at=0,duration=.18,from=440,to=from,type='sine',volume=.1,cutoff=3000}){
        const t=ctx.currentTime+at,end=t+duration,osc=ctx.createOscillator(),gain=ctx.createGain();
        osc.type=type;osc.frequency.setValueAtTime(Math.max(15,from),t);
        osc.frequency.exponentialRampToValueAtTime(Math.max(15,to),end);
        const filter=ctx.createBiquadFilter();filter.type='lowpass';filter.frequency.value=cutoff;
        gain.gain.setValueAtTime(.0001,t);
        gain.gain.exponentialRampToValueAtTime(Math.max(.0002,volume),t+Math.min(.012,duration/3));
        gain.gain.exponentialRampToValueAtTime(.0001,end);
        osc.connect(filter);filter.connect(gain);gain.connect(fxBus);
        osc.start(t);osc.stop(end+.025);
        osc.onended=()=>{osc.disconnect();filter.disconnect();gain.disconnect();};
    }
    function noiseHit({at=0,duration=.14,frequency=650,q=.8,volume=.13}){
        const t=ctx.currentTime+at,end=t+duration;
        const src=ctx.createBufferSource();src.buffer=noise;
        const filter=ctx.createBiquadFilter();filter.type='bandpass';filter.frequency.value=frequency;filter.Q.value=q;
        const gain=ctx.createGain();gain.gain.setValueAtTime(.0001,t);
        gain.gain.exponentialRampToValueAtTime(Math.max(.0002,volume),t+.006);
        gain.gain.exponentialRampToValueAtTime(.0001,end);
        src.connect(filter);filter.connect(gain);gain.connect(fxBus);
        src.start(t);src.stop(end+.02);
        src.onended=()=>{src.disconnect();filter.disconnect();gain.disconnect();};
    }
    function effect(name){
        if(!active||!unlocked||!ctx||ctx.state!=='running'||settings.effects===0||document.hidden)return;
        try{
            if(name==='letter'){
                // Chunky slot lock followed by an original bright two-note acknowledgement.
                noiseHit({duration:.09,frequency:880,volume:.20});
                tone({duration:.12,from:170,to:85,type:'triangle',volume:.24,cutoff:1000});
                tone({at:.035,duration:.16,from:659.25,type:'sine',volume:.20});
                tone({at:.105,duration:.22,from:987.77,type:'triangle',volume:.16,cutoff:2200});
            }else if(name==='magnet'){
                // Charging electric sweep and low magnetic impact.
                noiseHit({duration:.42,frequency:1150,q:1.6,volume:.27});
                tone({duration:.31,from:145,to:680,type:'sawtooth',volume:.17,cutoff:1600});
                tone({at:.12,duration:.44,from:110,to:35,type:'triangle',volume:.35,cutoff:800});
                tone({at:.13,duration:.36,from:930,to:105,type:'sine',volume:.22});
            }else if(name==='warehouse'){
                // Three short mechanical release clacks and a low delivery thump.
                for(let i=0;i<3;i++){
                    noiseHit({at:i*.075,duration:.085,frequency:1100+i*190,volume:.18});
                    tone({at:i*.075,duration:.075,from:285+i*85,to:170+i*70,type:'triangle',volume:.19});
                }
                tone({at:.23,duration:.20,from:330,to:440,type:'triangle',volume:.18});
                tone({at:.23,duration:.24,from:125,to:62,type:'sine',volume:.20});
            }
        }catch{}
    }
    function setVolume(kind,v){
        if(kind!=='music'&&kind!=='effects')return;
        settings[kind]=clamp01(v);
        try{localStorage.setItem(key,JSON.stringify(settings));}catch{}
        if(kind==='music'){
            if(musicBus)smooth(musicBus.gain,settings.music);
            else music.volume=settings.music;
        }else if(fxBus)smooth(fxBus.gain,settings.effects);
        blocked=false;
        unlock();
        syncMusic();
        syncControls();
    }
    function syncControls(){
        document.querySelectorAll('[data-bukvo-volume]').forEach(input=>{
            const kind=input.dataset.bukvoVolume;
            input.value=Math.round(settings[kind]*100);
            input.setAttribute('aria-valuetext',input.value+'%');
        });
    }
    function bindControls(){
        syncControls();
        document.querySelectorAll('[data-bukvo-volume]').forEach(input=>{
            input.addEventListener('input',()=>setVolume(input.dataset.bukvoVolume,Number(input.value)/100));
        });
        function silencePage(){
            update(false);music.pause();
            try{ctx?.suspend()?.catch(()=>{});}catch{}
        }
        function resumePage(){
            if(document.hidden||!pageOpen)return;
            blocked=false;
            if(unlocked&&(settings.effects>0||settings.music>0))resume();
            syncMusic();
        }
        document.addEventListener('visibilitychange',()=>{
            if(document.hidden)silencePage();else resumePage();
        });
        window.addEventListener('pagehide',()=>{pageOpen=false;silencePage();});
        window.addEventListener('pageshow',()=>{pageOpen=true;resumePage();});
        // Autoplay where permitted; otherwise the very first click/tap unlocks the soundtrack.
        syncMusic();
    }
    window.BukvoAudio={start,unlock,update,effect,bindControls,setVolume};
})();
