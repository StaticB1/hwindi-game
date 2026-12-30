import * as THREE from 'three';
import { canvas, texture } from './shapes.js';
import { rng } from '../sim/rng.js';

const boxUV=new THREE.BoxGeometry().attributes.uv;
const tiles=['brick','iron','glass','flat','home','door','roller','wood','bakery','cloth','grocer','music','sun','fruit','sport','route'];

export function finish(batch,kind,color,x,y,z,width,height,depth,pitch=0) {
  const start=batch.positions.length/3;
  batch.box(color,x,y,z,width,height,depth,pitch);
  batch.tiles??=[];
  batch.tiles.push({start,tile:tiles.indexOf(kind),width,height,depth});
}

export function mapFinishes(mesh,batch) {
  const attribute=new THREE.BufferAttribute(new Float32Array(batch.positions.length),3);
  for(const {start,tile,width,height,depth} of batch.tiles||[]) {
    for(let vertex=0;vertex<boxUV.count;vertex++) {
      const face=Math.floor(vertex/8);
      const across=face===0?depth:width,rise=face===1?depth:height;
      const scale=tile===0?2.7:tile===1?1.6:tile===2?5.4:tile===3?3.42:tile===6?4:0;
      const repeat=scale?Math.max(1,Math.round(across/scale)):1;
      const rows=tile<2?Math.max(1,Math.round(rise/1.42)):1;
      attribute.setXYZ(start+vertex,boxUV.getX(vertex)*repeat,boxUV.getY(vertex)*rows,tile+1);
    }
  }
  mesh.geometry.setAttribute('finish',attribute);
}

export function facadeMaterial(noise) {
  const map=panels();
  return shader=>{
    shader.uniforms.panels={value:map};
    shader.uniforms.plaster={value:noise};
    shader.vertexShader=`attribute vec3 finish; varying vec3 tile,wall;\n`+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      tile=finish; wall=position;
    `);
    shader.fragmentShader=`uniform sampler2D panels,plaster;varying vec3 tile,wall;\n`+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      vec2 coord=vec2(wall.x+wall.z,wall.y+.09*wall.x-.08*wall.z);
      vec3 grain=texture2D(plaster,coord*.15).rgb-.5;
      if(tile.z>.5){
        float index=floor(tile.z-.5);
        vec2 corner=vec2(mod(index,4.),3.-floor(index*.25));
        vec2 pattern=(corner+.012+.976*fract(tile.xy))*.25;
        vec2 slope=tile.xy*.244;
        vec3 albedo=textureGrad(panels,pattern,dFdx(slope),dFdy(slope)).rgb;
        diffuseColor.rgb*=albedo;
        if(index>=2.&&index<6.||index>=8.&&index<12.){
          float sheen=smoothstep(.38,.91,fract(wall.y*.075+dot(wall.xz,vec2(.125,.12))-.13*normalize(vViewPosition).x));
          diffuseColor.rgb+=vec3(.032,.068,.095)*sheen;
        }
      }
      diffuseColor.rgb*=1.+dot(grain,vec3(.18,.19,.18));
      if(street.y==0.) diffuseColor.rgb*=mix(vec3(.54,.46,.53),vec3(1.),smoothstep(0.,1.8,wall.y));
    `);
  };
}

