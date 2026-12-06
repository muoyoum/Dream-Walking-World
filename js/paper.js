// 纸艺材质工厂：哑光卡纸印刷、裁切边、交叉卡、铰链立绘与弹起管理器
import * as THREE from '../vendor/three.module.js';
import { FlapSpring, windSway } from '../vendor/paper-motion.js';
import { mulberry32, rrange, wrap, wrapDelta, WORLD_B } from './rng.js';

// ---------- 4 阶 toon 渐变（印刷卡片的硬阶调） ----------
const gradData = new Uint8Array([70, 130, 195, 255]);
export const GRADIENT_MAP = new THREE.DataTexture(gradData, 4, 1, THREE.RedFormat);
GRADIENT_MAP.minFilter = THREE.NearestFilter;
GRADIENT_MAP.magFilter = THREE.NearestFilter;
GRADIENT_MAP.needsUpdate = true;

const EDGE_COLOR = 0x4a3526;
const edgeMat = new THREE.MeshToonMaterial({ color: EDGE_COLOR, gradientMap: GRADIENT_MAP });
const toonCache = new Map();

// 地形高度注入（terrain → ground → paper 单向依赖，由 main 装配，避免循环 import）
let _groundY = () => 0;
export function setGroundHeightFn(fn) { _groundY = fn || (() => 0); }

export function toon(color, opts = {}) {
  const key = color + (opts.map ? opts.map.uuid : '') + (opts.emissiveMap ? 'e' + opts.emissiveMap.uuid : '')
    + (opts.emissive ?? 0) + (opts.transparent ? 't' : '');
  if (toonCache.has(key)) return toonCache.get(key);
  const m = new THREE.MeshToonMaterial({
    color, gradientMap: GRADIENT_MAP,
    map: opts.map || null,
    transparent: !!opts.transparent,
    opacity: opts.opacity ?? 1,
    side: THREE.DoubleSide,
    emissive: opts.emissive ?? 0x000000,
    emissiveMap: opts.emissiveMap || null,
    emissiveIntensity: opts.emissiveIntensity ?? 1,
    alphaTest: opts.alphaTest ?? 0,
  });
  toonCache.set(key, m);
  return m;
}

// ---------- Canvas 印刷 ----------
export function makeCanvas(w = 256, h = 256) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return [c, c.getContext('2d')];
}

