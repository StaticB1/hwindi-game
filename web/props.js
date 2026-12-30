import * as THREE from 'three';
import { LOOSE } from '../sim/loose.js';
import { heightAt } from '../sim/city.js';
import { Batch, half, paint, shadow } from './shapes.js';

const ink='#2f2a42',cream='#fff1cb',orange='#ff551c';
function model(kind) {
  const batch=new Batch();
  const {half:height,r:radius}=LOOSE[kind];
  const width=radius*2;
  if(kind==='cone') {
    batch.box(ink,0,-height+.046,0,width,.092,width);
    batch.post(orange,0,.04,0,.46,.64,.085,10);
    batch.post(cream,0,.086,0,.294,.136,.211,10);
    batch.post(cream,0,.276,0,.16,.058,.126,10);
  } else if(kind==='crate') {
    batch.box('#9f4827',0,-.032,0,.73,.52,.65);
    for(const end of [-1,1]) {
      for(const side of [-1,1]) batch.box('#f3a449',side*.351,0,end*.331,.1,.6,.087);
      for(const level of [-.193,.018,.225]) {
        batch.box('#e1873d',0,level,end*.343,.74,.123,.04);
        batch.box('#f9af54',end*.38,level,0,.036,.128,.63);
      }
      batch.box('#ffcf79',0,.01,.374*end,.8,.077,.046,0,0,.57);
    }
    for(let fruit=0;fruit<6;fruit++) batch.gem(fruit%3?'#ec4934':'#ffbf1d',fruit%3*.218-.22,.24,fruit<3?-.13:.13,.23,.22,.24);
  } else if(kind==='bin') {
    batch.box('#147b6c',0,-.028,0,.64,.86,.62);
    batch.box('#125848',0,.449,0,.724,.102,.71);
    batch.box('#38a892',0,.477,0,.69,.05,.68);
    for(const side of [-1,1]) {
      batch.box(cream,0,.16,side*.316,.29,.154,.02);
      batch.post(ink,side*.306,-.397,-.24,.208,.092,.208,8,0,half);
    }
  } else if(kind==='drum') {
    batch.post('#ca4431',0,0,0,width,.89,width,12);
    batch.post('#e1cbab',0,0,0,width+.006,.37,width+.006,12);
    for(const level of [-.426,-.18,.18,.426]) batch.post(ink,0,level,0,width+.046,.048,width+.046,12);
    batch.post('#a69c8b',.164,.452,.096,.104,.024);
  } else if(kind==='stool') {
    batch.post('#f3bc29',0,height-.047,0,width,.094,width,10);
    for(const side of [-1,1]) for(const end of [-1,1]) batch.line('#ce4423',[side*.136,.204,end*.136],[side*.193,-height,end*.193],.07);
  } else {
    batch.box('#cc844c',0,0,0,width,height*2,.56);
    batch.box('#f2be79',0,0,0,.122,height*2+.01,.569);
    for(const side of [-1,1]) {
      batch.box(cream,side*.381,.035,0,.014,.226,.312);
      for(let line=0;line<3;line++) batch.box(ink,side*.39,line*.041,0,.012,.018,line?.233:.141);
    }
  }
  return batch.mesh(new THREE.Group()).geometry;
}

export function props(scene) {
  const models=new Map(),pose=new THREE.Object3D();
  const contact=shadow(new THREE.Group(),1,1);
  let shades;
  function instances(geometry,material,capacity) {
    const mesh=new THREE.InstancedMesh(geometry,material,capacity);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.frustumCulled=false;
    mesh.receiveShadow=true;
    scene.add(mesh);
    return mesh;
  }
  return game=>{
    const things=game.loose||[];
    if(!shades&&things.length) {
      shades=instances(contact.geometry,contact.material,things.length);
      for(const kind of Object.keys(LOOSE)) models.set(kind,instances(model(kind),paint,things.filter(thing=>thing.kind===kind).length));
    }
    if(!shades) return;
    shades.count=0;
    for(const mesh of models.values()) mesh.count=0;
    for(const thing of things) {
      const {x,y,z,rx,ry,rz,kind}=thing;
      if((game.kombi.x-x)**2+(game.kombi.z-z)**2>82**2) continue;
      const mesh=models.get(kind);
      pose.position.set(x,y,z);pose.rotation.set(rx,ry,rz,'YXZ');pose.scale.setScalar(1);pose.updateMatrix();
      mesh.setMatrixAt(mesh.count++,pose.matrix);
      pose.position.y=thing.moving||thing.hit?heightAt(x,z)+.046:y-LOOSE[kind].half+.046;
      pose.rotation.set(-half,0,0);pose.scale.setScalar(LOOSE[kind].r*4);pose.updateMatrix();
      shades.setMatrixAt(shades.count++,pose.matrix);
    }
    shades.instanceMatrix.needsUpdate=true;
    for(const mesh of models.values()) if(mesh.count) mesh.instanceMatrix.needsUpdate=true;
  };
}
