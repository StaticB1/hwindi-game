import { stops, stopById, edges, along, river, RAIL_Z, STOP_RADIUS, crossings, buildings, HUMPS } from '../sim/city.js';
import { driveState } from './ground.js';
import { guidance } from './guidance.js';
import { crossingClosed } from '../sim/agents.js';
import { CHECKPOINT, SEATS, door } from '../sim/game.js';
import { RATE, CHANGE_SECONDS } from '../sim/change.js';
import { clamp, wrap } from '../sim/rng.js';
import { ui, button, icon, key, tool, cash } from './ui.js';

const label=id=>stopById[id].name;
const rail=[[-340,RAIL_Z],[340,RAIL_Z]];
const hot=(command,sign,word)=>`<button data-hold="${command}" aria-label="${word}">${sign}</button>`;
const find=id=>document.getElementById(id);
const fill=(id,value)=>{const node=find(id);if(node.textContent!==String(value)) node.textContent=value;};
const time=left=>`${Math.floor(left/60)}:${String(left%60).padStart(2,'0')}`;

function turnCue(game,guide,keys) {
  const {turn,ahead,instruction}=guide,bus=game.kombi;
  const [leg]=game.nav.legs,point=along(edges[leg.edge],leg.s0);
  const heading=Math.atan2(point.fx*leg.dir,point.fz*leg.dir);
  if(!instruction&&Math.abs(leg.s1-leg.s0)>16&&Math.abs(wrap(heading-bus.heading))>2.18) return 'Turn around';
  if(!turn||ahead>55) return '';
  const left=turn.angle>0,word=left?'← Left':'Right →';
  if(instruction==='straight') return 'Straighten up ↑';
  if(instruction==='turn') return `${keys?(left?'W + A':'W + D'):'Go'}  •  ${word} now`;
  if(instruction==='coast') return `Ease off  •  ${word}`;
  return `${word}  •  ${Math.round(ahead)} m`;
}

function minimap(ctx,game) {
  const bus=game.kombi;
  ctx.setTransform(1,0,0,1,0,0);
  ctx.fillStyle='#24233b';ctx.fillRect(0,0,320,320);
  ctx.translate(160,182);
  ctx.save();
  const {path:exit}=guidance(game);
  const zoom=exit?3.15:1.32;
  ctx.scale(-zoom,-zoom);
  ctx.rotate(bus.heading);
  ctx.translate(-bus.x,-bus.z);
  function path(points,ink,width) {
    ctx.lineWidth=width;ctx.strokeStyle=ink;ctx.beginPath();
    for(const point of points) ctx.lineTo(...point);
    ctx.stroke();
  }
  function dot(item,color,radius) {
    ctx.beginPath();ctx.arc(item.x,item.z,radius,0,Math.PI*2);ctx.fillStyle=color;ctx.fill();
  }
  ctx.lineJoin='round';ctx.lineCap='round';
  path(river.pts,'#2c7390',river.width);
  path(rail,'#787184',2);
  for(const edge of edges) path(edge.pts,edge.kind==='dirt'?'#885953':'#696681',edge.width);
  if(exit) {
    ctx.fillStyle='#464259';
    for(const {x,z,w,d,heading} of buildings) {
      if(Math.abs(x-bus.x)>87||Math.abs(z-bus.z)>87) continue;
      ctx.save();ctx.translate(x,z);ctx.rotate(-heading);ctx.fillRect(-w/2,-d/2,w,d);ctx.restore();
    }
    path(exit.map(point=>[point.x,point.z]),'#ffbf24',3.4);
  } else path(game.nav.points,'#ffbf24',6);
  for(const stop of stops) {
    const goal=game.nav.stop===stop.id;
    dot(stop.road,goal?'#ffc125':'#fff0cb',goal?12:6);
    dot(stop.road,'#252339',goal?5:2);
  }
  if(game.day.check) dot(CHECKPOINT,'#ff573b',7);
  for(const hump of HUMPS) {
    if(Math.abs(hump.x-bus.x)>140||Math.abs(hump.z-bus.z)>140) continue;
    ctx.save();ctx.translate(hump.x,hump.z);ctx.rotate(-hump.heading);
    ctx.fillStyle='#ff7954';ctx.fillRect(-hump.width*.5,-1.5,hump.width,3);ctx.restore();
  }
  for(const rival of game.rivals) {
    if(game.race?.rival===rival.id) dot(rival,'#fff7ce',9);
    dot(rival,'#ff476a',5);
  }
  ctx.restore();
  ctx.beginPath();ctx.moveTo(0,-25);ctx.lineTo(17,15);ctx.lineTo(0,9);ctx.lineTo(-17,15);ctx.closePath();
  ctx.strokeStyle='#121127';ctx.lineWidth=6;ctx.stroke();ctx.fillStyle='#fff9e2';ctx.fill();
}