// 卡纸底：底色 + 安静纤维 + 轻微斑驳
export function paperBase(ctx, w, h, hex, seed, fiberAmt = 1) {
  const r = mulberry32(seed);
  ctx.fillStyle = hex;
  ctx.fillRect(0, 0, w, h);
  for (let i = 0; i < 900 * fiberAmt; i++) {
    const x = r() * w, y = r() * h, len = 2 + r() * 9;
    const a = 0.025 + r() * 0.05;
    ctx.strokeStyle = r() > 0.5 ? `rgba(255,250,235,${a})` : `rgba(60,42,28,${a})`;
    ctx.lineWidth = 0.7;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + len, y + (r() - 0.5) * 2);
    ctx.stroke();
  }
  for (let i = 0; i < 26; i++) {
    const x = r() * w, y = r() * h, rad = 12 + r() * 46;
    const g = ctx.createRadialGradient(x, y, 0, x, y, rad);
    const dark = r() > 0.5;
    g.addColorStop(0, dark ? 'rgba(70,50,30,0.05)' : 'rgba(255,248,230,0.06)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }
}

// 印刷层：深棕裁切描边 + 填充 + 受光侧浅色唇线
export function printLayer(ctx, path, fill, { rim = true, ink = '#3a291c', lineW = 5 } = {}) {
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  ctx.fillStyle = fill;
  ctx.strokeStyle = ink;
  ctx.lineWidth = lineW;
  path(ctx);
  ctx.fill(); ctx.stroke();
  if (rim) {
    ctx.save();
    ctx.clip();
    ctx.strokeStyle = 'rgba(255,246,224,0.5)';
    ctx.lineWidth = lineW * 0.9;
    ctx.beginPath();
    ctx.arc(128, 110, 150, Math.PI * 0.95, Math.PI * 1.42);
    ctx.stroke();
    ctx.restore();
  }
}

const texCache = new Map();
export function printTexture(key, drawFn, size = 256) {
  if (texCache.has(key)) return texCache.get(key);
  const [c, ctx] = makeCanvas(size, size);
  drawFn(ctx, size, size);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  texCache.set(key, t);
  return t;
}

// ---------- 轮廓 ----------
export function rectShape(w, h) {
  const s = new THREE.Shape();
  s.moveTo(-w / 2, 0);
  s.lineTo(w / 2, 0);
  s.lineTo(w / 2, h);
  s.lineTo(-w / 2, h);
  s.closePath();
  return s;
}

// 圆润块状轮廓（树冠、岩石、灌木）：底部平直可立，平滑多瓣云冠
export function blobShape(w, h, seed, lobes = 3) {
  const r = mulberry32(seed);
  const ph1 = r() * 7, ph2 = r() * 11;
  const n = 18;
  const pts = [];
  for (let i = 0; i <= n; i++) {
    const a = Math.PI - (i / n) * Math.PI;           // 上半圆采样
    const wob = 1 + 0.09 * Math.sin(a * lobes + ph1) + 0.05 * Math.sin(a * 7 + ph2);
    const x = Math.cos(a) * w / 2 * wob;
    const y = h * 0.14 + Math.sin(a) * h * 0.86 * (0.96 + 0.04 * Math.sin(a * 5 + ph2));
    pts.push([x, y]);
  }
  const s = new THREE.Shape();
  s.moveTo(-w / 2, 0);
  s.lineTo(w / 2, 0);
  for (let i = pts.length - 1; i >= 0; i--) s.lineTo(pts[i][0], pts[i][1]);
  s.closePath();
  return s;
}

const geomCache = new Map();
export function cardGeometry(shape, thickness = 0.09) {
  const key = geometryKey(shape, thickness);
  if (geomCache.has(key)) return geomCache.get(key);
  const g = new THREE.ExtrudeGeometry(shape, {
    depth: thickness, bevelEnabled: false, curveSegments: 6,
  });
  g.translate(0, 0, -thickness / 2);
  // ExtrudeGeometry 默认 UV 等于形状坐标，归一化到 0..1 才能正确采样印刷纹理
  g.computeBoundingBox();
  const bb = g.boundingBox, sx = bb.max.x - bb.min.x || 1, sy = bb.max.y - bb.min.y || 1;
  const pos = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, (pos.getX(i) - bb.min.x) / sx, (pos.getY(i) - bb.min.y) / sy);
  }
  geomCache.set(key, g);
  return g;
}
function geometryKey(shape, thickness) {
  const pts = shape.getPoints(24);
  let k = thickness.toFixed(2) + '|';
  for (const p of pts) k += p.x.toFixed(2) + ',' + p.y.toFixed(2) + ';';
  return k;
}

// 单张印刷立绘卡（带裁切厚度与深色纸边）
export function cardMesh(shape, faceColorOrTexture, { thickness = 0.09, emissive, emissiveIntensity, transparent, alphaTest } = {}) {
  const faceMat = typeof faceColorOrTexture === 'string'
    ? toon(faceColorOrTexture, { emissive, emissiveIntensity, transparent, alphaTest })
    : toon('#ffffff', { map: faceColorOrTexture, emissive, emissiveIntensity, transparent, alphaTest });
  const mesh = new THREE.Mesh(cardGeometry(shape, thickness), [faceMat, edgeMat]);
  mesh.castShadow = true;
  mesh.receiveShadow = false;
  return mesh;
}

// 交叉卡：两张印刷片 90° 插接，圆形物体（树、角色、柱子）专用
export function crossCard(shape, texture, { thickness = 0.08, emissive, emissiveIntensity } = {}) {
  const g = new THREE.Group();
  const a = cardMesh(shape, texture, { thickness, emissive, emissiveIntensity });
  const b = a.clone();
  b.rotation.y = Math.PI / 2;
  g.add(a, b);
  return g;
}

