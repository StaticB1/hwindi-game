import { newGame, step, autopilot, TICK, endHaggle, endChange } from '../sim/game.js';
import { applyReply, localReply } from '../sim/haggle.js';
import { newCampaign, today, settleDay } from '../sim/days.js';
import { buildings, along, edges, RAIL_Z } from '../sim/city.js';
import { clamp, wrap } from '../sim/rng.js';
import { heightAt } from './ground.js';

export function preview(name) {
  const campaign=newCampaign();
  const seeds=name==='fired'?[6,6,6,6,6]:name==='week-end'?[9,9,9,9,9,9]:[9,6,7,9,9,6];
  for(const seed of name==='change'?[7]:seeds) {
    const game=newGame({seed,day:today(campaign),memory:campaign.memory});
    game.started=true;
    if(name==='drive'||name==='pause') return {game,campaign};
    while(!game.over) {
      step(game,autopilot(game),TICK);
      if(game.haggle) {
        if(name==='fare') return {game,campaign};
        const haggle=game.haggle;
        applyReply(haggle,'Yes',localReply(haggle,haggle.last,()=>0));
        endHaggle(game);
      }
      if(game.change) {
        if(name==='change') return {game,campaign};
        endChange(game,game.change.right);
      }
    }
    const summary=settleDay(campaign,game);
    if(name==='summary'||campaign.over) return {game,campaign,summary};
  }
  throw new Error(`Could not reach ${name} in the offline replay`);
}

const shots={
  bumper:{offset:[-3.3,.8,6.9],target:[0,1.1,.4],fov:42},
  door:{offset:[6.6,1.5,3.1],target:[1,1.15,0],fov:47},
  pursuit:{offset:[3.4,1.6,-7.2],target:[0,1.2,1],fov:46},
  crane:{offset:[-6.5,29,-24],target:[0,1,6],fov:49},
  train:{fov:42},
  goats:{fov:38},
  orbit:{offset:[0,2.2,8.3],target:[0,1,0],fov:37,rate:.37},
  world:{position:[0,45,0],look:[0,0,20],fov:55},
};
export function shot(name,options) {
  if(name==='chase') return null;
  if(!Object.hasOwn(shots,name)) throw new RangeError('Unknown camera');
  return {name,...shots[name],...options};
}

const roofs=buildings.map(({x,z,w,d,h,heading,stop})=>({
  x,z,cos:Math.cos(heading),sin:Math.sin(heading),width:w/2+1,depth:d/2+1,
  height:h+(stop==='stadium'?12:stop?6:5),radius:Math.hypot(w,d)/2+6,
}));

export function chaseReach(bus,fx,fz,back) {
  let limit=back;
  for(const roof of roofs) {
    const dx=bus.x-roof.x,dz=bus.z-roof.z;
    if(dx*dx+dz*dz>(roof.radius+back)**2) continue;
    const left=dx*roof.cos-dz*roof.sin,front=dx*roof.sin+dz*roof.cos;
    const across=fx*roof.cos-fz*roof.sin,along=fx*roof.sin+fz*roof.cos;
    for(let distance=0;distance<limit+1;distance+=.5) {
      const gap=Math.max(Math.abs(left-distance*across)-roof.width,Math.abs(front-distance*along)-roof.depth);
      const room=clamp((gap-.22)/(2.6+distance*.17),0,1);
      const reach=Math.max(0,distance-.75);
      limit=Math.min(limit,reach+(back-reach)*room*room*(3-2*room));
    }
  }
  return limit;
}

