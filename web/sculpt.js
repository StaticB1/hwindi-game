import * as THREE from 'three';
import { Batch } from './shapes.js';

const soft = new THREE.MeshLambertMaterial({ vertexColors: true });
const spheres = new Map();
const up = new THREE.Vector3(0, 1, 0);

export function tint(color, light) {
  return new THREE.Color(color).multiplyScalar(light);
}

export class Sculpt extends Batch {
  constructor(resolution = 12) {
    super();
    if (!spheres.has(resolution)) spheres.set(resolution, new THREE.SphereGeometry(.5, resolution, Math.ceil(resolution * .66)));
    this.sphere = spheres.get(resolution);
  }

  oval(...args) { this.shape(this.sphere, ...args); }

  limb(color, start, end, width, tip = width, sides = 9) {
    const from = new THREE.Vector3(...start), to = new THREE.Vector3(...end);
    const center = from.clone().lerp(to, .5);
    const rotation = new THREE.Quaternion().setFromUnitVectors(up, to.clone().sub(from).normalize());
    this.post(color, center.x, center.y, center.z, width, from.distanceTo(to), tip, sides, rotation);
  }

  cord(color, points, radius, steps = 16, closed = false, sides = 6) {
    const path = new THREE.CatmullRomCurve3(points.map(point => new THREE.Vector3(...point)), closed);
    this.shape(new THREE.TubeGeometry(path, steps, radius, sides, closed), color, 0, 0, 0, 1, 1, 1);
  }

  profile(color, rings, sides = 16) {
    const point = new THREE.Vector3();
    const offset = this.positions.length / 3;
    for (const [row, [height, width, depth, forward = 0, light = 1, left = 0]] of rings.entries()) {
      const shade = tint(color, light);
      for (let column = 0; column < sides; column++) {
        const angle = column * 2 * Math.PI / sides;
        point.set(left + width * Math.sin(angle), height, forward + depth * Math.cos(angle)).applyMatrix4(this.base);
        this.positions.push(point.x, point.y, point.z);
        this.colors.push(shade.r, shade.g, shade.b);
        if (!row) continue;
        const lower = offset + (row - 1) * sides, here = lower + column, next = lower + (column + 1) % sides;
        this.indices.push(here, next, here + sides, next, next + sides, here + sides);
      }
    }
  }

  mesh(parent, material = soft) { return super.mesh(parent, material); }
}

export class Rig extends Sculpt {
  joints=[];

  joint(name, parent, left, height, forward) {
    this.joints.push({ name, parent, origin:new THREE.Vector3(left,height,forward), start:this.positions.length/3 });
  }

  build() {
    const {geometry}=this.mesh(new THREE.Group());
    const count=geometry.attributes.position.count;
    const indices=new Uint8Array(count*4), weights=new Uint8Array(count*4);
    this.joints.forEach(({start},index)=>{
      const end=this.joints[index+1]?.start??count;
      for(let vertex=start;vertex<end;vertex++) {
        indices[vertex*4]=index;
        weights[vertex*4]=255;
      }
    });
    geometry.setAttribute('skinIndex',new THREE.Uint8BufferAttribute(indices,4));
    geometry.setAttribute('skinWeight',new THREE.Uint8BufferAttribute(weights,4,true));
    return {geometry,joints:this.joints};
  }
}

export function puppet({geometry,joints}) {
  const mesh=new THREE.SkinnedMesh(geometry,soft), bones={};
  for(const {name,parent,origin} of joints) {
    const bone=new THREE.Bone();
    bone.position.copy(origin);
    if(parent) bone.position.sub(bones[parent].origin);
    bone.origin=origin;
    (bones[parent]??mesh).add(bone);
    bones[name]=bone;
  }
  mesh.bind(new THREE.Skeleton(Object.values(bones)));
  mesh.boundingSphere=new THREE.Sphere(new THREE.Vector3(0,1,0),1.72);
  mesh.receiveShadow=true;
  mesh.joints=bones;
  return mesh;
}

export class Panels {
  points=[];
  uv=[];
  indices=[];

  constructor(material, width=1024, height=width) {
    this.material=material;
    this.width=width;
    this.height=height;
  }

  quad([left,top,width,height],corners) {
    const start=this.points.length/3;
    for(const [index,point] of corners.entries()) {
      this.points.push(...point);
      this.uv.push((left+(index%2?width:0))/this.width,1-(top+(index<2?height:0))/this.height);
    }
    this.indices.push(start,start+1,start+2,start+1,start+3,start+2);
  }

  panel(tile,center,width,height,yaw=0,pitch=0,roll=0) {
    const rotation=new THREE.Euler(pitch,yaw,roll,'YXZ');
    const origin=new THREE.Vector3(...center);
    const corners=[[-1,-1],[1,-1],[-1,1],[1,1]].map(([across,up])=>
      new THREE.Vector3(across*width/2,up*height/2,0).applyEuler(rotation).add(origin).toArray());
    this.quad(tile,corners);
  }

  mesh(parent) {
    const geometry=new THREE.BufferGeometry();
    geometry.setAttribute('position',new THREE.Float32BufferAttribute(this.points,3));
    geometry.setAttribute('uv',new THREE.Float32BufferAttribute(this.uv,2));
    geometry.setIndex(this.indices);
    geometry.computeVertexNormals();
    const mesh=new THREE.Mesh(geometry,this.material);
    mesh.receiveShadow=true;
    parent.add(mesh);
    return mesh;
  }
}
