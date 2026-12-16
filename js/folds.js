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

// ---------------- 人类城邦民生件（3-7 mesh，opt.wood 注入木板印刷、纯色回退） ----------------
const humanWood = (opt) => opt.wood ? { map: opt.wood } : {};
const humanWoodCol = (opt) => opt.wood ? '#ffffff' : '#8a6a45';

// 城防卫兵：双腿+战袍盒身+头+钢盔+长矛（7 mesh），与 foldPuppet 同体量的静态哨兵
export function foldGuard(opt = {}) {
  const g = group();
  const steel = '#8f9aa4', tabard = '#8a4636', cloth2 = '#6e3528', skin = '#e8c39a';
  const legGeo = taperedBox(0.32, 0.36, 0.26, 0.3, 1.5);
  for (const sx of [-0.22, 0.22]) {
    const leg = fm(legGeo, cloth2);
    leg.position.set(sx, 0.75, 0); g.add(leg);
  }
  const torso = fm(taperedBox(1.4, 1.1, 0.95, 0.85, 1.9), tabard);
  torso.position.y = 1.5; g.add(torso);
  const head = fm(boxFold(0.74, 0.74, 0.74), skin);
  head.position.y = 3.6; g.add(head);
  const helm = fm(pyramidFold(1.0, 1.0, 0.8), steel);
  helm.position.y = 3.92; g.add(helm);
  const pole = fm(boxFold(0.14, 4.6, 0.14), opt.wood ? '#ffffff' : '#6b4a2f', humanWood(opt));
  pole.position.set(1.05, 2.3, 0.2); g.add(pole);
  const tip = fm(pyramidFold(0.34, 0.34, 0.7), steel);
  tip.position.set(1.05, 4.55, 0.2); g.add(tip);
  return g; // 7 mesh
}

// 修剪花台：梯形陶盆 + 两层剪形灌丛 + 一朵顶花（4 mesh）
export function foldPlanter(opt = {}) {
  const g = group();
  const pot = fm(taperedBox(1.5, 1.5, 1.9, 1.9, 1.2), '#b5603a');
  pot.position.y = 0.6; g.add(pot);
  const bush1 = fm(pyramidFold(2.0, 2.0, 1.4), '#4a6b3a');
  bush1.position.y = 1.1; g.add(bush1);
  const bush2 = fm(pyramidFold(1.3, 1.3, 1.0), '#5d8048');
  bush2.position.y = 2.0; g.add(bush2);
  const bloom = fm(pyramidFold(0.5, 0.5, 0.5), '#e8b4c8', { emissive: 0x3a1a28, emissiveIntensity: 0.4 });
  bloom.position.y = 2.8; g.add(bloom);
  return g; // 4 mesh
}

// 尖桩篱栅：两道横栏 + 四根尖桩（6 mesh）
export function foldFence(opt = {}) {
  const g = group();
  const col = humanWoodCol(opt), wo = humanWood(opt);
  const railGeo = boxFold(6.4, 0.22, 0.18);
  for (const y of [0.9, 1.7]) {
    const r = fm(railGeo, col, wo); r.position.y = y; g.add(r);
  }
  const pickGeo = boxFold(0.28, 2.4, 0.28);
  for (const sx of [-2.7, -0.9, 0.9, 2.7]) {
    const p = fm(pickGeo, col, wo); p.position.set(sx, 1.2, 0); g.add(p);
  }
  return g; // 6 mesh
}

// 草垛：木板底座 + 大小两座金草锥（3 mesh）
export function foldHaystack(opt = {}) {
  const g = group();
  const base = fm(boxFold(3.4, 0.4, 3.4), humanWoodCol(opt), humanWood(opt));
  base.position.y = 0.2; g.add(base);
  const hay = fm(pyramidFold(3.2, 3.2, 3.0), '#c9a24a');
  hay.position.y = 0.4; g.add(hay);
  const hay2 = fm(pyramidFold(1.8, 1.8, 1.8), '#d8b65c');
  hay2.position.set(0.9, 0.4, 0.5); g.add(hay2);
  return g; // 3 mesh
}

// 路标：立木 + 锥帽 + 两块指向牌（4 mesh）
export function foldSignpost(opt = {}) {
  const g = group();
  const col = humanWoodCol(opt), wo = humanWood(opt);
  const post = fm(taperedBox(0.34, 0.34, 0.26, 0.26, 4.4), col, wo);
  g.add(post);
  const cap = fm(pyramidFold(0.6, 0.6, 0.5), col, wo);
  cap.position.y = 4.4; g.add(cap);
  const b1 = fm(boxFold(2.2, 0.7, 0.16), col, wo);
  b1.position.set(0.9, 3.4, 0); g.add(b1);
  const b2 = fm(boxFold(1.8, 0.6, 0.16), col, wo);
  b2.position.set(-0.8, 2.5, 0); g.add(b2);
  return g; // 4 mesh
}

// 公园长椅：长座板 + 两腿 + 斜靠背板（4 mesh）
export function foldBench(opt = {}) {
  const g = group();
  const col = humanWoodCol(opt), wo = humanWood(opt);
  const seat = fm(boxFold(4.4, 0.3, 1.5), col, wo);
  seat.position.y = 1.1; g.add(seat);
  const legGeo = boxFold(0.3, 1.1, 1.2);
  for (const sx of [-1.8, 1.8]) {
    const l = fm(legGeo, col, wo); l.position.set(sx, 0.55, 0); g.add(l);
  }
  const back = fm(boxFold(4.4, 0.85, 0.18), col, wo);
  back.position.set(0, 1.9, -0.66); back.rotation.x = -0.18; g.add(back);
  return g; // 4 mesh
}

// 鸡舍：高脚木盒 + 斜顶板 + 黑洞门 + 两前桩（5 mesh）
export function foldChickenCoop(opt = {}) {
  const g = group();
  const col = opt.wood ? '#ffffff' : '#9a7048', wo = humanWood(opt);
  const body = fm(taperedBox(3.0, 2.8, 2.7, 2.5, 2.4), col, wo);
  body.position.y = 1.0; g.add(body);
  const roof = fm(boxFold(3.5, 0.22, 3.2), '#7a4a30');
  roof.position.y = 3.35; roof.rotation.x = 0.16; g.add(roof);
  const door = fm(boxFold(0.9, 1.2, 0.14), '#2a1c12');
  door.position.set(0, 1.5, 1.42); g.add(door);
  const legGeo = boxFold(0.22, 1.0, 0.22);
  for (const sx of [-1.1, 1.1]) {
    const l = fm(legGeo, col, wo); l.position.set(sx, 0.5, 1.0); g.add(l);
  }
  return g; // 5 mesh
}

// ---------------- 矮人矿区 ----------------
// 岩脊孤峰：主峰棱柱 + 锥顶 + 两侧矮 buttress，替代旧山体印刷卡（4 mesh）；opt.rock 注入岩面印刷
export function foldCrag(seed = 0, opt = {}) {
  const g = group();
  const rk = opt.rock ? { map: opt.rock } : {};
  const main = fm(taperedBox(6.5, 6.5, 2.75, 2.75, 6.5), opt.rock ? '#ffffff' : '#7a563e', rk);
  g.add(main);
  const peak = fm(pyramidFold(3.5, 3.5, 2.5), opt.rock ? '#ffffff' : '#8f6a4e', rk);
  peak.position.y = 6.3; g.add(peak);
  const bL = fm(taperedBox(3.0, 3.0, 1.2, 1.2, 3.5), opt.rock ? '#ffffff' : '#6b4a36', rk);
  bL.position.set(-3.4, 0, 0.8); bL.rotation.y = 0.4 + seed; g.add(bL);
  const bR = fm(taperedBox(2.5, 2.5, 1.0, 1.0, 2.8), opt.rock ? '#ffffff' : '#8a6248', rk);
  bR.position.set(3.2, 0, -0.6); bR.rotation.y = -0.7 + seed; g.add(bR);
  return g; // 4 mesh
}

// 矿洞门：双岩柱 + 岩楣 + 黑洞口 + 木支撑梁柱（7 mesh）；opt.rock/opt.wood 注入印刷
export function foldMineGate(opt = {}) {
  const g = group();
  const rock = '#7a563e', timber = '#4a3526';
  const rk = opt.rock ? { map: opt.rock } : {}, wd = opt.wood ? { map: opt.wood } : {};
  const pillarGeo = taperedBox(2.2, 2.6, 1.6, 2.0, 5.5);
  for (const sx of [-2.4, 2.4]) {
    const p = fm(pillarGeo, opt.rock ? '#ffffff' : rock, rk);
    p.position.set(sx, 0, 0); g.add(p);
  }
  const lintel = fm(taperedBox(6.2, 2.4, 5.4, 2.0, 2.2), opt.rock ? '#ffffff' : '#8a6248', rk);
  lintel.position.y = 4.6; g.add(lintel);
  const opening = fm(boxFold(2.6, 4.2, 0.3), '#1c1218');
  opening.position.set(0, 2.1, 0.9); g.add(opening);
  const postGeo = boxFold(0.35, 4.6, 0.35);
  for (const sx of [-1.5, 1.5]) {
    const post = fm(postGeo, opt.wood ? '#ffffff' : timber, wd);
    post.position.set(sx, 2.3, 1.15); g.add(post);
  }
  const beam = fm(boxFold(3.6, 0.4, 0.4), opt.wood ? '#ffffff' : timber, wd);
  beam.position.set(0, 4.5, 1.15); g.add(beam);
  return g; // 7 mesh
}

// 熔炉：砖身 + 锥罩 + 烟囱 + 白炽火口 + 侧扶壁（6 mesh，烟/火星粒子由 regions 发射器配对）
// opt.brick 砖身印刷、opt.rock 石罩/烟囱印刷
export function foldForge(opt = {}) {
  const g = group();
  const bk = opt.brick ? { map: opt.brick } : {}, rk = opt.rock ? { map: opt.rock } : {};
  const body = fm(taperedBox(4.6, 4.2, 3.8, 3.4, 4.2), opt.brick ? '#ffffff' : '#8a4a34', bk);
  g.add(body);
  const hood = fm(pyramidFold(4.4, 4.0, 2.0), opt.rock ? '#ffffff' : '#6e5244', rk);
  hood.position.y = 4.0; g.add(hood);
  const chimney = fm(taperedBox(1.4, 1.4, 1.1, 1.1, 4.5), opt.rock ? '#ffffff' : '#7a5648', rk);
  chimney.position.set(0.9, 5.4, -0.8); g.add(chimney);
  const cap = fm(boxFold(1.7, 0.4, 1.7), '#5a4030');
  cap.position.set(0.9, 9.8, -0.8); g.add(cap);
  const fire = fm(boxFold(2.2, 1.8, 0.25), '#ff7a2a', { emissive: 0xff5a14, emissiveIntensity: 1.1 });
  fire.position.set(0, 1.6, 2.0); g.add(fire);
  const buttress = fm(taperedBox(1.2, 1.6, 1.0, 1.3, 2.6), opt.brick ? '#ffffff' : '#6e3a28', bk);
  buttress.position.set(-2.6, 0, 0.6); g.add(buttress);
  return g; // 6 mesh
}

