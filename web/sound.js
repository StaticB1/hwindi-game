import { clamp, rng } from '../sim/rng.js';
import { driveState } from './ground.js';
import { crossings } from '../sim/city.js';
import { crossingClosed } from '../sim/agents.js';
import { speak as stream } from '../sim/speech.js';

export function sound(settings) {
  let ctx, master, noise, engine, octave, tyres, wind, crowd, whistle=0;
  let road,rain,intake,gear,lastTravel=0,settled=0;
  let music=[], voice, mode='', manifest;
  const songs=new Map();
  function channel(source, volume, filter) {
    const gain=ctx.createGain();
    gain.gain.value=volume;
    if(filter) source.connect(filter).connect(gain);
    else source.connect(gain);
    gain.connect(master);
    return {source,gain:gain.gain,filter};
  }
  function oscillator(type,hz,volume=0) {
    const source=ctx.createOscillator();
    source.type=type;source.frequency.value=hz;
    return channel(source,volume);
  }
  function hiss(hz,resonance) {
    const source=ctx.createBufferSource();
    source.buffer=noise;source.loop=true;
    const filter=ctx.createBiquadFilter();
    filter.type='bandpass';filter.frequency.value=hz;filter.Q.value=resonance;
    return channel(source,0,filter);
  }
  function burst(track,volume,length,delay=0) {
    const now=ctx.currentTime+delay;
    track.gain.setValueAtTime(0,now);
    track.gain.linearRampToValueAtTime(volume,now+.014);
    track.gain.exponentialRampToValueAtTime(.0001,now+length);
    track.source.start(now);track.source.stop(now+length+.02);
  }
  function tone(hz,end,length,volume=.1,delay=0,type='sine') {
    const track=oscillator(type,hz);
    track.source.frequency.setValueAtTime(hz,ctx.currentTime+delay);
    track.source.frequency.exponentialRampToValueAtTime(end,ctx.currentTime+delay+length);
    burst(track,volume,length,delay);
  }
  async function load(name) {
    try {
      manifest??=fetch('/audio/music/manifest.json').then(response=>response.json());
      const tracks=(await manifest)[name];
      if(!tracks) return [];
      const parts=Array.isArray(tracks)?tracks:[tracks];
      return await Promise.all(parts.map(async entry=>{
        try {
          const response=await fetch('/audio/music/'+entry.file);
          const buffer=await ctx.decodeAudioData(await response.arrayBuffer());
          return {...entry,buffer};
        } catch {return null;}
      }));
    } catch {return [];}
  }
  async function mix(name) {
    mode=name;
    for(const track of music) track.source.stop();
    music=[];
    if(!name) return;
    if(!songs.has(name)) songs.set(name,load(name));
    const pending=songs.get(name);
    const entries=await pending;
    if(mode!==name||music.length||songs.get(name)!==pending) return;
    const start=ctx.currentTime+.04;
    entries.forEach((entry,index)=>{
      if(!entry) return;
      const source=ctx.createBufferSource();
      source.buffer=entry.buffer;source.loop=true;
      source.loopStart=entry.loopStart;source.loopEnd=entry.loopEnd;
      music.push({...channel(source,0),threshold:index*30});
      source.start(start);
    });
  }
  function unlock() {
    if(!settings.sound) return;
    if(ctx) {if(ctx.state==='suspended'&&!ctx.startRendering) ctx.resume().catch(()=>{});return;}
    const Context=window.AudioContext||window.webkitAudioContext;
    if(!Context) return;
    ctx=new Context();
    master=ctx.createGain();master.gain.value=.64;master.connect(ctx.destination);
    const rand=rng(787);
    noise=ctx.createBuffer(1,ctx.sampleRate*2,ctx.sampleRate);
    const data=noise.getChannelData(0);
    for(let index=0;index<data.length;index++) data[index]=rand()*2-1;
    engine=oscillator('sine',13);
    const harmonics=Float32Array.from([0,.07,.38,.18,1,.11,.11,.05,.43,.08,.06,.03,.24,.03,.01,.04,.16,0,0,0,.07]);
    engine.source.setPeriodicWave(ctx.createPeriodicWave(new Float32Array(harmonics.length),harmonics));
    octave=oscillator('triangle',70);
    intake=hiss(220,2.8);road=hiss(480,1);rain=hiss(3700,.68);
    tyres=hiss(1570,4);wind=hiss(404,.67);crowd=hiss(823,3.6);
    for(const track of [engine,octave,intake,road,rain,tyres,wind,crowd]) track.source.start();
  }
  function stopVoice() {
    voice?.stop();
    voice=null;
  }
  function speak(url,live=false) {
    stopVoice();
    if(!settings.sound||!settings.voice||!url||!ctx) return;
    const playing=live?stream(ctx,master,url):recording(url);
    voice=playing;
    playing.ended.finally(()=>{if(voice===playing) voice=null;});
  }
  function recording(url) {
    const source=ctx.createBufferSource(), abort=new AbortController();
    const meter=ctx.createAnalyser();
    meter.fftSize=256;
    const wave=new Uint8Array(meter.fftSize);
    source.connect(meter).connect(master);
    const ended=(async()=>{
      try {
        const response=await fetch(url,{signal:abort.signal});
        if(!response.ok) return;
        source.buffer=await ctx.decodeAudioData(await response.arrayBuffer());
        if(abort.signal.aborted) return;
        source.start();
        await new Promise(resolve=>{source.onended=resolve;});
      } catch {} finally {meter.disconnect();}
    })();
    return {ended,stop(){abort.abort();if(source.buffer)source.stop();},level(){
      meter.getByteTimeDomainData(wave);
      return (Math.max(...wave)-Math.min(...wave))/256;
    }};
  }
  function suspension(force) {
    burst(hiss(166,.9),force*.72,.23);
    tone(104,39,.21,force*.38);
    burst(hiss(865,2.2),force*.24,.19,.064);
    tone(214,124,.14,force*.065,.081,'triangle');
  }
  function fx(kind,event={}) {
    if(!ctx||!settings.sound) return;
    switch(kind) {
      case 'select':tone(540,920,.1,.095);break;
      case 'fare-full':case 'fare-split':case 'fare-lost': {
        const notes=kind==='fare-full'?[523,659,784,1047]:kind==='fare-lost'?[392,294,196]:[440,554,659];
        notes.forEach((pitch,index)=>tone(pitch,pitch,.24,.057,index*.085,'triangle'));
        break;
      }
      case 'buy':case 'paid':
        tone(986,990,.16);tone(1480,1482,.33,.075,.071);break;
      case 'arrive':case 'depart':
        burst(hiss(1520,1),.31,.45);tone(115,50,.19,.25,.27);break;
      case 'board':tone(490,660,.13,.05);break;
      case 'hoot':case 'carhoot': {
        const freq=kind==='hoot'?342:464;
        for(const delay of kind==='hoot'?[0,.155]:[0]) for(const pitch of [freq,freq*1.255]) tone(pitch,pitch*.96,.34,.113,delay,'sawtooth');
        break;
      }
      case 'hump':suspension(.34);break;
      case 'pothole':suspension(.76);break;
      case 'air':burst(hiss(902,.63),.15,.44);break;
      case 'land':suspension(clamp((event.force??3)/6,.32,1));break;
      case 'smash': {
        const metal=event.what==='drum'||event.what==='bin';
        const wood=event.what==='crate'||event.what==='stool';
        burst(hiss(wood?540:metal?1500:280,.84),.55,.22);
        tone(132,43,.13,.23);
        for(const delay of [0,.072,.19]) {
          const pitch=(metal?475:wood?218:143)*(1+delay*2);
          tone(pitch,pitch*.89,metal?.44:.11,.1-delay*.32,delay,'triangle');
          if(metal) tone(pitch*2.38,pitch*2.33,.32,.047,delay);
        }
        break;
      }
      case 'bank':case 'racewon':case 'askdone':
        [659,880,1318].forEach((pitch,index)=>tone(pitch,pitch,.27,.07,index*.071,'triangle'));break;
      case 'dropped':case 'racelost':tone(330,165,.25,.075,0,'triangle');break;
      case 'trick': {
        const note=392*2**(Math.min(12,(event.times||1)*2)/12);
        tone(note,note,.14,.054,0,'triangle');break;
      }
      case 'crash':case 'fine':
        burst(hiss(237,.71),.72,.43);tone(159,32,.34,.52);tone(91,22,.25,.22,.13,'triangle');break;
      case 'close':burst(hiss(710,.66),.42,.32);tone(610,1220,.28,.09,.07);break;
      case 'note':case 'full':tone(660,1320,.26);break;
      case 'end': [392,494,587,784].forEach((pitch,index)=>tone(pitch,pitch,.58,.126,.115*index,'triangle'));break;
    }
  }
  function target(param,value,fade=.067) {param.setTargetAtTime(value,ctx.currentTime,fade);}
  function update(game,screen) {
    if(!ctx) return;
    target(master.gain,settings.sound?.64:0,.02);
    if(!settings.sound||!settings.voice) stopVoice();
    const active=screen==='drive', bus=game?.kombi;
    const speed=active?bus.speed:0;
    const state=active?driveState(bus):null;
    const rev=state?.rpm??0,load=active&&!bus.braking?Math.abs(bus.throttle):0;
    const pace=clamp(speed/23,0,1.35),contact=active&&!bus.air?pace:0;
    const loose=active&&(bus.surface==='dirt'||bus.surface==='verge');
    const wet=active&&(game.day.wet||bus.surface==='water');
    const scrub=active?(bus.skid??(bus.sliding?Math.min(1,Math.abs(bus.side)/6):0)):0;
    const slip=active&&!bus.air?(bus.wheels?.reduce((peak,wheel)=>Math.max(peak,wheel.load>0?wheel.skid*.83:0),scrub)??scrub):0;
    if(gear&&state&&state.gear!==gear&&settings.sound) {
      tone(118,52,.104,.115,0,'triangle');burst(hiss(310,1.5),.19,.12,.042);
    }
    gear=state?.gear;
    if(active&&bus.wheels) {
      const travel=bus.wheels.reduce((sum,wheel)=>sum+Math.abs(wheel.travel),0)/4;
      if(game.t>settled&&travel-lastTravel>.045&&settings.sound) {
        suspension(Math.min(.33,(travel-lastTravel)*2));settled=game.t+.23;
      }
      lastTravel=travel;
    } else lastTravel=settled=0;
    const frequency=8.6+rev*34+(active?Math.sin(game.t*17)*.22:0);
    target(engine.source.frequency,frequency,.039);target(octave.source.frequency,frequency*6.02,.051);
    target(engine.gain,active?.081+load*.118+rev*.043:0);
    target(octave.gain,active?.014+load*.021+rev*.014:0);
    target(intake.filter.frequency,140+rev*470);
    target(intake.gain,active?.04+load*rev*.16:0);
    target(tyres.filter.frequency,loose?370+pace*320:880+pace*718+slip*260);
    target(tyres.gain,slip*(wet?.18:loose?.24:.37),.031);
    target(road.filter.frequency,loose?214:wet?1620:590);
    target(road.gain,contact*(loose?.36:wet?.22:.107));
    target(rain.gain,active&&game.day.wet?.048+contact*.041:0);
    target(wind.gain,pace*pace*.187+(active?(game.draft||0)*.09:0));
    target(crowd.gain,active&&game.at?.096:0);
    if(active&&game.t>whistle&&crossings.some(item=>Math.hypot(item.x-bus.x,item.z-bus.z)<43&&crossingClosed(game.t,item.x))) {
      whistle=game.t+.67;tone(760,750,.42,.12);
    }
    if(!active) whistle=0;
    const drive=active||screen==='fare'||screen==='pause';
    const trackName=drive?(['fri','sat'].includes(game.day.id)?'derby':'drive'):'title';
    const next=settings.music&&settings.sound?trackName:'';
    if(mode!==next) mix(next);
    music.forEach(track=>{
      const layer=!track.threshold||game?.vibe>=track.threshold;
      target(track.gain,!layer?0:screen==='fare'||screen==='pause'?.058:voice?.14:.34,.3);
    });
  }
  return {unlock,fx,update,speak,stopVoice,get speaking(){return !!voice;},get level(){return voice?.level()||0;},hide(){stopVoice();ctx?.suspend().catch(()=>{});}};
}
