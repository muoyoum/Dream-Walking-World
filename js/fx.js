// 六类纸艺粒子：雪 / 花瓣 / 灰烬 / 火星 / 烟 / 魔法光点（Points 单绘制，区域门控）
import * as THREE from '../vendor/three.module.js';
import { makeCanvas } from './paper.js';
import { mulberry32, rrange, wrap, wrapDelta, clamp } from './rng.js';
import { regionAt } from './ground.js';

function softDot() {
  const [c, ctx] = makeCanvas(64, 64);
  const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.55, 'rgba(255,255,255,0.55)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  return t;
}

const R = mulberry32(5102);

class Particles {
  constructor(scene, { n, size, color, opacity = 0.9, region, kind }) {
    this.n = n; this.region = region; this.kind = kind;
    this.pos = new Float32Array(n * 3);
    this.col = new Float32Array(n * 3);
    this.vel = new Float32Array(n * 3);
    this.phase = new Float32Array(n);
    const base = new THREE.Color(color);
    for (let i = 0; i < n; i++) {
      this.phase[i] = R() * Math.PI * 2;
      const v = 0.8 + R() * 0.4;
      this.col[i * 3] = base.r * v; this.col[i * 3 + 1] = base.g * v; this.col[i * 3 + 2] = base.b * v;
      this.pos[i * 3] = 9999; // 初始藏起
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(this.col, 3));
    this.mat = new THREE.PointsMaterial({
      size, map: softDot(), vertexColors: true, transparent: true,
      opacity, depthWrite: false, sizeAttenuation: true,
    });
    this.points = new THREE.Points(geo, this.mat);
    this.points.frustumCulled = false;
    scene.add(this.points);
    this.active = false;
  }
  // 在飞机周围的盒体内重置一颗
  respawn(i, px, pz, box) {
    const j = i * 3;
    this.pos[j] = wrap(px + rrange(R, -box, box));
    this.pos[j + 2] = wrap(pz + rrange(R, -box, box));
    this.pos[j + 1] = rrange(R, 12, 80);
  }
  update(dt, t, px, py, pz, currentRegion, emitters) {
    const want = currentRegion === this.region ||
      (this.kind === 'smoke' || this.kind === 'embers') && this.hasNearEmitter(px, pz, emitters);
    this.mat.opacity += ((want ? 1 : 0) * (this.kind === 'ash' ? 0.55 : 0.9) - this.mat.opacity) * Math.min(1, dt * 2.5);
    this.points.visible = this.mat.opacity > 0.02;
    if (!this.points.visible) return;
    const box = 110;
    for (let i = 0; i < this.n; i++) {
      const j = i * 3, ph = this.phase[i];
      let x = this.pos[j], y = this.pos[j + 1], z = this.pos[j + 2];
      if (x > 9000) { this.respawn(i, px, pz, box); x = this.pos[j]; y = this.pos[j + 1]; z = this.pos[j + 2]; }
      switch (this.kind) {
        case 'snow':
          y -= 9 * dt; x += Math.sin(t * 0.8 + ph) * 2.2 * dt; z += Math.cos(t * 0.6 + ph) * 1.6 * dt;
          break;
        case 'petals':
          y -= 4.5 * dt; x += Math.sin(t * 1.4 + ph) * 4 * dt; z += Math.cos(t * 1.1 + ph) * 3 * dt;
          break;
        case 'ash':
          y -= 3.2 * dt; x += Math.sin(t + ph) * 1.5 * dt;
          break;
        case 'embers': {
          const e = this.nearestEmitter(x, z, emitters.embers);
          if (e) { x += Math.sin(t * 3 + ph) * 2 * dt; z += Math.cos(t * 2.4 + ph) * 2 * dt; y += 7 * dt; if (y > e.h + 26) y = 10; }
          break;
        }
        case 'smoke': {
          const e = this.nearestEmitter(x, z, emitters.smoke);
          if (e) { y += 5.5 * dt; x += Math.sin(t + ph) * 1.6 * dt; if (y > e.h + 16) y = e.h - 2; }
          break;
        }
        case 'magic': {
          const e = emitters.magic[i % Math.max(1, emitters.magic.length)];
          if (e) {
            x = wrap(e.x + Math.sin(t * 0.9 + ph) * 3);
            z = wrap(e.z + Math.cos(t * 0.7 + ph) * 3);
            y = e.h + 2 + ((t * 2.2 + ph * 3) % 9);
          }
          break;
        }
      }
      // 超出飞机盒体则回收
      if (Math.abs(wrapDelta(x, px)) > box || Math.abs(wrapDelta(z, pz)) > box || y < 2 || y > 95) {
        this.respawn(i, px, pz, box);
      } else {
        this.pos[j] = wrap(x); this.pos[j + 1] = y; this.pos[j + 2] = wrap(z);
      }
    }
    this.points.geometry.attributes.position.needsUpdate = true;
  }
  nearestEmitter(x, z, list) {
    let best = null, bd = Infinity;
    for (const e of list) {
      const d = wrapDelta(x, e.x) ** 2 + wrapDelta(z, e.z) ** 2;
      if (d < bd) { bd = d; best = e; }
    }
    return bd < 30 * 30 ? best : null;
  }
  hasNearEmitter(px, pz, emitters) {
    const list = this.kind === 'smoke' ? emitters.smoke : emitters.embers;
    return list.some(e => wrapDelta(px, e.x) ** 2 + wrapDelta(pz, e.z) ** 2 < 170 * 170);
  }
}

export function buildFx(scene) {
  const systems = [
    new Particles(scene, { n: 240, size: 1.5, color: '#f4f0e8', region: 'dragon', kind: 'snow', opacity: 0.85 }),
    new Particles(scene, { n: 180, size: 1.3, color: '#f0c8dc', region: 'elf', kind: 'petals', opacity: 0.85 }),
    new Particles(scene, { n: 160, size: 1.6, color: '#6a5a70', region: 'demon', kind: 'ash', opacity: 0.6 }),
    new Particles(scene, { n: 150, size: 1.1, color: '#ff8a3a', region: 'demon', kind: 'embers', opacity: 0.95 }),
    new Particles(scene, { n: 160, size: 4.2, color: '#c8c0b8', kind: 'smoke', opacity: 0.4 }),
    new Particles(scene, { n: 140, size: 1.2, color: '#ffe08a', region: 'elf', kind: 'magic', opacity: 0.95 }),
  ];
  return {
    update(dt, t, px, py, pz, emitters) {
      const reg = regionAt(px, pz);
      for (const s of systems) s.update(dt, t, px, py, pz, reg, emitters);
      return reg;
    },
  };
}