// 矿车：复用手推车斗/轮几何 + 三块发光矿晶（6 mesh）；opt.wood 注入车斗木板印刷
export function foldOreCart(variant = 0, opt = {}) {
  const g = group();
  const bed = fm(taperedBox(2.6, 3.4, 2.2, 2.8, 1.3),
    opt.wood ? '#ffffff' : '#6e5244', opt.wood ? { map: opt.wood } : {});
  bed.position.y = 1.1; g.add(bed);
  const wheelGeo = cylFold(0.75, 0.75, 0.3, 10);
  for (const sx of [-1.4, 1.4]) {
    const w = fm(wheelGeo, '#3a291c');
    w.rotation.z = Math.PI / 2;
    w.position.set(sx, 0.75, 0.4); g.add(w);
  }
  const shardCols = variant ? ['#3aa89a', '#6fd4c4', '#8a5cb8'] : ['#8a5cb8', '#b48fd0', '#3aa89a'];
  const shardDims = [[0.9, 0.9, 1.1], [0.7, 0.7, 0.9], [0.8, 0.8, 1.0]];
  shardDims.forEach((d, i) => {
    const s = fm(pyramidFold(d[0], d[1], d[2]), shardCols[i], { emissive: 0x2a1a40, emissiveIntensity: 0.6 });
    s.position.set(-0.7 + i * 0.7, 1.9 + (i % 2) * 0.2, (i - 1) * 0.5);
    g.add(s);
  });
  return g; // 6 mesh
}

// 水晶簇：四支高低错落的发光棱锥（4 mesh）
export function foldCrystal(variant = 0) {
  const g = group();
  const purple = ['#8a5cb8', '#b48fd0'], teal = ['#3aa89a', '#6fd4c4'];
  const dims = [[1.0, 1.0, 2.6], [0.8, 0.8, 2.0], [0.7, 0.7, 1.6], [0.6, 0.6, 1.3]];
  const spots = [[-0.5, 0, 0], [0.45, 0, 0.3], [0.1, 0, -0.55], [0.9, 0, -0.3]];
  dims.forEach((d, i) => {
    const pal = variant ? teal : purple;
    const s = fm(pyramidFold(d[0], d[1], d[2]), pal[i % 2], { emissive: 0x2a1a40, emissiveIntensity: 0.7 });
    s.position.set(spots[i][0], 0, spots[i][2]);
    s.rotation.y = i * 0.9;
    g.add(s);
  });
  return g; // 4 mesh
}

// 木箱：盒身 + 正面横竖两条打包板（3 mesh）；opt.wood 注入木板印刷
export function foldCrate(opt = {}) {
  const g = group();
  const body = fm(boxFold(2.2, 2.0, 2.2), opt.wood ? '#ffffff' : '#9a7048', opt.wood ? { map: opt.wood } : {});
  body.position.y = 1.0; g.add(body);
  const bandH = fm(boxFold(2.3, 0.25, 0.15), '#6b4a2f');
  bandH.position.set(0, 1.0, 1.12); g.add(bandH);
  const bandV = fm(boxFold(0.25, 2.1, 0.15), '#6b4a2f');
  bandV.position.set(0, 1.0, 1.13); g.add(bandV);
  return g; // 3 mesh
}

// ---------------- 矮人矿场工业件（3-7 mesh，opt.rock/opt.wood 注入印刷、纯色回退） ----------------
// 齿轮：竖置棱柱齿盘 + 毂 + 四颗盒齿（6 mesh）
export function foldGear(opt = {}) {
  const g = group();
  const rk = opt.rock ? { map: opt.rock } : {};
  const steel = opt.rock ? '#ffffff' : '#8f9aa4';
  const disc = fm(cylFold(1.6, 1.6, 0.4, 10), steel, rk);
  disc.rotation.x = Math.PI / 2; disc.position.y = 1.7; g.add(disc);
  const hub = fm(cylFold(0.5, 0.5, 0.55, 8), '#5f6a72');
  hub.rotation.x = Math.PI / 2; hub.position.y = 1.7; g.add(hub);
  const toothGeo = boxFold(0.4, 0.4, 0.5);
  for (let k = 0; k < 4; k++) {
    const a = (k / 4) * Math.PI * 2;
    const t = fm(toothGeo, steel, rk);
    t.position.set(Math.cos(a) * 1.6, 1.7 + Math.sin(a) * 1.6, 0);
    t.rotation.z = a; g.add(t);
  }
  return g; // 6 mesh
}

// 矿堆：三块深色碎岩棱柱 + 一支发光矿屑（4 mesh）
export function foldOrePile(opt = {}) {
  const g = group();
  const rk = opt.rock ? { map: opt.rock } : {};
  const dims = [[2.4, 2.0, 0, 0, 0.2], [1.7, 1.5, -1.1, 0.5, 1.1], [1.4, 1.3, 1.0, -0.4, -0.6]];
  dims.forEach((d, i) => {
    const m = fm(taperedBox(d[0], d[0], d[0] * 0.45, d[0] * 0.45, d[1]),
      opt.rock ? '#ffffff' : (i ? '#5a4636' : '#4a382c'), rk);
    m.position.set(d[2], 0, d[3]); m.rotation.y = d[4]; g.add(m);
  });
  const fleck = fm(pyramidFold(0.6, 0.6, 0.9), '#8a5cb8', { emissive: 0x2a1a40, emissiveIntensity: 0.7 });
  fleck.position.set(0.3, 1.6, 0.2); g.add(fleck);
  return g; // 4 mesh
}

// 铁轨：两道钢轨 + 三根枕木（5 mesh）
export function foldRail(opt = {}) {
  const g = group();
  const wd = opt.wood ? { map: opt.wood } : {};
  const railGeo = boxFold(0.18, 0.18, 6.4);
  for (const sx of [-0.9, 0.9]) {
    const r = fm(railGeo, '#5f6a72'); r.position.set(sx, 0.55, 0); g.add(r);
  }
  const sleepGeo = boxFold(2.6, 0.18, 0.4);
  for (const sz of [-2.4, 0, 2.4]) {
    const s = fm(sleepGeo, opt.wood ? '#ffffff' : '#6b4a2f', wd);
    s.position.set(0, 0.32, sz); g.add(s);
  }
  return g; // 5 mesh
}

// 绳/缆卷轴：横置缆筒 + 两端法兰盘 + 两支承桩（5 mesh）
export function foldRopeCoil(opt = {}) {
  const g = group();
  const wd = opt.wood ? { map: opt.wood } : {};
  const wood = opt.wood ? '#ffffff' : '#8a6a45';
  const core = fm(cylFold(0.7, 0.7, 2.4, 8), '#9a7a4a');
  core.rotation.z = Math.PI / 2; core.position.y = 1.3; g.add(core);
  const flangeGeo = cylFold(1.0, 1.0, 0.18, 8);
  for (const sx of [-1.2, 1.2]) {
    const f = fm(flangeGeo, wood, wd);
    f.rotation.z = Math.PI / 2; f.position.set(sx, 1.3, 0); g.add(f);
  }
  const postGeo = boxFold(0.24, 1.6, 0.24);
  for (const sx of [-1.2, 1.2]) {
    const p = fm(postGeo, wood, wd); p.position.set(sx, 0.8, 0); g.add(p);
  }
  return g; // 5 mesh
}

// 工具架：两立桩 + 横梁 + 镐与锤各一柄（7 mesh）
export function foldToolRack(opt = {}) {
  const g = group();
  const wd = opt.wood ? { map: opt.wood } : {};
  const wood = opt.wood ? '#ffffff' : '#6b4a2f';
  const postGeo = boxFold(0.24, 3.4, 0.24);
  for (const sx of [-1.8, 1.8]) {
    const p = fm(postGeo, wood, wd); p.position.set(sx, 1.7, 0); g.add(p);
  }
  const beam = fm(boxFold(4.2, 0.26, 0.26), wood, wd);
  beam.position.y = 3.2; g.add(beam);
  const pick = fm(boxFold(0.14, 2.2, 0.14), wood, wd);
  pick.position.set(-0.7, 1.9, 0.1); g.add(pick);
  const pickHead = fm(boxFold(0.9, 0.18, 0.18), '#8f9aa4');
  pickHead.position.set(-0.7, 2.95, 0.1); g.add(pickHead);
  const hammer = fm(boxFold(0.14, 1.9, 0.14), wood, wd);
  hammer.position.set(0.8, 1.75, 0.1); g.add(hammer);
  const hamHead = fm(boxFold(0.5, 0.4, 0.4), '#5f6a72');
  hamHead.position.set(0.8, 2.65, 0.1); g.add(hamHead);
  return g; // 7 mesh
}

// 木脚手架：四腿 + 作业平台 + 斜撑（6 mesh）
export function foldScaffold(opt = {}) {
  const g = group();
  const wd = opt.wood ? { map: opt.wood } : {};
  const wood = opt.wood ? '#ffffff' : '#7a5638';
  const legGeo = boxFold(0.22, 4.4, 0.22);
  for (const sx of [-1.4, 1.4]) for (const sz of [-1.0, 1.0]) {
    const l = fm(legGeo, wood, wd); l.position.set(sx, 2.2, sz); g.add(l);
  }
  const plat = fm(boxFold(3.4, 0.24, 2.6), wood, wd);
  plat.position.y = 4.2; g.add(plat);
  const brace = fm(boxFold(0.18, 3.6, 0.18), wood, wd);
  brace.position.set(0, 2.2, -1.0); brace.rotation.z = 0.62; g.add(brace);
  return g; // 6 mesh
}