function clearBoom(bus,eye,roadside) {
  const dx=eye[0]-bus.x,dz=eye[2]-bus.z,rise=eye[1]-1.3;
  const reach=Math.hypot(dx,dz);
  if(reach<.01) return;
  let limit=reach;
  for(const roof of roofs) {
    const x=bus.x-roof.x,z=bus.z-roof.z;
    if(x*x+z*z>(reach+roof.radius)**2) continue;
    const left=x*roof.cos-z*roof.sin,front=x*roof.sin+z*roof.cos;
    const across=(dx*roof.cos-dz*roof.sin)/reach,along=(dx*roof.sin+dz*roof.cos)/reach;
    for(let distance=1;distance<reach+1;distance++) {
      const height=1.3+distance*rise/reach;
      if(height>roof.height+5) break;
      const side=Math.abs(left+distance*across)-roof.width;
      const depth=Math.abs(front+distance*along-(height<5?1:0))-roof.depth;
      const gap=Math.max(side,depth,height-roof.height);
      const ease=roadside?clamp(gap+.62,0,1):clamp((gap-.52)/3.6,0,1);
      limit=Math.min(limit,distance-1+(reach-distance+1)*ease*ease*(3-2*ease));
    }
  }
  const scale=clamp(limit/reach,.01,1);
  if(scale===1) return;
  eye[0]=bus.x+dx*scale;eye[2]=bus.z+dz*scale;
  eye[1]+=reach*(1-scale)*(rise>3?.39:.92);
}

function atRail(bus,time,side) {
  const gap=(bus.z-RAIL_Z)*side;
  const far=clamp((gap-15)/38,0,1);
  const offset=5.4-1.7*Math.sin(time*.43);
  return {
    eye:[bus.x+side*offset,3.9+far*gap*1.04,bus.z+side*(8-far*gap*.17)],
    aim:[bus.x,1.53,bus.z-side*(2.2+far*gap*.42)],
    widen:far*15,
  };
}

function atHerd({goats,kombi:bus},time,side,dir) {
  const road=along(edges[goats.edge],goats.s);
  const x=road.x-side*(3.4+.7*Math.sin(time*.63));
  const pass=(bus.z-road.z)*dir-1;
  const z=road.z+dir*(7.2+.5*(pass+Math.hypot(pass,2)));
  const distance=Math.hypot(bus.x-x,bus.z-z);
  const blend=clamp((distance-7)/26,0,1);
  const eye=[x,.86+.15*blend,z];
  const aim=[bus.x,1.09,bus.z];
  return {eye,aim,widen:Math.max(0,12-distance)*3};
}

export function compose(camera,game,shot,time) {
  const bus=game.kombi;
  const point=([side,height,forward],angle)=>[
    bus.x+side*Math.cos(angle)+forward*Math.sin(angle),height+(bus.y??heightAt(bus.x,bus.z)),
    bus.z-side*Math.sin(angle)+forward*Math.cos(angle),
  ];
  if(shot.game!==game) {
    shot.game=game;shot.heading=bus.heading;shot.time=time;
    shot.trackSide=Math.sign(bus.z-RAIL_Z)||1;
    shot.herdSide=game.goats.side;shot.direction=Math.sign(Math.cos(bus.heading))||1;
  }
  const crane=shot.name==='crane';
  if(crane) {
    shot.heading+=wrap(bus.heading-shot.heading)*(1-Math.exp(-1.5*(time-shot.time)));
    shot.time=time;
  }
  const angle=crane?shot.heading:bus.heading;
  const herd=shot.name==='goats';
  const scene=shot.name==='train'?atRail(bus,time,shot.trackSide):herd?atHerd(game,time,shot.herdSide,shot.direction):null;
  const eye=shot.position||scene?.eye||point(shot.offset,angle+(shot.rate||0)*time);
  const aim=shot.look||scene?.aim||point(shot.target,angle);
  if(!shot.position) clearBoom(bus,eye,herd);
  camera.near=.08;
  const fov=shot.fov+(scene?.widen||0);
  camera.fov=2*Math.atan(Math.tan(fov*Math.PI/360)/Math.min(1,camera.aspect))*180/Math.PI;
  camera.position.set(...eye);
  camera.lookAt(...aim);
  camera.rotateZ(shot.roll||0);
}
