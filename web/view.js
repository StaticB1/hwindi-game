import * as THREE from 'three';
import { minibus, car } from './vehicles.js';
import { city } from './city.js';
import { crowd, train } from './people.js';
import { poster, workshop } from './poster.js';
import { chaseReach, compose } from './director.js';
import { encounter } from './encounter.js';
import { canvas as surface, texture } from './shapes.js';
import { rng, wrap, clamp } from '../sim/rng.js';
import { stopById } from '../sim/city.js';
import { heightAt } from './ground.js';
import { props } from './props.js';
import { skyline } from './sky.js';

const backdrop=document.querySelector('#sky').getContext('2d');
const canvas=document.querySelector('#scene');
const vehicleModels=new Map();
const sight=new THREE.Vector3();
const handheld=matchMedia('(pointer:coarse)').matches;

function environment() {
  const scene=new THREE.Scene();
  const sky=new THREE.HemisphereLight('#fffbff','#e0a8be',1.82);
  const sun=new THREE.DirectionalLight('#ffebc1',2.16);
  sun.castShadow=true;
  scene.add(sun,sun.target,sky);
  return {scene,sun,sky};
}

function tyreSpray(scene) {
  const haze=surface(64,64),gradient=haze.createRadialGradient(32,32,0,32,32,32);
  gradient.addColorStop(0,'#dae7f9');gradient.addColorStop(1,'#b2cbea00');
  haze.fillStyle=gradient;haze.fillRect(0,0,64,64);
  const mist=new THREE.Points(new THREE.BufferGeometry(),new THREE.PointsMaterial({map:texture(haze),size:1.25,transparent:true,vertexColors:true,depthWrite:false}));
  const spray=new THREE.LineSegments(new THREE.BufferGeometry(),new THREE.LineBasicMaterial({transparent:true,vertexColors:true,depthWrite:false}));
  const count=320,beads=[];
  for(const object of [mist,spray]) {
    const capacity=object===mist?count:count*2;
    object.geometry.setAttribute('position',new THREE.Float32BufferAttribute(new Float32Array(capacity*3),3));
    object.geometry.setAttribute('color',new THREE.Float32BufferAttribute(new Float32Array(capacity*4),4));
    object.frustumCulled=false;
    scene.add(object);
  }
  let random=rng(47),next=0;
  return {
    reset(){beads.length=next=0;random=rng(47);},
    emit(time,point,side,sin,cos,speed) {
      const force=clamp((speed-3)/15,0,1);
      for(let index=0;index<4;index++) {
        const drift=side*(.45+random()*3.7)*force,back=random()*4.8*force;
        beads[next]={time:time-random()/60,x:point.x+random()*.18-.09,y:point.y,z:point.z+random()*.18-.09,
          dx:cos*drift-sin*back,dz:-sin*drift-cos*back,lift:.55+random()*2.7*force,
          alpha:(.32+random()*.58)*force,fog:index===0};
        next=(next+1)%count;
      }
    },
    draw(time,motion) {
      let streak=0,puff=0;
      const lines=spray.geometry.attributes,fog=mist.geometry.attributes;
      if(motion) for(const bead of beads) {
        const age=time-bead.time;
        if(age<0||age>.61) continue;
        const height=.072+age*(bead.lift-6*age);
        if(height<.03) continue;
        const x=bead.x+age*bead.dx,z=bead.z+age*bead.dz;
        const alpha=bead.alpha*(1-age/.61);
        if(bead.fog) {
          fog.position.setXYZ(puff,x,bead.y+height*.64,z);
          fog.color.setXYZW(puff++,1,1,1,alpha*.17);
        }
        lines.position.setXYZ(streak,x,bead.y+height,z);
        lines.color.setXYZW(streak++,.77,.9,1,alpha);
        lines.position.setXYZ(streak,x-.024*bead.dx,bead.y+height-.024*(bead.lift-12*age),z-.024*bead.dz);
        lines.color.setXYZW(streak++,.57,.77,1,0);
      }
      spray.geometry.setDrawRange(0,streak);mist.geometry.setDrawRange(0,puff);
      if(streak) lines.position.needsUpdate=lines.color.needsUpdate=true;
      if(puff) fog.position.needsUpdate=fog.color.needsUpdate=true;
    },
  };
}

