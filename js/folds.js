// 3D 折纸件库：折叠棱柱/锥/V 折原语 + 树/棕榈/岩/井/桶/车/屋/灯塔/木偶
// 全部 MeshToonMaterial（toon 缓存）+ 尺寸分桶几何缓存，底座在 y=0 可直接进 Hinge pivot
import * as THREE from '../vendor/three.module.js';
import { toon } from './paper.js';

// ---------------- 几何分桶缓存（量化尺寸，总数有界） ----------------
const geoCache = new Map();
const q2 = (v) => Math.round(v * 4) / 4;   // 0.25 桶
const q1 = (v) => Math.round(v * 2) / 2;   // 0.5 桶
function makeGeo(key, build) {
  let g = geoCache.get(key);
  if (!g) { g = build(); g.computeVertexNormals(); geoCache.set(key, g); }
  return g;
}
export const foldGeoCount = () => geoCache.size;

function fm(geo, color, opt = {}) {
  const m = new THREE.Mesh(geo, toon(color, opt));
  m.castShadow = true; m.receiveShadow = true;
  return m;
}
function group() { return new THREE.Group(); }

// 非索引平面片几何（每面独立顶点 → computeVertexNormals 得平直折纸棱面）
function facetGeo(tris) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(tris.flat(), 3));
  return g;
}

// ---------------- 原语 ----------------
// 四棱台（折叠纸盒/躯干/塔身）：底宽 wb×db，顶宽 wt×dt，高 h
export function taperedBox(wb, db, wt, dt, h) {
  wb = q2(wb); db = q2(db); wt = q2(wt); dt = q2(dt); h = q1(h);
  return makeGeo(`tb${wb},${db},${wt},${dt},${h}`, () => {
    const b = [[-wb / 2, 0, -db / 2], [wb / 2, 0, -db / 2], [wb / 2, 0, db / 2], [-wb / 2, 0, db / 2]];
    const t = [[-wt / 2, h, -dt / 2], [wt / 2, h, -dt / 2], [wt / 2, h, dt / 2], [-wt / 2, h, dt / 2]];
    const tris = [];
    const quad = (a, b, c, d) => tris.push([...a, ...b, ...c], [...a, ...c, ...d]);
    for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; quad(b[i], b[j], t[j], t[i]); }
    quad(t[0], t[1], t[2], t[3]);
    quad(b[3], b[2], b[1], b[0]);
    return facetGeo(tris);
  });
}

// 四棱锥折（树冠/屋顶/帽）：矩形底 w×d，尖顶高 h
export function pyramidFold(w, d, h) {
  w = q2(w); d = q2(d); h = q1(h);
  return makeGeo(`py${w},${d},${h}`, () => {
    const b = [[-w / 2, 0, -d / 2], [w / 2, 0, -d / 2], [w / 2, 0, d / 2], [-w / 2, 0, d / 2]];
    const a = [0, h, 0];
    const tris = [];
    for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; tris.push([...b[i], ...b[j], ...a]); }
    tris.push([...b[3], ...b[2], ...b[1]], [...b[3], ...b[1], ...b[0]]);
    return facetGeo(tris);
  });
}

// 薄盒（板/支柱/轮轴），分桶缓存
export function boxFold(w, h, d) {
  w = q2(w); h = q1(h); d = q2(d);
  return makeGeo(`bx${w},${h},${d}`, () => new THREE.BoxGeometry(w, h, d));
}

// 圆柱棱柱（井圈/桶/轮），seg 越少越折纸
export function cylFold(rt, rb, h, seg = 8) {
  rt = q2(rt); rb = q2(rb); h = q1(h);
  return makeGeo(`cy${rt},${rb},${h},${seg}`, () => new THREE.CylinderGeometry(rt, rb, h, seg));
}