// ---------------- 矿山族（12 形态，全部 3-4 mesh；opt.rock 注入岩面印刷，几何桶复用） ----------------
// 共享量化几何：big/wide/mid/slim 四种棱柱 + pk/pk2/cap/needle 四种锥 + 平顶/洞口/晶屑
export function foldMountain(variant = 0, opt = {}) {
  const g = group();
  const v = ((variant % 12) + 12) % 12;
  const mapOpt = opt.rock ? { map: opt.rock } : {};
  const rock = (geo, c, extra = {}) => fm(geo, opt.rock ? '#ffffff' : c, opt.rock ? { ...mapOpt, ...extra } : extra);
  const cap = (geo, c) => fm(geo, opt.rock ? '#ffffff' : c, mapOpt);
  switch (v) {
    case 0: { // 尖顶高矿峰：细高柱 + 尖锥 + 侧 buttress
      g.add(rock(taperedBox(3, 3, 1.5, 1.5, 8), '#7a563e'));
      const p = rock(pyramidFold(2.5, 2.5, 3), '#8f6a4e'); p.position.y = 7.6; g.add(p);
      const b = rock(taperedBox(3, 3, 1.25, 1.25, 3.5), '#6b4a36');
      b.position.set(-2.6, 0, 0.7); b.rotation.y = 0.5; g.add(b);
      break;
    }
    case 1: { // 平顶台地 mesa：宽下层 + 岩盖平顶 + buttress
      g.add(rock(taperedBox(8, 6, 3.5, 2.5, 4), '#8a6248'));
      const top = cap(boxFold(3.5, 0.5, 3.5), '#6b4a36'); top.position.y = 4.1; g.add(top);
      const b = rock(taperedBox(3, 3, 1.25, 1.25, 3.5), '#6b4a36');
      b.position.set(4, 0, -0.5); b.rotation.y = -0.6; g.add(b);
      break;
    }
    case 2: { // 双峰：共享底座 + 错位高低两锥
      g.add(rock(taperedBox(7, 7, 3, 3, 7), '#7a563e'));
      const p1 = rock(pyramidFold(3.5, 3.5, 2.5), '#8f6a4e'); p1.position.set(-1.6, 6.4, 0); g.add(p1);
      const p2 = rock(pyramidFold(2.5, 2.5, 3), '#8a6248'); p2.position.set(1.8, 6.9, 0.6); g.add(p2);
      break;
    }
    case 3: { // 洞门岩：棱柱 + 正面黑洞口 + 钝锥顶
      g.add(rock(taperedBox(5, 5, 2.25, 2.25, 5), '#7a563e'));
      const hole = fm(boxFold(2.5, 3.5, 0.3), '#1c1218'); hole.position.set(0, 1.9, 1.9); g.add(hole);
      const c = rock(pyramidFold(4, 4, 1.75), '#8f6a4e'); c.position.y = 4.6; g.add(c);
      break;
    }
    case 4: { // 晶矿露头：矮宽岩 + 两支发光晶锥
      g.add(rock(taperedBox(8, 6, 3.5, 2.5, 4), '#6b4a36'));
      for (const [sx, col] of [[-1.6, '#8a5cb8'], [1.4, '#3aa89a']]) {
        const c = fm(pyramidFold(1, 1, 1.5), col, { emissive: 0x2a1a40, emissiveIntensity: 0.7 });
        c.position.set(sx, 3.4, 0.4); c.scale.y = 1.7; g.add(c);
      }
      break;
    }
    case 5: { // 斜脊：主体斜置 + 顶锥 + buttress
      const b = rock(taperedBox(7, 7, 3, 3, 7), '#7a563e'); b.rotation.y = 0.7; g.add(b);
      const p = rock(pyramidFold(3.5, 3.5, 2.5), '#8f6a4e'); p.position.y = 6.6; g.add(p);
      const bt = rock(taperedBox(3, 3, 1.25, 1.25, 3.5), '#6b4a36'); bt.position.set(3, 0, 1); g.add(bt);
      break;
    }
    case 6: { // 层叠岩：宽下 + 窄中 + 平顶三层递减
      g.add(rock(taperedBox(8, 6, 3.5, 2.5, 4), '#6b4a36'));
      const mid = rock(taperedBox(5, 5, 2.25, 2.25, 5), '#7a563e'); mid.position.y = 3.4; g.add(mid);
      const top = cap(boxFold(3.5, 0.5, 3.5), '#8a6248'); top.position.y = 7.6; g.add(top);
      break;
    }
    case 7: { // 圆顶低丘：宽矮身 + 钝锥 + buttress
      g.add(rock(taperedBox(8, 6, 3.5, 2.5, 4), '#8a6248'));
      const c = rock(pyramidFold(4, 4, 1.75), '#8f6a4e'); c.position.y = 3.7; g.add(c);
      const bt = rock(taperedBox(3, 3, 1.25, 1.25, 3.5), '#6b4a36'); bt.position.set(-4, 0, 0.6); g.add(bt);
      break;
    }
    case 8: { // 针峰群：底座 + 三支细高针锥
      g.add(rock(taperedBox(5, 5, 2.25, 2.25, 5), '#7a563e'));
      [-1.3, 0.2, 1.5].forEach((sx, i) => {
        const n = rock(pyramidFold(1.5, 1.5, 4), '#8f6a4e');
        n.position.set(sx, 4.4 + (i % 2) * 0.6, (i - 1) * 0.5);
        n.scale.y = 1 - i * 0.12; g.add(n);
      });
      break;
    }
    case 9: { // 雪顶矿峰：岩身 + 白雪帽 + buttress
      g.add(rock(taperedBox(7, 7, 3, 3, 7), '#7a563e'));
      const snow = fm(pyramidFold(3.5, 3.5, 2.5), '#e8e4da'); snow.position.y = 6.6; g.add(snow);
      const bt = rock(taperedBox(3, 3, 1.25, 1.25, 3.5), '#6b4a36'); bt.position.set(2.8, 0, 0.8); g.add(bt);
      break;
    }
    case 10: { // 巨岩柱 spire：细高柱 + 岩盖 + 侧柱
      g.add(rock(taperedBox(3, 3, 1.5, 1.5, 8), '#8a6248'));
      const c = cap(boxFold(3.5, 0.5, 3.5), '#6b4a36'); c.position.y = 8.1; g.add(c);
      const bt = rock(taperedBox(3, 3, 1.25, 1.25, 3.5), '#6b4a36'); bt.position.set(-2.2, 0, 0.4); g.add(bt);
      break;
    }
    case 11: { // 三丘连岭：三座宽矮岩横排，高低旋转错落
      [-4.2, 0, 4.2].forEach((sx, i) => {
        const w = rock(taperedBox(8, 6, 3.5, 2.5, 4), ['#7a563e', '#8a6248', '#6b4a36'][i]);
        w.position.set(sx, 0, (i - 1) * 0.8);
        w.scale.y = [0.75, 1, 0.6][i];
        w.rotation.y = (i - 1) * 0.3;
        g.add(w);
      });
      break;
    }
  }
  return g; // 3-4 mesh
}

// 矿工石屋宿舍：石墙 + 板岩锥顶 + 门洞 + 暖窗（4 mesh，几何复用茅屋桶）；opt.stone/opt.rock 注入印刷
export function foldStoneHouse(opt = {}) {
  const g = group();
  const wall = fm(taperedBox(4.4, 4.4, 4, 4, 3.2),
    opt.stone ? '#ffffff' : '#b6ab96', opt.stone ? { map: opt.stone } : {});
  g.add(wall);
  const roof = fm(pyramidFold(5.4, 5.4, 2.6), opt.rock ? '#ffffff' : '#7a6a58', opt.rock ? { map: opt.rock } : {});
  roof.position.y = 3.0; g.add(roof);
  const door = fm(boxFold(1.1, 1.8, 0.12), '#3a2a1c'); door.position.set(0, 0.9, 2.22); g.add(door);
  const win = fm(boxFold(0.9, 0.9, 0.12), '#ffe9a8', { emissive: 0xffc060, emissiveIntensity: 0.8 });
  win.position.set(-1.4, 1.9, 2.22); g.add(win);
  return g; // 4 mesh
}

// 锻铁砧台：收分底座 + 细腰 + 宽砧顶（3 mesh）
export function foldAnvil() {
  const g = group();
  const iron = '#3a3438';
  const base = fm(taperedBox(1.6, 1.6, 1.3, 1.3, 1.3), iron); g.add(base);
  const waist = fm(boxFold(0.8, 1.3, 0.8), '#4a4448'); waist.position.y = 1.7; g.add(waist);
  const top = fm(boxFold(2.4, 0.55, 1.3), iron); top.position.y = 2.6; g.add(top);
  return g; // 3 mesh
}

// ---------------- 精灵森林词汇（参 cankao/03：拱廊大树/苔藓岩/树屋/鹿狐鸮/瀑布） ----------------
const ELF_GREEN = ['#3d5a30', '#5d8048', '#76a05c'];
const barkM = (geo, opt) => fm(geo, opt.bark ? '#ffffff' : '#5f4630', opt.bark ? { map: opt.bark } : {});
const leafM = (geo, opt, i = 0) => fm(geo, opt.leaf ? '#ffffff' : ELF_GREEN[i % 3], opt.leaf ? { map: opt.leaf } : {});
const mossM = (geo, opt) => fm(geo, opt.moss ? '#ffffff' : '#6f8f4a', opt.moss ? { map: opt.moss } : {});

// 参天拱廊大树：v0 单干巨树（两段收分树干微倾+三团宽叶云冠），v1 双干向内倾连成拱（均 5 mesh）
export function foldGreatTree(variant = 0, opt = {}) {
  const g = group();
  const v = ((variant % 2) + 2) % 2;
  if (v === 0) {
    const t0 = barkM(taperedBox(1.8, 1.8, 1.2, 1.2, 5), opt); g.add(t0);
    const t1 = barkM(taperedBox(1.2, 1.2, 0.8, 0.8, 4), opt);
    t1.position.y = 4.7; t1.rotation.z = 0.15; g.add(t1);
    const c0 = leafM(boxFold(7.5, 1.8, 7.5), opt, 0); c0.position.y = 8.4; g.add(c0);
    const c1 = leafM(boxFold(5, 1.5, 5), opt, 1); c1.position.set(1.6, 9.5, 0.6); g.add(c1);
    const c2 = leafM(boxFold(3.6, 1.3, 3.6), opt, 2); c2.position.set(-1.2, 10.3, -0.5); g.add(c2);
  } else {
    for (const sx of [-2.2, 2.2]) {
      const t = barkM(taperedBox(1.4, 1.4, 0.9, 0.9, 6.5), opt);
      t.position.set(sx, 0, 0); t.rotation.z = sx < 0 ? 0.22 : -0.22; g.add(t);
    }
    const c0 = leafM(boxFold(9.5, 1.9, 7), opt, 0); c0.position.y = 7.4; g.add(c0);
    const c1 = leafM(boxFold(5, 1.5, 4.5), opt, 1); c1.position.set(-2.6, 8.6, 0.5); g.add(c1);
    const c2 = leafM(boxFold(5, 1.5, 4.5), opt, 2); c2.position.set(2.6, 8.6, -0.5); g.add(c2);
  }
  return g; // 5 mesh
}