function effects(scene) {
  const spray=tyreSpray(scene);
  const random=rng(445);
  const drops=Array.from({length:820},()=>[random()*44-22,random()*24,random()*44-22]);
  const motes=Array.from({length:165},()=>[random()*28,random()*4.8,random()*28,random()]);
  const rush=new THREE.LineSegments(new THREE.BufferGeometry(),new THREE.LineBasicMaterial({transparent:true,vertexColors:true,depthWrite:false}));
  const streaks=rush.geometry.attributes;
  rush.geometry.setAttribute('position',new THREE.Float32BufferAttribute(new Float32Array(motes.length*6),3));
  rush.geometry.setAttribute('color',new THREE.Float32BufferAttribute(new Float32Array(motes.length*8),4));
  rush.frustumCulled=false;
  scene.add(rush);
  const rainGeo=new THREE.BufferGeometry();
  const points=new THREE.Float32BufferAttribute(new Float32Array(drops.length*6),3);
  rainGeo.setAttribute('position',points);
  const rain=new THREE.LineSegments(rainGeo,new THREE.LineBasicMaterial({color:'#d4ebfb',transparent:true,opacity:.43,depthWrite:false}));
  rain.frustumCulled=false;
  scene.add(rain);
  const cloud=surface(64,64),puff=cloud.createRadialGradient(31,35,1,32,32,32);
  puff.addColorStop(0,'#ffffffbb');puff.addColorStop(.58,'#ffffff64');puff.addColorStop(1,'#ffffff00');
  cloud.fillStyle=puff;cloud.fillRect(0,0,64,64);
  const geometry=new THREE.BufferGeometry(),fumes=geometry.attributes;
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(new Float32Array(112*3),3));
  geometry.setAttribute('color',new THREE.Float32BufferAttribute(new Float32Array(112*4),4));
  geometry.setAttribute('diameter',new THREE.Float32BufferAttribute(new Float32Array(112),1));
  const particles=new THREE.Points(geometry,new THREE.PointsMaterial({map:texture(cloud),vertexColors:true,transparent:true,depthWrite:false}));
  particles.material.onBeforeCompile=shader=>{
    shader.vertexShader='attribute float diameter;\n'+shader.vertexShader.replace('gl_PointSize = size;','gl_PointSize = size * diameter;');
  };
  particles.frustumCulled=false;
  scene.add(particles);
  const dust=[],matrix=new THREE.Matrix4(),tracks=[];
  const rubber=new THREE.InstancedMesh(new THREE.PlaneGeometry(.19,1),new THREE.MeshBasicMaterial({color:'#211b2b',transparent:true,opacity:.54,depthWrite:false}),720);
  rubber.frustumCulled=false;
  scene.add(rubber);
  const waves=[0,1].map(()=>{
    const wave=new THREE.Mesh(new THREE.RingGeometry(.95,1,48,-1.08,2.16),new THREE.MeshBasicMaterial({color:'#fff6d4',transparent:true,depthWrite:false,side:THREE.DoubleSide}));
    wave.rotation.order='YXZ';wave.rotation.x=wave.rotation.z=-Math.PI/2;
    scene.add(wave);
    return wave;
  });
  const last=Array(4);
  let serial=0,lastEvent;
  function plume(time,point,force,gravel,drift) {
    if(dust.length>=112) dust.shift();
    dust.push({time,x:point.x,y:point.y,z:point.z,force,gravel,drift});
  }
  return {
    reset(){dust.length=tracks.length=serial=0;last.fill(null);lastEvent=null;spray.reset();},
    step(game) {
      const bus=game.kombi;
      const sin=Math.sin(bus.heading),cos=Math.cos(bus.heading);
      const wet=game.day.wet||bus.surface==='water',gravel=bus.surface!=='tar';
      serial++;
      for(let index=0;index<4;index++) {
        const wheel=bus.wheels?.[index],skid=wheel?.skid??(bus.sliding?1:0);
        const side=index%2?-1:1,axle=index<2?1.57:-1.55;
        if(bus.air||wheel?.load===0||bus.speed<1) {last[index]=null;continue;}
        if(skid<=.28&&!bus.landed&&(!wet&&!gravel||index<2)) {last[index]=null;continue;}
        const x=bus.x+sin*axle+cos*side*.89,z=bus.z+cos*axle-sin*side*.89;
        const point={x,z,y:heightAt(x,z)};
        if(wet&&bus.speed>4&&index>=2) spray.emit(game.t,point,side,sin,cos,bus.speed);
        if(!wet&&bus.landed) {
          for(let part=0;part<4;part++) plume(game.t,point,clamp(bus.landed.force*.13,.3,1),gravel,side*(1+part*.73));
        } else if(!wet&&index>=2&&(skid>.32||gravel&&bus.speed>3)) {
          const power=gravel?clamp(bus.speed/12,.33,1):skid;
          plume(game.t,point,power,gravel,side*(.55+.44*Math.sin(serial*3.4)));
        }
        if(!wet&&!gravel&&skid>.28) {
          const previous=last[index];
          if(previous) {
            const dx=x-previous.x,dz=z-previous.z,length=Math.hypot(dx,dz);
            if(length<1) tracks.push({time:game.t,x:x-dx*.5,y:(point.y+previous.y)/2,z:z-dz*.5,skid,yaw:Math.atan2(dx,dz),length:length+.04});
          }
          last[index]=point;
        } else last[index]=null;
      }
      if(lastEvent!==game.events.at(-1)) {
        for(let index=game.events.lastIndexOf(lastEvent)+1;index<game.events.length;index++) {
          const event=game.events[index];
          if(event.kind==='smash'&&!wet) for(let part=-3;part<=3;part++) plume(game.t,event,.8,true,part*.56);
        }
        lastEvent=game.events.at(-1);
      }
      while(dust.length&&game.t-dust[0].time>.8) dust.shift();
      while(tracks.length&&game.t-tracks[0].time>2.8) tracks.shift();
    },
    draw(game,motion,time) {
      const bus=game.kombi,slipstream=game.draft||0;
      const velocity=clamp((bus.speed-15)/8,0,1);
      rush.visible=!!motion&&(velocity>.01||slipstream>.01);
      if(rush.visible) {
        let count=0;
        for(const [x,y,z,phase] of motes) {
          const left=x+28*Math.round((bus.x-x)/28),front=z+28*Math.round((bus.z-z)/28);
          const gap=Math.hypot(left-bus.x,front-bus.z);
          if(gap>13||gap<3.3) continue;
          const opacity=(.29*velocity+.38*slipstream)*(1-gap/15)*phase;
          const exposure=(.005+.013*phase)*velocity+.026*slipstream;
          const high=y+Math.sin(phase*40+time*1.6)*.27;
          streaks.position.setXYZ(count,left,high,front);
          streaks.color.setXYZW(count++,1-slipstream*.52,.89,.6+slipstream*.4,opacity);
          streaks.position.setXYZ(count,left-bus.vx*exposure,high+.025,front-bus.vz*exposure);
          streaks.color.setXYZW(count++,1,.97,.9,0);
        }
        rush.geometry.setDrawRange(0,count);
        streaks.position.needsUpdate=streaks.color.needsUpdate=true;
      }
      rain.visible=!!game.day.wet&&!!motion;
      if(rain.visible) {
        const {x:cx,z:cz}=game.kombi;
        drops.forEach(([x,y,z],index)=>{
          const height=(y+24-time*motion*18%24)%24;
          const left=x+44*Math.round((cx-x)/44)+height*.16,front=z+44*Math.round((cz-z)/44);
          points.setXYZ(index*2,left,height,front);
          points.setXYZ(index*2+1,left+.088,height+.55,front);
        });
        points.needsUpdate=true;
      }
      particles.geometry.setDrawRange(0,motion?dust.length:0);
      spray.draw(time,motion);
      dust.forEach(({x,y,z,time,force,gravel,drift},index)=>{
        const age=game.t-time;
        fumes.position.setXYZ(index,x+drift*age,y+age*.87+.18,z-drift*age);
        fumes.color.setXYZW(index,1,gravel?.56:.9,gravel?.26:.92,(1-age/.8)**2*force*.43);
        fumes.diameter.setX(index,(.8+age*4.8)*(.8+force*.58));
      });
      if(dust.length) fumes.position.needsUpdate=fumes.color.needsUpdate=fumes.diameter.needsUpdate=true;
      rubber.count=tracks.length;
      tracks.forEach(({x,y,z,time,yaw,length,skid},index)=>{
        const taper=clamp((time+2.8-game.t)*2,0,1);
        matrix.makeRotationY(yaw).multiply(groundPlane).scale(sight.set(taper*(.56+.58*skid),length,1)).setPosition(x,y+.039,z);
        rubber.setMatrixAt(index,matrix);
      });
      rubber.instanceMatrix.needsUpdate=true;
      waves.forEach((wave,index)=>{
        const age=(game.t-game.hootAt-index*.16)/.55;
        wave.visible=!!motion&&age>=0&&age<1;
        if(!wave.visible) return;
        wave.position.set(bus.x,.62+(bus.y||0),bus.z);
        wave.rotation.y=bus.heading;
        wave.scale.setScalar(3+age*5);
        wave.material.opacity=1-age;
      });
    },
  };
}

