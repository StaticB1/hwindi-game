import * as THREE from 'three';
import { edges, along, buildings, river, RAIL_Z, stops, STOP_RADIUS } from '../sim/city.js';
import { robots, lamps as lampPosts, stopSigns, gates as barriers, roadblock } from '../sim/roadside.js';
import { robotAt, crossingClosed, axisOf } from '../sim/agents.js';
import { potholes } from '../sim/game.js';
import { rng } from '../sim/rng.js';
import { Batch, canvas, half, sign, paint } from './shapes.js';
import { followGround, heightAt, markings, paintHumps } from './ground.js';
import { patina, paving, repairs } from './surfaces.js';
import { grove } from './grove.js';
import { facadeMaterial, finish, mapFinishes } from './frontages.js';
import { yards } from './yards.js';
import { guidance } from './guidance.js';

const night = '#282842', gold = '#ffb428', ivory = '#fff1ce';
const stopColors = { rank: '#008f91', market: '#e04e35', clinic: '#1289ad', flats: '#cc5835', stadium: '#379762', college: '#40569b', church: '#9c4880', mall: '#ce3d63', heights: '#875488', depot: '#b75239' };
const names = ['SUN FM', 'GOLDEN LOAF', 'SPICE HOUSE', 'HI-FI', 'ACE TYRES', 'CITY CUTS', 'THE PRESS', 'BEAT CLUB', 'KINGS', 'CORNER SHOP', 'FOOTWORK', 'EAST STAR', 'GOOD DAY', 'POT & PAN', 'QUICK FIX', 'DAILY NEWS'];
const size = 700;

function streets(scene,noise) {
  const rand = rng(271), ctx = canvas(4096,4096);
  ctx.scale(4096/size,4096/size);
  ctx.translate(size/2,size/2);
  ctx.fillStyle='#d69864';
  ctx.fillRect(-350,-350,700,700);
  function dot(x,z,radius,color,ratio=1) {
    ctx.beginPath();
    ctx.ellipse(x,z,radius,radius*ratio,0,0,Math.PI*2);
    ctx.fillStyle=color;
    ctx.fill();
  }
  yards(ctx);
  function trace(edge, color, width, offset=0, trim=0, dash=[]) {
    ctx.beginPath();
    ctx.setLineDash(dash);
    ctx.lineWidth=width;
    ctx.strokeStyle=color;
    for(let dist=trim;dist<edge.length-trim+2;dist+=2) {
      const point=along(edge,Math.min(dist,edge.length-trim));
      ctx.lineTo(point.x+point.fz*offset,point.z-point.fx*offset);
    }
    ctx.stroke();
  }
  ctx.lineJoin='round';ctx.lineCap='round';
  trace(river,'#c78a53',26); trace(river,'#3f9791',22);trace(river,'#3faab2',18);
  for (let index=0;index<580;index++) {
    const point=along(river,rand()*river.length);
    dot(point.x+rand()*19-9.5,point.z,rand()*2,'#c9efe477',.11);
  }
  for (const edge of edges) {
    if (edge.kind==='dirt') {
      trace(edge,'#b76543',edge.width);
      for(const side of [-1,1]) trace(edge,'#d78750',2,2*side);
    } else {
      trace(edge,'#af745d',edge.width+6.9);
      trace(edge,'#c8a28a',edge.width+6.2);
      ctx.lineCap='butt';
      for(const side of [-1,1]) trace(edge,'#966f65',2.8,side*(edge.width/2+1.65),1,[.17,2.75]);
      ctx.lineCap='round';
      trace(edge,'#f1c795',edge.width+.8);
    }
  }
  for (const edge of edges) if (edge.kind!=='dirt') trace(edge,'#595462',edge.width);
  repairs(ctx);
  ctx.lineCap='butt';
  for (const edge of edges) {
    if (edge.ford) {
      dot(edge.water.x,edge.water.z,10,'#64b7b2');
      continue;
    }
    if(edge.kind==='dirt') continue;
    for(const side of [-1,1]) {
      trace(edge,'#3837494d',1.04,side*(edge.width/2-.52),8);
      for(const offset of [-.8,.8]) trace(edge,'#41384a47',.64,side*edge.lane+offset,8);
      trace(edge,'#47384b77',.13,side*(edge.width/2+1.51),8);
    }
    for(const start of [true,false]) {
      const point=along(edge,start?9.5:edge.length-9.5);
      ctx.save();ctx.translate(point.x,point.z);ctx.rotate(Math.atan2(point.fx,point.fz));
      ctx.fillStyle='#eee1cc';
      for(let x=-edge.width/2+.6;x<edge.width/2-.5;x+=1.1) ctx.fillRect(x,-1,.48,2);
      ctx.restore();
    }
  }
  for(const hole of potholes) {
    dot(hole.x,hole.z,hole.r+.1,'#a67762');
    for(let index=0;index<22;index++) {
      const angle=index*2.4,step=hole.r*(.94+rand()*.6);
      dot(hole.x+Math.sin(angle)*step,hole.z+Math.cos(angle)*step,.1+rand()*.16,index%3?'#3b3043':'#c29372');
      dot(hole.x+(rand()-.5)*hole.r,hole.z+(rand()-.5)*hole.r,.62*hole.r,'#312c41');
    }
    dot(hole.x,hole.z,hole.r*.69,'#211f34');
  }
  for(let index=0;index<135000;index++) {
    ctx.fillStyle=index%2?'#39213922':'#fff6b920';
    ctx.fillRect(rand()*620-310,rand()*500-250,rand()*.6,.21);
  }
  return paving(scene,ctx,size,noise);
}