export function notice(event,payment,outcome,game) {
  switch(event.kind) {
    case 'paid': return `+${cash(payment.fare+payment.tip)}  •  ${payment.count===1?'Fare':payment.count+' fares'}${payment.tip?'  •  Tip '+cash(payment.tip):''}${event.stars<4?`  •  ${event.stars}★ ${{late:'late',crash:'you crashed',holes:'potholes',fine:'the fine',fast:'too fast',goats:'the goats'}[event.why]||'rough ride'}`:''}`;
    case 'shout':return event.who==='hwindi'&&event.stop?`${label(event.stop)}  •  Queue called!`:'';
    case 'deal': return `${outcome.title}  •  ${cash(event.price)} at drop-off`;
    case 'gotoff': return `${event.rider.name} walked  •  ${outcome.title}`;
    case 'change': return {right:'Exact change!  +6 vibe',short:'Short change  •  1 star',over:'Too much change',slow:'Too late! Fare lost'}[event.how];
    case 'depart': return event.left?`${event.left} left behind`:'';
    case 'stolen': return `${event.name} picked up at ${label(event.stop)}`;
    case 'named': return event.t>0?`${event.rider.name} at ${label(event.stop)}`:'';
    case 'passed':return `Missed ${label(event.stop)}  •  On to ${label(event.next)}`;
    case 'rescue':return 'Back on the road';
    case 'racewon':return `First to ${label(event.stop)}!  +${cash(event.cash)}`;
    case 'racelost':return `${event.name} got there first`;
    case 'hump':return event.fast?'Speed hump! Ease off':'';
    case 'crash':return event.free?'Careful! The next one costs you':`Crash!  −${(event.big?32:14)*(game.day.learn?.5:1)} vibe${event.stars?`  •  ${event.stars}★`:''}`;
    default: return {red:'Red light!',pothole:'Pothole!  −5 vibe',close:'Close call!  +7 vibe',full:'Full house!',fine:'Speeding  −$2'}[event.kind];
  }
}