const groundPlane=new THREE.Matrix4().makeRotationX(-Math.PI/2);

function world() {
  const {scene,sun,sky}=environment();
  const town=city(scene), people=crowd(scene), rail=train(scene), weather=effects(scene),loose=props(scene);
  const hero=minibus();
  const contact=hero.getObjectByName('contact');
  const meet=encounter(scene);
  scene.add(hero);
  Object.assign(sun.shadow.camera,{left:-61,right:61,top:61,bottom:-61,near:1,far:240});
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.mapSize.setScalar(handheld?1024:1536);
  sun.shadow.normalBias=.075;
  sun.shadow.bias=-.00022;
  scene.fog=new THREE.Fog('#ffd6a7',28,158);
  const skyDome=skyline(scene);
  const bounce=new THREE.DirectionalLight('#ffb797',.52);
  bounce.position.set(-.92,.24,.36);
  scene.add(bounce);
  let vehicles=[],previous=null,heading=0,open=0,stopPan=0,obstruction=0,spin=0,speed=0;
  let surge=0,sway=0,rise=0,vertical=0,draft=0;
  let reach=Infinity,trackedAt=0;
  function step(game,motion,dt) {
    const bus=game.kombi;
    if(previous!==game) {
      previous=game;
      reach=Infinity;
      heading=bus.heading;
      open=stopPan=obstruction=spin=speed=surge=sway=vertical=draft=0;
      rise=bus.y??heightAt(bus.x,bus.z);
      weather.reset();
      for(const model of vehicles) scene.remove(model);
      vehicles=[...game.cars,...game.rivals].map(vehicle=>{
        const key=vehicle.kind==='kombi'?vehicle.id:vehicle.kind+vehicle.seed%7;
        if(!vehicleModels.has(key)) vehicleModels.set(key,vehicle.kind==='kombi'?minibus(vehicle.id):car(vehicle.kind,vehicle.seed));
        const model=vehicleModels.get(key).clone();
        model.lamps=model.getObjectByName('brakes');
        scene.add(model);
        return model;
      });
    }
    const ease=rate=>1-Math.exp(-dt*rate);
    const slip=clamp(Math.atan2(bus.side,Math.max(3,Math.abs(bus.forward))),-.85,.85);
    heading+=wrap(bus.heading-slip*.49*motion-heading)*ease(motion?7.4:28);
    spin=wrap(spin+bus.forward*dt/.363);
    surge+=(clamp(bus.accel/14,-1,1)*motion-surge)*ease(5);
    sway+=(clamp(bus.lateral/19,-1,1)*motion-sway)*ease(4.5);
    draft+=((game.draft||0)*motion-draft)*ease(5);
    const base=heightAt(bus.x,bus.z);
    const road=base+((bus.y??base)-base)*(bus.air?.27:.8);
    if(!motion||Math.abs(rise-road)>3||dt>.1) {rise=base;vertical=0;}
    else {
      if(bus.landed) vertical-=Math.min(3.8,bus.landed.force*.61);
      vertical+=((road+(bus.heave||0)*.45-rise)*115-vertical*14)*dt;
      rise+=vertical*dt;
    }
    speed+=(clamp(bus.speed/23,0,1)*motion-speed)*ease(4);
    obstruction+=((bus.surface==='verge'?1:0)-obstruction)*ease(4.2);
    open=clamp(open+(bus.doorOpen?1:-1)*dt*3.9,0,1);
    const stop=stopById[game.at];
    const side=stop?Math.sign(stop.out.x*Math.cos(heading)-stop.out.z*Math.sin(heading)):0;
    stopPan+=(side*motion-stopPan)*ease(stop?2.4:5);
    weather.step(game);
  }
  return {scene,step,draw(game,camera,motion,wide,renderer,shot,time,action,quality){
    if(previous!==game) step(game,motion,0);
    const bus=game.kombi, wet=!!game.day.wet;
    scene.fog.color.set(wet?'#b1cbdc':'#ffd6a7');
    scene.fog.far=shot?.name==='train'?300:shot?.name==='goats'?206:(wet?114:158)*(.59+.41*quality);
    sun.color.set(wet?'#cee6ff':game.day.derby?'#ffcb8d':'#ffe1a5');
    sky.color.set(wet?'#d2e9ff':'#cce5ff');
    sky.groundColor.set(wet?'#b6b4d8':'#efaabe');
    sky.intensity=action?2.48:wet?1.67:1.52;
    sun.intensity=wet?1.08:2.79;
    bounce.intensity=wet?.19:.47;
    const streetTime=game.t+(action?.time||0)*motion;
    town.update(game,action||shot,action,streetTime*motion,quality);people(game,streetTime);rail(game.train);loose(game);weather.draw(game,motion,streetTime);
    const agents=[...game.cars,...game.rivals];
    vehicles.forEach((model,index)=>{
      const vehicle=agents[index];
      model.visible=Math.hypot(bus.x-vehicle.x,bus.z-vehicle.z)<scene.fog.far+12;
      model.position.set(vehicle.x,(vehicle.y??heightAt(vehicle.x,vehicle.z))+.05,vehicle.z);
      model.rotation.set(0,vehicle.heading,vehicle.lean??0,'YXZ');
      model.lamps.visible=vehicle.braking;
    });
    const ground=heightAt(bus.x,bus.z),elevation=bus.y??ground;
    hero.position.set(bus.x,elevation+.064,bus.z);
    if(contact) contact.position.y=.045+ground-elevation;
    hero.rotation.y=bus.heading;
    hero.pose(bus,action?1:open,streetTime,motion,spin,bus.roll??0,bus.pitch??0,action);
    const portrait=camera.aspect<.93;
    const pan=stopPan*stopPan*(3-2*Math.abs(stopPan))*Math.sign(stopPan);
    const yaw=heading-pan*.81;
    const back=(wide?11.7:9.14)+(portrait?1.8:0)-speed*.75+surge*.52-obstruction*1.35;
    const fx=Math.sin(yaw),fz=Math.cos(yaw);
    const height=(wide?7.3:4.42)-speed*(wide?.39:.94)-surge*.19+obstruction*1.7+Math.abs(pan)*.95;
    const kick=motion*bus.bump*bus.bump;
    const safe=Math.max(chaseReach(bus,fx,fz,back),back*.72); // walls in between dissolve, so the camera need never climb over the roof
    reach=Math.min(safe,reach+(game.t-trackedAt)*13);
    trackedAt=game.t;
    const lift=1-reach/back;
    camera.near=.12;
    camera.fov=(portrait?72:55)+speed*(portrait?10:14)+draft*4+kick*2;
    const shift=-sway*.62*(1-lift);
    camera.position.set(bus.x-fx*reach+fz*shift,rise+height+(7.6+(wide?2:0)-height)*lift*(2-lift)+kick*.19,bus.z-fz*reach-fx*shift);
    const look=(3.9+speed*2.2-obstruction*1.7-Math.abs(pan)*3.55)*(1-lift)**2+.46*lift;
    const across=(pan*(portrait?.78:1.53)+sway*.92)*(1-lift);
    camera.lookAt(bus.x+fx*look+fz*across,rise+(portrait?1.24:.79)+.32*(elevation-rise),bus.z+fz*look-fx*across);
    camera.rotateZ(-sway*.031+kick*.032*Math.sin(game.t*59));
    if(shot&&!action) compose(camera,game,shot,time);
    meet(camera,game,action);
    camera.updateProjectionMatrix();
    skyDome(camera,game.day,streetTime*motion);
    town.ground(game,streetTime*motion,renderer,camera);
    if(Math.hypot(bus.x-sun.target.position.x,bus.z-sun.target.position.z)>18||!sun.shadow.map) {
      sun.position.set(bus.x+74,76,bus.z-48);
      sun.target.position.set(bus.x,0,bus.z);
      renderer.shadowMap.needsUpdate=true;
    }
  }};
}