function panels() {
  const ctx=canvas(1536,1536),random=rng(116);
  const ink='#20243c',cream='#fff0c4',gold='#ffb623',coral='#f45335',green='#0c9084';
  const colors=[coral,gold,cream,green,'#51babc','#ad5077'];
  function rect(color,x,y,width,height) {
    ctx.fillStyle=color;ctx.fillRect(x,y,width,height);
  }
  function line(color,width,...points) {
    ctx.strokeStyle=color;ctx.lineWidth=width;ctx.beginPath();
    for(const [x,y] of points) ctx.lineTo(x,y);
    ctx.stroke();
  }
  function sun(color,x,y,size) {
    ctx.beginPath();ctx.arc(x,y,size,0,Math.PI*2);ctx.fillStyle=color;ctx.fill();
  }
  function word(text,x,y,width,height,color=cream) {
    ctx.font=`italic 900 ${height}px "Barlow Condensed",sans-serif`;
    ctx.textAlign='center';ctx.fillStyle=color;ctx.fillText(text,x,y,width);
  }
  function begin(name,color) {
    const index=tiles.indexOf(name);
    ctx.restore();ctx.save();ctx.translate(index%4*384,Math.floor(index/4)*384);
    ctx.beginPath();ctx.rect(0,0,384,384);ctx.clip();rect(color,0,0,384,384);
  }
  ctx.save();
  begin('brick','#ada097');
  for(let row=0;row<12;row++) for(let col=-1;col<6;col++) {
    const left=col*64+row%2*32;
    rect(['#fff4e9','#eedfd6','#ffe8d2','#e2cdc3'][Math.floor(random()*4)],left+1,row*32+2,62,28);
    rect('#fff8ed',left+1,row*32+2,62,2);
  }
  begin('iron','#e2dad5');
  for(let index=0;index<12;index++) {
    rect('#b1a8ab',index*32,0,7,384);rect('#fff7e7',index*32+7,0,5,384);
    for(const row of [19,362]) sun('#655f6c',index*32+11,row,3);
  }
  for(const name of ['glass','flat','home','door']) {
    begin(name,ink);
    const gradient=ctx.createLinearGradient(0,0,0,384);
    gradient.addColorStop(0,'#93bbb8');gradient.addColorStop(.42,'#486681');gradient.addColorStop(1,'#24263f');
    rect(gradient,6,10,372,370);
    for(let index=0;index<14;index++) {
      const height=45+random()*107;
      rect('#1b1f3977',index*28,384-height,30,height);
    }
    const columns=name==='glass'?4:2;
    for(let col=0;col<columns;col++) {
      const left=col*384/columns;
      if(col===1||name==='flat') {
        for(let slat=0;slat<10;slat++) rect('#fff0b970',left,15+slat*12,384/columns,6);
      }
      rect(ink,left,0,7,384);rect('#d4c5b7',left+7,0,3,384);
    }
    if(name==='home') {
      for(const side of [-1,1]) {
        const start=side===1?0:384;
        line('#edac71',72,[start+side*68,0],[start+side*17,245],[start+side*57,384]);
      }
      for(let index=-2;index<7;index++) {
        line(ink,3,[index*76,0],[index*76-128,384]);
        line(ink,3,[index*76,0],[index*76+128,384]);
      }
    }
    if(name==='door') {
      rect(ink,0,299,384,85);rect(cream,170,155,6,90);rect(cream,216,155,6,90);
    }
    line('#e3fffc26',32,[64,384],[180,0]);line('#e3fffc1a',12,[110,384],[226,0]);
    rect(ink,0,91,384,8);rect('#ffefd0',0,100,384,4);rect('#17193070',0,0,384,32);
  }
  begin('roller','#637987');
  for(let row=0;row<24;row++) {
    rect('#43516a',0,row*16,384,5);rect('#9aabb0',0,row*16+5,384,2);
  }
  rect(ink,0,345,384,39);
  for(let col=0;col<9;col++) line(gold,18,[col*48,384],[col*48+25,345]);
  begin('wood','#432331');
  for(let row=0;row<4;row++) {
    rect(['#d99657','#cd793d'][row%2],0,row*96+5,384,85);
    for(let index=0;index<12;index++) rect('#81372655',random()*290,row*96+random()*71+10,random()*90,3);
    for(const side of [20,365]) sun(ink,side,row*96+44,5);
  }
  for(const [index,name] of ['bakery','cloth','grocer','music'].entries()) {
    begin(name,['#864335','#34304e','#335655','#402943'][index]);
    rect('#17173377',0,0,384,95);
    for(let row=0;row<3;row++) {
      const base=187+row*74;
      rect('#241e35',0,base-63,384,72);
      for(let column=0;column<15;column++) {
        const x=column*26+4,height=21+random()*32;
        const color=colors[(Math.floor(column/3)+index+row)%6];
        if(name==='bakery') {
          sun('#d87d45',x+7,base-18,15);sun('#ffbe67',x+6,base-22,11);
        } else if(name==='cloth') {
          rect(color,x,base-54,21,54);rect('#ffffff4a',x+4,base-38,14,31);
        } else if(name==='music') {
          sun('#080e24',x+10,base-24,24);sun(color,x+9,base-24,10);
        } else {
          rect(color,x,base-height,17,height);rect(cream,x,base-height+9,17,11);rect(color,x+4,base-height-8,9,10);
        }
      }
      rect('#966852',0,base,384,13);rect('#ffca8a',0,base,384,5);
    }
    for(const x of [64,282]) {
      rect(ink,x,0,4,54);sun(gold,x,58,15);sun('#fff6c8',x,61,11);
    }
    rect('#3953734a',0,0,384,384);rect('#7ba7bc65',0,0,384,80);
    line('#a2daea44',41,[311,0],[230,384]);line('#b4d6e138',14,[355,0],[274,384]);
    rect(ink,0,0,11,384);rect(ink,0,78,384,10);
    rect('#231a32',30,100,105,65);rect(colors[index],35,105,95,55);
    word(['FRESH','NEW','OPEN','LIVE'][index],82,149,83,46,index===1||index===2?ink:cream);
  }
  for(const [index,name] of ['sun','fruit','sport','route'].entries()) {
    begin(name,[coral,green,'#38416a','#067a80'][index]);
    for(let stripe=0;stripe<9;stripe++) line('#fff4c533',21,[stripe*64-180,384],[stripe*64+22,0]);
    if(name==='fruit') {
      for(const [x,y,size,color] of [[113,170,87,gold],[251,128,79,'#ffd968'],[229,216,73,coral]]) {
        sun(cream,x,y,size+5);sun(color,x,y,size);sun('#ffffff64',x-size*.34,y-size*.41,size*.19);
        line(ink,9,[x,y-size+22],[x+12,y-size-22]);
      }
    } else if(name==='sport') {
      sun(cream,192,147,122);
      for(let index=0;index<5;index++) {
        const angle=index*1.257;
        const x=192+Math.sin(angle)*94,y=147-Math.cos(angle)*94;
        line(ink,7,[192,147],[x,y]);sun(ink,x,y,22);
      }
      sun(ink,192,147,42);
    } else {
      sun(cream,192,167,131);sun(gold,192,167,117);
      for(let col=0;col<11;col++) {
        const rise=90+random()*112;
        rect(ink,col*36,310-rise,37,rise);
        rect('#bb7382',col*36+4,318-rise,7,rise-8);
      }
      for(let stripe=0;stripe<3;stripe++) rect([coral,gold,cream][stripe],0,235+stripe*11,384,9);
    }
    rect(ink,0,286,384,98);
    word(['SUN FM','MARKET','MATCH DAY','CITY RUN'][index],192,365,341,91);
  }
  ctx.restore();
  return texture(ctx);
}
