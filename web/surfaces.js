import * as THREE from 'three';
import { buildings, trees, edges, along } from '../sim/city.js';
import { rng } from '../sim/rng.js';
import { Batch, canvas, texture } from './shapes.js';
import { terrain } from './ground.js';

export function patina() {
  const random=rng(641),size=512;
  const field=canvas(size,size),image=field.createImageData(size,size);
  const scales=[4,9,21,57,137].map(count=>{
    const grid=Float32Array.from({length:count*count},()=>random()-.5);
    return (x,y)=>{
      const u=x*count/size,v=y*count/size;
      const left=Math.floor(u),right=(left+1)%count,top=Math.floor(v),bottom=(top+1)%count;
      const dx=u-left,dy=v-top;
      return (grid[top*count+left]*(1-dx)+grid[top*count+right]*dx)*(1-dy)
        +(grid[bottom*count+left]*(1-dx)+grid[bottom*count+right]*dx)*dy;
    };
  });
  for(let y=0,index=0;y<size;y++) for(let x=0;x<size;x++) {
    const beds=scales[0](x,y)*.51+scales[1](x,y)*.37+scales[2](x,y)*.19;
    const chips=scales[3](x,y)*.61+scales[4](x,y)*.39;
    image.data[index++]=128+220*(random()-.5);
    image.data[index++]=128+320*beds+72*chips;
    image.data[index++]=128+338*chips;
    image.data[index++]=255;
  }
  field.putImageData(image,0,0);
  for(let index=0;index<1400;index++) {
    const x=random()*size,y=random()*size,width=1+random()**3*4;
    field.fillStyle='#1e733b';field.fillRect(x,y,width,1.5);
    field.fillStyle='#ff91df';field.fillRect(x+.3,y+1.5,width*.77,1);
  }
  const map=texture(field);
  map.colorSpace=THREE.NoColorSpace;
  map.wrapS=map.wrapT=THREE.RepeatWrapping;
  map.anisotropy=2;
  return map;
}

export function repairs(ctx) {
  const random=rng(287);
  for(const edge of edges) {
    if(edge.kind==='dirt') continue;
    for(let dist=14;dist<edge.length-13;dist+=4+random()*7) {
      const point=along(edge,dist);
      ctx.save();ctx.translate(point.x,point.z);ctx.rotate(-Math.atan2(point.fx,point.fz));
      const side=random()>.5?1:-1;
      ctx.translate(side*(edge.width*.5-.74-random()*3.8),0);
      if(random()<.47) {
        const width=.7+random()*2.3,depth=1+random()*4;
        ctx.fillStyle='#2d29424b';ctx.fillRect(-width/2,-depth/2,width,depth);
        ctx.fillStyle=random()<.5?'#766b7581':'#453e50ad';ctx.fillRect(.12-width/2,.1-depth/2,width-.21,depth-.2);
      }
      ctx.lineWidth=.083;ctx.strokeStyle='#241e35ad';ctx.beginPath();
      let x=0,z=0;
      for(let part=0;part<14;part++) {
        x+=random()*.48-.24;z+=random()*.35-.04;ctx.lineTo(x,z);
        if(part%6===4) {ctx.lineTo(x-.34,z+.1);ctx.lineTo(x-.69,z+.36);ctx.moveTo(x,z);}
      }
      ctx.stroke();
      for(let index=0;index<45;index++) {
        ctx.fillStyle=index%3?'#201c334d':'#fbc59c48';
        ctx.fillRect(random()*3-1.5,random()*5-2.5,.06+random()*.19,.05+random()*.15);
      }
      ctx.restore();
    }
  }
  for(const {x,z,w,d,heading} of buildings) {
    ctx.save();ctx.translate(x,z);ctx.rotate(-heading);
    for(const extra of [3.1,1.9,.94,.42]) {
      ctx.fillStyle='#32193224';ctx.fillRect(-w/2-extra,-d/2-extra,w+extra*2,d+extra*2);
    }
    ctx.restore();
  }
  for(const {x,z,size,seed} of trees) {
    const radius=3.6*size;
    const shade=ctx.createRadialGradient(x,z,0,x,z,radius);
    shade.addColorStop(0,'#2b153173');shade.addColorStop(1,'#24112b00');
    ctx.fillStyle=shade;ctx.fillRect(x-radius,z-radius,2*radius,2*radius);
    for(let index=0;index<72;index++) {
      const angle=random()*6.28,length=radius*random()*1.5;
      ctx.fillStyle=seed%4===0?'#c278bfa6':index%3?'#72522f7a':'#edb338a6';
      ctx.fillRect(x+Math.sin(angle)*length,z+Math.cos(angle)*length,.18,.22);
    }
  }
}

