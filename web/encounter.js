import * as THREE from 'three';
import { half } from './shapes.js';
import { Sculpt, tint } from './sculpt.js';
import { outfits, complexions, cast, regularHead, expressionSheet, ground, dress } from './people.js';
import { clamp } from '../sim/rng.js';

const ink='#25152b', gold='#ffbd27', ivory='#fff3d7';

function marketBasket(body) {
  body.at(-.358,0,.364,-.19);
  body.profile('#e59937',[[.432,.133,.126,0,.73],[.49,.161,.145],[.808,.191,.161],[.826,.192,.169]],18);
  for(const height of [.691,.723,.777,.82]) {
    const width=.192-(.82-height)*.08;
    body.profile(height===.723?ivory:'#a9412d',[[height-.012,width,.172],[height+.011,width,.172]],18);
  }
  for(let index=-4;index<=4;index++) {
    const angle=index*.34;
    body.gem(ivory,.18*Math.sin(angle),.63,.153*Math.cos(angle),.036,.064,.027,0,angle);
  }
  for(const [across,up,forward] of [[-.115,.834,.014],[0,.814,.093],[.111,.823,.029],[.02,.874,-.04]]) {
    body.oval('#ef3820',across,up,forward,.147,.126,.14);
    for(const angle of [0,1.53]) body.oval('#5a983a',across,up+.06,forward,.088,.019,.031,0,angle);
    body.oval('#ffbd80',across-.024,up+.028,forward+.057,.024,.012,.019);
  }
  body.cord('#884427',[[-.158,.814,0],[-.141,.953,-.09],[0,.999,-.172],[.138,.953,-.09],[.162,.814,0]],.014);
  body.at();
}

function wardrobe(root, body, id) {
  const skin=complexions[id], cloth=outfits[id];
  const wrap=id==='gogo'||id==='vendor';
  body.post(tint(skin,.72),0,1.345,.006,.195,.251,.19,18);
  if(wrap) {
    root.add(dress(id,true));
    if(id==='vendor') marketBasket(body);
    for(let index=-7;index<=7;index++) {
      const angle=index*.18;
      body.oval(index%2?gold:ivory,.178*Math.sin(angle),1.288-.095*Math.cos(angle),.115+.132*Math.cos(angle),.038,.038,.038);
    }
    body.post(tint(cloth,.7),0,.425,0,.78,.432,.649,24);
  } else {
    body.profile(cloth,[[.65,.242,.178,0,.5],[.74,.249,.183],[.79,.237,.173,0,.8],[.95,.24,.176],[1.145,.279,.19],[1.223,.322,.169],[1.263,.255,.142],[1.31,.111,.102,0,.63]],24);
    body.post(ink,0,.445,0,.486,.51,.482,18);
  }
  body.post(wrap?gold:id==='preacher'?ink:ivory,0,1.297,.004,.284,.049,.238,20);
  if(id==='student') {
    body.cord('#163249',[[-.134,1.206,.191],[-.169,1.278,.083],[0,1.312,-.114],[.169,1.278,.083],[.134,1.206,.191]],.024,24);
    for(const side of [-1,1]) {
      body.cord('#243752',[[side*.17,.768,.147],[side*.206,1.105,.145],[side*.196,1.252,.08],[side*.175,1.257,-.115]],.038);
      body.box('#c9d6d4',side*.204,1.08,.187,.073,.036,.014,0,0,side*-.09);
      body.oval('#162542',side*.123,1.205,.19,.134,.139,.102);
      body.oval(gold,side*.123,1.205,.223,.112,.119,.063);
      body.oval('#30446a',side*.123,1.205,.244,.081,.087,.035);
    }
    for(let index=0;index<3;index++) body.box([gold,ivory,'#cd2440'][index],0,1.115-index*.042,.194,.224-index*.05,.031,.012,0,0,.13);
  } else if(id==='nurse') {
    body.cord('#163452',[[-.134,1.016,.194],[-.197,1.097,.168],[-.143,1.274,.1],[0,1.31,-.105],[.16,1.26,.098],[.177,1.134,.175],[.123,.873,.183]],.013,28);
    body.post(ink,.123,.881,.199,.09,.038,.09,18,half);
    body.post('#adcece',.123,.881,.22,.068,.012,.068,18,half);
    body.round(ivory,-.12,1.027,.18,.13,.083,.017,0,-.28);
    body.box('#d93a48',-.14,1.027,.187,.034,.049,.014,0,-.28);
    for(const height of [1.04,1.023]) body.box('#539798',-.087,height,.205,.046,.008,.012,0,-.28);
  } else if(id==='clerk'||id==='preacher') {
    const pastor=id==='preacher';
    for(const side of [-1,1]) {
      body.round(pastor?'#242438':ivory,side*.082,1.245,.145,.143,.103,.052,-.38,side*.36,side*-.51);
      body.cord(tint(cloth,.68),[[side*.174,1.258,.111],[side*.141,1.182,.17],[side*.042,.957,.182]],.01);
    }
    if(pastor) {
      body.box(ivory,0,1.278,.144,.097,.069,.055);
      body.cord(gold,[[-.17,1.25,.141],[-.112,1.05,.182],[0,.944,.2],[.112,1.05,.182],[.17,1.25,.141]],.005);
      body.box(gold,0,.902,.201,.019,.108,.013);
      body.box(gold,0,.923,.201,.073,.018,.013);
    } else {
      body.profile('#b32543',[[.766,.001,.002,.202],[.816,.055,.009,.202],[1.204,.032,.012,.212]],10);
      body.round('#cd2649',0,1.212,.199,.091,.084,.051,0,0,.785);
      for(let index=0;index<4;index++) body.box('#f57c60',0,.874+index*.079,.222,.082-index*.006,.014,.009,0,0,.45);
      body.box(gold,-.015,1.035,.232,.077,.014,.008);
    }
  }
}

