import { ui } from './ui.js';
import { SEATS } from '../sim/game.js';

export function controls(dispatch, state, unlock) {
  const held=new Set(), inherited=new Set(), pointers=new Map();
  let tap,neutral=false;
  const padInput={throttle:0,steer:0,handbrake:false};
  const buttons=()=>[...ui.querySelectorAll('button:not(:disabled)')];
  const menuButtons=()=>state().screen==='title'?[...ui.querySelectorAll('nav button')]:ui.querySelector('.reply')?[...ui.querySelectorAll('.reply')]:buttons();
  function clear() {
    for(const code of held) inherited.add(code);
    held.clear();
    neutral=false;tap=null;
    for(const node of pointers.values()) node.classList.remove('pressed');
    pointers.clear();
    Object.assign(padInput,{throttle:0,steer:0,handbrake:false});
  }
  function move(delta) {
    const list=menuButtons(), index=list.indexOf(document.activeElement);
    const next=list[(index<0?delta<0?list.length-1:0:(index+delta+list.length)%list.length)];
    next?.focus({preventScroll:true});
    next?.scrollIntoView({block:'nearest'});
  }
  function select() {
    const choosing=state().screen==='fare'&&!state().game.haggle.result;
    const button=buttons().includes(document.activeElement)?document.activeElement:choosing?null:menuButtons()[0];
    button?.click();
  }
  function type(event,input) {
    event.preventDefault();
    input.focus();
    if(input.value.length<input.maxLength) input.setRangeText(event.key,input.selectionStart,input.selectionEnd,'end');
  }
  function down(event) {
    const code=event.code, {screen,game}=state();
    if(event.metaKey||event.ctrlKey||event.altKey||event.isComposing) return;
    unlock();
    const enter=event.key==='Enter';
    if(!event.repeat) inherited.delete(code);
    if(event.repeat&&(enter||inherited.has(code)||held.has(code)||screen==='fare'&&!(event.target instanceof HTMLInputElement))) {
      event.preventDefault();return;
    }
    if(event.target instanceof HTMLInputElement) {
      if(code==='Escape') {event.target.blur();if(screen==='drive') event.target.remove();}
      if(!event.target.value&&screen==='fare'&&['ArrowUp','ArrowDown'].includes(code)) {
        event.preventDefault();move(code==='ArrowUp'?-1:1);
      }
      return;
    }
    if(code==='Tab') return;
    const printable=event.key.length===1&&code!=='Space';
    if(printable&&screen==='fare'&&state().fresh&&/^Key[WASDHN]$/.test(code)) {event.preventDefault();inherited.add(code);return;}
    if(printable&&screen==='fare'&&!game.haggle.result) return type(event,ui.querySelector('input'));
    if(printable&&screen==='drive'&&game.at&&game.aboard.length<SEATS&&!game.change&&!/^Key[WASDHNP]$/.test(code)) {
      const rider=game.waiting.find(item=>item.persona&&item.from===game.at);
      if(rider) {
        const draft=ui.querySelector('#draft')||ui.appendChild(document.createElement('input'));
        draft.id='draft';draft.maxLength=200;draft.dataset.rider=rider.id;
        draft.setAttribute('aria-label','Draft fare offer');
        return type(event,draft);
      }
    }
    if(code==='Space'||code.startsWith('Arrow')||enter) event.preventDefault();
    held.add(code);
    if(event.repeat) return;
    if(code==='Escape'||code==='KeyP') return dispatch('back');
    const number=Number(event.key)-1;
    if(number>=0&&number<3&&screen==='drive'&&game.change) dispatch('change:'+number);
    if(screen==='drive') {
      if(code==='KeyH') dispatch('hoot');
      if(code==='KeyN') dispatch('next');
      if(code==='Enter'&&buttons().includes(document.activeElement)) select();
      return;
    }
    if(code==='ArrowDown'||code==='ArrowRight') move(1);
    if(code==='ArrowUp'||code==='ArrowLeft') move(-1);
    if(enter||code==='Space'&&screen!=='fare') select();
  }
  addEventListener('keydown',down);
  addEventListener('keyup',event=>{held.delete(event.code);inherited.delete(event.code);});
  addEventListener('blur',clear);
  ui.addEventListener('click',event=>{
    const node=event.target.closest('[data-do]');
    if(node?.matches('.reply,[data-do="mic"],[data-do="send"]')&&event.detail) {
      event.preventDefault();
      if(node!==tap) return;
      tap=null;
    }
    if(node?.matches('.reply')&&!state().ready) {event.preventDefault();node.blur();return;}
    if(node) {event.preventDefault();unlock();dispatch(node.dataset.do);}
  });
  ui.addEventListener('submit',event=>{event.preventDefault();dispatch('send');});
  ui.addEventListener('pointerdown',event=>{
    unlock();
    tap=state().ready?event.target.closest('[data-do]'):null;
    const node=event.target.closest('[data-hold]');
    if(!node) return;
    event.preventDefault();
    node.setPointerCapture(event.pointerId);
    node.classList.add('pressed');pointers.set(event.pointerId,node);
  });
  function release(event) {
    const node=pointers.get(event.pointerId);
    if(!node) return;
    pointers.delete(event.pointerId);
    if(![...pointers.values()].includes(node)) node.classList.remove('pressed');
  }
  for(const name of ['pointerup','pointercancel','lostpointercapture']) ui.addEventListener(name,release);
  ui.addEventListener('contextmenu',event=>{if(state().screen==='drive')event.preventDefault();});
  let last=[],usingPad=false,allowed=true;
  function poll() {
    if(!allowed) return;
    let pad;
    try {pad=Array.from(navigator.getGamepads?.()||[]).find(Boolean);}
    catch {allowed=false;clear();return;}
    if(!pad) {
      if(usingPad) {last=[];usingPad=false;clear();dispatch('pad');}
      return;
    }
    const pressed=pad.buttons.map(button=>button.pressed);
    pressed[12]||=pad.axes[1]<-.66;
    pressed[13]||=pad.axes[1]>.66;
    const edge=index=>pressed[index]&&!last[index];
    const {screen,game}=state();
    if(!usingPad) {usingPad=true;neutral=false;dispatch('pad');}
    if(screen==='fare'&&!game.haggle.result&&(!neutral||game.haggle.busy||!state().ready)) {
      neutral=!game.haggle.busy&&![0,1,2,12,13,14,15].some(index=>pressed[index]);
      last=pressed;return;
    }
    if(pressed.some(Boolean)) unlock();
    if(edge(9)) dispatch('back');
    else if(screen==='drive') {
      padInput.throttle=(pad.buttons[7]?.value||0)-(pad.buttons[6]?.value||0);
      padInput.steer=Math.abs(pad.axes[0])>.13?pad.axes[0]:Number(!!pressed[15])-Number(!!pressed[14]);
      padInput.handbrake=!!pressed[4]||!!pressed[0]&&!game.change;
      if(edge(3)) dispatch('next');
      if(edge(5)||edge(2)&&!game.change) dispatch('hoot');
      if(game.change) [2,0,1].forEach((button,index)=>{if(edge(button)) dispatch('change:'+index);});
    } else {
      if(edge(12)||edge(14)) move(-1);
      else if(edge(13)||edge(15)) move(1);
      else if(edge(0)) select();
      else if(edge(1)) dispatch('back');
    }
    last=pressed;
  }
  let stopped=false;
  function read(game) {
    const active=command=>[...pointers.values()].some(node=>node.dataset.hold===command);
    const gas=held.has('KeyW')||held.has('ArrowUp')||active('gas');
    const brake=held.has('KeyS')||held.has('ArrowDown')||active('brake');
    const left=held.has('KeyA')||held.has('ArrowLeft')||active('left');
    const right=held.has('KeyD')||held.has('ArrowRight')||active('right');
    const amount=gas||brake?Number(gas)-Number(brake):padInput.throttle;
    if(amount>=0) stopped=false;
    else if(!game.at) stopped=game.kombi.forward>1.4;
    return {throttle:game.at&&stopped?0:amount,steer:left||right?Number(right)-Number(left):padInput.steer,handbrake:held.has('Space')||active('slide')||padInput.handbrake||!!game.at&&stopped};
  }
  return {clear,read,poll,get pad(){return usingPad;}};
}
