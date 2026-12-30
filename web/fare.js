import { greeting, persona, money } from '../sim/haggle.js';
import { quickReplies } from '../sim/talk.js';
import { stopById } from '../sim/city.js';
import { ui, tool, button } from './ui.js';

export const Speech=window.SpeechRecognition||window.webkitSpeechRecognition;
const openings=new WeakMap();

export function settlement(haggle) {
  const {fare,result}=haggle;
  const price=result.deal?result.price:0,opening=openings.get(haggle);
  const gap=Math.round((fare-price)*100)/100;
  const gain=Math.round((price-opening)*100)/100;
  const title=!result.deal?`${money(fare)} fare lost`:gap?`${money(gap)} below fare`:'Full fare!';
  const detail=!result.deal?'Passenger left':gain>0?`+${money(gain)} on first offer`:'First offer taken';
  const style=!result.deal?'lost':gap?'split':'full';
  const ticket=`<div role="status" class="settled ${style}">
    <div><b>${title}</b><span>${detail}</span></div>
    <div class="meter" aria-hidden="true"><i data-from="${opening/fare}" data-to="${price/fare}"></i></div>
    <div><span>${money(opening)} offered</span><strong>${result.deal?money(price)+' at drop-off':'No payment'}</strong></div>
    </div>`;
  return {ticket,title,style};
}

export function fare(game,said,pad,touch) {
  const {haggle}=game,{busy,result}=haggle,item=persona(haggle.persona);
  if(!openings.has(haggle)) openings.set(haggle,haggle.last);
  const last=haggle.history.at(-1);
  const quote=last?.text||greeting(item.id,haggle.mood);
  const choices=quickReplies(haggle).map(({text},index)=>button(`reply:${index}`,text,'reply')).join('');
  const hint=busy?'Draft your next reply…':pad?'↑ ↓ to choose, A to send':touch?'Or say it your way…':'Type here, or ↑ ↓ then Enter';
  const status=result?result.deal?'Agreed':'No deal':'Offer';
  ui.className='fare';
  ui.innerHTML=`<section class="conversation">
    <header><div><h2>${item.name}</h2><div class="kicker">To ${stopById[haggle.to].name}</div></div>
      <div class="prices"><span>Fare <b>${money(haggle.fare)}</b></span><span>${status} <b>${result?result.deal?money(result.price):'':money(haggle.last)}</b></span></div></header>
    <blockquote aria-live="polite"></blockquote><div class="answer">${result?settlement(haggle).ticket+button('continue','Continue','primary','arrow'):(busy?`<div class="thinking" role="status">${item.name} is thinking<i></i><i></i><i></i></div>`:choices)+
      `<form><input aria-label="Your fare offer" maxlength="200" type="text" enterkeyhint="send" autocomplete="off" placeholder="${hint}">${!busy&&Speech?tool('mic','Speak','mic'):''}${busy?'':tool('send','Send','arrow')}</form><small id="speech" role="status"></small>`}</div>
    </section>`;
  ui.querySelector('blockquote').textContent=busy?`You: ${said}`:`“${quote}”`;
  ui.scrollTop=0;
}

export function animateFare(time,beat,voice,motion) {
  const input=ui.querySelector('input');
  const typing=Number(!!input?.value);
  if(typing&&document.activeElement!==input) input.scrollLeft=input.scrollWidth;
  const space=ui.querySelector('.conversation').offsetTop/innerHeight;
  const meter=ui.querySelector('.meter i');
  if(meter) {
    const progress=motion?1-Math.max(0,1-beat/.58)**3:1;
    meter.style.scale=`${meter.dataset.from*(1-progress)+meter.dataset.to*progress} 1`;
    meter.parentElement.parentElement.style.translate=`0 ${(1-progress)*8}px`;
  }
  ui.querySelectorAll('.thinking i').forEach((dot,index)=>{
    const lift=motion*Math.max(0,Math.sin(beat*7-index*.93));
    dot.style.translate=`0 ${-lift*7}px`;dot.style.opacity=.45+.55*lift;
  });
  return {time,beat,voice,motion,typing,space};
}