// V 折顶：两片斜板在屋脊相接（井亭/棚顶）
export function vFold(w, depth, rise, color, opt = {}) {
  const g = group();
  const pane = boxFold(w, 0.12, depth / 2);
  const a = Math.atan2(rise, depth / 2);
  const p1 = fm(pane, color, opt);
  p1.rotation.x = a; p1.position.set(0, rise * 0.5, depth / 4);
  const p2 = fm(pane, color, opt);
  p2.rotation.x = -a; p2.position.set(0, rise * 0.5, -depth / 4);
  g.add(p1, p2);
  return g;
}

// 层叠锥（递减棱锥层层相叠，树冠/晶簇用）
export function layeredStack(levels, color, opt = {}) {
  const g = group();
  let y = 0;
  for (const [w, d, h] of levels) {
    const m = fm(pyramidFold(w, d, h), color, opt);
    m.position.y = y; y += h * 0.55;
    g.add(m);
  }
  return g;
}

// ---------------- 自然件 ----------------
const TREE_GREEN = ['#3d5a30', '#5d8048', '#76a05c'];
// 三个固定尺寸桶（替代十字树）：棱柱干 + 三层递减锥冠
export function foldTree(variant = 0) {
  const presets = [
    { trunkH: 3.4, tiers: [[5.4, 5.4, 3.2], [4.2, 4.2, 2.8], [2.8, 2.8, 2.4]] },
    { trunkH: 2.6, tiers: [[4.2, 4.2, 2.8], [3.1, 3.1, 2.4], [2.0, 2.0, 2.0]] },
    { trunkH: 4.2, tiers: [[6.2, 6.2, 3.6], [4.9, 4.9, 3.0], [3.3, 3.3, 2.6]] },
  ];
  const P = presets[variant % 3];
  const g = group();
  const trunk = fm(taperedBox(0.9, 0.9, 0.6, 0.6, P.trunkH), '#6b4a2f');
  g.add(trunk);
  P.tiers.forEach((tier, i) => {
    const cone = fm(pyramidFold(tier[0], tier[1], tier[2]), TREE_GREEN[i]);
    cone.position.y = P.trunkH - 0.5 + i * (tier[2] * 0.5);
    g.add(cone);
  });
  return g; // 4 mesh
}

// 棕榈：微倾棱柱干 + 5 片放射羽叶 + 椰果簇
export function foldPalm() {
  const g = group();
  const trunk = fm(taperedBox(0.7, 0.7, 0.45, 0.45, 6.4), '#8a6a45');
  trunk.rotation.z = 0.06;
  g.add(trunk);
  const frondGeo = boxFold(0.5, 0.08, 3.4);
  for (let i = 0; i < 5; i++) {
    const f = fm(frondGeo, '#5d8048');
    const a = (i / 5) * Math.PI * 2;
    f.position.set(Math.cos(a) * 1.1, 6.3, Math.sin(a) * 1.1);
    f.rotation.y = a; f.rotation.x = 0.32;
    g.add(f);
  }
  const nuts = fm(pyramidFold(0.8, 0.8, 0.8), '#7a4a30');
  nuts.position.y = 6.0;
  g.add(nuts);
  return g; // 7 mesh
}

// 礁石：三块角度各异的晶面棱柱簇
export function foldRock(seed = 0) {
  const g = group();
  const presets = [
    { w: 2.6, h: 2.2, x: 0, z: 0, ry: 0.3 },
    { w: 1.7, h: 1.6, x: 1.1, z: 0.5, ry: 1.1 },
    { w: 1.4, h: 1.3, x: -0.9, z: 0.6, ry: -0.7 },
  ];
  presets.forEach((p, i) => {
    const m = fm(taperedBox(p.w, p.w, p.w * 0.4, p.w * 0.4, p.h), i === 0 ? '#8a8480' : '#a29b92');
    m.position.set(p.x, 0, p.z); m.rotation.y = p.ry + seed;
    g.add(m);
  });
  return g; // 3 mesh
}

