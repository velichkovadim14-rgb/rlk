// Lightweight pooled particle system (sprites) for smoke, sparks, dust and boost flames.
import * as THREE from 'three';
import { glowTexture, smokeTexture } from './textures.js';

export class Particles {
  constructor(scene, max = 600) {
    this.max = max;
    this.list = [];
    const mk = (tex, blending) => new THREE.ShaderMaterial({
      uniforms: { map: { value: tex }, scale: { value: 600 } },
      vertexShader: `attribute float size; attribute float alpha; attribute vec3 color; varying vec3 vC; varying float vA;
        uniform float scale;
        void main(){ vC=color; vA=alpha; vec4 mv=modelViewMatrix*vec4(position,1.0); gl_PointSize=size*scale/-mv.z; gl_Position=projectionMatrix*mv; }`,
      fragmentShader: `uniform sampler2D map; varying vec3 vC; varying float vA;
        void main(){ vec4 t=texture2D(map, gl_PointCoord); gl_FragColor=vec4(vC*t.rgb, t.a*vA); if(gl_FragColor.a<0.01) discard; }`,
      transparent: true, depthWrite: false, blending,
    });
    // two systems: additive (sparks/flames) and normal (smoke/dust)
    this.add = this.makeSystem(mk(glowTexture(), THREE.AdditiveBlending), max);
    this.norm = this.makeSystem(mk(smokeTexture(), THREE.NormalBlending), max);
    scene.add(this.add.points, this.norm.points);
  }

  makeSystem(mat, max) {
    const geo = new THREE.BufferGeometry();
    const sys = {
      pos: new Float32Array(max * 3), col: new Float32Array(max * 3), size: new Float32Array(max), alpha: new Float32Array(max),
      parts: [], max,
    };
    geo.setAttribute('position', new THREE.BufferAttribute(sys.pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(sys.col, 3));
    geo.setAttribute('size', new THREE.BufferAttribute(sys.size, 1));
    geo.setAttribute('alpha', new THREE.BufferAttribute(sys.alpha, 1));
    geo.setDrawRange(0, 0);
    sys.geo = geo;
    sys.points = new THREE.Points(geo, mat);
    sys.points.frustumCulled = false;
    return sys;
  }

  spawn(additive, x, y, z, vx, vy, vz, life, size, grow, color, alpha = 1, drag = 1.5, gravity = 0) {
    const sys = additive ? this.add : this.norm;
    if (sys.parts.length >= sys.max) sys.parts.shift();
    sys.parts.push({ x, y, z, vx, vy, vz, life, maxLife: life, size, grow, r: color.r, g: color.g, b: color.b, a: alpha, drag, gravity });
  }

  setScale(h) {
    this.add.points.material.uniforms.scale.value = h;
    this.norm.points.material.uniforms.scale.value = h;
  }

  update(dt) {
    for (const sys of [this.add, this.norm]) {
      const ps = sys.parts;
      let w = 0;
      for (let i = 0; i < ps.length; i++) {
        const p = ps[i];
        p.life -= dt;
        if (p.life <= 0) continue;
        const d = Math.exp(-p.drag * dt);
        p.vx *= d; p.vy = p.vy * d - p.gravity * dt; p.vz *= d;
        p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
        p.size += p.grow * dt;
        ps[w++] = p;
        const k = w - 1, f = p.life / p.maxLife;
        sys.pos[k * 3] = p.x; sys.pos[k * 3 + 1] = p.y; sys.pos[k * 3 + 2] = p.z;
        sys.col[k * 3] = p.r; sys.col[k * 3 + 1] = p.g; sys.col[k * 3 + 2] = p.b;
        sys.size[k] = p.size;
        sys.alpha[k] = p.a * Math.min(1, f * 2);
      }
      ps.length = w;
      sys.geo.setDrawRange(0, w);
      for (const n of ['position', 'color', 'size', 'alpha']) sys.geo.attributes[n].needsUpdate = true;
    }
  }

  clear() { this.add.parts.length = 0; this.norm.parts.length = 0; }

  dispose(scene) {
    for (const sys of [this.add, this.norm]) { scene.remove(sys.points); sys.geo.dispose(); sys.points.material.dispose(); }
  }
}
