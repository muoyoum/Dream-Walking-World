// 周期 3D 地形：整数波矢正弦高度场（环形接缝浮点恒等）+ 聚落压平 + 海岸羽化 + 山脊注册表
// 依赖方向 terrain → ground → paper，不反向依赖；高度函数经 setGroundHeightFn 注入 paper
import * as THREE from '../vendor/three.module.js';
import { GRADIENT_MAP, toon } from './paper.js';
import { landMaskAt, buildOuterSea, REGION_DEFS, islands } from './ground.js';
import { mountainRange } from './folds.js';
import { wrapDelta, WORLD_B, clamp } from './rng.js';

const PERIOD = WORLD_B * 2; // 1920，与环形世界同周期
const TWO_PI = Math.PI * 2;
const SEA_FLOOR = -0.9;

// 8 组整数波矢缓丘：ΣA=11.3，波长 384~1920，最坏坡度约 3.5°（郊外明显起伏、城区仍压平）
// 波矢为整数 → x 平移 1920 时相位增量恰为 2π 整数倍，接缝无跳变
const WAVES = [
  { kx: 1, kz: 0, A: 2.6, ph: 0.7 },
  { kx: 0, kz: 1, A: 2.3, ph: 2.1 },
  { kx: 2, kz: 1, A: 1.7, ph: 4.2 },
  { kx: 1, kz: 2, A: 1.5, ph: 1.3 },
  { kx: 3, kz: 2, A: 1.0, ph: 5.0 },
  { kx: 2, kz: 3, A: 0.9, ph: 3.4 },
  { kx: 4, kz: 3, A: 0.7, ph: 0.2 },
  { kx: 3, kz: 4, A: 0.6, ph: 2.8 },
];

// 聚落压平半径：人类城邦广场排屋范围最大
const FLAT = { human: [95, 160], _other: [78, 138] };

function smoothstep01(t) {
  t = clamp(t, 0, 1);
  return t * t * (3 - 2 * t);
}

// 聚落压平因子：1 = 完全压平，0 = 自然起伏
function flattenAt(x, z) {
  let f = 0;
  for (const d of REGION_DEFS) {
    const [rFlat, rFull] = d.id === 'human' ? FLAT.human : FLAT._other;
    const dx = wrapDelta(x, d.center[0]), dz = wrapDelta(z, d.center[1]);
    const dist = Math.hypot(dx, dz);
    f = Math.max(f, 1 - smoothstep01((dist - rFlat) / (rFull - rFlat)));
  }
  for (const isl of islands) {
    const dx = wrapDelta(x, isl.x), dz = wrapDelta(z, isl.z);
    const dist = Math.hypot(dx, dz);
    const rFlat = isl.r * 0.32, rFull = isl.r * 0.62;
    f = Math.max(f, 1 - smoothstep01((dist - rFlat) / (rFull - rFlat)));
  }
  return f;
}

// ---------------- 山脊注册表（本期无数据，ridge 恒 0；矮人/巨龙区阶段填链） ----------------
const ridges = [];
export function addRidge(polyline, opts = {}) {
  ridges.push({
    polyline,
    width: opts.width ?? 24,
    height: opts.height ?? 18,
    peaks: opts.peaks ?? 5,
  });
}

// 点到任一注册山脊折线的水平最小距离（wrapDelta 接缝安全），供聚落/植被避让山体
export function distToAnyRidge(x, z) {
  let best = Infinity;
  for (const r of ridges) {
    const pts = r.polyline;
    for (let i = 0; i < pts.length - 1; i++) {
      const ax = pts[i][0], az = pts[i][1], bx = pts[i + 1][0], bz = pts[i + 1][1];
      const vx = wrapDelta(bx, ax), vz = wrapDelta(bz, az);
      const wx = wrapDelta(x, ax), wz = wrapDelta(z, az);
      const len2 = vx * vx + vz * vz || 1e-6;
      const t = clamp((wx * vx + wz * vz) / len2, 0, 1);
      const dx = wrapDelta(x, ax + vx * t), dz = wrapDelta(z, az + vz * t);
      best = Math.min(best, Math.hypot(dx, dz));
    }
  }
  return best;
}

