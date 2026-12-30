import * as THREE from 'three';
import { trees, river, edges, along, heightAt, roadAt } from '../sim/city.js';
import { rng } from '../sim/rng.js';
import { canvas, texture } from './shapes.js';

function leaves() {
  const random=rng(519),ctx=canvas(384,320);
  function dab(x,y,width,height,tilt,luma) {
    ctx.fillStyle=`rgb(${luma} ${luma} ${luma})`;
    ctx.beginPath();ctx.ellipse(x,y,width,height,tilt,0,Math.PI*2);ctx.fill();
  }
  const heads=[];
  for(let index=0;index<66;index++) {
    const angle=random()*Math.PI*2,distance=Math.sqrt(random());
    const x=190+140*distance*Math.cos(angle),y=161+107*distance*Math.sin(angle);
    const size=20+random()*18;
    dab(x,y,size,size*.83,angle,108+random()*35);
    heads.push({x,y,size});
  }
  for(const {x,y,size} of heads.sort((first,second)=>second.y-first.y)) {
    const luma=198+(160-y)*.45+random()*34-18;
    dab(x,y,size,size*.72,.1,luma-25);
    for(let leaf=0;leaf<52;leaf++) {
      const angle=random()*Math.PI*2,distance=Math.sqrt(random())*size;
      const dx=distance*Math.cos(angle),dy=distance*Math.sin(angle);
      dab(x+dx,y+dy,3+random()*7,2+random()*3.9,angle,luma-dy*.89+random()*45-22);
    }
  }
  const map=texture(ctx);map.anisotropy=1;
  return map;
}

function grass(batch,random,x,z,scale,colors) {
  const count=5+Math.floor(random()*5);
  for(let index=0;index<count;index++) {
    const angle=random()*6.28,sin=Math.sin(angle),cos=Math.cos(angle);
    const width=scale*(.05+random()*.09),length=scale*(.18+random()*.66);
    const start=batch.positions.length/3,base=new THREE.Color(colors[index%colors.length]);
    const left=x+cos*.21,front=z+sin*.21;
    const points=[[left+sin*width,.015,front-cos*width],[left-sin*width,.015,front+cos*width],[left+cos*length,.12+length,front+sin*length]];
    for(const [px,py,pz] of points) {
      batch.positions.push(px,py,pz);
      const light=py>.1?1.38:.53;
      batch.colors.push(base.r*light,base.g*light,base.b*light);
    }
    batch.indices.push(start,start+1,start+2,start+2,start+1,start);
  }
}