function architecture(batch, building, labels,frontage) {
  const { x,z,heading,w,d,h,kind,seed,stop }=building;
  const rand=rng(seed), pick = palette => palette[Math.floor(rand()*palette.length)];
  const home = kind==='house'||kind==='villa'||kind==='tuckshop';
  const shed = kind==='workshop'||kind==='warehouse'||stop==='depot';
  const tower = kind==='office'||kind==='tower';
  const wall = pick(tower ? ['#ffcea2','#ebbe91','#8ab6b3','#e58f68','#e6d4b2'] : ['#fec171','#e67c59','#78b9a3','#ffe0a9','#df997b','#b795b1']);
  const panel=stopColors[stop]||pick(['#d04338','#078c8c','#315177','#e98a27','#843c66']);
  const window=pick(['#fff2e1','#cce2f8','#fafff1','#deb2b9']);
  const trim=(...args)=>finish(batch,...args);
  const front=d/2;
  batch.at(x,0,z,heading);
  if(shed||home||kind==='shop'||stop==='college') trim(shed?'iron':'brick',wall,0,h/2,0,w,h,d);
  else batch.box(wall,0,h/2,0,w,h,d);
  trim('brick',panel,0,.56,0,w+.08,1.12,d+.08);
  batch.box(home?panel:ivory,0,h,0,w+.54,.34,d+.56);
  if(home||stop==='church') {
    const start=batch.positions.length;
    batch.box(wall,0,h+d*.062,0,w,d*.154,d);
    for(let index=start;index<batch.positions.length;index+=3) if(batch.positions[index+1]>h) {
      const span=(batch.positions[index]-x)*frontage.cos-(batch.positions[index+2]-z)*frontage.sin;
      batch.positions[index]=x+span*frontage.cos;
      batch.positions[index+2]=z-span*frontage.sin;
    }
    for(const side of [-1,1]) {
      trim('iron',panel,0,h+d*.073,side*d*.25,w+.94,.22,d*.6,side*.32);
      if(home) {
        const offset=d*.17*side;
        trim('home',ivory,side*(w*.5+.035),h*.57,offset,.12,1.35,2.14);
        batch.box(ivory,side*(w*.5+.105),h*.57-.71,offset,.31,.13,2.34);
      }
    }
    trim('brick','#cd6946',-w*.24,h+.68,0,.79,1.44,.68);
    batch.box(night,-w*.24,h+1.44,0,.92,.13,.85);
  } else {
    batch.box('#746270',0,h+.18,0,w-.8,.14,d-.8);
    batch.box(wall,w*.19,h+1,0,w*.32,2,d*.42);
    if(seed%3===0) {
      batch.post('#25575d',-w*.28,h+1.45,0,2.41,2.78);
      for(const level of [.49,1.93,2.73]) batch.post(night,-w*.28,h+level,0,2.52,.13);
      batch.post(night,-w*.28,h+2.95,0,.96,.22);
    }
    if(tower) batch.box(panel,-w*.34,h/2,front+.22,1.39,h+1,.56);
  }
  if(stop==='church'||stop==='clinic') {
    const cross=stop==='clinic'?'#1b9a72':ivory;
    batch.box(cross,0,h+3,front,.75,5,.6);
    batch.box(cross,0,h+3.51,front,3.5,.74,.6);
  }
  if(stop==='stadium') for(const side of [-1,1]) {
    batch.box(night,side*16,h+5,0,.52,11,.52);
    batch.box(ivory,side*16,h+10,0,7,3,.5,.21);
  }
  if(stop==='rank'||stop==='stadium'||stop==='college'||stop==='market') {
    for(const side of [-1,1]) {
      const post=side*w*.41;
      batch.box(night,post,h+2,front-.71,.095,4,.095);
      for(const [index,color] of [panel,ivory,gold].entries()) batch.box(color,post+1.13,h+3.61-index*.44,front-.71,2.26,.45,.065,0,.094);
    }
  }
  const levels=Math.max(1,Math.floor(h/3.4));
  for(let floor=0;floor<levels;floor++) {
    const y = (floor+.5)*h/levels;
    const pane=Math.min(2.4,h/levels*.58);
    if(shed&&floor>0) continue;
    if(tower && floor>0) {
      trim('glass',window,0,y,0,w+.079,pane,d+.072);
      batch.box(ivory,0,y-pane*.56,0,w+.35,.18,d+.35);
    } else {
      for (let column=-w*.5+1.65;column<w*.5-1;column+=3.25) {
        trim(home?'home':'flat',window,column,y,front+.041,2.18,pane,.13);
        batch.box(ivory,column,y-pane*.5,front+.15,2.43,.17,.32);
      }
      if(!home) trim(shed?'roller':'flat',window,0,y,0,w+.056,pane,d*.72);
    }
  }
  if(tower) {
    for(let col=-w*.5+.61;col<w*.5;col+=2.74) batch.box(wall,col,h*.51,front+.102,.25,h,.24);
    for(const side of [-1,1]) {
      for(let column=-front+.69;column<front;column+=3.15) batch.box(wall,side*w*.5,h*.51,column,.29,h,.32);
      batch.box(panel,side*(w*.5+.12),h*.5,front*.34,.24,h,1.67);
      if(seed%2===0) for(let index=1;index<levels;index+=2) {
        const height=h*(index+.34)/levels;
        batch.box('#e3d0b4',side*(w*.5+.23),height,1,.7,.86,1.36);
        batch.box('#595364',side*(w*.5+.59),height,1,.035,.59,.89);
      }
    }
  } else if(!home) {
    for(const side of [-1,1]) for(let index=-front+2;index<front;index+=2.86) batch.box(wall,side*w*.5,h*.5,index,.22,h,.32);
  }
  if(home&&kind!=='tuckshop') {
    batch.box(ivory,0,1.25,front+.13,1.56,2.5,.26);
    trim('wood','#ceaaa0',0,1.19,front+.26,1.32,2.38,.06);
    batch.box(gold,.49,1.14,front+.34,.12,.16,.11);
  } else trim(shed?'roller':'door',ivory,0,1.39,front+.12,shed?w*.57:2.29,2.78,.23);
  if(!tower&&(seed%3===0||stop)) {
    const icon=stop==='market'?'fruit':stop==='stadium'?'sport':stop==='rank'?'route':['sun','fruit','sport','route'][seed%4];
    const size=Math.min(h*.73,front*1.26,w*.77);
    trim(icon,'#ffffff',0,h*.51,-front-.061,size,size,.11);
  }
  if(!home||kind==='tuckshop') {
    const high=Math.max(4.18,Math.min(h-.5,4.33));
    batch.box(panel,0,high,front+.41,w+.21,1.42,.64);
    if(stop) for(const side of [-1,1]) {
      for(let chevron=0;chevron<3;chevron++) {
        const left=side*(w*.5-1.41-chevron*.91);
        for(const end of [-1,1]) batch.box(chevron===0?gold:ivory,left,high+.235*end,front+.755,.34,.63,.047,0,0,-side*end*.57);
      }
    }
    frontage.start=batch.positions.length;
    batch.box(panel,0,high-1,front+.97,w+.24,.21,2.26,.17);
    if(!tower||stop) for(let col=-w/2+.55;col<w/2;col+=1.6) batch.box(ivory,col,high-.935,front+.97,.718,.11,2.29,.17);
    if(!shed) for(const side of [-1,1]) batch.line(panel,[side*w*.46,high-1.72,front],[side*w*.46,high-1.1,front+1.44],.16);
    frontage.canopy=batch.positions.slice(frontage.start);
    if(!shed) {
      for(const side of [-1,1]) {
        batch.box('#242a3c',side*w*.265,1.49,front+.18,w*.34,2.85,.19);
        const trade=stop==='rank'?'route':stop==='market'?'grocer':stop==='stadium'?'sport':stop==='clinic'?'flat':['bakery','cloth','grocer','music'][seed%4];
        trim(trade,'#fff9ed',side*w*.265,1.62,front+.29,w*.322,2.32,.08);
        batch.box('#ecd2ac',side*w*.265,1.52,front+.37,.13,2.82,.05);
      }
    }
    if(stop||!tower||seed%2===0) {
      const label=stop ? stop.toUpperCase() : names[seed%names.length];
      const dist=front+.76;
      sign(labels,label,ivory,null,x+Math.sin(heading)*dist,high,z+Math.cos(heading)*dist,Math.min(w*.9,stop?11:8),1.42,heading);
    } else {
      for(let stripe=-2;stripe<=2;stripe++) batch.box(stripe===0?gold:ivory,stripe*1.03,high,front+.74,.64,.93,.05,0,0,-.46);
    }
    if((tower||kind==='shop')&&seed%4===0) {
      const board=w*.361, dist=front+.51;
      for(const post of [-1,1]) batch.box(night,post*board*.82,h+1.67,front,.123,3.57,.123);
      batch.box(night,0,h+3.044,front,board*2+.42,3.56,.4);
      batch.box(panel,0,h+3.044,front+.23,board*2,3.21,.12);
      batch.box(gold,0,h+1.65,front+.34,board*2,.411,.09);
      sign(labels,names[(seed+7)%names.length],ivory,null,x+Math.sin(heading)*dist,h+3.24,z+Math.cos(heading)*dist,board*1.96,2.58,heading);
    }
  }
  if(stop==='market'||stop==='rank'||kind==='tuckshop') {
    for(const side of [-1,1]) {
      const stall=w*.31*side;
      trim('wood','#ffdcc8',stall,.54,front+2,3,1,1.23);
      for(const edge of [-1,1]) batch.box('#f6bb64',stall+1.42*edge,.56,front+2.62,.15,1.07,.092);
      batch.post(night,stall,1.44,front+2,.08,2.88);
      batch.post(side>0?gold:'#ec4c37',stall,2.634,front+2,3.96,.77,.19);
      batch.post(ivory,stall,2.24,front+2,3.92,.135,3.96);
      for(let index=0;index<24;index++) batch.gem(['#f4412c','#ffc51c','#7da736'][index%3],stall+rand()*2.65-1.33,1.09+rand()*.19,front+1.63+rand()*.7,.37,.37,.37);
    }
  }
  if(stop==='rank'||stop==='market') {
    const center=h+1.17;
    batch.box(panel,0,h+.27,front-.52,8.84,2.39,1.19);
    batch.box(ivory,0,h+1.51,front-.52,7.32,.43,1.27);
    batch.box(panel,0,h+2,front-.52,5.88,.63,1.21);
    for(const side of [-1,1]) for(let row=0;row<3;row++) {
      batch.box(row===0?gold:ivory,side*2.79,center-.28*row,front+.13,2.77,.146,.13);
    }
    batch.post(night,0,center,front+.31,3.26,.29,3.26,24,half);
    batch.post(gold,0,center,front+.47,2.97,.084,2.97,24,half);
    batch.post(ivory,0,center,front+.54,2.65,.087,2.65,24,half);
    for(let hour=0;hour<12;hour++) {
      const angle=hour*Math.PI/6;
      batch.box(night,1.11*Math.sin(angle),center+1.11*Math.cos(angle),front+.606,.084,.24,.07,0,0,-angle);
    }
    batch.line(night,[0,center,front+.68],[.87,center-.22,front+.68],.113);
    batch.line(night,[0,center,front+.68],[-.47,center-.49,front+.68],.15);
  }
}