function ridgeAt(x, z) {
  if (!ridges.length) return 0;
  let h = 0;
  for (const r of ridges) {
    let bestD2 = Infinity, bestT = 0, segLenSum = 0;
    const pts = r.polyline;
    for (let i = 0; i < pts.length - 1; i++) {
      const ax = pts[i][0], az = pts[i][1], bx = pts[i + 1][0], bz = pts[i + 1][1];
      const vx = wrapDelta(bx, ax), vz = wrapDelta(bz, az);
      const wx = wrapDelta(x, ax), wz = wrapDelta(z, az);
      const len2 = vx * vx + vz * vz || 1e-6;
      const t = clamp((wx * vx + wz * vz) / len2, 0, 1);
      const px = ax + vx * t, pz = az + vz * t;
      const dx = wrapDelta(x, px), dz = wrapDelta(z, pz);
      const d2 = dx * dx + dz * dz;
      if (d2 < bestD2) {
        bestD2 = d2;
        bestT = segLenSum + t * Math.sqrt(len2);
      }
      segLenSum += Math.sqrt(len2);
    }
    const across = 1 - smoothstep01(Math.sqrt(bestD2) / r.width); // 链上 1 → 链外 0
    const along = 0.55 + 0.45 * Math.sin(TWO_PI * r.peaks * bestT / Math.max(1, segLenSum));
    // 高度场只抬 40% 作基座衔接，锐利折纸峰由 mountainRange 棱柱承担（避免山体被地形淹没）
    h = Math.max(h, r.height * 0.4 * across * along);
  }
  return h;
}

// 近岸干地下限：高于最大浪峰（SEA_BASE_Y -0.72 + 浪幅 0.24 = -0.48），保证浪不漫岸
const BEACH_Y = -0.35;

// ---------------- 主高度函数 ----------------
export function heightAt(x, z) {
  const mask = landMaskAt(x, z);
  if (mask <= 0) return SEA_FLOOR;
  let hill = 0;
  for (const w of WAVES) {
    hill += w.A * Math.sin(TWO_PI * (w.kx * x + w.kz * z) / PERIOD + w.ph);
  }
  hill *= 1 - flattenAt(x, z);
  // 海岸羽化只允许向海床下沉，负丘不得把岸坡拉到海床之下
  const land = Math.max(SEA_FLOOR, hill + ridgeAt(x, z));
  // 岸线重塑：印刷岸线对应 mask≈0.5，此处必须已是干地（≥BEACH_Y 高于浪峰）；
  // mask .1→海床、.5→全干的 smoothstep 坡道把水线推到印刷岸线之外，海水漫不上大陆与岛屿
  const dry = Math.max(land, BEACH_Y);
  const s = smoothstep01((mask - 0.1) / 0.4);
  return SEA_FLOOR + s * (dry - SEA_FLOOR);
}

export { SEA_FLOOR, PERIOD };

// ---------------- 地形网格（静态烘焙一次，零每帧成本） ----------------
export function buildTerrain(scene, tex) {
  // 96 段（格距 ~21）：缓丘最短波长 640，仍有 30 采样/波长；比 128 段省一半三角
  const SIZE = 2048, SEG = 96;
  const geo = new THREE.PlaneGeometry(SIZE, SIZE, SEG, SEG);
  geo.rotateX(-Math.PI / 2); // 之后 position 为 (x, 0, z)，UV 保持原样 → flipY=false 印刷不变
  const pos = geo.attributes.position;
  let minY = Infinity, maxY = -Infinity;
  for (let i = 0; i < pos.count; i++) {
    const y = heightAt(pos.getX(i), pos.getZ(i));
    pos.setY(i, y);
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, new THREE.MeshToonMaterial({ map: tex, gradientMap: GRADIENT_MAP }));
  mesh.name = 'terrain';
  mesh.receiveShadow = true;
  scene.add(mesh);
  // 外围海纸沉到海床之下，只补 2048 地形外的环形背景
  buildOuterSea(scene, SEA_FLOOR - 0.4);
  return { mesh, minY, maxY, vertices: pos.count, triangles: SEG * SEG * 2 };
}

// ---------------- 相连山脊网格（一条链一几何一绘制；需先 addRidge 注册再调用） ----------------
export function buildRidges(scene) {
  const mat = toon('#8a8480'); // 与 foldRock 同源岩灰
  const meshes = [];
  for (const r of ridges) {
    const geo = mountainRange(r.polyline, { width: r.width, height: r.height, peaks: r.peaks });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = 'ridge';
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    scene.add(mesh);
    meshes.push(mesh);
  }
  return meshes;
}