// 折叠纸盒：四面薄卡 + 可选屋顶（建筑用，开放构造而非实心块）；wallMap/roofMap 为印刷纹理
// wallEmissiveMap：与墙印刷对齐的自发光遮罩（黑底+亮窗），让窗户透出暖光
// 盒几何按 0.5 分桶缓存：排屋随机尺寸量化后复用，几何总数有界不随数量线性涨
const _boxGeoCache = new Map();
function boxGeo(w, h, d) {
  const key = `${Math.round(w * 2) / 2},${Math.round(h * 2) / 2},${Math.round(d * 2) / 2}`;
  let geo = _boxGeoCache.get(key);
  if (!geo) { geo = new THREE.BoxGeometry(w, h, d); _boxGeoCache.set(key, geo); }
  return geo;
}
export function foldedBox(w, h, d, wallColor, { roofColor, roofH = 0.55, prints, wallMap, roofMap, wallEmissiveMap } = {}) {
  const g = new THREE.Group();
  const wallMat = wallMap
    ? toon('#ffffff', {
      map: wallMap,
      emissiveMap: wallEmissiveMap || null,
      emissive: wallEmissiveMap ? 0xffd9a0 : 0x000000,
      emissiveIntensity: wallEmissiveMap ? 0.95 : 1,
    })
    : toon(wallColor);
  const t = 0.08;
  // 单个闭合墙盒：四面各采样整张印刷（与薄片墙同 UV），把 5 个 mesh 合并为 1，省 draw call
  const body = new THREE.Mesh(boxGeo(w, h, d), wallMat);
  body.position.set(0, h / 2, 0);
  body.castShadow = true;
  body.receiveShadow = true;
  g.add(body);
  if (roofColor || roofMap) {
    const roofMat = roofMap ? toon('#ffffff', { map: roofMap }) : toon(roofColor);
    const rw = w * 1.18, rd = d * 1.18;
    const pane = new THREE.Mesh(boxGeo(rw, t, rd), roofMat);
    pane.rotation.x = Math.PI / 5.2;
    pane.position.set(0, h + roofH * 0.42, d * 0.26);
    pane.castShadow = true;
    const pane2 = pane.clone();
    pane2.rotation.x = -Math.PI / 5.2;
    pane2.position.set(0, h + roofH * 0.42, -d * 0.26);
    const ridge = new THREE.Mesh(boxGeo(rw, t * 1.3, t * 1.3), roofMat);
    ridge.position.set(0, h + roofH * 0.84, 0);
    ridge.castShadow = true;
    g.add(pane, pane2, ridge);
  }
  if (prints) for (const p of prints) g.add(p);
  return g;
}

// ---------- 铰链立绘：平躺印刷片 → 弹簧折起 ----------
export class Hinge {
  constructor({ size = 0.5, swayAmp = 0, seed = 1, billboard = false } = {}) {
    this.group = new THREE.Group();
    this.pivot = new THREE.Group();
    this.group.add(this.pivot);
    this.spring = new FlapSpring({ size, jitter: (seed % 7) / 7 });
    this.swayAmp = swayAmp;
    this.seed = seed;
    this.billboard = billboard;               // 小型平面道具始终面向飞机，避免刀线侧视
    this.baseYaw = 0;
    this.delay = (seed % 13) / 13 * 0.22;     // 错峰弹起
    this.wake = -1;
    this.target = 0;
  }
  add(obj) { this.pivot.add(obj); return this; }
  place(x, z, yaw) {
    this.baseY = _groundY(x, z) + 0.07;
    this.group.position.set(x, this.baseY, z);
    this.group.rotation.y = yaw;
    this.baseYaw = yaw;
    this.x = x; this.z = z;
  }
  setOpen(open, now) {
    if (open && this.wake < 0) this.wake = now + this.delay;
    if (!open) { this.wake = -1; this.spring.set(0); this.target = 0; return; }
    this.target = 1;
  }
  update(dt, now, t, px, pz) {
    if (this.wake >= 0 && now >= this.wake && this.spring.target !== 1) this.spring.set(1);
    const p = this.spring.step(dt);
    this.pivot.rotation.x = (1 - p) * (-Math.PI / 2);
    if (this.swayAmp && p > 0.9) {
      this.pivot.rotation.z = windSway(t, this.x, this.z, { amp: this.swayAmp, heroHeight: 4 });
    } else if (this.swayAmp) {
      this.pivot.rotation.z *= 0.8;
    }
    if (this.billboard) {
      if (px !== undefined && (this.target === 1 || p > 0.015)) {
        const want = Math.atan2(wrapDelta(px, this.x), wrapDelta(pz, this.z));
        const d = Math.atan2(Math.sin(want - this.group.rotation.y), Math.cos(want - this.group.rotation.y));
        this.group.rotation.y += d * Math.min(1, dt * 4);
      } else {
        this.group.rotation.y = this.baseYaw;
      }
    }
    this.p = p;
    this.group.visible = p > 0.015 || this.target === 1;
    // 折纸人偶等件的通用动画钩子（无钩子零成本；update 本身只在可见门控内运行）
    if (this.onAnim) this.onAnim(t, p);
  }
}