function detailLevels(geometry) {
  const {position}=geometry.attributes,indices=geometry.index.array;
  const groups=[[],[],[],[]];
  const corner=new THREE.Vector3(),first=new THREE.Vector3(),second=new THREE.Vector3();
  for(let index=0;index<indices.length;index+=3) {
    corner.fromBufferAttribute(position,indices[index]);
    first.fromBufferAttribute(position,indices[index+1]).sub(corner);
    second.fromBufferAttribute(position,indices[index+2]).sub(corner);
    const area=first.cross(second).lengthSq();
    const level=area>4?0:area>.12?1:area>.008?2:3;
    groups[level].push(indices[index],indices[index+1],indices[index+2]);
  }
  let count=0;
  return groups.map(group=>{
    indices.set(group,count);
    count+=group.length;
    return count;
  });
}

export function city(scene) {
  const noise=patina(),ground=streets(scene,noise),chunks=new Map(),signals=[],gates=[];
  const finishes=facadeMaterial(noise);
  const focus={value:new THREE.Vector3()};
  const scenery=paint.clone();
  function clearSight(shader) {
    shader.uniforms.focus=focus;
    shader.vertexShader=`attribute float facade; varying vec3 street;\n`+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      #ifdef USE_INSTANCING
        street=(modelMatrix*instanceMatrix*vec4(position,1.)).xyz;
      #else
        street=facade==0. ? (modelMatrix*vec4(position,1.)).xyz : vec3(0.);
      #endif
      if (facade<0.) transformed=vec3(0.);`);
    shader.fragmentShader=`uniform vec3 focus; varying vec3 street;\n`+shader.fragmentShader.replace('#include <clipping_planes_fragment>',`
      #include <clipping_planes_fragment>
      if (street.y > .3 && focus.y != 0.) {
        bool film = focus.y < 0.;
        vec3 subject = vec3(focus.x,abs(focus.y),focus.z);
        vec3 axis = normalize(cameraPosition-subject);
        vec3 delta = street-subject;
        float ahead = dot(delta,axis);
        float clearance = film ? 1.85 : 2.65 + ahead*.23;
        float grain = film ? 0. : fract(52.98*fract(dot(floor(gl_FragCoord.xy),vec2(.0671,.00584)))); // dissolve, no hard cut
        if (ahead > 0. && (length(delta-axis*ahead) < clearance+grain*1.3 || length(street-cameraPosition)<(film?3.6:4.4+grain*2.4))) discard;
      }`);
  }
  scenery.onBeforeCompile=shader=>{clearSight(shader);finishes(shader);};
  function chunk(point) {
    const key=`${Math.floor(point.x/68)},${Math.floor(point.z/68)}`;
    if(!chunks.has(key)) chunks.set(key,{ batch:new Batch(), group:new THREE.Group() });
    return chunks.get(key);
  }
  const fronts=[];
  for(const building of buildings) {
    const block=chunk(building),{batch,group}=block;
    const first=batch.positions.length/3,label=group.children.length;
    const front={building,block,first,hidden:false,fold:0,sin:Math.sin(building.heading),cos:Math.cos(building.heading)};
    architecture(batch,building,group,front);
    block.end=batch.positions.length/3;
    fronts.push({...front,end:block.end,labels:group.children.slice(label)});
  }
  const foliage=grove(scene,chunk,focus);
  paintHumps(chunk);
  for(const edge of edges) {
    if(edge.kind==='dirt') continue;
    markings(edge,chunk);
    let last;
    for(const {x,z,s,heading} of lampPosts.filter(post=>post.edge===edge.id)) {
      const {batch}=chunk(along(edge,s));
      batch.at(x,0,z,heading);
      batch.post('#4e4651',0,3.65,0,.174,7.3,.09);
      batch.line(night,[0,6.2,0],[-1.53,7.24,0],.085);
      batch.box(night,-1,7.24,0,2.16,.125,.125);
      batch.box(ivory,-2.12,7.21,0,.92,.19,.42);
      batch.box(s===24?gold:'#e95348',.42,4.84,0,.855,2.11,.09);
      batch.box(ivory,.42,4.41,.051,.84,.18,.02);
      if(last&&s-last.s<63) {
        batch.at();
        const mid=[(x+last.x)/2,6.55,(z+last.z)/2];
        batch.line(night,[last.x,7.19,last.z],mid,.04);
        batch.line(night,mid,[x,7.19,z],.04);
      }
      last={x,z,s};
    }
    if(edge.bridge) {
      const point=along(edge,edge.water.s);
      const batch=chunk(point).batch.at(point.x,0,point.z,Math.atan2(point.fx,point.fz));
      for(const side of [-1,1]) {
        for(let post=-14;post<=14;post+=2) {
          batch.box(night,side*edge.width*.5,.42,post,.14,.84,.14);
          if(post<14) batch.box(ivory,side*edge.width*.5,.8,post+1,.25,.23,2);
        }
      }
    }
  }
  for(let x=-330;x<330;x+=2) {
    const batch=chunk({x,z:RAIL_Z}).batch.at(x,0,RAIL_Z);
    batch.box('#743e36',0,.019,0,.34,.036,2.9);
    for(const side of [-1,1]) batch.box('#92949c',0,.042,side*.85,2,.045,.135);
  }
  for(const stop of stops) {
    const batch=chunk(stop).batch.at(stop.x,0,stop.z,stop.heading);
    batch.box(gold,0,.017,0,.37,.02,20);
    for(let index=-9;index<10;index+=2) batch.box(gold,0,.025,index,1.21,.017,.26);
    const post=stopSigns.find(item=>item.stop===stop.id);
    batch.at(post.x,0,post.z,stop.heading);
    batch.box(night,0,1.8,0,.123,3.6,.13);
    batch.box(gold,0,3.51,0,1.41,1.32,.24);
    for(const side of [-1,1]) {
      batch.box(night,0,3.52,side*.13,.88,.74,.04);
      batch.box(gold,0,3.61,side*.16,.65,.32,.04);
      for(const pos of [-1,1]) batch.box(night,pos*.27,3.1,0,.16,.24,.27);
    }
  }
  const bulb=new THREE.SphereGeometry(.19,7,4);
  bulb.setAttribute('facade',new THREE.Int8BufferAttribute(new Int8Array(bulb.attributes.position.count),1));
  const colors = {red:'#ff211d',green:'#43ff91',amber:'#ffb31f',off:'#44384a'};
  const lamps=Object.fromEntries(Object.entries(colors).map(([name,color])=>[name,new THREE.Color(color)]));
  for(const {x,z,heading:yaw,node,edge} of robots) {
    const point=along(edges[edge],node.id===edges[edge].a?8:edges[edge].length-8);
    const {batch}=chunk(node);
    batch.at(x,0,z,yaw);
    batch.box(night,0,2.3,0,.146,4.6,.146);
    batch.box(night,0,4.28,0,.68,1.61,.46);
    for(const [index,color] of ['red','amber','green'].entries()) {
      const matrix=new THREE.Matrix4().makeTranslation(x+Math.sin(yaw)*.24,heightAt(x,z)+4.77-index*.49,z+Math.cos(yaw)*.24);
      signals.push({matrix,node,color,axis:axisOf(point.fx,point.fz)});
    }
  }
  const lights=new THREE.InstancedMesh(bulb,new THREE.MeshBasicMaterial(),signals.length);
  lights.material.onBeforeCompile=clearSight;
  lights.frustumCulled=false;
  scene.add(lights);
  for(const {x,z,side,crossing,length} of barriers) {
    const arm=new Batch(),bands=2*Math.round(length/1.06);
    for(let index=0;index<bands;index++) arm.box(index%2?ivory:'#e63833',side*(index+.5)*length/bands,0,0,length/bands,.17,.17);
    const mesh=arm.mesh(scene);
    mesh.position.set(x,1.05+heightAt(x,z),z);
    const {batch}=chunk({x,z});
    batch.at(x,0,z);
    batch.box(night,0,.6,side*.24,.3,1.2,.3);
    batch.box(gold,0,1.24,side*.24,.36,.1,.36);
    batch.box(ivory,-side*.42,1.05,0,.5,.34,.24);
    gates.push({mesh,side,crossing});
  }
  const police=new Batch();
  for(const {x,z,heading} of roadblock.drums) {
    police.at(x,0,z,heading);
    police.post('#ff5427',0,.42,0,.67,.84,.11);
    police.post(ivory,0,.42,0,.45,.13,.33);
  }
  for(const {x,z,heading} of roadblock.boards) {
    police.at(x,0,z,heading);
    police.box(night,0,1.83,0,.14,3.66,.14);
    police.box('#fc3333',0,3.32,0,1.47,1.47,.22);
    police.box(ivory,0,3.32,0,1,.23,.25);
  }
  followGround(police);
  const checkpoint=police.mesh(scene);
  const blocks=[];
  for(const block of chunks.values()) {
    const {batch,group}=block;
    followGround(batch,(block.end||0)*3);
    const mesh=batch.mesh(group,scenery);
    mapFinishes(mesh,batch);
    block.position=mesh.geometry.attributes.position;
    block.facade=new THREE.Int8BufferAttribute(new Int8Array(batch.positions.length/3).fill(1,0,block.end||0),1);
    mesh.geometry.setAttribute('facade',block.facade);
    delete block.batch;
    mesh.castShadow=true;
    mesh.geometry.computeBoundingSphere();
    blocks.push({group,geometry:mesh.geometry,levels:detailLevels(mesh.geometry),sphere:mesh.geometry.boundingSphere});
    scene.add(group);
  }
  const zone=new THREE.Mesh(new THREE.RingGeometry(STOP_RADIUS-.46,STOP_RADIUS,64),new THREE.MeshBasicMaterial({color:gold,transparent:true,opacity:.78,depthWrite:false}));
  zone.geometry.rotateX(-half);
  let zoneAt;
  scene.add(zone);
  const arrows=new Batch();
  for(const side of [-1,1]) arrows.line('#ffca2b',[side*.93,0,-.45],[0,0,.45],.244);
  const arrow=arrows.mesh(new THREE.Group(),new THREE.MeshBasicMaterial({vertexColors:true}));
  const pointers=new THREE.InstancedMesh(arrow.geometry,arrow.material,14);
  pointers.frustumCulled=false;
  scene.add(pointers);
  function update(game,shot,door,time,quality) {
    foliage(time,game.day.wet);
    const bus=game.kombi;
    for(const front of fronts) {
      const {building,block,first,end,labels,sin,cos,canopy,start}=front;
      const dx=bus.x-building.x,dz=bus.z-building.z;
      if(!front.fold&&!front.hidden&&dx*dx+dz*dz>(building.w+building.d+9)**2) continue;
      const left=dx*cos-dz*sin,depth=dx*sin+dz*cos;
      if(canopy) {
        const gap=Math.max(Math.abs(left)-building.w/2,Math.abs(depth-building.d/2));
        const fold=Math.min(1,Math.max(0,(6-gap)/3.5));
        if(front.fold!==fold) {
          front.fold=fold;
          const retract=1.83*fold*fold*(3-2*fold),position=block.position;
          for(let index=0;index<canopy.length;index+=3) {
            position.array[start+index]=canopy[index]-retract*sin;
            position.array[start+index+2]=canopy[index+2]-retract*cos;
          }
          position.addUpdateRange(start,canopy.length);
          position.needsUpdate=true;
        }
      }
      const angle=bus.heading-building.heading;
      const hidden=!!door&&Math.abs(left+2*Math.cos(angle)+Math.sin(angle))<building.w/2+2&&Math.abs(depth-2*Math.sin(angle)+Math.cos(angle)-1)<building.d/2+3;
      if(hidden===front.hidden) continue;
      front.hidden=hidden;
      for(const label of labels) label.visible=!hidden;
      block.facade.array.fill(hidden?-1:1,first,end);
      block.facade.addUpdateRange(first,end-first);
      block.facade.needsUpdate=true;
    }
    focus.value.set(bus.x,!shot?1.42:shot.name&&shot.name!=='world'?-1.42:0,bus.z);
    checkpoint.visible=!!game.day.check;
    for(const {group,geometry,levels,sphere} of blocks) {
      const distance=Math.hypot(bus.x-sphere.center.x,bus.z-sphere.center.z)-sphere.radius;
      group.visible=distance<scene.fog.far+6;
      if(!group.visible) continue;
      const gap=distance/quality;
      geometry.setDrawRange(0,levels[gap>107?0:gap>61?1:gap>25?2:3]);
    }
    lights.count=0;
    for(const {matrix,node,color,axis} of signals) {
      if(Math.abs(node.x-bus.x)>123||Math.abs(node.z-bus.z)>123) continue;
      lights.setMatrixAt(lights.count,matrix);
      lights.setColorAt(lights.count++,robotAt(node,game.t)[axis]===color?lamps[color]:lamps.off);
    }
    if(lights.count) lights.instanceColor.needsUpdate=lights.instanceMatrix.needsUpdate=true;
    for(const {mesh,side,crossing} of gates) mesh.rotation.z=crossingClosed(game.t,crossing.x)?0:side*1.43;
    const goal=stops.find(stop=>stop.id===(game.at||game.nav.stop));
    if(zoneAt!==goal) {
      zoneAt=goal;
      zone.position.set(goal.road.x,.059,goal.road.z);
      const ring=zone.geometry.attributes.position;
      for(let index=0;index<ring.count;index++) ring.setY(index,heightAt(goal.road.x+ring.getX(index),goal.road.z+ring.getZ(index)));
      ring.needsUpdate=true;
    }
    zone.visible=!shot;
    zone.material.color.set(game.at?'#44ffc2':gold);
    const {marks,path}=guidance(game);
    pointers.count=0;
    for(let index=0;!shot&&index<Math.min(marks.length,14);index++) {
      const point=marks[index];
      const distance=Math.hypot(bus.x-point.x,bus.z-point.z);
      if(distance<=3) continue;
      const dx=Math.sin(point.angle),dz=Math.cos(point.angle);
      const surface=heightAt(point.x,point.z);
      arrow.rotation.set(Math.atan(surface-heightAt(point.x+dx,point.z+dz)),point.angle,0,'YXZ');
      arrow.position.set(point.x,surface+.082,point.z);
      const scale=Math.min(1,(distance-3)/2)*(point.turn?1.4:path?.8:1);
      arrow.scale.set(scale,.1,scale);
      arrow.updateMatrix();pointers.setMatrixAt(pointers.count++,arrow.matrix);
    }
    if(pointers.count) pointers.instanceMatrix.needsUpdate=true;
  }
  return {update,ground};
}