export function view() {
  const renderer=new THREE.WebGLRenderer({canvas,antialias:true,alpha:true,powerPreference:'high-performance',preserveDrawingBuffer:new URLSearchParams(location.search).has('film')});
  renderer.shadowMap.enabled=true;
  renderer.shadowMap.type=handheld?THREE.BasicShadowMap:THREE.PCFShadowMap;
  renderer.shadowMap.autoUpdate=false;
  const camera=new THREE.PerspectiveCamera(42,1,.09,340);
  const cover=environment();
  const bus=minibus();
  bus.pose({},1,0,0);
  cover.scene.add(bus);
  bus.traverse(mesh=>{if(mesh.isMesh&&!mesh.material.transparent) mesh.castShadow=true;});
  cover.sun.position.set(5,8,4);
  cover.sun.shadow.mapSize.set(1024,1024);
  cover.sun.shadow.normalBias=.013;
  cover.sun.shadow.bias=-.0004;
  cover.sun.intensity=2.55;
  const plane=new THREE.Mesh(new THREE.PlaneGeometry(24,24),new THREE.ShadowMaterial({color:'#1e142f',opacity:.59}));
  plane.rotation.x=-Math.PI*.5;plane.receiveShadow=true;cover.scene.add(plane);
  let town, aspect, quality=1, lastMode, lastWidth, lastHeight, lastScale;
  function fit(mode) {
    const width=innerWidth,height=innerHeight;
    if(width===lastWidth&&height===lastHeight&&mode===lastMode&&devicePixelRatio===lastScale) return;
    lastWidth=width;lastHeight=height;lastScale=devicePixelRatio;
    aspect=width/height;
    camera.aspect=aspect;
    const ratio=Math.min(devicePixelRatio,1.65,Math.sqrt((handheld?1050000:2073600)/(width*height)))*quality;
    const pixels=Math.round(width*ratio),rows=Math.round(height*ratio);
    if(canvas.width!==pixels||canvas.height!==rows) renderer.setSize(pixels,rows,false);
    if(mode==='road') return;
    backdrop.canvas.width=width*Math.min(devicePixelRatio,1.6);
    backdrop.canvas.height=height*Math.min(devicePixelRatio,1.6);
    const paint=mode==='garage'?workshop:poster;
    paint(backdrop,backdrop.canvas.width,backdrop.canvas.height);
  }
  return {
    get stats(){return renderer.info.render;},
    prepare(){town??=world();},
    reduce(){if(quality>.59){ quality-=.14;lastWidth=0; }},
    step(game,motion,dt){town.step(game,motion,dt);},
    project(x,y,z){return sight.set(x,y,z).project(camera);},
    draw(game,time,mode,settings,shot,shotTime,action){
      fit(mode);
      const motion=settings.motion?1:0;
      if(lastMode!==mode){
        renderer.shadowMap.needsUpdate=true;
        lastMode=mode;
      }
      camera.clearViewOffset();
      if(mode==='road') {
        town.draw(game,camera,motion,settings.wide,renderer,shot,shotTime,action,quality*(handheld?.85:1));
        renderer.render(town.scene,camera);
        return;
      }
      const small=aspect<1;
      const garage=mode==='garage';
      camera.near=.09;
      camera.fov=35;
      const yaw=.91+motion*Math.sin(time*.47)*.052+(garage?1.42:0);
      const distance=Math.max(8.15,(small?9.9:garage?18.6:15.49)/aspect);
      camera.position.set(Math.sin(yaw)*distance,1.12+motion*Math.sin(time*.57)*.074,Math.cos(yaw)*distance);
      camera.lookAt(0,1.38,0);
      camera.setViewOffset(innerWidth,innerHeight,innerWidth*(small?0:garage?.226:-.201),innerHeight*(small?(garage?.292:.014):-.054),innerWidth,innerHeight);
      camera.rotateZ(-.046);
      bus.pose({},garage?0:1,time,motion);
      renderer.render(cover.scene,camera);
    },
  };
}
