import { DAYS, UPGRADES, today } from '../sim/days.js';
import { stopById } from '../sim/city.js';

const paths={
  start:'M6 3l14 9-14 9z',
  arrow:'M4 10h10l-4-5 3-2 9 9-9 9-3-2 4-5H4z',
  pause:'M5 4h5v16H5zM14 4h5v16h-5z',
  sound:'M2 9h4l6-5v16l-6-5H2zm13-2q6 5 0 10l-1-2q4-3 0-6zm3-4q10 9 0 18l-1.5-2q8-7 0-14z',
  mute:'M2 9h4l6-5v16l-6-5H2zm12 0 2-2 3 3 3-3 2 2-3 3 3 3-2 2-3-3-3 3-2-2 3-3z',
  full:'M3 3h7v3H6v4H3zm11 0h7v7h-3V6h-4zM3 14h3v4h4v3H3zm15 0h3v7h-7v-3h4z',
  settings:'M3 5h4V3h4v2h10v3H11v2H7V8H3zm0 11h10v-2h4v2h4v3h-4v2h-4v-2H3z',
  help:'M9 9H5a7 7 0 1 1 12 5l-3 2h-4v-2q6-4 5-6a3 3 0 0 0-6 1m1 9h4v4h-4z',
  user:'M12 2a5 5 0 1 0 0 10 5 5 0 1 0 0-10M3 22v-2a9 6 0 1 1 18 0v2z',
  clock:'M9 1h6v2H9zm3 3a9.5 9.5 0 1 0 .01 0M11 7v6l5 3 1-2-4-2V7z',
  map:'M12 1a8 8 0 0 1 8 8q0 6-8 14Q4 15 4 9a8 8 0 0 1 8-8m0 5a3 3 0 1 0 .001 0z',
  mic:'M9 5a3 3 0 1 1 6 0v6a3 3 0 0 1-6 0zM5 10h2q0 6 5 6t5-6h2q0 7-6 8v4h-2v-4q-6-1-6-8',
  horn:'M2 9h5l10-5v16L7 15H2zm17-1h2q4 4 0 8h-2q3-4 0-8',
  back:'M21 10H10l5-5-3-2-10 9 10 9 3-2-5-5h11z',
  steering:'M12 1a11 11 0 1 0 .01 0M4 10a8 8 0 0 1 16 0zm0 3q6 1 6 7a8 8 0 0 1-6-7m10 7q0-6 6-7a8 8 0 0 1-6 7',
  garage:'M2 21V7l10-5 10 5v14h-3V10H5v11zm5-9h10v3H7zm0 5h10v3H7z',
};
export const icon=name=>`<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" fill-rule="evenodd" d="${paths[name]}"/></svg>`;
export const key=text=>`<kbd>${text}</kbd>`;
export const cash=value=>`$${value.toFixed(2)}`;
export const button=(id,label,style='',symbol='')=>`<button data-do="${id}" class="${style}">${symbol?icon(symbol):''}<span>${label}</span></button>`;
export const tool=(id,label,symbol)=>`<button type="${id==='send'?'submit':'button'}" data-do="${id}" title="${label}" aria-label="${label}" class="tool">${icon(symbol)}</button>`;
export const ui=document.querySelector('#ui');
const primary=(id,text,symbol='arrow')=>button(id,text,'primary',symbol);
const back=()=>button('back','Back','plain','back');
function days(campaign) {
  const tiles=DAYS.map((day,index)=>{
    const result=campaign.log.find(entry=>entry.day===day.id);
    const state=result?(result.met?'won':'lost'):index===campaign.day?'current':'';
    return `<div class="${state}">${day.id}<strong>${result?cash(result.cash):'$'+day.target}</strong></div>`;
  });
  return `<div class="days">${tiles.join('')}</div>`;
}
const row=(label,value)=>`<div class="row"><span>${label}</span><b>${value}</b></div>`;
const badge={
  king:'M1 12 15 24 25 4 35 24 49 12 43 38H7ZM8 42h34v5H8Z',
  week:'M25 3 32 18 49 20 36 32 40 49 25 41 10 49 14 32 1 20 18 18Z',
  fired:'M28 29A15 15 0 1 0 21 22L2 41v7h9v-5h7v-5h5ZM34 10a5 5 0 1 1-.01 10A5 5 0 0 1 34 10Z',
};

function passengers(game) {
  const groups=new Map();
  for(const rider of game.aboard) groups.set(rider.to,(groups.get(rider.to)||0)+1);
  if(!groups.size) return '';
  return `<div class="manifest">${[...groups].map(([id,count])=>`<span>${count} → ${stopById[id].name}</span>`).join('')}</div>`;
}