// 苔藓岩：三块灰绿折岩 + 主两块顶覆苔藓厚片（5 mesh）
export function foldMossRock(seed = 0, opt = {}) {
  const g = group();
  const rock = (geo, c) => fm(geo, opt.rock ? '#ffffff' : c, opt.rock ? { map: opt.rock } : {});
  const a = rock(taperedBox(3, 3, 1.4, 1.4, 2.6), '#8a8f86'); a.rotation.y = 0.3 + seed; g.add(a);
  const ma = mossM(boxFold(2.3, 0.4, 2.3), opt); ma.position.y = 2.5; g.add(ma);
  const b = rock(taperedBox(1.8, 1.8, 0.9, 0.9, 1.6), '#9aa096');
  b.position.set(1.7, 0, 0.6); b.rotation.y = -0.6 + seed; g.add(b);
  const mb = mossM(boxFold(1.3, 0.35, 1.3), opt); mb.position.set(1.7, 1.5, 0.6); g.add(mb);
  const c = rock(taperedBox(1.3, 1.3, 0.7, 0.7, 1.1), '#7e847c');
  c.position.set(-1.5, 0, 0.9); c.rotation.y = 0.9 + seed; g.add(c);
  return g; // 5 mesh
}

// 树屋：高树干 + 架空木屋 + 叶锥顶 + 暗门暖窗 + 垂藤（6 mesh）
export function foldTreehouse(opt = {}) {
  const g = group();
  const trunk = barkM(taperedBox(1.5, 1.5, 1.05, 1.05, 6.2), opt); g.add(trunk);
  const cabin = fm(boxFold(3.4, 2.6, 3.4), opt.wood ? '#ffffff' : '#9a7048', opt.wood ? { map: opt.wood } : {});
  cabin.position.y = 5.3; g.add(cabin);
  const roof = leafM(pyramidFold(4.5, 4.5, 1.9), opt, 0); roof.position.y = 6.6; g.add(roof);
  const door = fm(boxFold(0.9, 1.4, 0.12), '#3a2a1c'); door.position.set(0, 4.7, 1.72); g.add(door);
  const win = fm(boxFold(0.7, 0.7, 0.12), '#ffe9a8', { emissive: 0xffc060, emissiveIntensity: 0.8 });
  win.position.set(-1.1, 5.6, 1.72); g.add(win);
  const vine = fm(boxFold(0.14, 3.2, 0.14), '#5d8048'); vine.position.set(1.5, 4.6, 1.4); g.add(vine);
  return g; // 6 mesh
}

// 鹿角：左右对称分枝扁平卡，单几何单 mesh（非索引 facet，toon DoubleSide 双面可读）
function antlerGeo() {
  return makeGeo('elf-antler', () => {
    const w = 0.09, tris = [];
    const seg = (x1, y1, x2, y2) => {
      const dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy) || 1;
      const nx = -dy / len * w, ny = dx / len * w;
      const p1 = [x1 + nx, y1 + ny, 0], p2 = [x1 - nx, y1 - ny, 0],
            p3 = [x2 - nx, y2 - ny, 0], p4 = [x2 + nx, y2 + ny, 0];
      tris.push([...p1, ...p2, ...p4], [...p1, ...p4, ...p3]);
    };
    [[0, 0, -0.55, 1.1], [-0.22, 0.5, -0.85, 0.95], [-0.4, 0.85, -1.0, 1.45], [-0.55, 1.1, -0.5, 1.75],
     [0, 0, 0.55, 1.1], [0.22, 0.5, 0.85, 0.95], [0.4, 0.85, 1.0, 1.45], [0.55, 1.1, 0.5, 1.75]]
      .forEach(s => seg(...s));
    return facetGeo(tris.flat());
  });
}

// 折纸鹿：盒身 + 斜颈头 + 前后两组并腿 + 扁平分枝角 + 锥尾（7 mesh）
export function foldDeer(opt = {}) {
  const g = group();
  const coat = opt.coat || '#a87850', cream = '#e6ddc8', dark = '#6b4a2f';
  const body = fm(boxFold(1.2, 1.2, 2.6), coat); body.position.y = 2.3; g.add(body);
  const neck = fm(taperedBox(0.7, 0.7, 0.45, 0.45, 1.6), coat);
  neck.position.set(0, 3.0, 1.0); neck.rotation.x = -0.5; g.add(neck);
  const head = fm(boxFold(0.7, 0.7, 1.0), coat); head.position.set(0, 3.9, 1.5); g.add(head);
  const legF = fm(boxFold(1.0, 1.9, 0.32), dark); legF.position.set(0, 0.95, 0.85); g.add(legF);
  const legB = fm(boxFold(1.0, 1.9, 0.32), dark); legB.position.set(0, 0.95, -0.85); g.add(legB);
  const antlers = fm(antlerGeo(), dark); antlers.position.set(0, 4.3, 1.4); g.add(antlers);
  const tail = fm(pyramidFold(0.5, 0.5, 0.7), cream);
  tail.position.set(0, 2.7, -1.4); tail.rotation.x = -2.2; g.add(tail);
  return g; // 7 mesh
}

// 折纸狐：盒身 + 头 + 双耳 + 前后并腿 + 蓬松白尾（7 mesh）
export function foldFox(opt = {}) {
  const g = group();
  const orange = '#d07838', cream = '#f6ead2', dark = '#8a4a26';
  const body = fm(boxFold(1.0, 1.0, 2.2), orange); body.position.y = 1.5; g.add(body);
  const head = fm(boxFold(0.95, 0.95, 0.95), orange); head.position.set(0, 2.3, 1.25); g.add(head);
  const earGeo = pyramidFold(0.4, 0.4, 0.55);
  const e1 = fm(earGeo, dark); e1.position.set(-0.28, 2.95, 1.25); g.add(e1);
  const e2 = fm(earGeo, dark); e2.position.set(0.28, 2.95, 1.25); g.add(e2);
  const legF = fm(boxFold(0.85, 1.1, 0.28), dark); legF.position.set(0, 0.55, 0.7); g.add(legF);
  const legB = fm(boxFold(0.85, 1.1, 0.28), dark); legB.position.set(0, 0.55, -0.7); g.add(legB);
  const tail = fm(pyramidFold(0.65, 0.65, 1.7), cream);
  tail.position.set(0, 1.7, -1.7); tail.rotation.x = -2.0; g.add(tail);
  return g; // 7 mesh
}

// 折纸鸮：锥头人身 + 奶白腹 + 双眼 + 金喙 + 栖枝（7 mesh）
export function foldOwl(opt = {}) {
  const g = group();
  const brown = '#8a6a48', cream = '#efe3c8', gold = '#d9a04a';
  const body = fm(taperedBox(1.6, 1.4, 1.1, 0.95, 2.1), brown); body.position.y = 1.7; g.add(body);
  const head = fm(pyramidFold(1.5, 1.3, 0.95), brown); head.position.y = 3.5; g.add(head);
  const belly = fm(boxFold(1.0, 1.3, 0.16), cream); belly.position.set(0, 2.0, 0.66); g.add(belly);
  const eyeGeo = boxFold(0.32, 0.32, 0.1);
  const y1 = fm(eyeGeo, '#f6ead2'); y1.position.set(-0.3, 3.55, 0.62); g.add(y1);
  const y2 = fm(eyeGeo, '#f6ead2'); y2.position.set(0.3, 3.55, 0.62); g.add(y2);
  const beak = fm(pyramidFold(0.24, 0.24, 0.3), gold);
  beak.position.set(0, 3.3, 0.66); beak.rotation.x = Math.PI; g.add(beak);
  const branch = fm(boxFold(0.32, 0.32, 3.4), '#5f4630'); branch.position.set(0, 0.55, 0); g.add(branch);
  return g; // 7 mesh
}

// 蘑菇簇：三朵大小错落，棱柱柄 + 红褐锥盖（6 mesh）
export function foldMushroomCluster(opt = {}) {
  const g = group();
  const stemGeo = cylFold(0.28, 0.34, 1.1, 6);
  const capGeo = pyramidFold(1.1, 1.1, 0.7);
  [[0, 0, 1, '#b5532c'], [1.4, 0.5, 0.8, '#c96a3a'], [-1.3, 0.7, 0.65, '#a8542f']]
    .forEach(([x, z, sc, col]) => {
      const st = fm(stemGeo, '#efe3c8'); st.position.set(x, 0.55 * sc, z); st.scale.setScalar(sc); g.add(st);
      const cap = fm(capGeo, col); cap.position.set(x, 1.05 * sc + 0.1, z); cap.scale.setScalar(sc); g.add(cap);
    });
  return g; // 6 mesh
}

// 发光花簇：三根细茎 + 三色自发光锥瓣（6 mesh）
export function foldFlowerCluster(opt = {}) {
  const g = group();
  const stemGeo = boxFold(0.12, 1.5, 0.12);
  const cols = ['#e8b4d0', '#f0e6a0', '#d8b4ef'];
  [[0, 0, 1], [1.2, 0.4, 0.8], [-1.1, 0.6, 0.65]].forEach(([x, z, sc], i) => {
    const st = fm(stemGeo, '#4a6b3a'); st.position.set(x, 0.75 * sc, z); st.scale.y = sc; g.add(st);
    const bl = fm(pyramidFold(0.7, 0.7, 0.8), cols[i], { emissive: 0x3a2a40, emissiveIntensity: 0.6 });
    bl.position.set(x, 1.5 * sc + 0.2, z); g.add(bl);
  });
  return g; // 6 mesh
}

// 瀑布崖：宽薄折岩崖壁 + 贴面半透明水幕（主幕+细流）+ 崖脚两护岩 + 崖底浅潭（6 mesh）
// 朝向约定：本地 +Z 为水幕正面（顺河下游），本地 X 横跨河道；yaw=河流向角时恰横截河谷
export function foldWaterfallCliff(opt = {}) {
  const g = group();
  const rockC = opt.rock ? '#ffffff' : '#7e8a80';
  const rockOpt = opt.rock ? { map: opt.rock } : {};
  const cliff = fm(taperedBox(7, 2.6, 5, 1.7, 9), rockC, rockOpt); g.add(cliff);
  const waterOpt = { transparent: true, opacity: 0.82, emissive: 0x1a3a48, emissiveIntensity: 0.55 };
  const w1 = fm(boxFold(3.4, 7.4, 0.3), '#cfe8f4', waterOpt); w1.position.set(-0.4, 4.5, 1.18); g.add(w1);
  const w2 = fm(boxFold(1.1, 6.2, 0.26), '#e6f4fa', waterOpt); w2.position.set(1.5, 3.9, 1.22); g.add(w2);
  const bl = fm(taperedBox(1.8, 2, 1.1, 1.3, 2.6), rockC, rockOpt); bl.position.set(-3.1, 0, 0.9); g.add(bl);
  const br = fm(taperedBox(1.8, 2, 1.1, 1.3, 2.6), rockC, rockOpt); br.position.set(3.1, 0, 0.9); g.add(br);
  const pool = fm(boxFold(5.6, 0.3, 3.2), '#bfe0ee',
    { transparent: true, opacity: 0.62, emissive: 0x183038, emissiveIntensity: 0.4 });
  pool.position.set(0, 0.22, 2.0); g.add(pool);
  return g; // 6 mesh
}

