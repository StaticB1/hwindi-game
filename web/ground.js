import { along, edges, RAIL_Z, heightAt, HUMPS, roadAt } from '../sim/city.js';
import * as THREE from 'three';
import { clamp } from '../sim/rng.js';

export { heightAt };

const bridges=edges.filter(edge=>edge.bridge).map(edge=>edge.water);
function raised(x,z,margin) {
  if(Math.abs(z-RAIL_Z)<margin+9) return true;
  for(const point of bridges) if(Math.abs(point.x-x)<30+margin&&Math.abs(point.z-z)<17+margin) return true;
  for(const hump of HUMPS) if(Math.abs(hump.x-x)<11+margin&&Math.abs(hump.z-z)<11+margin) return true;
  return false;
}

export function terrain(size,scene,material) {
  const patches=[];
  for(let left=-size/2;left<size/2;left+=100) for(let top=-size/2;top<size/2;top+=100) {
    const mesh=new THREE.Mesh(patch(size,left,top),material);
    mesh.receiveShadow=true;
    scene.add(mesh);
    patches.push({mesh,x:left+50,z:top+50});
  }
  return (bus,far)=>{
    for(const {mesh,x,z} of patches) mesh.visible=Math.hypot(bus.x-x,bus.z-z)<far+86;
  };
}

function patch(size,west,north) {
  const positions=[],uv=[],indices=[];
  for(let left=west;left<west+100;left+=10) for(let top=north;top<north+100;top+=10) {
    const near=raised(left+5,top+5,5);
    const rail=Math.abs(top+5-RAIL_Z)<14;
    const fine=near&&HUMPS.some(hump=>Math.hypot(hump.x-left-5,hump.z-top-5)<hump.width*.5+10);
    const columns=rail?1:fine?20:near?12:1, rows=rail||fine?20:near?12:1;
    for(let row=0;row<=rows;row++) for(let col=0;col<=columns;col++) {
      const x=left+10*col/columns,z=top+10*row/rows;
      const index=positions.length/3;
      positions.push(x,near?heightAt(x,z):0,z);
      uv.push(.5+x/size,.5-z/size);
      if(row&&col) indices.push(index-columns-2,index-1,index,index-columns-2,index,index-columns-1);
    }
  }
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  geo.setIndex(indices);geo.computeVertexNormals();
  return geo;
}

export function followGround(batch,from=0) {
  const vertices=batch.positions;
  for(let index=from;index<vertices.length;index+=3) {
    const x=vertices[index],z=vertices[index+2];
    if(raised(x,z,0)) vertices[index+1]+=heightAt(x,z);
  }
}

export function ribbon(batch,color,from,to,offset,width,high=0,low=high) {
  const index=batch.positions.length/3,tint=new THREE.Color(color);
  for(const point of [from,to]) for(const side of [-1,1]) {
    const delta=offset+side*width*.5;
    batch.positions.push(point.x+point.fz*delta,side===1?high:low,point.z-point.fx*delta);
    batch.colors.push(tint.r,tint.g,tint.b);
  }
  batch.indices.push(index,index+2,index+1,index+1,index+2,index+3);
}

export function markings(edge,chunk) {
  for(let start=9;start<edge.length-9;) {
    const from=along(edge,start),batch=chunk(from).batch;
    const step=raised(from.x,from.z,4)?.4:1.75;
    const end=Math.min(edge.length-9,start+step), to=along(edge,end);
    if((start-9)%7<3.5) ribbon(batch,'#ffefd2',from,to,0,.205,.024);
    for(const side of [-1,1]) {
      const outer=side*edge.width/2;
      const across=[from,to].some(point=>roadAt(point.x+point.fz*(outer+side*.3),point.z-point.fx*(outer+side*.3)).over<.1);
      if(across) continue; // another road runs through here: no kerb or edge line over it
      ribbon(batch,'#ffb741',from,to,outer-side*.5,.165,.021);
      ribbon(batch,'#483c44',from,to,outer-side*.065,.25,.016);
      ribbon(batch,side>0?'#936957':'#b6876d',from,to,outer+.025*side,.065,side>0?.11:.016,side>0?.016:.11);
      ribbon(batch,Math.floor(start/3.5)%2?'#edc99e':'#deb387',from,to,outer+.18*side,.255,.11);
      ribbon(batch,'#c49779',from,to,outer+.36*side,.11,side>0?.013:.11,side>0?.11:.013);
    }
    start=end;
  }
}

export function paintHumps(chunk) {
  for(const hump of HUMPS) {
    const {x,z,width,length,heading}=hump,fx=Math.sin(heading),fz=Math.cos(heading);
    const batch=chunk(hump).batch;
    const point=distance=>({x:x+fx*distance,z:z+fz*distance,fx,fz});
    const strips=Math.ceil(width/.78);
    for(let row=0;row<16;row++) {
      const start=length*(row/16-.5),end=start+length/16;
      for(let col=0;col<strips;col++) {
        ribbon(batch,col%2?'#362e39':'#ffbf33',point(start),point(end),width*((col+.5)/strips-.5),width/strips,.04);
      }
    }
  }
}

export function driveState(bus) {
  if(bus.gear!=null&&bus.rpm!=null) return bus;
  const speed=Math.abs(bus.forward);
  const gear=bus.forward<-.5?-1:1+Math.floor(Math.min(4,speed/5.4));
  return {gear,rpm:clamp(.13+.8*speed/(Math.abs(gear)*5.9),.13,1)};
}
