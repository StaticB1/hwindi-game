import './style.css';
import './hud.css';
import './fare.css';
import { TICK, newGame, step, hoot, nextGoal, endHaggle, endChange, autopilot } from '../sim/game.js';
import { newCampaign, buy, DAYS, today, settleDay } from '../sim/days.js';
import { greetingFile } from '../sim/haggle.js';
import { OWNER, ownerClip } from '../sim/riders.js';
import { talk, quickReplies, warm } from '../sim/talk.js';
import { sound } from './sound.js';
import { menu, ui } from './ui.js';
import { hud, notice } from './hud.js';
import { fare, animateFare, settlement, Speech } from './fare.js';
import { preview, shot } from './director.js';
import { controls } from './input.js';
import { view } from './view.js';

const query=new URLSearchParams(location.search);
const film=query.get('film')==='1', auto=query.get('auto')==='1';
document.documentElement.classList.toggle('film',film);
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
function load(name,fallback) {
  try {return JSON.parse(localStorage.getItem('hwindi-3d:'+name))??fallback;} catch {return fallback;}
}
function save(name,value) {
  if(!film&&!auto) try {localStorage.setItem('hwindi-3d:'+name,JSON.stringify(value));} catch {}
}
let campaign=film||auto?newCampaign():load('week',newCampaign());
const settings={sound:true,music:true,voice:true,help:true,motion:!reduced.matches,wide:false,touch:matchMedia('(pointer:coarse)').matches,...load('settings',{})};
if(reduced.matches) settings.motion=false;
reduced.addEventListener('change',event=>{if(event.matches) settings.motion=false;});
const audio=sound(settings);
await document.fonts.load('italic 900 84px "Barlow Condensed"');
const stage=view();
let game, lastEvent, summary, seed, score, mic, said='', screen='title', parent='title';
let elapsed=0, accumulator=0, message='', messageUntil=0, caption='', captionUntil=0, releaseAt=Infinity;
let ownerLine='', clock=0, entered=0, thinking=0, camera, cut=0;
let reaction, boarded=-1, payment;
const input={};
const controller=controls(command,()=>({screen,game,ready:clock-thinking>=.27,fresh:clock-entered<1}),audio.unlock);
const road=()=>screen==='drive'||screen==='fare'||screen==='pause'||(parent==='pause'&&['help','settings'].includes(screen));
function draw() {
  const mode=road()?'road':screen==='garage'?'garage':'title';
  const action=screen==='fare'?animateFare(clock-entered,clock-thinking,Math.min(audio.level*4,1),Number(settings.motion)):null;
  stage.draw(game,elapsed,mode,settings,camera,clock-cut,action);
  if(screen==='drive') score(stage,elapsed<messageUntil?message:'',elapsed<captionUntil?caption:'',reaction,boarded,settings.motion);
  const panel=screen!=='drive'&&ui.querySelector('.sheet,.conversation');
  if(panel&&settings.motion) panel.style.translate=`0 ${18*Math.max(0,1-(clock-entered)/.24)**3}px`;
  audio.update(game,screen);
}
function render() {
  const draft=ui.querySelector('input');
  const editing=draft&&document.activeElement===draft;
  ui.style.boxShadow='';
  if(screen==='drive') score=hud(game,settings.touch,controller.pad);
  else if(screen==='fare') fare(game,said,controller.pad,settings.touch);
  else menu(screen,campaign,settings,summary,road(),ownerLine,game);
  if(draft&&(!draft.dataset.rider||draft.dataset.rider===String(game?.haggle?.pid))) {
    const input=ui.querySelector('input');
    if(input) {
      input.value=draft.value;
      if(editing) {input.focus({preventScroll:true});input.setSelectionRange(draft.selectionStart,draft.selectionEnd);}
    }
  }
  draw();
}
function stopMic() {
  if(mic) {mic.onend=null;mic.onerror=null;mic.onresult=null;mic.abort();mic=null;}
}
function show(next) {
  stopMic();controller.clear();
  if(!['drive','fare'].includes(next)) audio.stopVoice();
  if(screen!==next) ui.scrollTop=0;
  screen=next;entered=clock;
  if(next==='fare') thinking=clock;
  if(next==='summary'||next==='ending') ownerLine=owner(next==='ending'?campaign.over:summary.met?'met':'missed');
  render();
}
function owner(key) {
  const index=seed%2;
  const line=Array.isArray(OWNER[key])?OWNER[key][index]:OWNER[key];
  audio.speak(`/audio/voice/${ownerClip(key,index)}.mp3`);
  return `Owner: “${line}”`;
}
function start(options={}) {
  if(options.day!==undefined) {
    const id=options.day?.id??options.day;
    const index=typeof id==='number'?id:DAYS.findIndex(day=>day.id===id||day.name===id);
    if(!DAYS[index]) throw new RangeError('Use a day id or an index from 0 to 5');
    campaign=newCampaign();campaign.day=index;
  }
  seed=options.seed??Math.floor(Math.random()*1e6);
  game=newGame({seed,day:today(campaign),up:campaign.up,memory:campaign.memory});
  summary=null;
  game.started=true;
  if(!auto) warm();
  lastEvent=game.events.at(-1);
  elapsed=accumulator=messageUntil=captionUntil=0;
  reaction=payment=null;boarded=-1;
  releaseAt=Infinity;
  stage.prepare();
  caption=owner(game.day.id);captionUntil=6.4;
  show('drive');
  return game;
}
function events(when=elapsed,outcome) {
  const list=game.events;
  if(list.at(-1)===lastEvent) return;
  for(let index=list.lastIndexOf(lastEvent)+1;index<list.length;index++) {
    const event=list[index];
    if(event.kind==='board') boarded=event.t;
    if(event.kind==='paid') {
      if(!payment||event.t-payment.time>1) payment={fare:0,tip:0,count:0};
      payment.fare+=event.fare;payment.tip+=event.tip;payment.count++;payment.time=event.t;
    }
    const word=notice(event,payment,outcome,game);
    if(word&&(event.kind!=='stolen'||when>=messageUntil)) {
      reaction=event;
      message=word;messageUntil=when+(event.kind==='stolen'?1.48:2.03);
    }
    audio.fx(event.kind,event);
    if(event.text) {
      const speaker={fast:'Fast Lane',slow:'No Hurry',hwindi:'Hwindi'}[event.who];
      caption=`${event.rider?.name||speaker||'Rider'}: “${event.text}”`;
      captionUntil=when+Math.max(3.25,event.text.length*.068);
      if(event.clip) audio.speak(`/audio/voice/${event.clip}.mp3`);
    }
    lastEvent=event;
  }
}
function resumeDrive() {
  if(!game?.haggle?.result) return;
  releaseAt=Infinity;
  const outcome=settlement(game.haggle);
  endHaggle(game);
  audio.stopVoice();events(elapsed,outcome);show('drive');
}
async function reply(text) {
  const haggle=game?.haggle;
  if(screen!=='fare'||!haggle||haggle.busy||haggle.result||!text?.trim()) return null;
  said=text.trim().slice(0,200);
  const input=ui.querySelector('input');
  if(input) {input.value='';input.blur();}
  thinking=clock;
  stopMic();audio.stopVoice();
  const pending=talk(game,said);
  render();
  const answer=await pending;
  if(game.haggle!==haggle||!answer||screen!=='fare') return null;
  audio.speak(answer.audio,true);
  thinking=clock;
  if(answer.state!=='open') {
    releaseAt=elapsed+Math.max(2.6,answer.line.length*.061);
    audio.fx('fare-'+settlement(haggle).style);
  }
  render();
  return answer;
}
function listen() {
  const status=ui.querySelector('#speech');
  if(!Speech||!status) return;
  if(mic) {stopMic();status.textContent='';return;}
  mic=new Speech();mic.lang='en-ZW';
  status.textContent='Listening…';
  mic.onresult=event=>{
    const field=ui.querySelector('input');
    if(field) field.value=(field.value+' '+event.results[0][0].transcript).trim().slice(0,200);
    status.textContent='Check your words, then send.';
  };
  mic.onerror=()=>{status.textContent='Could not hear you. Type or pick a reply.';};
  mic.onend=()=>{mic=null;if(status.textContent==='Listening…') status.textContent='';};
  try {audio.stopVoice();mic.start();} catch {mic.onerror();stopMic();}
}
function command(action) {
  const [name,value]=action.split(':');
  const index=Number(value);
  if(!['hoot','pad','change'].includes(name)) audio.fx('select');
  switch(name) {
    case 'start':return start();
    case 'new':campaign=newCampaign();save('week',campaign);return start();
    case 'retry':return start({seed});
    case 'home':return show('title');
    case 'pause':if(screen==='drive') show('pause');return;
    case 'resume':return show('drive');
    case 'back':
      if(screen==='drive') return show('pause');
      if(screen==='pause') return show('drive');
      if(screen==='fare') {if(game.haggle.result) resumeDrive();return;}
      if(['settings','help'].includes(screen)) return show(parent);
      if(screen==='week') return show('garage');
      if(screen==='garage'||screen==='ending') return show('title');
      return;
    case 'settings':case 'help':parent=screen;return show(name);
    case 'buy':if(buy(campaign,value)) {save('week',campaign);audio.fx('buy');render();}return;
    case 'garage':case 'week':case 'ending':return show(name);
    case 'mute':case 'set': {
      const option=value||'sound';settings[option]=!settings[option];
      audio.unlock();save('settings',settings);render();
      if(value) ui.querySelector(`[data-do="${action}"]`)?.focus();
      return;
    }
    case 'full':return (document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen()).catch(()=>{});
    case 'pad':if(screen==='drive'&&!ui.querySelector('#draft')||screen==='fare'&&!mic) render();return;
    case 'hoot':hoot(game);break;
    case 'next':nextGoal(game);break;
    case 'change':if(game.change?.options[index]!==undefined) endChange(game,game.change.options[index]);break;
    case 'reply':return reply(quickReplies(game.haggle)[index]?.text);
    case 'send':return reply(ui.querySelector('input')?.value);
    case 'continue':return resumeDrive();
    case 'mic':return listen();
    default:return;
  }
  events();draw();
}
function frame(dt) {
  if(!Number.isFinite(dt)||dt<0) throw new RangeError('Expected seconds');
  controller.poll();
  clock+=dt;
  if(road()&&screen!=='drive'&&screen!=='fare') {
    if(film||clock-entered<.45) draw();
    return;
  }
  const end=elapsed+dt;
  if(screen==='fare'&&end>=releaseAt&&!audio.speaking) {
    elapsed=Math.max(elapsed,releaseAt);
    dt=end-elapsed;
    resumeDrive();
  }
  elapsed=end;
  if(screen==='drive') {
    accumulator+=dt;
    while(accumulator+1e-10>=TICK) {
      const controls=auto?autopilot(game):{...controller.read(game),help:settings.help,...input};
      step(game,controls,TICK);
      stage.step(game,settings.motion?1:0,TICK);
      accumulator-=TICK;
      events(elapsed-accumulator);
      if(game.haggle) {
        accumulator=0;captionUntil=0;said='';
        const {persona,mood}=game.haggle;
        audio.speak('/audio/'+greetingFile(persona,mood));
        return show('fare');
      }
      if(game.over) {
        summary=settleDay(campaign,game);save('week',campaign);
        return show('summary');
      }
    }
  }
  draw();
}