const tricks={air:'Jump',close:'Close call',draft:'Slipstream',slide:'Slide',smash:'Knockover',race:'Race won'};
function challenges(game) {
  const parts=['wish','race','run'].map(find);
  let last=game.events.at(-1),wish,bank;
  function card(index,title,detail,progress=1,state='') {
    const panel=parts[index];
    panel.hidden=!title;
    if(!title) return;
    fill(panel.id+'-title',title);fill(panel.id+'-detail',detail);
    panel.style.setProperty('--remaining',clamp(progress,0,1));
    panel.className=state;
  }
  return ()=>{
    const {ask,race,combo,kombi:bus,t}=game;
    const events=game.events;
    if(events.at(-1)!==last) {
      for(let index=events.lastIndexOf(last)+1;index<events.length;index++) {
        const event=events[index];
        if(event.kind==='askdone'||event.kind==='askfailed') wish=event;
        if(event.kind==='bank'||event.kind==='dropped') bank=event;
      }
      last=events.at(-1);
    }
    find('challenges').hidden=!!game.change;
    if(ask) {
      const rider=game.aboard.find(item=>item.id===ask.rider);
      const goal=rider?label(rider.to):'Drop-off';
      const detail={quick:`${goal} in ${Math.ceil(ask.left)}s`,gentle:'No bumps to '+goal,air:'Jump the railway',wild:'Bank 60 style points'}[ask.kind];
      card(0,`${ask.name} · +${cash(ask.reward)}`,detail,ask.of?ask.left/ask.of:1,ask.of&&ask.left<8?'urgent':'');
    } else if(wish&&t-wish.t<2.7) {
      card(0,wish.rider?.name||'Request',wish.cash?`Wish granted! +${cash(wish.cash)}`:'Wish missed',1,wish.cash?'won':'lost');
    } else card(0);
    if(race) {
      const gap=Math.round(race.them-race.you);
      card(1,`Race · ${label(race.stop)}`,`${race.name} ${gap===0?'level':`${Math.abs(gap)} m ${gap>0?'back':'ahead'}`}`,1,gap<0?'urgent':'');
    } else card(1);
    if(bus.air>.12) card(2,'Air time',bus.air.toFixed(2)+' s');
    else if(combo) card(2,`${tricks[combo.last]} · ×${combo.times}`,`${combo.points*combo.times} style`,combo.left/combo.of);
    else if(bank&&t-bank.t<1.86) {
      card(2,`${bank.points} style`,bank.kind==='dropped'?'Run lost':`Banked${bank.cash?' +'+cash(bank.cash):''}`,1,bank.kind==='dropped'?'lost':'won');
    } else if(game.draft>.12) card(2,'Slipstream',game.draft>.96?'In the tow':'Hold the line',game.draft);
    else card(2);
  };
}