// ---------------- 精灵森林扩展件（3-5 mesh，opt.leaf/bark/rock 注入印刷、纯色回退；发光件 emissive） ----------------
// 荧光蝶：盒身 + 双发光翅 pivot + 触须，animate 扇翅（4 mesh）
export function foldButterfly(opt = {}) {
  const g = group();
  const glow = { emissive: 0x2a6a78, emissiveIntensity: 0.9 };
  const body = fm(boxFold(0.18, 0.9, 0.3), '#3a4a52');
  body.position.y = 1.6; g.add(body);
  const wingGeo = boxFold(1.3, 1.0, 0.06);
  const mk = (sx) => {
    const p = group(); p.position.set(sx * 0.12, 1.8, 0);
    const w = fm(wingGeo, sx > 0 ? '#7fd4c4' : '#b48fd0', glow);
    w.position.x = sx * 0.7; p.add(w); g.add(p); return p;
  };
  const wL = mk(-1), wR = mk(1);
  const ant = fm(boxFold(0.08, 0.4, 0.08), '#3a4a52');
  ant.position.y = 2.25; g.add(ant);
  g.userData.animate = (t) => { const f = Math.sin(t * 6) * 0.5; wL.rotation.z = f; wR.rotation.z = -f; };
  return g; // 4 mesh
}

// 荧光立石：长高立石 + 发光符文面 + 两块座石（4 mesh）
export function foldGlowShrine(opt = {}) {
  const g = group();
  const rk = opt.rock ? { map: opt.rock } : {};
  const stone = fm(taperedBox(1.8, 1.4, 1.3, 1.0, 4.2), opt.rock ? '#ffffff' : '#8a9a8c', rk);
  stone.position.y = 0.4; g.add(stone);
  const rune = fm(boxFold(0.9, 1.6, 0.1), '#9fe8d8', { emissive: 0x2a8a78, emissiveIntensity: 1.0 });
  rune.position.set(0, 2.6, 0.72); g.add(rune);
  const bGeo = taperedBox(0.9, 0.9, 0.5, 0.5, 0.9);
  for (const sx of [-1.3, 1.3]) {
    const b = fm(bGeo, '#7e8a80', rk); b.position.set(sx, 0, 0.3); g.add(b);
  }
  return g; // 4 mesh
}

// 林间秋千：横枝 + 两藤绳 + 座板（4 mesh）
export function foldSwing(opt = {}) {
  const g = group();
  const wd = opt.bark ? { map: opt.bark } : {};
  const wood = opt.bark ? '#ffffff' : '#6b4a2f';
  const branch = fm(boxFold(4.6, 0.3, 0.3), wood, wd);
  branch.position.y = 4.4; g.add(branch);
  const vineGeo = boxFold(0.1, 3.4, 0.1);
  for (const sx of [-1.2, 1.2]) {
    const v = fm(vineGeo, '#5d8048'); v.position.set(sx, 2.6, 0); g.add(v);
  }
  const seat = fm(boxFold(3.0, 0.18, 0.9), wood, wd);
  seat.position.y = 0.85; g.add(seat);
  return g; // 4 mesh
}

// 莲池：透明浅水面 + 三片莲叶（4 mesh）
export function foldLilyPond(opt = {}) {
  const g = group();
  const water = fm(boxFold(4.4, 0.25, 3.4), '#bfe0ee',
    { transparent: true, opacity: 0.7, emissive: 0x183038, emissiveIntensity: 0.4 });
  water.position.y = 0.2; g.add(water);
  const padGeo = cylFold(0.7, 0.7, 0.08, 8);
  [[-1.1, 0.6], [0.8, -0.5], [1.2, 0.8]].forEach((p, i) => {
    const pad = fm(padGeo, i ? '#5d8048' : '#4a6b3a');
    pad.position.set(p[0], 0.38, p[1]); g.add(pad);
  });
  return g; // 4 mesh
}

// 精灵灯柱：弯柱 + 绿荧吊灯（区别于人类暖光 foldLamp，4 mesh）
export function foldLanternPost(opt = {}) {
  const g = group();
  const wd = opt.bark ? { map: opt.bark } : {};
  const wood = opt.bark ? '#ffffff' : '#5a4632';
  const post = fm(taperedBox(0.34, 0.34, 0.24, 0.24, 4.6), wood, wd);
  g.add(post);
  const arm = fm(boxFold(1.5, 0.18, 0.18), wood, wd);
  arm.position.set(0.66, 4.5, 0); arm.rotation.z = 0.25; g.add(arm);
  const lamp = fm(boxFold(0.8, 1.0, 0.8), '#bfe8c8', { emissive: 0x4aff8a, emissiveIntensity: 0.85 });
  lamp.position.set(1.35, 4.0, 0); g.add(lamp);
  const cap = fm(pyramidFold(1.0, 1.0, 0.45), '#4a3526');
  cap.position.set(1.35, 4.55, 0); g.add(cap);
  return g; // 4 mesh
}

// 德鲁伊石坛：石桌板 + 两桩 + 发光供品（4 mesh）
export function foldDruidAltar(opt = {}) {
  const g = group();
  const rk = opt.rock ? { map: opt.rock } : {};
  const stone = opt.rock ? '#ffffff' : '#8a9a8c';
  const top = fm(boxFold(3.4, 0.4, 2.0), stone, rk);
  top.position.y = 2.2; g.add(top);
  const legGeo = taperedBox(0.7, 0.8, 0.55, 0.65, 2.2);
  for (const sx of [-1.2, 1.2]) {
    const l = fm(legGeo, stone, rk); l.position.set(sx, 1.1, 0); g.add(l);
  }
  const offer = fm(pyramidFold(0.8, 0.8, 1.0), '#b48fd0', { emissive: 0x3a2a58, emissiveIntensity: 0.8 });
  offer.position.set(0, 2.4, 0); g.add(offer);
  return g; // 4 mesh
}

// 绿篱：三段修剪叶墙连成一道矮篱（3 mesh）
export function foldHedge(opt = {}) {
  const g = group();
  const lo = opt.leaf ? { map: opt.leaf } : {};
  const segGeo = boxFold(2.2, 1.6, 1.4);
  for (let i = 0; i < 3; i++) {
    const s = fm(segGeo, opt.leaf ? '#ffffff' : ['#3d5a30', '#4a6b3a', '#5d8048'][i], lo);
    s.position.set((i - 1) * 2.0, 0.8, 0); g.add(s);
  }
  return g; // 3 mesh
}

// 折纸兔：盒身 + 头 + 两只长耳 + 白尾（5 mesh）
export function foldRabbit(opt = {}) {
  const g = group();
  const fur = '#c9c2b4';
  const body = fm(taperedBox(1.1, 1.6, 0.85, 1.2, 1.2), fur);
  body.position.y = 0.7; g.add(body);
  const head = fm(boxFold(0.7, 0.7, 0.7), fur);
  head.position.set(0, 1.7, 0.7); g.add(head);
  const earGeo = boxFold(0.16, 0.9, 0.12);
  for (const sx of [-0.16, 0.16]) {
    const e = fm(earGeo, fur); e.position.set(sx, 2.4, 0.7); g.add(e);
  }
  const tail = fm(pyramidFold(0.4, 0.4, 0.4), '#f0ece2');
  tail.position.set(0, 1.0, -0.85); g.add(tail);
  return g; // 5 mesh
}

// ---------------- 恶魔焦土词汇（参 cankao/04：发光火山/黑曜石尖塔/枯树/骨堆/祭坛） ----------------
const LAVA = 0xff5a10;
const scorchM = (geo, opt) => fm(geo, opt.scorch ? '#ffffff' : '#3a2640', opt.scorch ? { map: opt.scorch } : {});

// 火山：收分火山体 + 侧盾岩 + 火山口沿 + 发光熔岩湖 + 顺坡熔岩流（5 mesh；烟/火星由 regions 配 emitter）
export function foldVolcano(opt = {}) {
  const g = group();
  const body = scorchM(taperedBox(10, 10, 4.5, 4.5, 9), opt); g.add(body);
  const butt = scorchM(taperedBox(3.2, 3.2, 1.6, 1.6, 3.6), opt);
  butt.position.set(-4.4, 0, 1.2); butt.rotation.y = 0.5; g.add(butt);
  const rim = fm(boxFold(5, 0.9, 5), '#241428'); rim.position.y = 8.5; g.add(rim);
  const lake = fm(boxFold(3.8, 0.5, 3.8), '#ff7a20', { emissive: LAVA, emissiveIntensity: 1.1 });
  lake.position.y = 8.75; g.add(lake);
  const flow = fm(boxFold(1.2, 5.2, 0.35), '#ff6a1a', { emissive: LAVA, emissiveIntensity: 0.95 });
  flow.position.set(0.8, 4.2, 3.4); flow.rotation.x = 0.58; g.add(flow);
  return g; // 5 mesh
}

// 黑曜石尖塔：低基座 + 三支近黑折晶（其中一支带熔岩红光裂纹），variant 改高低错落（4 mesh）
export function foldObsidianSpire(variant = 0, opt = {}) {
  const g = group();
  const v = ((variant % 2) + 2) % 2;
  const obs = (geo) => fm(geo, opt.obsidian ? '#ffffff' : '#221a2c', opt.obsidian ? { map: opt.obsidian } : {});
  const base = obs(taperedBox(3.4, 3.4, 2, 2, 1.8)); g.add(base);
  const s1 = obs(pyramidFold(1.7, 1.7, v ? 5.5 : 6.5)); s1.position.set(-0.8, 1.4, 0); g.add(s1);
  const s2 = obs(pyramidFold(1.3, 1.3, 4.2)); s2.position.set(1.0, 1.4, 0.5); g.add(s2);
  const crack = fm(pyramidFold(1.0, 1.0, 3.2), '#3a2050', { emissive: 0xff2a10, emissiveIntensity: 0.85 });
  crack.position.set(0.2, 1.4, -0.9); g.add(crack);
  return g; // 4 mesh
}