window.hwindi={frame,start,talk:reply,get game(){return game;},get campaign(){return campaign;},get input(){return input;},set input(value){for(const key of Object.keys(input)) delete input[key];Object.assign(input,value);},get stats(){return stage.stats;}};
if(film) Object.assign(window.hwindi,{
  unlockAudio(){audio.unlock();draw();},
  hud(visible=true){ui.style.visibility=visible?'':'hidden';},
  camera(name='chase',options={}){camera=shot(name,options);cut=clock;draw();},
  show(name){
    if(!['title','garage','week','settings','help','pause','drive','fare','change','summary','ending','king','week-end','fired'].includes(name)) throw new RangeError('Unknown screen');
    const ending=['king','week-end','fired'].includes(name);
    const missing={ending:!campaign.over,summary:!summary,fare:!game?.haggle,change:!game?.change};
    if(ending||missing[name]||['pause','drive'].includes(name)&&(!game||game.over||game.haggle)) {
      ({campaign,game,summary}=preview(name));
      seed=game.seed;elapsed=game.t;lastEvent=game.events.at(-1);
      accumulator=messageUntil=captionUntil=0;releaseAt=Infinity;said='';
      reaction=payment=null;boarded=-1;
      audio.stopVoice();stage.prepare();
      stage.step(game,settings.motion?1:0,game.at?1:0);
      if(game.haggle) audio.speak('/audio/'+greetingFile(game.haggle.persona,game.haggle.mood));
    }
    parent='title';
    show(ending?'ending':name==='change'?'drive':name);
  },
});
render();
addEventListener('resize',draw);
if(!film) {
  let last=0, samples=0, duration=0;
  function play(now) {
    const delta=last?(now-last)/1000:0;
    last=now;
    if(!document.hidden) {
      if(screen==='drive'&&delta>0) {
        duration+=delta;
        if(++samples===90) {
          if(duration>(settings.touch?3:2.15)) stage.reduce();
          duration=samples=0;
        }
      }
      frame(Math.min(delta,.15));
    }
    requestAnimationFrame(play);
  }
  document.addEventListener('visibilitychange',()=>{
    last=0;
    if(document.hidden) {if(screen==='drive')show('pause');audio.hide();stopMic();}
  });
  requestAnimationFrame(play);
}
