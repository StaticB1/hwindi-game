import * as THREE from 'three';
import { rng } from '../sim/rng.js';
import { canvas, texture } from './shapes.js';

function band(ctx) {
  const map=texture(ctx);
  map.wrapS=THREE.RepeatWrapping;
  map.anisotropy=1;
  return {value:map};
}

function cloudbank() {
  const random=rng(176),ctx=canvas(2048,256);
  function puff(x,y,width,height,ink) {
    ctx.fillStyle=ink;
    for(const left of [x-2048,x,x+2048]) {
      ctx.beginPath();ctx.ellipse(left,y,width,height,0,0,Math.PI*2);ctx.fill();
    }
  }
  for(let layer=0;layer<21;layer++) {
    const x=random()*2048,y=76+random()*143,size=.45+random()*.67;
    const shapes=[];
    for(let index=0;index<13;index++) {
      const offset=random()*2-1;
      const width=size*(10+random()*28),height=(.99-.7*Math.abs(offset))*width*(.4+random()*.74);
      shapes.push([x+offset*72*size,y-height*.38,width,height]);
    }
    for(const [left,top,width,height] of shapes) puff(left,top-1.9,width,height,'#fff8db');
    for(const [left,top,width,height] of shapes) puff(left,top+1,width,height*.94,'#ffdfc2');
    for(const [left,top,width,height] of shapes) puff(left+6,y,width*1.2,height*.55,'#ecaeb2');
    puff(x+6,y+5,98*size,5*size,'#efbdb3');
    puff(x-14,y+9,82*size,1.5,'#ffdebd');
  }
  for(let index=0;index<74;index++) puff(random()*2048,22+random()*198,5+random()*41,.32+random()*1.24,'#fff0da99');
  return band(ctx);
}

function horizon() {
  const random=rng(63),ctx=canvas(2048,128);
  for(let layer=0;layer<3;layer++) {
    ctx.beginPath();ctx.moveTo(0,128);
    const ink=['#db9d98','#b6818b','#935f79'][layer];
    ctx.fillStyle=ink;
    for(let x=0;x<=2048;x+=4) {
      const angle=x*Math.PI/1024;
      const top=64+layer*13+12*Math.sin(angle*7+layer)+6*Math.sin(angle*17)+2*Math.sin(angle*43)+random()*2;
      ctx.lineTo(x,top);
    }
    ctx.lineTo(2048,128);ctx.fill();
    for(let district=0;district<10;district++) {
      const center=52+random()*1940;
      for(let index=0;index<23;index++) {
        const x=center+random()*98-49,height=random()**3*27+random()*9+5;
        ctx.fillRect(x,85+layer*6-height,4+random()*8,height+32);
        if(index%8===0) ctx.fillRect(x+2,76+layer*6-height,.8,height);
      }
      ctx.fillRect(center,38+layer*8,1.7,64);
      ctx.fillRect(center-1,51+layer*8,4,2);
      ctx.fillRect(center-2,54+layer*8,6,1);
    }
  }
  return band(ctx);
}

export function skyline(scene) {
  const uniforms={wet:{value:0},sunset:{value:0},clock:{value:0},clouds:cloudbank(),hills:horizon()};
  const material=new THREE.ShaderMaterial({
    side:THREE.BackSide,depthWrite:false,uniforms,
    vertexShader:`varying vec3 ray;
      void main(){
        ray=position;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
        gl_Position.z=gl_Position.w;
      }`,
    fragmentShader:`varying vec3 ray;
      uniform float wet,clock,sunset;
      uniform sampler2D clouds,hills;
      void main(){
        vec3 dir=normalize(ray);
        float azimuth=atan(dir.z,dir.x)*.159154943;
        float altitude=dir.y;
        float blend=smoothstep(-.04,.57,altitude);
        vec3 blue=mix(vec3(.97,.63,.36),vec3(.028,.42,.76),blend);
        blue=mix(blue,vec3(.014,.165,.405),smoothstep(.44,.99,altitude));
        blue+=sunset*vec3(.17,.008,.037)*(1.-blend);
        vec3 sky=mix(blue,mix(vec3(.47,.64,.74),vec3(.084,.145,.26),blend),wet);
        float sun=distance(dir,normalize(vec3(.92,.179,-.37)));
        sky+=vec3(1.,.6,.24)*(.32*exp(-sun*3.)+.83*exp(-sun*11.))*(1.-wet);
        vec4 cloud=texture2D(clouds,vec2(azimuth+clock*.00086,altitude*1.37));
        vec3 light=mix(cloud.rgb,vec3(.22,.31,.46)+.24*cloud.g,wet);
        sky=mix(sky,light,cloud.a*(.53+.23*blend));
        sky+=vec3(1.,.92,.61)*(1.-smoothstep(.064,.067,sun))*(1.-wet);
        vec4 horizon=texture2D(hills,vec2(azimuth,altitude*4.15+.21));
        float mist=smoothstep(-.022,.073,altitude);
        sky=mix(sky,mix(horizon.rgb,vec3(.23,.345,.48),wet),horizon.a*(.16+mist*.34));
        sky=mix(mix(vec3(.99,.657,.40),vec3(.44,.59,.71),wet),sky,smoothstep(-.045,.035,altitude));
        gl_FragColor=vec4(sky,1.);
        #include <colorspace_fragment>
      }`,
  });
  const dome=new THREE.Mesh(new THREE.SphereGeometry(270,28,14),material);
  dome.renderOrder=100;
  scene.add(dome);
  return (camera,day,time)=>{
    dome.position.copy(camera.position);
    uniforms.wet.value=day.wet?1:0;
    uniforms.sunset.value=day.derby?1:0;
    uniforms.clock.value=time;
  };
}