// ---------- 弹起管理器：环形世界空间分桶，只步进飞机附近的立绘 ----------
const CELL = 80;
const CELLS = Math.round((2 * WORLD_B) / CELL);
// 前向预判唤醒（椭圆尾流）：最高速 82.5u/s 时，正前方 215 单位即触发，留 ~2.6s
// 给错峰延迟(≤0.22s)+弹簧弹起(settle ~1s)，保证立绘在飞机抵达前完全站起
const WAKE_FWD = 215, WAKE_SIDE = 105, WAKE_BACK = 25;
const WAKE_FWD2 = WAKE_FWD * WAKE_FWD, WAKE_SIDE2 = WAKE_SIDE * WAKE_SIDE;
const NEAR_R2 = 95 * 95;          // 近身圆盘：侧向掠过的件也开
const FOLD_R2 = 160 * 160;        // 超出此距折回
const FOLD_BACK = 80;             // 落到身后 80 即折回
export class PopupManager {
  constructor(scene) {
    this.scene = scene;
    this.grid = new Map();
    this.items = [];
  }
  register(hinge) {
    const item = { hinge, x: hinge.x, z: hinge.z, baseY: hinge.baseY ?? 0.07 };
    this.items.push(item);
    const cx = Math.floor((wrap(hinge.x) + WORLD_B) / CELL) % CELLS;
    const cz = Math.floor((wrap(hinge.z) + WORLD_B) / CELL) % CELLS;
    const k = cx + ',' + cz;
    if (!this.grid.has(k)) this.grid.set(k, []);
    this.grid.get(k).push(item);
    hinge.group.visible = false;
    this.scene.add(hinge.group);
  }
  // 全部立绘脚下的柔边接触影（单张 InstancedMesh，一次绘制；折叠后隐藏）
  buildContactShadows() {
    const n = this.items.length;
    const tex = shadowTexture();
    const mat = new THREE.MeshBasicMaterial({
      map: tex, transparent: true, depthWrite: false, opacity: 0.38,
    });
    const inst = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), mat, n);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion()
      .setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0));
    const s = new THREE.Vector3(), zero = new THREE.Vector3(0, 0, 0);
    this.items.forEach((it, i) => {
      it.hinge.shadowIndex = i;
      m.compose(new THREE.Vector3(it.x, it.baseY - 0.04, it.z), q, zero);   // 初始全部隐藏
      inst.setMatrixAt(i, m);
    });
    inst.renderOrder = 1;
    inst.instanceMatrix.needsUpdate = true;
    this.scene.add(inst);
    this._shadowInst = inst;
    this._shadowM = m; this._shadowQ = q; this._shadowS = s;
  }
  update(px, pz, dt, now, t, yaw = 0) {
    // 调试门：debugFolds 样件阵列验收时隐藏全部立绘与接触影（正常玩法恒为 false，零成本）
    if (this.debugHide) {
      if (this._shadowInst) {
        const Z = new THREE.Vector3(0, 0, 0);
        for (const it of this.items) {
          it.hinge.group.visible = false;
          this._shadowM.compose(Z, this._shadowQ, Z);
          this._shadowInst.setMatrixAt(it.hinge.shadowIndex, this._shadowM);
        }
        this._shadowInst.instanceMatrix.needsUpdate = true;
      }
      this.activeCount = 0;
      return;
    }
    const pcx = Math.floor((wrap(px) + WORLD_B) / CELL) % CELLS;
    const pcz = Math.floor((wrap(pz) + WORLD_B) / CELL) % CELLS;
    const near = new Set();
    // 5×5 邻格：前向唤醒半径 240 > 单格 80，两圈格保证尾流全程被扫描覆盖
    for (let dz = -2; dz <= 2; dz++) for (let dx = -2; dx <= 2; dx++) {
      const k = ((pcx + dx + CELLS) % CELLS) + ',' + ((pcz + dz + CELLS) % CELLS);
      const cell = this.grid.get(k);
      if (cell) for (const it of cell) near.add(it);
    }
    // 前向椭圆尾流：f=前向距离、s=侧向距离（均走 wrapDelta，环形接缝安全）
    const sy = Math.sin(yaw), cy = Math.cos(yaw);
    for (const it of near) {
      const dx = wrapDelta(it.x, px), dz = wrapDelta(it.z, pz);
      const f = dx * sy + dz * cy;
      const s = dx * cy - dz * sy;
      const d2 = dx * dx + dz * dz;
      const inWake = f > -WAKE_BACK
        && (d2 < NEAR_R2 || (f * f / WAKE_FWD2 + s * s / WAKE_SIDE2 < 1));
      if (inWake) it.hinge.setOpen(true, now);
      else if (f < -FOLD_BACK || d2 > FOLD_R2) it.hinge.setOpen(false, now);
    }
    // 已激活但离开邻格的立绘也要折回（防止跨格后常开）
    if (!this.active) this.active = new Set();
    for (const it of this.active) {
      if (!near.has(it)) it.hinge.setOpen(false, now);
    }
    let count = 0;
    const M = this._shadowM, Q = this._shadowQ, SV = this._shadowS, ZERO = new THREE.Vector3(0, 0, 0);
    const basePos = new THREE.Vector3();
    for (const it of this.items) {
      const h = it.hinge;
      if (h.target === 1 || h.p > 0.015) {
        h.update(dt, now, t, px, pz);
        this.active.add(it);
        count++;
        // 接触影随弹起进度淡入（p 很小时影子也小，避免平躺大影子）
        if (this._shadowInst) {
          const r = (h.shadowR || 3.2) * Math.min(1, h.p * 1.4);
          SV.set(r * 1.5, 1, r);
          basePos.set(it.x, it.baseY - 0.04, it.z);
          M.compose(basePos, Q, SV);
          this._shadowInst.setMatrixAt(h.shadowIndex, M);
        }
      } else {
        h.group.visible = false;
        if (this.active.has(it)) {
          this.active.delete(it);
          if (this._shadowInst) {
            basePos.set(it.x, it.baseY - 0.04, it.z);
            M.compose(basePos, Q, ZERO);
            this._shadowInst.setMatrixAt(h.shadowIndex, M);
          }
        }
      }
    }
    if (this._shadowInst) this._shadowInst.instanceMatrix.needsUpdate = true;
    this.activeCount = count;
  }
}

let _shadowTex = null;
export function shadowTexture() {
  if (_shadowTex) return _shadowTex;
  const [c, ctx] = makeCanvas(128, 128);
  const g = ctx.createRadialGradient(64, 64, 4, 64, 64, 62);
  g.addColorStop(0, 'rgba(48,32,20,0.55)');
  g.addColorStop(0.6, 'rgba(48,32,20,0.28)');
  g.addColorStop(1, 'rgba(48,32,20,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  _shadowTex = new THREE.CanvasTexture(c);
  return _shadowTex;
}

// 印刷小装饰：圆点/铆钉/排纹
export function dot(ctx, x, y, r, color) {
  ctx.fillStyle = color;
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
}
export function hatching(ctx, x, y, w, h, color, gap = 12) {
  ctx.strokeStyle = color; ctx.lineWidth = 2;
  for (let yy = y; yy < y + h; yy += gap) {
    ctx.beginPath(); ctx.moveTo(x, yy); ctx.lineTo(x + w, yy + 3); ctx.stroke();
  }
}
export { rrange };