export function hud(game,touch,pad) {
  ui.className=`hud ${touch?'touch':''}`;
  ui.innerHTML=`<div class="top">
    <div class="clock block">${icon('clock')}<b id="time"></b><div>${game.day.name}<small>${game.day.title}</small></div></div>
    <div class="account block"><div><div class="load">${icon('user')}<b id="riders"></b>/${SEATS}</div><div id="seats" aria-label="Passenger moods"></div></div><div class="wallet"><b id="cash"></b> / $${game.day.target}<div><i id="earn"></i></div></div></div>
    ${tool('pause','Pause (Esc)','pause')}</div>
    <div id="nav-pin"><span id="destination"></span><i></i></div>
    <div class="mapgroup"><canvas id="map" width="320" height="320"></canvas>${button('next','<span id="nextname"></span>','next','map')}</div>
    <div class="gauge"><div class="dial"><b id="gear" aria-label="Gear"></b><b id="speed"></b> KM/H</div><div class="tach" aria-label="Engine speed"><i id="rpm"></i></div><div class="vibe"><span>VIBE <b id="energy"></b></span><div><i id="vibebar"></i></div></div><span id="rating"></span></div>
    <div id="challenges">${['wish','race','run'].map(id=>`<div hidden id="${id}"><b id="${id}-title"></b><span id="${id}-detail"></span></div>`).join('')}</div>
    <div id="notice" role="status"></div><div id="caption" aria-live="polite"></div><div id="cue"></div><div id="change"></div>
    ${touch?`<div class="steer">${hot('left',icon('back'),'Steer left')}${hot('right',icon('arrow'),'Steer right')}</div>
      <div class="pedals">${button('hoot','', 'horn','horn')}${hot('slide','P','Handbrake')}${hot('brake','Brake','Brake or reverse')}${hot('gas','Go','Accelerate')}</div>`:
      `<div class="hints">${(pad?[['RT','Drive'],['LT','Brake'],['A','Slide'],['X','Hoot'],['Y','Route']]:[['WASD','Drive'],['Space','Slide'],['H','Hoot'],['N','Route'],['Esc','Pause']]).map(([code,word])=>key(code)+word).join(' ')}</div>`}`;
  const map=find('map').getContext('2d');
  const progress=challenges(game);
  const seats=Array.from({length:SEATS},()=>find('seats').appendChild(document.createElement('i')));
  let change, mapTick=-1,approaching,walkLength;
  return (view,message,caption,reaction,boarded,motion)=>{
    const bus=game.kombi,goal=stopById[game.nav.stop];
    const current=stopById[game.at];
    const draft=find('draft');
    if(draft&&!game.waiting.some(rider=>String(rider.id)===draft.dataset.rider&&rider.from===game.at)) draft.remove();
    const distance=point=>Math.hypot(bus.x-point.x,bus.z-point.z);
    const gap=distance(goal.road);
    const guide=guidance(game);
    const near=gap<STOP_RADIUS;
    const waiting=current?game.waiting.filter(rider=>rider.from===game.at):[];
    const queue=waiting.length;
    const off=game.aboard.filter(rider=>rider.to===game.at).length;
    const fast=game.rivals.find(rival=>rival.id==='fast');
    if(game.t-mapTick>.05||game.t===0) {
      minimap(map,game);mapTick=game.t;
      for(const seat of seats) seat.className='';
      for(const rider of game.aboard) seats[rider.seat].className=rider.mood>.66?'happy':rider.mood>.45?'okay':'upset';
    }
    fill('time',time(Math.ceil(game.left)));
    find('time').classList.toggle('danger',game.left<30);
    fill('cash',cash(game.cash));fill('riders',game.aboard.length);
    find('earn').style.width=`${Math.min(100,game.cash/game.day.target*100)}%`;
    fill('rating',game.day.derby?`You ${game.delivered}  •  Fast Lane ${fast.took}`:`★ ${game.rating.toFixed(1)}  ·  ${game.delivered} dropped`);
    const {gear,rpm}=driveState(bus);
    fill('gear',gear<0?'R':gear);fill('speed',Math.round(bus.speed*3.6));
    find('rpm').style.clipPath=`inset(0 ${(1-clamp(rpm,0,1))*100}% 0 0)`;
    progress();
    fill('energy',Math.round(game.vibe));find('vibebar').style.width=`${game.vibe}%`;
    fill('nextname',`${goal.name}  ·  ${Math.round(gap<55?gap:game.nav.length)} m`);
    const target=guide.turn||goal;
    const pin=find('nav-pin');
    const projected=view.project(target.x,5.9,target.z);
    const angle=wrap(Math.atan2(target.x-bus.x,target.z-bus.z)-bus.heading);
    const edge=Math.abs(projected.x)>.81||projected.z>1;
    const direction=angle>0?-1:1;
    pin.style.left=`${50+ (edge?direction*36:projected.x*50)}%`;
    pin.style.top=`${edge?35:clamp(50-projected.y*50,22,47)}%`;
    pin.className=edge?(direction===1?'east':'west'):'';
    pin.hidden=!!current||!!game.change||near||!!guide.path||guide.instruction==='straight'||guide.instruction==='turn';
    const name=goal.id==='rank'?'The Rank':goal.name;
    fill('destination',guide.turn?(guide.turn.angle>0?'← '+name:name+' →'):name);
    let cue='';
    const hoot=pad?'X':touch?'Tap horn':'H';
    const drive=pad?'RT':touch?'Hold GO':'W / ↑';
    const brake=pad?'LT  Brake':touch?'Brake':'S / ↓  Brake';
    const stopping=bus.speed**2/(2*game.car.brake*(game.day.wet?.65:1));
    const behind=Math.abs(wrap(Math.atan2(goal.road.x-bus.x,goal.road.z-bus.z)-bus.heading))>1.85;
    const drop=game.aboard.filter(rider=>rider.to===goal.id);
    const task=drop.length?`${goal.name}  •  ${drop.length} off  •  ${cash(drop.reduce((sum,rider)=>sum+rider.fare,0))}`:`Pick up at ${goal.name}`;
    const braking=near||!behind&&gap<stopping+STOP_RADIUS-2;
    const hump=bus.speed>10&&bus.road&&HUMPS.some(item=>item.edge===bus.road.edge&&distance(item)<bus.speed*1.35
      &&(item.x-bus.x)*Math.sin(bus.heading)+(item.z-bus.z)*Math.cos(bus.heading)>2);
    if(current) {
      const busy=off>0||queue>0&&game.aboard.length<SEATS;
      const wait=game.called>game.t?'Queue called':`${hoot} to hurry`;
      cue=off?`${current.name}  •  ${off} getting off`:busy?`${Math.min(queue,SEATS-game.aboard.length)} boarding  •  ${wait}`:`${drive}  •  ${task}`;
    } else if(guide.path) {
      const reverse=pad?'LT':touch?'Brake':'S / ↓';
      cue=guide.reverse&&bus.speed<2.5?`${reverse}  •  Reverse out`:guide.angle>.53?'← Left to road':guide.angle<-.53?'Right to road →':'Rejoin the road ↑';
    } else if(braking) cue=`${brake} now  •  ${near?'Stop to open doors':'Stop in ring'}`;
    else if(game.day.check&&distance(CHECKPOINT)<49) cue='Police  •  Stay under 21 km/h';
    else if(crossings.some(item=>distance(item)<33&&crossingClosed(game.t,item.x))) cue='Train! Stop at the barrier';
    else if(game.goats.on&&game.goats.herd.some(animal=>distance(animal)<26)) cue=hoot+'  •  Clear the goats';
    else if(hump) cue='Hump ahead  •  Under 40 km/h';
    else if(behind&&gap<55) cue='Turn back  •  '+goal.name;
    else if(gap<37) cue='Stop in the yellow ring';
    else if(bus.speed<2||game.t<2) cue=`${drive}  •  ${task}`;
    else cue=(game.help?'':turnCue(game,guide,!pad&&!touch))||(bus.sliding?'Sliding!':task);
    fill('cue',game.change?'':cue);
    const sign=find('cue');
    sign.classList.toggle('braking',!current&&!guide.path&&(braking||guide.instruction==='coast'));
    const rider=!off&&!game.change&&game.aboard.length<SEATS&&(waiting.find(item=>item.state==='coming')||waiting.find(item=>item.persona)||waiting[0]);
    if(rider) {
      const step=door(bus),remaining=Math.hypot(step.x-rider.x,step.z-rider.z);
      if(rider!==approaching) {
        sign.dataset.rider=`${rider.name||rider.kind} → ${label(rider.to)}  ·  ${cash(rider.fare)}`;
        walkLength=Math.max(remaining,1);
      }
      sign.style.setProperty('--walk',Math.max(.05,1-remaining/walkLength));
    } else if(approaching) delete sign.dataset.rider;
    approaching=rider;
    fill('notice',game.change?'':message);
    const age=game.t-(reaction?.t??-2),kind=reaction?.kind;
    const reward=['paid','deal','close','full','racewon'].includes(kind)||reaction?.how==='right';
    const impact=['crash','pothole','fine','red'].includes(kind);
    const banner=find('notice');
    banner.className=reward?'reward':impact||kind==='gotoff'?'impact':'';
    const pop=motion?Math.sin(Math.min(age*10,Math.PI))*.15:0;
    banner.style.scale=1+pop;
    banner.style.translate=`0 ${motion?10*Math.max(0,1-age*7):0}px`;
    find('cash').style.scale=kind==='paid'?1+pop:1;
    find('riders').style.scale=motion?1+.33*Math.sin(Math.min((game.t-boarded)*10,Math.PI)):1;
    ui.style.boxShadow=motion&&impact&&age<.45?`inset 0 0 12vmin #ff411d${Math.round((.45-age)*380).toString(16).padStart(2,'0')}`:'';
    fill('caption',caption);
    if(change!==game.change) {
      change=game.change;
      find('change').innerHTML=change?`<div class="change-top">${cash(change.note)} paid &nbsp;−&nbsp; ${cash(change.fare)} fare</div><small>$1 = ${RATE.zigPerUsd} ZiG &nbsp; • &nbsp; Give change</small><div class="choices">${change.options.map((amount,index)=>button('change:'+index,`${touch&&!pad?'':key(pad?['X','A','B'][index]:index+1)} ${amount} ZiG`)).join('')}</div><i id="deadline"></i>`:'';
    }
    if(change) find('deadline').style.width=`${100*change.left/CHANGE_SECONDS}%`;
  };
}