function passenger(id, sheet) {
  const {pace,lean,smile,rest,reach}=cast[id],skin=complexions[id],cloth=outfits[id];
  const root=new THREE.Group(),head=regularHead(id,sheet);
  const body=new Sculpt(14),arms=[];
  root.add(head);
  wardrobe(root,body,id);
  for(const side of [-1,1]) {
    const cuff=id==='gogo'||id==='vendor'?gold:id==='clerk'?ivory:tint(cloth,.67);
    body.oval(cloth,side*.285,1.158,0,.207,.218,.233);
    body.limb(cloth,[side*.278,1.188,0],[side*.35,.969,.038],.203,.158,16);
    body.limb(cuff,[side*.347,.979,.035],[side*.36,.934,.043],.168,.153,16);
    const hand=new Sculpt(12);
    hand.oval(skin,0,0,0,.134,.129,.139);
    hand.limb(skin,[0,0,0],[0,0,.273],.132,.09,14);
    hand.oval(skin,0,.003,.309,.132,.072,.154);
    hand.oval(skin,-side*.062,.028,.319,.049,.054,.117,-.26,-side*.54);
    for(let digit=0;digit<4;digit++) {
      const length=[.119,.14,.131,.101][digit];
      hand.oval(skin,side*(digit-1.5)*.03,.012,.341+length*.36,.035,.044,length,-.22,side*(digit-1.5)*.071);
    }
    hand.post(cuff,0,0,.233,.113,.029,.111,14,half);
    if(id==='clerk'||id==='nurse') {
      hand.post(ink,0,-.054,.23,.076,.024,.076,16);
      hand.post(ivory,0,-.068,.23,.063,.009,.063,16);
      hand.line(ink,[0,-.075,.253],[0,-.075,.23],.005);
      hand.line(ink,[0,-.075,.23],[.013,-.075,.223],.005);
    }
    if(id==='vendor') hand.post(gold,0,0,.207,.122,.012,.12,14,half);
    const arm=hand.mesh(root);arm.position.set(side*.36,.935,.043);
    arms.push({arm,side});
  }
  body.mesh(root);
  return {root,pose(haggle,{time,beat,voice,motion,typing}) {
    const {busy,result,rounds}=haggle;
    const rhythm=time*pace*motion, breath=Math.sin(rhythm*2.8);
    const accent=motion*Math.exp(-beat*1.14),nod=accent*Math.sin(beat*9);
    const think=busy?1-motion*Math.exp(-beat*6):0;
    const agree=result?.deal,refuse=result&&!agree;
    const doubt=refuse?1:busy?think:rounds&&!agree?.55:0;
    const blink=Math.min(1,.025+Math.abs((rhythm+.67)%3.1-1.84)*(id==='nurse'?6:12));
    const glance=id==='clerk'?Math.max(0,Math.sin(rhythm*2-1.4))**4*motion:0;
    const gaze=4+Math.sin(rhythm*1.83)*-5-7*think-9*glance;
    const grin=agree?1:refuse?-.46:smile-doubt*.37;
    sheet.draw(id,blink,gaze,voice,accent,doubt,grin);
    root.rotation.z=lean*.27+breath*.013;
    head.position.y=1.596+.012*breath+.01*voice*motion-.023*nod;
    head.rotation.set(.025+nod*(agree?.28:.11)+.045*breath-.11*think+typing*.06+.23*glance,
      .24+.092*Math.sin(rhythm*1.83)-.32*think+(refuse?nod*.44:0),lean+.054*breath+.13*doubt);
    for(const {arm,side} of arms) {
      const lead=side===(rounds%2?-1:1);
      const gesture=Math.max(0,Math.sin(rhythm*3.2+side*1.8))**3*motion;
      const emphasis=lead?accent+.21*voice*motion+.56*gesture:.23*accent+.28*gesture;
      arm.rotation.set(rest-.16*breath-.85*emphasis-(lead?think*.98:0)-(agree?.42:0),
        -side*(reach+.16*breath+.17*emphasis+think*.58),side*(.32+.26*breath+think*.62),'YXZ');
      if(id==='vendor'&&side===-1) arm.rotation.set(-.29-.09*breath,.42,-.89,'YXZ');
      if(id==='clerk'&&side===-1) arm.rotation.set(.13-.89*glance,.756+.31*glance,-1.86-.91*glance,'YXZ');
      if(id==='nurse'&&side===-1) arm.rotation.set(.15+.038*breath,.958,-.41,'YXZ');
      if(id==='preacher') arm.rotation.z+=side*.81;
    }
  }};
}