// ---------------- 道具 / 建筑 ----------------
// 石井：八棱柱井圈 + 两柱 + V 折顶（去 billboard，真 3D）
export function foldWell() {
  const g = group();
  const ring = fm(cylFold(1.7, 1.85, 1.3, 8), '#9a8464');
  ring.position.y = 0.65;
  g.add(ring);
  const postGeo = boxFold(0.28, 3.6, 0.28);
  for (const sx of [-1.5, 1.5]) {
    const post = fm(postGeo, '#6b4a2f');
    post.position.set(sx, 1.8, 0);
    g.add(post);
  }
  const roof = vFold(4.2, 2.6, 1.1, '#7d8453');
  roof.position.y = 3.5;
  g.add(roof);
  return g; // 5 mesh
}

// 桶：棱柱桶身 + 上下两道纸箍
export function foldBarrel() {
  const g = group();
  const body = fm(cylFold(1.0, 1.1, 2.6, 8), '#9a7048');
  body.position.y = 1.3;
  g.add(body);
  const bandGeo = cylFold(1.06, 1.16, 0.22, 8);
  for (const y of [0.55, 2.05]) {
    const band = fm(bandGeo, '#4a3526');
    band.position.y = y;
    g.add(band);
  }
  return g; // 3 mesh
}

// 手推车：折叠车斗 + 两轮棱柱 + 车辕
export function foldCart() {
  const g = group();
  const bed = fm(taperedBox(2.6, 3.4, 2.2, 2.8, 1.3), '#6e5244');
  bed.position.y = 1.1;
  g.add(bed);
  const wheelGeo = cylFold(0.75, 0.75, 0.3, 10);
  for (const sx of [-1.4, 1.4]) {
    const w = fm(wheelGeo, '#3a291c');
    w.rotation.z = Math.PI / 2;
    w.position.set(sx, 0.75, 0.4);
    g.add(w);
  }
  const shaft = fm(boxFold(0.18, 0.18, 2.6), '#6b4a2f');
  shaft.position.set(0, 1.0, 2.4);
  g.add(shaft);
  return g; // 4 mesh
}

// 小岛茅屋：四棱柱墙 + 四棱锥草顶 + 门洞色块
export function foldHut() {
  const g = group();
  const walls = fm(taperedBox(4.4, 4.4, 4.0, 4.0, 3.2), '#d8c094');
  walls.position.y = 0;
  g.add(walls);
  const roof = fm(pyramidFold(5.4, 5.4, 2.6), '#a8603c');
  roof.position.y = 3.0;
  g.add(roof);
  const door = fm(boxFold(1.1, 1.8, 0.12), '#5a3f2a');
  door.position.set(0, 0.9, 2.22);
  g.add(door);
  return g; // 3 mesh
}

// 灯塔：白色收分塔身 + 红色环带 + 暖光灯室 + 锥顶
export function foldLighthouse() {
  const g = group();
  const base = fm(taperedBox(2.6, 2.6, 1.7, 1.7, 6.4), '#efe3c8');
  g.add(base);
  const stripe = fm(taperedBox(2.28, 2.28, 2.05, 2.05, 1.3), '#b5532c');
  stripe.position.y = 2.6;
  g.add(stripe);
  const lamp = fm(boxFold(1.7, 1.5, 1.7), '#ffe9a8', { emissive: 0xffd070, emissiveIntensity: 0.9 });
  lamp.position.y = 7.0;
  g.add(lamp);
  const cap = fm(pyramidFold(2.2, 2.2, 1.6), '#7a3520');
  cap.position.y = 7.7;
  g.add(cap);
  return g; // 5 mesh
}

// 茅草村舍：矮墙 + 大坡度四棱草顶 + 烟囱/暖窗，与高层排屋形成高低错落（5 mesh）
export function foldCottage() {
  const g = group();
  const body = fm(taperedBox(4.8, 4.4, 4.4, 4.0, 3.4), '#e3d3ac');
  g.add(body);
  const roof = fm(pyramidFold(5.8, 5.4, 2.7), '#a8603c');
  roof.position.y = 3.25; g.add(roof);
  const door = fm(boxFold(1.05, 1.9, 0.14), '#5a3f2a');
  door.position.set(0, 0.95, 2.22); g.add(door);
  const chimney = fm(boxFold(0.7, 1.7, 0.7), '#8a6a52');
  chimney.position.set(1.5, 4.2, 0.6); g.add(chimney);
  const win = fm(boxFold(0.9, 0.9, 0.12), '#ffe9a8', { emissive: 0xffc060, emissiveIntensity: 0.8 });
  win.position.set(-1.4, 1.9, 2.22); g.add(win);
  return g; // 5 mesh
}

