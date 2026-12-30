import { along, BOUNDS, buildings, collide, edges, river, roadAt, STOP_RADIUS, stopById, trees } from '../sim/city.js';
import { wrap } from '../sim/rng.js';

const routes=new WeakMap();
const width=2*BOUNDS.x+1;
const cell=(x,z)=>Math.round(x)+BOUNDS.x+(Math.round(z)+BOUNDS.z)*width;
const coords=index=>({x:index%width-BOUNDS.x,z:Math.floor(index/width)-BOUNDS.z});
const steps=[1,-1,width,-width,width+1,width-1,-width+1,-width-1];
const nextCell=new Int32Array(width*(2*BOUNDS.z+1));

function exits() {
  function stamp(x,z,across,depth,yaw,value) {
    const cos=Math.cos(yaw),sin=Math.sin(yaw),radius=Math.hypot(across,depth);
    const right=Math.min(x+radius,BOUNDS.x-1),bottom=Math.min(z+radius,BOUNDS.z-1);
    for(let row=Math.ceil(Math.max(z-radius,1-BOUNDS.z));row<=bottom;row++) {
      for(let col=Math.ceil(Math.max(x-radius,1-BOUNDS.x));col<=right;col++) {
        const dx=col-x,dz=row-z;
        if(Math.abs(dx*cos-dz*sin)<across&&Math.abs(dx*sin+dz*cos)<depth) nextCell[cell(col,row)]=value;
      }
    }
  }
  for(const {x,z,w,d,heading} of buildings) stamp(x,z,w/2+1.45,d/2+1.45,heading,-1);
  for(const {x,z,r:radius} of trees) stamp(x,z,radius+1.45,radius+1.45,0,-1);
  for(const line of [river,...edges]) {
    const water=line===river;
    for(let dist=0;dist<=line.length;dist+=3) {
      const point=along(line,dist);
      stamp(point.x,point.z,line.width/2+(water?1.5:-1.8),2,Math.atan2(point.fx,point.fz),water?-1:-2);
    }
  }
  const open=new Int32Array(nextCell.length);
  let end=0;
  for(let index=0;index<nextCell.length;index++) {
    if(index%width===0||index%width===width-1||index<width||index>=nextCell.length-width) nextCell[index]=-1;
    else if(nextCell[index]===-2) open[end++]=index;
  }
  for(let cursor=0;cursor<end;cursor++) {
    const parent=open[cursor];
    for(const step of steps) {
      const index=parent+step;
      if(nextCell[index]!==0) continue;
      nextCell[index]=parent;
      open[end++]=index;
    }
  }
}
exits();

function wayOut(bus) {
  const start=cell(bus.x,bus.z);
  let index=start;
  if(nextCell[index]<=0) {
    let best=Infinity;
    for(let offset=-3;offset<=3;offset++) for(let row=-3;row<=3;row++) {
      const candidate=start+offset+row*width;
      if(!(nextCell[candidate]>0)) continue;
      const {x,z}=coords(candidate),distance=Math.hypot(bus.x-x,bus.z-z);
      if(distance<best&&distance<3.5&&!collide((bus.x+x)/2,(bus.z+z)/2,1)) {index=candidate;best=distance;}
    }
  }
  const path=[{x:bus.x,z:bus.z}];
  if(index!==start) path.push(coords(index));
  while(nextCell[index]>0) {
    index=nextCell[index];
    path.push(coords(index));
  }
  return path;
}

function lane(leg,dist) {
  const edge=edges[leg.edge],point=along(edge,dist);
  const fx=point.fx*leg.dir,fz=point.fz*leg.dir;
  return {x:point.x+fz*edge.lane,z:point.z-fx*edge.lane,angle:Math.atan2(fx,fz)};
}