export function encounter(scene) {
  const actors=new Map(),anchor=new THREE.Group();
  let sheet;
  scene.add(anchor);
  return (camera,game,action)=>{
    anchor.visible=!!action;
    if(!action) return;
    const {kombi:bus,haggle}=game;
    const {time,beat,motion,typing}=action;
    const {persona:id,busy,result,rounds}=haggle;
    if(!actors.has(id)) {
      sheet??=expressionSheet();
      const actor=passenger(id,sheet);
      anchor.add(actor.root);actors.set(id,actor);
    }
    anchor.position.set(bus.x,bus.y??ground(bus.x,bus.z),bus.z);anchor.rotation.y=bus.heading;
    for(const [key,actor] of actors) actor.root.visible=key===id;
    const actor=actors.get(id);
    actor.root.position.set(2.04,0,.1);actor.root.rotation.y=-.34;
    actor.pose(haggle,action);
    const point=(left,height,forward)=>new THREE.Vector3(left,height,forward).applyAxisAngle(THREE.Object3D.DEFAULT_UP,bus.heading).add(anchor.position);
    const push=motion*(.2*Math.exp(-time*2.5)+.045*Math.sin(time*1.27));
    const reverse=busy||typing;
    const close=!!result||rounds>0&&!busy;
    const offset=motion*(reverse?.48:rounds%2?.21:0);
    camera.near=.045;
    camera.position.copy(point(2.22-offset+.1*Math.sin(time*.91)*motion,1.51+push*.38,2.07+push+(reverse?.27:0)));
    camera.lookAt(point(2.04,1.439,.1));
    const narrow=camera.aspect<=1;
    const height=narrow?clamp(action.space,.24,.64):1;
    const size=(close?1.32:1.59)+.11*motion*Math.exp(-beat*3);
    camera.fov=2*Math.atan(size/height/3.96)*180/Math.PI;
    camera.setViewOffset(innerWidth,innerHeight,innerWidth*(narrow?0:.206),innerHeight*(narrow?.5-height/2:0),innerWidth,innerHeight);
  };
}