// 街道路灯：细铁柱 + 横臂 + 暖光棱窗 + 锥顶帽（4 mesh）
export function foldLamp() {
  const g = group();
  const post = fm(taperedBox(0.36, 0.36, 0.26, 0.26, 4.2), '#3f3428');
  g.add(post);
  const arm = fm(boxFold(1.4, 0.2, 0.2), '#3f3428');
  arm.position.set(0.62, 4.15, 0); g.add(arm);
  const lantern = fm(boxFold(0.9, 1.1, 0.9), '#ffe9a8', { emissive: 0xffb85c, emissiveIntensity: 0.95 });
  lantern.position.set(1.25, 3.7, 0); g.add(lantern);
  const cap = fm(pyramidFold(1.15, 1.15, 0.5), '#5a4030');
  cap.position.set(1.25, 4.28, 0); g.add(cap);
  return g; // 4 mesh
}

// 驼峰拱桥：三段折板桥面 + 下方 V 形拱肋 + 两侧矮栏，沿本地 Z 跨水（7 mesh）
export function foldArchBridge() {
  const g = group();
  const stone = '#b3a78f', stone2 = '#a89c85';
  const deckGeo = boxFold(5.6, 0.45, 6.6);
  const crown = fm(deckGeo, stone);
  crown.position.set(0, 2.2, 0); g.add(crown);
  for (const s of [-1, 1]) {
    const ramp = fm(deckGeo, stone);
    ramp.rotation.x = s * 0.3;
    ramp.position.set(0, 1.4, s * 5.7); g.add(ramp);
  }
  const ribGeo = boxFold(0.55, 0.4, 8.2);
  for (const s of [-1, 1]) {
    const rib = fm(ribGeo, stone2);
    rib.rotation.x = -s * 0.52;
    rib.position.set(0, 0.6, s * 2.1); g.add(rib);
  }
  const railGeo = boxFold(0.3, 0.7, 6.6);
  for (const sx of [-1, 1]) {
    const rail = fm(railGeo, stone2);
    rail.position.set(sx * 2.7, 2.75, 0); g.add(rail);
  }
  return g; // 7 mesh
}

// 平石桥：整块板桥 + 两桥墩 + 两侧栏，沿本地 Z 跨水（5 mesh）
export function foldStoneBridge() {
  const g = group();
  const stone = '#b3a78f', stone2 = '#a89c85';
  const deck = fm(boxFold(5.4, 0.55, 16), stone);
  deck.position.y = 1.7; g.add(deck);
  const pierGeo = taperedBox(1.2, 1.4, 1.0, 1.2, 1.7);
  for (const s of [-1, 1]) {
    const pier = fm(pierGeo, stone2);
    pier.position.set(0, 0.85, s * 4.6); g.add(pier);
    const rail = fm(boxFold(0.3, 0.8, 16), stone2);
    rail.position.set(s * 2.6, 2.35, 0); g.add(rail);
  }
  return g; // 5 mesh
}