// 枯树：微倾主干 + 四支无叶虬枝（素色，细枝不浪费印刷）（5 mesh）
export function foldDeadTree() {
  const g = group();
  const wood = '#3a2a30';
  const trunk = fm(taperedBox(1.1, 1.1, 0.6, 0.6, 6), wood);
  trunk.rotation.z = 0.08; g.add(trunk);
  const b1 = fm(boxFold(0.4, 3.4, 0.4), wood); b1.position.set(1.1, 4.6, 0); b1.rotation.z = -0.9; g.add(b1);
  const b2 = fm(boxFold(0.36, 3, 0.36), wood); b2.position.set(-1.0, 5.2, 0.3); b2.rotation.z = 0.95; g.add(b2);
  const b3 = fm(boxFold(0.32, 2.6, 0.32), wood); b3.position.set(0.4, 5.8, -0.6); b3.rotation.x = 0.8; g.add(b3);
  const b4 = fm(boxFold(0.3, 2.2, 0.3), wood); b4.position.set(-0.5, 4.2, -0.8); b4.rotation.x = -0.7; g.add(b4);
  return g; // 5 mesh
}

// 骨堆：奶白折纸骷髅（暗眼条）+ 三根交错骸骨（5 mesh）
export function foldBonePile() {
  const g = group();
  const bone = '#e6ddc8';
  const skull = fm(boxFold(1.1, 1.0, 1.0), bone); skull.position.set(0.4, 0.7, 0.3); g.add(skull);
  const eyes = fm(boxFold(0.72, 0.24, 0.12), '#2a2230'); eyes.position.set(0.4, 0.78, 0.82); g.add(eyes);
  const boneGeo = cylFold(0.17, 0.17, 2.4, 6);
  const f1 = fm(boneGeo, bone); f1.position.set(-0.9, 0.3, 0.2); f1.rotation.z = Math.PI / 2; f1.rotation.y = 0.4; g.add(f1);
  const f2 = fm(boneGeo, bone); f2.position.set(-0.6, 0.28, -0.7); f2.rotation.x = Math.PI / 2; f2.rotation.z = 0.3; g.add(f2);
  const f3 = fm(boneGeo, bone); f3.position.set(1.3, 0.26, -0.5); f3.rotation.z = Math.PI / 2; f3.rotation.y = -0.5; g.add(f3);
  return g; // 5 mesh
}

// 恶魔祭坛：石台 + 顶板 + 发光符文锥 + 两支骨角（5 mesh）
export function foldAltar(opt = {}) {
  const g = group();
  const base = scorchM(taperedBox(4, 4, 3.4, 3.4, 2.4), opt); g.add(base);
  const slab = fm(boxFold(3.6, 0.6, 3.6), '#2c1c34'); slab.position.y = 2.5; g.add(slab);
  const rune = fm(pyramidFold(1.3, 1.3, 1.3), '#ff5a20', { emissive: LAVA, emissiveIntensity: 1.0 });
  rune.position.y = 3.4; g.add(rune);
  const hornGeo = pyramidFold(0.5, 0.5, 1.4);
  const h1 = fm(hornGeo, '#e6ddc8'); h1.position.set(-1.4, 3.4, 1.2); g.add(h1);
  const h2 = fm(hornGeo, '#e6ddc8'); h2.position.set(1.4, 3.4, 1.2); g.add(h2);
  return g; // 5 mesh
}

// 恶魔领主：有翼有角大体型 BOSS，暗紫折甲 + 骨角 + 熔岩眼 + 双蝠翼（7 mesh；尺寸由 hingeGroup 放大）
export function foldDemonLord(opt = {}) {
  const g = group();
  const armor = '#3a2350', dark = '#241428', bone = '#e6ddc8';
  const torso = fm(taperedBox(2.2, 1.7, 1.5, 1.2, 2.6), armor); torso.position.y = 1.7; g.add(torso);
  const head = fm(boxFold(1.0, 1.0, 1.0), armor); head.position.y = 4.6; g.add(head);
  const hornGeo = pyramidFold(0.34, 0.34, 1.1);
  const h1 = fm(hornGeo, bone); h1.position.set(-0.32, 5.2, 0); h1.rotation.z = 0.25; g.add(h1);
  const h2 = fm(hornGeo, bone); h2.position.set(0.32, 5.2, 0); h2.rotation.z = -0.25; g.add(h2);
  const wingGeo = boxFold(0.18, 3.0, 2.6);
  const w1 = fm(wingGeo, dark); w1.position.set(-1.7, 3.4, -0.3); w1.rotation.z = 0.5; g.add(w1);
  const w2 = fm(wingGeo, dark); w2.position.set(1.7, 3.4, -0.3); w2.rotation.z = -0.5; g.add(w2);
  const eyes = fm(boxFold(0.66, 0.18, 0.12), '#ff7a20', { emissive: LAVA, emissiveIntensity: 1.2 });
  eyes.position.set(0, 4.7, 0.52); g.add(eyes);
  return g; // 7 mesh
}

// 立骷髅：骨白折纸骨架（颅 + 暗眼 + 肋骨腔 + 四肢），7 mesh
export function foldSkeleton(opt = {}) {
  const g = group();
  const bone = '#e6ddc8', dark = '#2a2230';
  const skull = fm(boxFold(0.95, 0.95, 0.95), bone); skull.position.y = 3.5; g.add(skull);
  const eyes = fm(boxFold(0.6, 0.22, 0.12), dark); eyes.position.set(0, 3.6, 0.48); g.add(eyes);
  const ribs = fm(taperedBox(1.2, 0.9, 0.9, 0.7, 1.7), bone); ribs.position.y = 1.7; g.add(ribs);
  const legGeo = boxFold(0.26, 1.6, 0.26);
  const l1 = fm(legGeo, bone); l1.position.set(-0.26, 0.8, 0); g.add(l1);
  const l2 = fm(legGeo, bone); l2.position.set(0.26, 0.8, 0); g.add(l2);
  const armGeo = boxFold(0.22, 1.5, 0.22);
  const a1 = fm(armGeo, bone); a1.position.set(-0.85, 2.6, 0); a1.rotation.z = 0.18; g.add(a1);
  const a2 = fm(armGeo, bone); a2.position.set(0.85, 2.6, 0); a2.rotation.z = -0.18; g.add(a2);
  return g; // 7 mesh
}

// 熔岩焦岩：两块焦黑折岩 + 一道发光熔岩裂（3 mesh）
export function foldLavaRock(opt = {}) {
  const g = group();
  const r1 = scorchM(taperedBox(2.6, 2.4, 1.6, 1.5, 2.2), opt); g.add(r1);
  const r2 = scorchM(taperedBox(1.5, 1.4, 0.9, 0.8, 1.3), opt);
  r2.position.set(1.5, 0, 0.6); r2.rotation.y = 0.6; g.add(r2);
  const crack = fm(boxFold(0.4, 1.7, 0.16), '#ff6a1a', { emissive: LAVA, emissiveIntensity: 1.0 });
  crack.position.set(-0.2, 1.1, 1.05); crack.rotation.x = -0.2; g.add(crack);
  return g; // 3 mesh
}

// 魂灵图腾：焦木柱 + 柱顶骷髅 + 幽紫魂火 + 两块镇石（5 mesh）
export function foldSoulTotem(opt = {}) {
  const g = group();
  const bone = '#e6ddc8';
  const post = scorchM(taperedBox(0.9, 0.9, 0.6, 0.6, 4.4), opt); g.add(post);
  const skull = fm(boxFold(0.9, 0.85, 0.9), bone); skull.position.y = 4.85; g.add(skull);
  const soul = fm(pyramidFold(0.5, 0.5, 0.9), '#b47aff', { emissive: 0x8a3aff, emissiveIntensity: 1.1 });
  soul.position.y = 5.6; g.add(soul);
  const stoneGeo = taperedBox(0.8, 0.7, 0.6, 0.5, 0.6);
  const s1 = scorchM(stoneGeo, opt); s1.position.set(-0.85, 0, 0.2); g.add(s1);
  const s2 = scorchM(stoneGeo, opt); s2.position.set(0.85, 0, -0.2); g.add(s2);
  return g; // 5 mesh
}

// 荆棘团：暗褐核团 + 四向尖刺虬枝（5 mesh）
export function foldThornBramble(opt = {}) {
  const g = group();
  const wood = '#33222b';
  const core = fm(taperedBox(1.8, 1.7, 1.2, 1.1, 1.3), wood); core.position.y = 0.6; g.add(core);
  const thornGeo = boxFold(0.22, 2.6, 0.22);
  const t1 = fm(thornGeo, wood); t1.position.set(1.0, 1.4, 0); t1.rotation.z = -0.9; g.add(t1);
  const t2 = fm(thornGeo, wood); t2.position.set(-1.0, 1.4, 0.2); t2.rotation.z = 0.95; g.add(t2);
  const t3 = fm(thornGeo, wood); t3.position.set(0.3, 1.5, 1.0); t3.rotation.x = 0.9; g.add(t3);
  const t4 = fm(thornGeo, wood); t4.position.set(-0.3, 1.5, -1.0); t4.rotation.x = -0.9; g.add(t4);
  return g; // 5 mesh
}

// 地狱门：双焦柱 + 门楣 + 发光熔岩门帘（4 mesh；通往焦土深处）
export function foldHellgate(opt = {}) {
  const g = group();
  const pillarGeo = taperedBox(1.1, 1.1, 0.8, 0.8, 6.2);
  const p1 = scorchM(pillarGeo, opt); p1.position.set(-2.3, 0, 0); g.add(p1);
  const p2 = scorchM(pillarGeo, opt); p2.position.set(2.3, 0, 0); g.add(p2);
  const lintel = scorchM(boxFold(5.8, 0.9, 1.2), opt); lintel.position.set(0, 6.0, 0); g.add(lintel);
  const gate = fm(boxFold(3.4, 4.6, 0.18), '#ff5a20', { emissive: LAVA, emissiveIntensity: 1.05 });
  gate.position.set(0, 2.7, 0); g.add(gate);
  return g; // 4 mesh
}

