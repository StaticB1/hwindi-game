import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const cube = new THREE.BoxGeometry();
const bevel = new RoundedBoxGeometry(1, 1, 1, 1, .09);
const rock = new THREE.IcosahedronGeometry(.5);
const ball = new THREE.IcosahedronGeometry(.5, 1);
const tubes = new Map();
const axis = new THREE.Vector3(0, 1, 0);
const point = new THREE.Vector3();
const tint = new THREE.Color();
export const half = Math.PI / 2;
export const paint = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });

export class Batch {
  positions = [];
  colors = [];
  indices = [];
  base = new THREE.Matrix4();
  local = new THREE.Matrix4();
  rotation = new THREE.Quaternion();
  angles = new THREE.Euler();

  at(x = 0, y = 0, z = 0, heading = 0) {
    this.base.makeRotationY(heading).setPosition(x, y, z);
    return this;
  }

  shape(geo, color, x, y, z, width, height, depth, pitch = 0, yaw = 0, roll = 0) {
    if (pitch?.isQuaternion) this.rotation.copy(pitch);
    else this.rotation.setFromEuler(this.angles.set(pitch, yaw, roll, 'YXZ'));
    this.local.makeRotationFromQuaternion(this.rotation).scale(point.set(width, height, depth));
    this.local.setPosition(x, y, z).premultiply(this.base);
    const pos = geo.attributes.position, offset = this.positions.length / 3;
    tint.set(color);
    for (let index = 0; index < pos.count; index++) {
      point.fromBufferAttribute(pos, index).applyMatrix4(this.local);
      this.positions.push(point.x, point.y, point.z);
      this.colors.push(tint.r, tint.g, tint.b);
    }
    if (geo.index) for (const index of geo.index.array) this.indices.push(index + offset);
    else for (let index = 0; index < pos.count; index++) this.indices.push(index + offset);
  }

  box(...args) { this.shape(cube, ...args); }
  round(...args) { this.shape(bevel, ...args); }
  gem(...args) { this.shape(rock, ...args); }
  oval(...args) { this.shape(ball, ...args); }

  post(color, x, y, z, diameter, height, top = diameter, sides = 8, pitch = 0, roll = 0) {
    const key = `${top / diameter}:${sides}`;
    if (!tubes.has(key)) tubes.set(key, new THREE.CylinderGeometry(.5 * top / diameter, .5, 1, sides));
    this.shape(tubes.get(key), color, x, y, z, diameter, height, diameter, pitch, 0, roll);
  }

  line(color, start, end, size) {
    const from = new THREE.Vector3(...start), to = new THREE.Vector3(...end);
    const center = from.clone().lerp(to, .5);
    this.rotation.setFromUnitVectors(axis, to.clone().sub(from).normalize());
    this.box(color, center.x, center.y, center.z, size, from.distanceTo(to), size, this.rotation);
  }

  mesh(parent, material = paint) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(this.colors, 3));
    geo.setIndex(this.indices);
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, material);
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }
}

export function canvas(width, height) {
  const element = document.createElement('canvas');
  element.width = width;
  element.height = height;
  return element.getContext('2d');
}

export function texture(ctx) {
  const map = new THREE.CanvasTexture(ctx.canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}

const labels = new Map();
export function sign(parent, text, ink, paper, x, y, z, width, height, yaw = 0, pitch = 0) {
  const key = `${text}:${ink}:${paper}`;
  if (!labels.has(key)) {
    const ctx = canvas(512, 96);
    if (paper) {
      ctx.fillStyle = paper;
      ctx.fillRect(0, 0, 512, 96);
    }
    ctx.textAlign = 'center';
    ctx.font = 'italic 900 84px "Barlow Condensed",sans-serif';
    ctx.fillStyle = ink;
    ctx.fillText(text, 256, 77, 484);
    labels.set(key, new THREE.MeshBasicMaterial({ map: texture(ctx), transparent: !paper, depthWrite: !!paper }));
  }
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, height), labels.get(key));
  mesh.position.set(x, y, z);
  mesh.rotation.set(pitch, yaw, 0, 'YXZ');
  parent.add(mesh);
  return mesh;
}

const shade = canvas(64, 64);
const gradient = shade.createRadialGradient(32, 32, 6, 32, 32, 32);
gradient.addColorStop(0, '#170f28f0');
gradient.addColorStop(.6, '#170f2899');
gradient.addColorStop(1, '#170f2800');
shade.fillStyle = gradient;
shade.fillRect(0, 0, 64, 64);
const shadeMaterial = new THREE.MeshBasicMaterial({ map: texture(shade), transparent: true, depthWrite: false });
const plane = new THREE.PlaneGeometry(1, 1);
export function shadow(parent, width, depth) {
  const mesh = new THREE.Mesh(plane, shadeMaterial);
  mesh.name = 'contact';
  mesh.rotation.x = -half;
  mesh.position.y = .045;
  mesh.scale.set(width, depth, 1);
  parent.add(mesh);
  return mesh;
}