export function menu(screen,campaign,settings,summary,paused,ownerLine,game) {
  const day=today(campaign);
  const panel=(kicker,title,body,extra='')=>`<section class="sheet ${extra}"><div class="kicker">${kicker}</div><h2>${title}</h2>${body}</section>`;
  const saved=campaign.log.length>0;
  const options=`${button('help','How to play','plain','steering')}${button('settings','Settings','plain','settings')}`;
  const screens={
    title:()=>`<div class="cover"><div class="utilities">${tool('mute',settings.sound?'Mute':'Unmute',settings.sound?'sound':'mute')}${document.fullscreenEnabled?tool('full','Full screen','full'):''}</div>
      <div class="title-menu"><div class="brand"><h1 data-text="HWINDI">HWINDI</h1><div class="subtitle">The Kombi Game</div></div>
      <nav>${primary(campaign.over?'ending':saved?'garage':'start',campaign.over?'Week results':saved?'Continue week':'Start shift','start')}${options}</nav></div>
      <div class="cover-foot">${key('Enter')} Select &nbsp; ${key('↑')}${key('↓')} Navigate</div></div>`,
    help:()=>panel('Driver’s guide','How to play',`<p>Follow the yellow arrows. Stop inside the ring to open the door. Hoot nearby to fill up faster. With steering help on, the kombi takes the corners while you leave the wheel alone, and pulls up at the ring when you let go.</p>
      <div class="guide">${row('Drive / brake / reverse','W S · ↑ ↓ · RT LT')}${row('Steer','A D · ← → · Left stick')}${row('Handbrake','Space · A')}${row('Hoot / next stop','H / N · X / Y')}${row('Pause','Esc · Start')}${row('Fare','Type or ↑ ↓ · Enter / A')}${row('Change','1 2 3 · X A B')}</div>
      <p>Chain slides, jumps, near misses and slipstreams. Drive clean for a few seconds to bank the run. A crash loses it.</p>
      <p>Beat rivals to the queue. Grant a rider’s wish for an extra dollar. Drop riders off to collect fares. Miss three targets and you lose the keys.</p>${back()}`),
    settings:()=>panel('Preferences','Settings',`${[['sound','All sound'],['music','Music'],['voice','Voices'],['motion','Camera motion'],['wide','High camera'],['touch','Touch controls'],['help','Steering help']].map(([id,label])=>button(`set:${id}`,`${label}<b>${settings[id]?'On':'Off'}</b>`,'switch')).join('')}<p>Spoken lines are always captioned.</p>${back()}`),
    pause:()=>panel(`${day.name} / ${day.title}`,'Paused',`<p>${day.text}</p>${game.ask?`<p>${game.ask.name}: “${game.ask.text}”</p>`:''}${passengers(game)}${days(campaign)}${primary('resume','Resume','start')}${options}${button('retry','Restart shift','plain','back')}${button('home','Return to title','plain')}`),
    summary:()=>panel(`${summary.day.name} • Shift complete`,summary.met?'Target met!':'Short shift',`<div class="takings">${row('Total fares & tips',cash(summary.cash))}${row('Owner’s target',cash(summary.target))}${row(summary.met?'You keep':'Short by',cash(summary.met?summary.kept:summary.target-summary.cash))}</div>
      <div class="results"><div class="stats"><span><b>${summary.delivered}</b>Delivered</span><span><b>${summary.rating} ★</b>Rating</span><span><b>${Math.round(summary.best)}</b>Best vibe</span></div>
      ${summary.tricks?`<div class="stats"><span><b>${summary.tricks.best}</b>Best run</span><span><b>${summary.tricks.races}</b>Races won</span><span><b>${summary.tricks.asks}</b>Wishes met</span></div>
      <div class="bonus">Style tips <b>${cash(summary.tricks.banked)}</b>${summary.tricks.jumps?` · ${summary.tricks.jumps===1?'1 jump':summary.tricks.jumps+' jumps'} · Best <b>${summary.tricks.longest.toFixed(2)} s</b>`:''}</div>`:''}</div>
      <p>${summary.rivals.map(rival=>`${rival.name}: ${rival.took}`).join(' · ')}<br>Missed targets: ${campaign.strikes} / 3</p><div class="owner">${ownerLine}</div>${primary(campaign.over?'ending':'garage',campaign.over?'Week results':'Go to garage',campaign.over?'arrow':'garage')}`),
    garage:()=>panel(`Savings ${cash(campaign.savings)} • ${campaign.strikes}/3 strikes`,'Garage',`${UPGRADES.map(item=>{
      const level=campaign.up[item.id]||0, price=item.prices[level];
      return `<button class="upgrade" data-do="buy:${item.id}" ${!price||price>campaign.savings?'disabled':''}><span>${item.name} <i>${'▰'.repeat(level)}${'▱'.repeat(3-level)}</i><small>${item.text}</small></span><b>${price?'$'+price:'Max'}</b></button>`;
    }).join('')}${primary('week',day.name+' briefing')}${button('home','Return to title','plain')}`,'garage'),
    week:()=>panel(`Shift ${campaign.day+1} of 6 • ${day.name}`,day.title,`${days(campaign)}<p>${day.text}</p>${row('Owner’s target',cash(day.target))}${row('Missed targets',campaign.strikes+' / 3')}${primary('start','Start shift','start')}${button('garage','Garage','plain','garage')}`),
    ending:()=>{
      const [title,line]={fired:['Keys, please','Three missed targets. The owner gave the keys to his nephew.'],week:['Week complete','You kept the keys. Fast Lane still rules the Rank.'],king:['King of the Rank','You beat Fast Lane and paid the owner. The Rank is yours.']}[campaign.over];
      const emblem=`<svg class="badge" aria-hidden="true" viewBox="0 0 50 50"><path fill="currentColor" fill-rule="evenodd" d="${badge[campaign.over]}"/></svg>`;
      return panel('End of the week',emblem+title,`<p>${line}</p>${days(campaign)}${row('Riders delivered',campaign.log.reduce((sum,entry)=>sum+entry.delivered,0))}${row('Savings',cash(campaign.savings))}<div class="owner">${ownerLine}</div>${primary('new','New week','start')}${button('home','Return to title','plain')}`,'result-'+campaign.over);
    },
  };
  ui.className=screen==='title'?'':`overlay ${screen} ${paused?'paused':''}`;
  ui.innerHTML=screens[screen]();
}