// 骨栏囚笼：暗黑底座/顶框 + 四根骨白立柱（6 mesh）
export function foldBoneCage(opt = {}) {
  const g = group();
  const bone = '#e6ddc8', dark = '#2a1c30';
  const base = fm(boxFold(2.6, 0.4, 2.6), dark); base.position.y = 0.2; g.add(base);
  const top = fm(boxFold(2.6, 0.3, 2.6), dark); top.position.y = 3.3; g.add(top);
  const barGeo = boxFold(0.22, 3.0, 0.22);
  [[-1.05, -1.05], [1.05, -1.05], [1.05, 1.05], [-1.05, 1.05]].forEach(([x, z]) => {
    const b = fm(barGeo, bone); b.position.set(x, 1.7, z); g.add(b);
  });
  return g; // 6 mesh
}

// 烧桩：焦黑折桩 + 炭化截面 + 三条露根（5 mesh）
export function foldScorchedStump(opt = {}) {
  const g = group();
  const stump = scorchM(taperedBox(1.5, 1.5, 1.1, 1.1, 2.4), opt); g.add(stump);
  const cut = fm(boxFold(1.1, 0.18, 1.1), '#1c1216'); cut.position.y = 2.45; g.add(cut);
  const rootGeo = boxFold(0.3, 1.4, 0.3);
  const r1 = scorchM(rootGeo, opt); r1.position.set(0.9, 0.4, 0.4); r1.rotation.z = -1.1; g.add(r1);
  const r2 = scorchM(rootGeo, opt); r2.position.set(-0.9, 0.4, 0.2); r2.rotation.z = 1.1; g.add(r2);
  const r3 = scorchM(rootGeo, opt); r3.position.set(0.1, 0.4, -0.95); r3.rotation.x = 1.1; g.add(r3);
  return g; // 5 mesh
}

// 喷火口：焦岩喷口 + 高耸发光火柱 + 两块围岩（4 mesh；火星由 regions 配 emitter）
export function foldFireGeyser(opt = {}) {
  const g = group();
  const base = scorchM(taperedBox(3.0, 2.8, 1.7, 1.6, 1.6), opt); g.add(base);
  const flame = fm(pyramidFold(1.3, 1.3, 4.4), '#ff7a20', { emissive: LAVA, emissiveIntensity: 1.25 });
  flame.position.y = 1.4; g.add(flame);
  const rimGeo = taperedBox(0.8, 0.7, 0.6, 0.5, 0.7);
  const r1 = scorchM(rimGeo, opt); r1.position.set(1.7, 0, 0.3); g.add(r1);
  const r2 = scorchM(rimGeo, opt); r2.position.set(-1.6, 0, -0.3); g.add(r2);
  return g; // 4 mesh
}

// 折纸狼（恶魔区深色 warg / 巨龙区白色苔原狼，opt.coat 换色）：盒身 + 头 + 双耳 + 并腿 + 长尾（7 mesh）
export function foldWolf(opt = {}) {
  const g = group();
  const coat = opt.coat || '#46404b', dark = opt.dark || '#2c2630';
  const body = fm(boxFold(1.1, 1.1, 2.5), coat); body.position.y = 1.7; g.add(body);
  const head = fm(boxFold(1.0, 1.0, 1.05), coat); head.position.set(0, 2.6, 1.4); g.add(head);
  const earGeo = pyramidFold(0.36, 0.36, 0.55);
  const e1 = fm(earGeo, dark); e1.position.set(-0.3, 3.25, 1.4); g.add(e1);
  const e2 = fm(earGeo, dark); e2.position.set(0.3, 3.25, 1.4); g.add(e2);
  const legF = fm(boxFold(0.95, 1.3, 0.3), dark); legF.position.set(0, 0.65, 0.8); g.add(legF);
  const legB = fm(boxFold(0.95, 1.3, 0.3), dark); legB.position.set(0, 0.65, -0.8); g.add(legB);
  const tail = fm(pyramidFold(0.6, 0.6, 1.9), coat);
  tail.position.set(0, 2.0, -1.9); tail.rotation.x = -2.1; g.add(tail);
  return g; // 7 mesh
}

// ---------------- 巨龙兽人高地词汇（参 cankao/05：雪峰/针叶松/兽皮帐/哨塔/战旗/篝火） ----------------
const SNOW = '#eceef2';
const orcRock = (geo, opt) => fm(geo, opt.rock ? '#ffffff' : '#6f6a66', opt.rock ? { map: opt.rock } : {});
const orcWood = (geo, opt) => fm(geo, opt.wood ? '#ffffff' : '#5a4632', opt.wood ? { map: opt.wood } : {});
const orcHide = (geo, opt) => fm(geo, opt.hide ? '#ffffff' : '#7a6a52', opt.hide ? { map: opt.hide } : {});
const pineLeaf = (geo, opt, i) =>
  fm(geo, opt.leaf ? '#ffffff' : ['#33452c', '#3d5233', '#475e3a'][i % 3], opt.leaf ? { map: opt.leaf } : {});

// 雪峰：灰蓝岩身 + 白雪锥帽 + 侧盾岩；variant 1 加一座带雪帽的次峰（3 / 5 mesh）
export function foldSnowPeak(variant = 0, opt = {}) {
  const g = group();
  g.add(orcRock(taperedBox(8, 8, 3.2, 3.2, 8), opt));
  const snow = fm(pyramidFold(3.6, 3.6, 2.6), SNOW); snow.position.y = 7.4; g.add(snow);
  const butt = orcRock(taperedBox(3, 3, 1.3, 1.3, 3.4), opt);
  butt.position.set(-3.6, 0, 1); butt.rotation.y = 0.5; g.add(butt);
  if (((variant % 2) + 2) % 2 === 1) {
    const p2 = orcRock(pyramidFold(2.4, 2.4, 3.2), opt);
    p2.position.set(2.6, 4.6, -0.8); g.add(p2);
    const s2 = fm(pyramidFold(1.6, 1.6, 1.4), SNOW);
    s2.position.set(2.6, 7.0, -0.8); g.add(s2);
  }
  return g; // 3-5 mesh
}

// 针叶松：粗短树干 + 三层递减深绿棱锥（4 mesh）
export function foldPine(opt = {}) {
  const g = group();
  g.add(orcWood(taperedBox(0.7, 0.7, 0.45, 0.45, 2.2), opt));
  [[4.4, 2.4, 1.6], [3.4, 2.2, 3.0], [2.4, 2.0, 4.2]].forEach(([w, h, y], i) => {
    const t = pineLeaf(pyramidFold(w, w, h), opt, i); t.position.y = y; g.add(t);
  });
  return g; // 4 mesh
}

// 兽皮帐篷：四棱锥皮帐 + 黑洞门 + 穿出尖顶的支撑杆（3 mesh）
export function foldTent(opt = {}) {
  const g = group();
  g.add(orcHide(pyramidFold(5, 5.4, 3.6), opt));
  const door = fm(boxFold(1.5, 2.0, 0.2), '#241a16'); door.position.set(0, 1.0, 2.55); g.add(door);
  const pole = orcWood(boxFold(0.22, 4.4, 0.22), opt); pole.position.set(0, 1.8, 0); g.add(pole);
  return g; // 3 mesh
}

// 兽人哨塔：收分支架 + 木台 + 锥顶 + 顶杆小旗（5 mesh）
export function foldWatchTower(opt = {}) {
  const g = group();
  g.add(orcWood(taperedBox(3.4, 3.4, 2.4, 2.4, 5), opt));
  const deck = orcWood(boxFold(3.6, 0.5, 3.6), opt); deck.position.y = 5.0; g.add(deck);
  const roof = fm(pyramidFold(4.0, 4.0, 1.8), '#5a3a2e'); roof.position.y = 5.2; g.add(roof);
  const pole = orcWood(boxFold(0.18, 2.0, 0.18), opt); pole.position.set(1.2, 6.6, 0); g.add(pole);
  const flag = fm(boxFold(1.0, 0.7, 0.1), '#8a2a24'); flag.position.set(1.7, 7.0, 0); g.add(flag);
  return g; // 5 mesh
}

// 战旗：高旗杆 + 横臂 + 垂挂旗布（布缓摆）（3 mesh）
export function foldBanner(opt = {}) {
  const g = group();
  g.add(orcWood(taperedBox(0.22, 0.22, 0.16, 0.16, 5.2), opt));
  const bar = orcWood(boxFold(1.8, 0.16, 0.16), opt); bar.position.set(0.5, 4.9, 0); g.add(bar);
  const cloth = fm(boxFold(1.4, 2.0, 0.08), opt.hide ? '#ffffff' : '#7a2e26', opt.hide ? { map: opt.hide } : {});
  cloth.position.set(0.6, 3.8, 0); g.add(cloth);
  g.userData.animate = (t) => { cloth.rotation.y = Math.sin(t * 1.8) * 0.18; };
  return g; // 3 mesh
}

// 篝火：交叉薪木 + 发光火锥 + 两块围石（5 mesh；烟由 regions 配 emitter）
export function foldCampfire(opt = {}) {
  const g = group();
  const logGeo = boxFold(2.4, 0.35, 0.4);
  const l1 = orcWood(logGeo, opt); l1.position.y = 0.3; l1.rotation.y = 0.5; g.add(l1);
  const l2 = orcWood(logGeo, opt); l2.position.y = 0.3; l2.rotation.y = -0.7; g.add(l2);
  const flame = fm(pyramidFold(1.1, 1.1, 1.8), '#ff7a20', { emissive: 0xff5a10, emissiveIntensity: 1.2 });
  flame.position.y = 0.5; g.add(flame);
  const stoneGeo = taperedBox(0.7, 0.7, 0.5, 0.5, 0.5);
  [[1.3, 0], [-1.3, 0.4]].forEach(([sx, rz]) => {
    const s = orcRock(stoneGeo, opt); s.position.set(sx, 0, rz); g.add(s);
  });
  return g; // 5 mesh
}

// 尖木栅墙：五根削尖木桩 + 一道横栏（6 mesh），兽人营地围栏
export function foldPalisade(opt = {}) {
  const g = group();
  const stakeGeo = taperedBox(0.55, 0.55, 0.28, 0.28, 3.2);
  for (let i = 0; i < 5; i++) {
    const s = orcWood(stakeGeo, opt); s.position.set((i - 2) * 0.7, 0, 0); g.add(s);
  }
  const rail = orcWood(boxFold(3.8, 0.28, 0.24), opt); rail.position.set(0, 1.4, 0.3); g.add(rail);
  return g; // 6 mesh
}