// ---------------- 折纸人偶（盒/棱柱躯干 + 棱柱四肢 + 头，四肢缓摆） ----------------
export function foldPuppet(conf = {}) {
  const robe = conf.robe || '#7d8453';
  const robe2 = conf.robe2 || '#66703f';
  const skin = conf.skin || '#e8c39a';
  const g = group();

  const limbPivot = (x, y, geo, h, color) => {
    const p = group();
    p.position.set(x, y, 0);
    const m = fm(geo, color);
    m.position.y = -h / 2;
    p.add(m);
    g.add(p);
    return p;
  };
  const legL = limbPivot(-0.24, 1.5, taperedBox(0.3, 0.34, 0.24, 0.28, 1.5), 1.5, robe2);
  const legR = limbPivot(0.24, 1.5, taperedBox(0.3, 0.34, 0.24, 0.28, 1.5), 1.5, robe2);
  const armL = limbPivot(-0.82, 3.1, taperedBox(0.24, 0.26, 0.2, 0.22, 1.5), 1.5, robe);
  const armR = limbPivot(0.82, 3.1, taperedBox(0.24, 0.26, 0.2, 0.22, 1.5), 1.5, robe);

  const torso = fm(taperedBox(1.5, 1.15, 1.0, 0.85, 1.8), robe);
  torso.position.y = 1.5;
  g.add(torso);
  const head = fm(boxFold(0.78, 0.78, 0.78), skin);
  head.position.y = 3.62;
  g.add(head);
  if (conf.hat) {
    const hat = fm(pyramidFold(1.0, 1.0, 0.9), conf.hat);
    hat.position.y = 4.0;
    g.add(hat);
  } else {
    const hair = fm(pyramidFold(0.95, 0.95, 0.55), conf.hair || '#7a5230');
    hair.position.y = 3.95;
    g.add(hair);
  }
  const limbs = { armL, armR, legL, legR };
  // 缓摆：静止人偶的呼吸感，幅度小（纸艺克制原则）
  g.userData.animate = (t) => {
    const s = Math.sin(t * 1.3 + (conf.phase || 0));
    armL.rotation.x = s * 0.16;
    armR.rotation.x = -s * 0.16;
    legL.rotation.x = -s * 0.07;
    legR.rotation.x = s * 0.07;
    g.rotation.z = s * 0.02;
  };
  g.userData.limbs = limbs;
  return g; // 6-7 mesh
}

// ---------------- 城堡（主楼 + 双门楼 + 一条 U 形雉堞幕墙，7 mesh；底座 y=0） ----------------
// 沿折线挤出带雉堞（垛口）的幕墙，整条折线合并成一个非索引几何、一个缓存条目
function crenelWallPolyline(points, thick, h, mH) {
  const key = `cw${points.map(p => p.map(v => q2(v)).join(',')).join(';')}|${q2(thick)},${q1(h)},${q1(mH)}`;
  return makeGeo(key, () => {
    const tris = [];
    for (let s = 0; s < points.length - 1; s++) {
      const [ax, az] = points[s], [bx, bz] = points[s + 1];
      const dx = bx - ax, dz = bz - az;
      const len = Math.hypot(dx, dz) || 1;
      const tx = dx / len, tz = dz / len;
      const nx = -tz, nz = tx;
      const nMer = Math.max(2, Math.round(len / 6));
      const mw = len / (nMer * 2.4); // 垛口宽
      // 截面轮廓（s, y）：逆时针，底左→底右→顶部垛口右→左
      const poly = [[0, 0], [len, 0]];
      for (let i = nMer - 1; i >= 0; i--) {
        const xc = len * (i + 0.5) / nMer;
        poly.push([xc + mw / 2, h], [xc + mw / 2, h + mH], [xc - mw / 2, h + mH], [xc - mw / 2, h]);
      }
      poly.push([0, h]);
      const V = (sxy, side) => [
        ax + tx * sxy[0] + nx * thick / 2 * side,
        sxy[1],
        az + tz * sxy[0] + nz * thick / 2 * side,
      ];
      // 两侧立面（+side / -side），扇形三角化
      for (const side of [1, -1]) {
        const p0 = V(poly[0], side);
        for (let i = 1; i < poly.length - 1; i++) {
          const a = V(poly[i], side), b = V(poly[i + 1], side);
          if (side === 1) tris.push([...p0, ...a, ...b]);
          else tris.push([...p0, ...b, ...a]);
        }
      }
      // 顶/底面与厚度侧封：轮廓每条边一对三角形，绕序按边方向自适应（底面向下、垛口顶面向上）
      for (let i = 0; i < poly.length; i++) {
        const j = (i + 1) % poly.length;
        tris.push([...V(poly[i], 1), ...V(poly[i], -1), ...V(poly[j], -1)]);
        tris.push([...V(poly[i], 1), ...V(poly[j], -1), ...V(poly[j], 1)]);
      }
    }
    return facetGeo(tris);
  });
}