export function grove(scene,chunk,focus) {
  const positions=[],colors=[],corners=[],sizes=[],indices=[];
  function crown(x,y,z,width,height,tint) {
    const start=positions.length/3;
    for(const [left,top] of [[0,0],[1,0],[1,1],[0,1]]) {
      positions.push(x,y,z);corners.push(left,top);sizes.push(width,height);
      const light=top?1.27:.64;
      colors.push(tint.r*light,tint.g*light,tint.b*light);
    }
    indices.push(start,start+1,start+2,start,start+2,start+3);
  }
  const greens=['#477643','#96b53b','#639446'];
  for(const tree of trees) {
    const {x,z,size,seed}=tree,random=rng(seed);
    const batch=chunk(tree).batch.at(x,0,z);
    const purple=seed%4===0,wide=seed%5===0;
    const palette=purple?['#ab62be','#d780eb','#f9a0eb']:seed%3?['#408459','#7fa938','#bbca46']:['#217e62','#56af68','#92c85f'];
    const trunk=purple?'#63384a':'#613d36',height=(wide?4.82:4.09)*size;
    const base=heightAt(x,z);
    batch.post(trunk,0,height*.43,0,.64,height*.86,.27,7);
    batch.post('#623940',0,.39,0,.87,.78,.53,7);
    for(let branch=0;branch<7;branch++) {
      const angle=branch*2.4+seed,reach=(branch<5?1.39+random()*.88:.45)*size*(wide?1.52:1);
      const dx=Math.cos(angle)*reach,dz=Math.sin(angle)*reach;
      const top=height+size*(random()*.92+(branch<5?0:wide?.69:1.48));
      const fork=[dx*.64,top*.767,dz*.64];
      if(branch<5) {
        batch.line(trunk,[0,height*(.42+random()*.18),0],fork,.17*size);
        batch.line('#704439',fork,[dx,top,dz],.12*size);
      }
      const sun=dx*.72-dz*.48;
      const tint=new THREE.Color(palette[branch>4?2:sun>.5?1:0]);
      crown(x+dx,base+top,z+dz,(3.6+random()*.77)*size,(wide?2.18:3.12)*size,tint);
      crown(x+dx*1.42,base+top+.14,z+dz*1.42,(1.45+random()*.7)*size,1.52*size,tint.lerp(new THREE.Color(palette[2]),.34));
    }
    for(let clump=0;clump<4;clump++) grass(batch,random,x+random()*1.8-.9,z+random()*1.8-.9,.81,greens);
  }
  const random=rng(739);
  for(const side of [-1,1]) for(let distance=0;distance<river.length;distance+=1.3+random()*3.2) {
    const point=along(river,distance),offset=(10.2+random()*3.9)*side;
    const x=point.x+point.fz*offset,z=point.z-point.fx*offset;
    if((roadAt(x,z)?.over??9)<1) continue;
    grass(chunk(point).batch,random,x,z,1.7,['#447856','#d1b441','#83a740']);
  }
  for(const edge of edges) if(edge.kind==='dirt') for(let dist=8;dist<edge.length-8;dist+=2.5) {
    const point=along(edge,dist),offset=(random()>.5?1:-1)*(4+random()*1.7);
    const x=point.x+point.fz*offset,z=point.z-point.fx*offset;
    if(roadAt(x,z).over<-.1) continue; // where the track meets the tar
    grass(chunk(point).batch,random,x,z,1.24,['#9aa643','#d88b39','#cabc53']);
  }
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geo.setAttribute('uv',new THREE.Float32BufferAttribute(corners,2));
  geo.setAttribute('span',new THREE.Float32BufferAttribute(sizes,2));
  geo.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  geo.setIndex(indices);
  const map=leaves(),clock={value:0},weather={value:0};
  function billboard(shader) {
    Object.assign(shader.uniforms,{clock,focus,weather});
    shader.vertexShader=`attribute vec2 span;uniform float clock,weather;uniform vec3 focus;\n`+shader.vertexShader.replace('#include <project_vertex>',`
      vec4 mvPosition=modelViewMatrix*vec4(transformed,1.);
      vec2 card=(uv-.5)*span;
      card.x+=uv.y*sin(clock*1.74+position.x*.51+position.z)*(.043+weather*.089);
      mvPosition.xy+=card;
      gl_Position=projectionMatrix*mvPosition;
      if(length(position.xz-focus.xz)>168.) gl_Position=vec4(2.,2.,2.,1.);
    `);
  }
  const material=new THREE.MeshBasicMaterial({map,vertexColors:true,alphaTest:.46});
  material.onBeforeCompile=shader=>{
    billboard(shader);
    shader.vertexShader=shader.vertexShader.replace('#include <color_vertex>',`
      #include <color_vertex>
      vColor.rgb*=mix(vec3(1.,.98,.87),vec3(.54,.68,.82),weather);
    `);
    shader.fragmentShader=shader.fragmentShader.replace('#include <alphatest_fragment>',`
      #include <alphatest_fragment>
      float grain=fract(52.98*fract(dot(floor(gl_FragCoord.xy),vec2(.0671,.00584))));
      if(vFogDepth<3.8+grain*2.6) discard;
    `);
  };
  const mesh=new THREE.Mesh(geo,material);
  mesh.castShadow=true;
  mesh.customDepthMaterial=new THREE.MeshDepthMaterial({map,alphaTest:.46,depthPacking:THREE.RGBADepthPacking});
  mesh.customDepthMaterial.onBeforeCompile=billboard;
  scene.add(mesh);
  return (time,wet)=>{clock.value=time;weather.value=wet?1:0;};
}