function onRoad({legs}) {
  const marks=[];
  let turn,trim=0;
  for(const [index,leg] of legs.entries()) {
    const next=legs[index+1];
    const length=(leg.s1-leg.s0)*leg.dir;
    const end=lane(leg,leg.s1),out=next&&lane(next,next.s0);
    const angle=out?wrap(out.angle-end.angle):0;
    const bend=Math.abs(angle)>.62;
    const span=bend?11:0;
    for(let distance=span+Math.floor((length-span-trim)/5)*5;distance>span;distance-=5) {
      marks.push(lane(leg,leg.s1-leg.dir*distance));
      if(marks.length>=17) break;
    }
    trim=bend?14:0;
    if(bend) {
      const node=along(edges[leg.edge],leg.s1);
      if(!index) turn={...node,angle,exit:lane(next,next.s0+15*next.dir).angle};
      const from=lane(leg,leg.s1-span*leg.dir),to=lane(next,next.s0+span*next.dir);
      const x=end.x+out.x-node.x,z=end.z+out.z-node.z;
      for(const mix of [0,.25,.5,.75,1]) {
        const rest=1-mix;
        const blend=axis=>rest*rest*from[axis]+2*rest*mix*(axis==='x'?x:z)+mix*mix*to[axis];
        const yaw=Math.atan2(rest*(x-from.x)+mix*(to.x-x),rest*(z-from.z)+mix*(to.z-z));
        marks.push({x:blend('x'),z:blend('z'),angle:yaw,turn:true});
      }
    }
    if(marks.length>=17) break;
  }
  return {turn,marks};
}

export function guidance(game) {
  const bus=game.kombi;
  const state=routes.get(game)||{};
  if(state.time===game.t&&state.nav===game.nav) return state.guide;
  const road=bus.surface==='verge'&&roadAt(bus.x,bus.z);
  const goal=stopById[game.nav.stop].road;
  const distance=point=>Math.hypot(point.x-bus.x,point.z-bus.z);
  const away=bus.surface==='verge'&&!game.at&&distance(goal)>STOP_RADIUS&&(!road||road.over>(state.exit?1:2.7));
  if(away) {
    state.corner=null;
    if(!state.exit||distance(state.exit)>2.2) {
      const path=wayOut(bus);
      const prior=state.exit?.path;
      if(path.length===1&&prior?.length>1&&prior.length<180&&distance(prior[0])<4) path.push(...prior);
      const marks=[];
      for(let index=path.length-1;index>0;index-=3) {
        const from=path[Math.max(0,index-2)],to=path[Math.min(path.length-1,index+2)];
        marks.unshift({...path[index],angle:Math.atan2(to.x-from.x,to.z-from.z)});
      }
      state.exit={x:bus.x,z:bus.z,path,marks};
    }
    const {path,marks}=state.exit;
    const target=path.length>1&&path[Math.min(6,path.length-1)];
    const angle=target?wrap(Math.atan2(target.x-bus.x,target.z-bus.z)-bus.heading):Math.PI;
    const blocked=bus.speed<3&&collide(bus.x+Math.sin(bus.heading)*2.3,bus.z+Math.cos(bus.heading)*2.3,1.04);
    state.guide={path,marks,angle,reverse:!!blocked||Math.abs(angle)>2.15};
  } else {
    if(state.exit||state.nav!==game.nav) state.route=onRoad(game.nav);
    state.exit=null;
    const {marks}=state.route;
    const corner=state.corner;
    if(corner&&(game.at||corner.goal!==game.nav.stop||distance(corner)>(corner.turning?16:corner.range+3))) state.corner=null;
    const turn=state.corner||state.route.turn;
    const ahead=turn?distance(turn):Infinity;
    if(turn&&!state.corner&&!game.at&&ahead<Math.max(16,bus.speed*(game.day.wet?1.8:1.5))) {
      state.corner={...turn,range:Math.max(17,ahead),goal:game.nav.stop,coast:bus.speed>12};
    }
    let instruction;
    if(state.corner) {
      const locked=state.corner;
      const remaining=wrap(locked.exit-bus.heading)*Math.sign(locked.angle);
      if(ahead<(locked.angle>0?16:12)) locked.turning=true;
      if(locked.turning&&remaining<Math.min(.7,Math.abs(locked.angle)*.52)&&remaining>-.65) locked.exitTurn=true;
      if(bus.speed<7) locked.coast=false;
      instruction=locked.exitTurn?'straight':locked.turning?'turn':locked.coast?'coast':null;
    }
    state.guide={marks,turn,ahead,instruction};
  }
  state.time=game.t;state.nav=game.nav;routes.set(game,state);
  return state.guide;
}