export function foldCastle() {
  const g = group();
  const stone = '#b3a78f', stone2 = '#a89c85', roof = '#9a4a36';
  // U 形幕墙：门楼双塔之间开口（+Z），两侧墙回抱主楼
  const wall = fm(crenelWallPolyline([[-7.2, 6.2], [-7.2, -5], [7.2, -5], [7.2, 6.2]], 0.9, 5.2, 1.1), stone);
  g.add(wall);
  // 主楼（后院居中）+ 红锥顶
  const keep = fm(taperedBox(6.4, 6.4, 5.2, 5.2, 12), stone);
  keep.position.set(0, 0, -5);
  g.add(keep);
  const keepRoof = fm(pyramidFold(7.2, 7.2, 3.6), roof);
  keepRoof.position.set(0, 12, -5);
  g.add(keepRoof);
  // 门楼双塔 + 锥顶
  for (const sx of [-7.2, 7.2]) {
    const tw = fm(taperedBox(3.6, 3.6, 3.0, 3.0, 8.6), stone2);
    tw.position.set(sx, 0, 6.2);
    g.add(tw);
    const tr = fm(pyramidFold(4.4, 4.4, 2.8), roof);
    tr.position.set(sx, 8.6, 6.2);
    g.add(tr);
  }
  return g; // 7 mesh
}

// ---------------- 相连山脊（一条链一几何一绘制；截面跨折线关节连续，关节处自然折出棱面） ----------------
export function mountainRange(polyline, { width = 24, height = 18, peaks = 5 } = {}) {
  const pts = polyline;
  const pos = [];
  let prev = null; // 跨段保留：折线关节处不裂成孤立小山
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, az] = pts[i], [bx, bz] = pts[i + 1];
    const dx = bx - ax, dz = bz - az;
    const len = Math.hypot(dx, dz) || 1;
    const nx = -dz / len, nz = dx / len;     // 链法向
    const n = Math.max(2, Math.round(len / 18));
    for (let k = i === 0 ? 0 : 1; k <= n; k++) { // 跳过关节重复截面，由 prev 直接搭桥
      const t = k / n;
      const cx = ax + dx * t, cz = az + dz * t;
      const peak = height * (0.74 + 0.26 * Math.sin(t * Math.PI * peaks + i));
      const apex = [cx, peak, cz];
      const lf = [cx + nx * width / 2, 0, cz + nz * width / 2];
      const rf = [cx - nx * width / 2, 0, cz - nz * width / 2];
      if (prev) {
        pos.push(...prev.l, ...lf, ...apex, ...prev.a, ...prev.l, ...apex);
        pos.push(...apex, ...rf, ...prev.r, ...apex, ...prev.a, ...prev.r);
      }
      prev = { l: lf, r: rf, a: apex };
    }
  }
  const geo = facetGeo(pos);
  geo.computeVertexNormals();
  return geo;
}

// ---------------- 调试样件阵列（cdp-fold 验收） ----------------
export const FOLD_SAMPLERS = [
  ['tree0', () => foldTree(0)], ['tree1', () => foldTree(1)], ['tree2', () => foldTree(2)],
  ['palm', foldPalm], ['rock', () => foldRock(0)], ['well', foldWell],
  ['barrel', foldBarrel], ['cart', foldCart], ['hut', foldHut], ['lighthouse', foldLighthouse],
  ['puppet', () => foldPuppet({ robe: '#7d8453', robe2: '#66703f', skin: '#e8c39a', hair: '#7a5230', phase: 0 })],
  ['puppet-hat', () => foldPuppet({ robe: '#6b7a96', robe2: '#566478', skin: '#e8c39a', hat: '#5a4030', phase: 1.4 })],
  ['castle', foldCastle],
  ['cottage', foldCottage], ['lamp', foldLamp],
  ['archbridge', foldArchBridge], ['stonebridge', foldStoneBridge],
];