// 重装酋长：折甲躯干 + 头 + 双肩甲 + 并腿 + 战斧（柄+斧刃），大体型由 hingeGroup 放大（7 mesh）
export function foldChampion(opt = {}) {
  const g = group();
  const iron = '#5b5f66', skin = '#7a8a5a';
  const torso = fm(taperedBox(2.3, 1.8, 1.6, 1.3, 2.8), iron); torso.position.y = 1.8; g.add(torso);
  const head = fm(boxFold(1.0, 1.0, 1.0), skin); head.position.y = 5.0; g.add(head);
  const padGeo = pyramidFold(0.8, 0.8, 0.7);
  const p1 = fm(padGeo, iron); p1.position.set(-1.3, 4.0, 0); g.add(p1);
  const p2 = fm(padGeo, iron); p2.position.set(1.3, 4.0, 0); g.add(p2);
  const legs = fm(boxFold(1.6, 1.8, 1.0), '#3d3a36'); legs.position.y = 0.9; g.add(legs);
  const handle = orcWood(boxFold(0.22, 3.6, 0.22), opt); handle.position.set(1.7, 2.6, 0.3); handle.rotation.z = -0.2; g.add(handle);
  const blade = fm(pyramidFold(0.9, 0.5, 1.1), '#8a8f96'); blade.position.set(1.95, 4.4, 0.3); g.add(blade);
  return g; // 7 mesh
}

// 兵器架：双柱 + 横梁 + 剑/斧/矛三件兵器（7 mesh）
export function foldWeaponRack(opt = {}) {
  const g = group();
  const postGeo = boxFold(0.26, 3.4, 0.26);
  const p1 = orcWood(postGeo, opt); p1.position.set(-1.6, 1.7, 0); g.add(p1);
  const p2 = orcWood(postGeo, opt); p2.position.set(1.6, 1.7, 0); g.add(p2);
  const beam = orcWood(boxFold(3.6, 0.26, 0.26), opt); beam.position.set(0, 3.1, 0); g.add(beam);
  const steel = '#8a8f96';
  const sword = fm(boxFold(0.16, 2.0, 0.16), steel); sword.position.set(-1.0, 1.9, 0.1); g.add(sword);
  const axeH = orcWood(boxFold(0.16, 2.0, 0.16), opt); axeH.position.set(0, 1.9, 0.1); g.add(axeH);
  const axeB = fm(pyramidFold(0.6, 0.4, 0.7), steel); axeB.position.set(0.25, 2.8, 0.1); g.add(axeB);
  const spear = fm(pyramidFold(0.3, 0.3, 0.8), steel); spear.position.set(1.0, 2.7, 0.1); g.add(spear);
  return g; // 7 mesh
}

// 猎肉架：双柱 + 横杠 + 两条垂挂兽皮/肉条（5 mesh）
export function foldMeatRack(opt = {}) {
  const g = group();
  const postGeo = boxFold(0.26, 3.2, 0.26);
  const p1 = orcWood(postGeo, opt); p1.position.set(-1.5, 1.6, 0); g.add(p1);
  const p2 = orcWood(postGeo, opt); p2.position.set(1.5, 1.6, 0); g.add(p2);
  const bar = orcWood(boxFold(3.4, 0.22, 0.22), opt); bar.position.set(0, 3.0, 0); g.add(bar);
  const meatGeo = boxFold(0.7, 1.5, 0.18);
  const m1 = orcHide(meatGeo, opt); m1.position.set(-0.7, 2.0, 0.05); g.add(m1);
  const m2 = orcHide(meatGeo, opt); m2.position.set(0.7, 2.0, 0.05); g.add(m2);
  return g; // 5 mesh
}

// 图腾柱：底座 + 三段递减雕刻面 + 顶部锐喙（5 mesh）
export function foldTotemPole(opt = {}) {
  const g = group();
  const base = orcWood(taperedBox(1.4, 1.4, 1.1, 1.1, 1.2), opt); g.add(base);
  const segGeo = boxFold(1.0, 1.1, 1.0);
  const c1 = orcHide(segGeo, opt); c1.position.y = 1.75; g.add(c1);
  const c2 = orcHide(segGeo, opt); c2.position.y = 2.85; c2.scale.setScalar(0.85); g.add(c2);
  const c3 = orcHide(segGeo, opt); c3.position.y = 3.8; c3.scale.setScalar(0.7); g.add(c3);
  const beak = fm(pyramidFold(0.6, 0.6, 0.8), '#7a2e26'); beak.position.y = 4.7; g.add(beak);
  return g; // 5 mesh
}

// 雪橇：双橇轨 + 台板 + 靠背（4 mesh）
export function foldSled(opt = {}) {
  const g = group();
  const runnerGeo = boxFold(0.26, 0.26, 4.2);
  const r1 = orcWood(runnerGeo, opt); r1.position.set(-0.9, 0.35, 0); g.add(r1);
  const r2 = orcWood(runnerGeo, opt); r2.position.set(0.9, 0.35, 0); g.add(r2);
  const deck = orcWood(boxFold(2.2, 0.3, 3.0), opt); deck.position.set(0, 0.75, -0.2); g.add(deck);
  const rest = orcHide(boxFold(2.0, 1.4, 0.18), opt); rest.position.set(0, 1.5, -1.5); rest.rotation.x = -0.2; g.add(rest);
  return g; // 4 mesh
}

// 雪帽巨岩：主岩 + 雪帽 + 一座带雪小岩（5 mesh）
export function foldSnowBoulder(opt = {}) {
  const g = group();
  const main = orcRock(taperedBox(2.6, 2.4, 1.7, 1.6, 2.2), opt); g.add(main);
  const cap = fm(pyramidFold(1.8, 1.7, 1.1), SNOW); cap.position.y = 2.0; g.add(cap);
  const sub = orcRock(taperedBox(1.0, 0.9, 0.7, 0.6, 0.9), opt);
  sub.position.set(-1.5, 0, -0.4); sub.rotation.y = -0.6; g.add(sub);
  const subCap = fm(pyramidFold(0.7, 0.6, 0.5), SNOW); subCap.position.set(-1.5, 0.8, -0.4); g.add(subCap);
  return g; // 5 mesh
}

// 战鼓：鼓身 + 鼓面 + 双支架 + 鼓槌（5 mesh）
export function foldWarDrum(opt = {}) {
  const g = group();
  const drum = orcHide(cylFold(1.3, 1.3, 1.8, 8), opt); drum.position.y = 1.5; g.add(drum);
  const head = fm(cylFold(1.32, 1.32, 0.12, 8), '#e6ddc8'); head.position.y = 2.45; g.add(head);
  const postGeo = boxFold(0.24, 2.4, 0.24);
  const p1 = orcWood(postGeo, opt); p1.position.set(-1.5, 1.2, 0); p1.rotation.z = 0.18; g.add(p1);
  const p2 = orcWood(postGeo, opt); p2.position.set(1.5, 1.2, 0); p2.rotation.z = -0.18; g.add(p2);
  const beater = orcWood(boxFold(0.16, 2.2, 0.16), opt); beater.position.set(1.9, 1.6, 0.6); beater.rotation.z = 0.4; g.add(beater);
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
  // 人类城邦民生词汇（哨兵/花台/栅栏/草垛/路标/长椅/鸡舍）
  ['guard', foldGuard], ['planter', foldPlanter], ['fence', foldFence],
  ['haystack', foldHaystack], ['signpost', foldSignpost], ['bench', foldBench],
  ['coop', foldChickenCoop],
  // 矮人矿区（第二批 3D 化词汇）
  ['crag', () => foldCrag(0)], ['minegate', foldMineGate], ['forge', foldForge],
  ['orecart', () => foldOreCart(0)], ['crystal', () => foldCrystal(0)], ['crate', foldCrate],
  // 矮人矿场工业词汇（齿轮/矿堆/铁轨/绳轴/工具架/脚手架）
  ['gear', foldGear], ['orepile', foldOrePile], ['rail', foldRail],
  ['ropecoil', foldRopeCoil], ['toolrack', foldToolRack], ['scaffold', foldScaffold],
  // 矿山族 12 形态代表（尖峰/晶矿/针峰/连岭）+ 矿工石屋 + 砧台
  ['mtn-peak', () => foldMountain(0)], ['mtn-crystal', () => foldMountain(4)],
  ['mtn-needle', () => foldMountain(8)], ['mtn-ridge', () => foldMountain(11)],
  ['stonehouse', foldStoneHouse], ['anvil', foldAnvil],
  // 精灵森林（拱廊大树/苔藓岩/树屋/鹿狐鸮/蘑菇花簇/瀑布崖）
  ['greattree0', () => foldGreatTree(0)], ['greattree1', () => foldGreatTree(1)],
  ['mossrock', () => foldMossRock(0)], ['treehouse', foldTreehouse],
  ['deer', foldDeer], ['fox', foldFox], ['owl', foldOwl],
  ['mushroom', foldMushroomCluster], ['flower', foldFlowerCluster], ['waterfall', foldWaterfallCliff],
  // 精灵森林扩展（荧光蝶/立石/秋千/莲池/灯柱/德鲁伊坛/绿篱/兔）
  ['butterfly', foldButterfly], ['shrine', foldGlowShrine], ['swing', foldSwing], ['lilypond', foldLilyPond],
  ['lanternpost', foldLanternPost], ['druidaltar', foldDruidAltar], ['hedge', foldHedge], ['rabbit', foldRabbit],
  // 恶魔焦土（火山/黑曜石塔/枯树/骨堆/祭坛）
  ['volcano', foldVolcano], ['obsidian', () => foldObsidianSpire(0)], ['deadtree', foldDeadTree],
  ['bonepile', foldBonePile], ['altar', foldAltar],
  // 恶魔焦土扩展（魔王/骷髅/熔岩岩/魂柱/荆棘/地狱门/骨笼/烧桩/喷火口/狼）
  ['demonlord', foldDemonLord], ['skeleton', foldSkeleton], ['lavarock', foldLavaRock],
  ['soultotem', foldSoulTotem], ['bramble', foldThornBramble], ['hellgate', foldHellgate],
  ['bonecage', foldBoneCage], ['stump', foldScorchedStump], ['geyser', foldFireGeyser], ['wolf', foldWolf],
  // 巨龙兽人高地（雪峰/针叶松/兽皮帐/哨塔/战旗/篝火）
  ['snowpeak0', () => foldSnowPeak(0)], ['snowpeak1', () => foldSnowPeak(1)],
  ['pine', foldPine], ['tent', foldTent], ['watchtower', foldWatchTower],
  ['banner', foldBanner], ['campfire', foldCampfire],
  // 巨龙兽人高地扩展（栅墙/酋长/兵器架/猎肉架/图腾柱/雪橇/雪岩/战鼓）
  ['palisade', foldPalisade], ['champion', foldChampion], ['weaponrack', foldWeaponRack],
  ['meatrack', foldMeatRack], ['totempole', foldTotemPole], ['sled', foldSled],
  ['snowboulder', foldSnowBoulder], ['wardrum', foldWarDrum],
];