function reflection() {
  const stage=new THREE.Scene(),batch=new Batch();
  stage.background=new THREE.Color('#b8d8e8');
  stage.fog=new THREE.Fog('#b1cbdc',10,100);
  for(const {x,z,w,d,h,heading,seed} of buildings) {
    batch.at(x,0,z,heading);
    batch.box(['#435073','#715867','#4b6678','#576181'][seed%4],0,-h/2,0,w,h,d);
    for(let floor=2;floor<h;floor+=3.5) batch.box('#263956',0,-floor,0,w+.21,1.67,d+.21);
    batch.box(['#ff7252','#ffd387','#46cccd','#e093a0'][seed%4],0,-3.4,d*.5+.6,w,1.12,1.2);
  }
  for(const {x,z,size} of trees) batch.at(x,0,z).gem('#385674',0,-5*size,0,6*size,5*size,6*size);
  batch.mesh(stage,new THREE.MeshBasicMaterial({vertexColors:true}));
  const target=new THREE.WebGLRenderTarget(320,192);
  return {map:target.texture,draw(renderer,camera){
    renderer.setRenderTarget(target);
    renderer.render(stage,camera);
    renderer.setRenderTarget(null);
  }};
}

export function paving(scene,ctx,size,noise) {
  const material=new THREE.MeshLambertMaterial({map:texture(ctx)});
  const tiles=terrain(size,scene,material);
  const mirror=reflection();
  const uniforms={flecks:{value:noise},wet:{value:0},clockTime:{value:0},mirrorMap:{value:mirror.map},viewport:{value:new THREE.Vector2()},busPose:{value:new THREE.Vector4()},braking:{value:0}};
  material.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,uniforms);
    shader.fragmentShader=`uniform sampler2D flecks,mirrorMap;
      uniform float wet,clockTime,braking;
      uniform vec4 busPose;
      uniform vec2 viewport;\n`+shader.fragmentShader.replace('#include <map_fragment>',`
      #include <map_fragment>
      vec2 ground = (vMapUv-.5)*${size.toFixed(1)};
      vec3 detail = texture2D(flecks,ground*.128).rgb-.5;
      vec3 mottling = texture2D(flecks,ground*.038).rgb-.5;
      float stream = smoothstep(.09,.22,diffuseColor.g-diffuseColor.r)*step(.16,diffuseColor.b);
      float tar = smoothstep(.002,.016,diffuseColor.b-diffuseColor.r)*(1.-stream);
      float aggregate = dot(detail,vec3(.61,.26,.36))+dot(mottling,vec3(.13,.24,.17));
      diffuseColor.rgb *= max(.48,1.+aggregate*(.45+.55*tar));
      diffuseColor.rgb += tar*vec3(.019,.016,.014)*smoothstep(.12,.32,mottling.g+detail.b*.4);
      diffuseColor.rgb *= 1.-wet*vec3(.43,.32,.21);
    `).replace('#include <opaque_fragment>',`
      vec2 delta=ground*vec2(1.,-1.)-busPose.xy;
      vec2 local=mat2(busPose.w,busPose.z,-busPose.z,busPose.w)*delta;
      if(wet>0. && tar>.05) {
        float pool = smoothstep(-.06,.12,mottling.g+detail.g*.47+detail.b*.09);
        vec2 bend = vec2(detail.b*.014,detail.r*.12+detail.b*.062+mottling.b*.05);
        vec3 reflected = texture2D(mirrorMap,gl_FragCoord.xy/viewport+bend).rgb;
        float grazing = 1.-.38*abs(dot(normalize(vViewPosition),normal));
        outgoingLight=mix(outgoingLight,reflected,tar*(.065+.39*pool)*grazing);
        vec2 lights=vec2(abs(local.x)-.76,local.y+3.1)*vec2(2.8,.72);
        outgoingLight+=braking*vec3(.64,.035,.012)*max(0.,1.-length(lights))*(.7+detail.b);
      }
      if(stream>.0) {
        vec3 ripple=texture2D(flecks,ground*vec2(.032,.23)+vec2(.007,.047)*clockTime).rgb;
        float glint=smoothstep(.71,.82,ripple.b+detail.g*.35);
        vec3 water=mix(vec3(.024,.218,.244),vec3(.13,.58,.55),ripple.g)+glint*.54;
        outgoingLight=mix(outgoingLight,water*(1.-.23*wet),stream*.86);
      }
      vec2 contact=abs(local)-vec2(.97,2.14);
      float shade=1.-smoothstep(0.,.74,length(max(contact,vec2(0.))));
      vec2 offsetPose=mat2(busPose.w,busPose.z,-busPose.z,busPose.w)*(delta+vec2(1.17,-.87));
      float shadow=1.-smoothstep(0.,.49,length(max(abs(offsetPose)-vec2(1.,2.14),vec2(0.))));
      outgoingLight*=1.-max(shade*.59,shadow*mix(.4,.14,wet));
      #include <opaque_fragment>
    `);
  };
  return (game,time,renderer,camera)=>{
    tiles(game.kombi,scene.fog.far);
    uniforms.wet.value=game.day.wet?1:0;
    uniforms.clockTime.value=time;
    const bus=game.kombi;
    uniforms.busPose.value.set(bus.x,bus.z,Math.sin(bus.heading),Math.cos(bus.heading));
    uniforms.braking.value=bus.braking?1:0;
    if(game.day.wet) {
      renderer.getDrawingBufferSize(uniforms.viewport.value);
      mirror.draw(renderer,camera);
    }
  };
}
