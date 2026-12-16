// 单张印刷地面：五大陆有机轮廓、海峡岛屿、道路河流、熔岩河（严格裁剪在恶魔大陆内）
import * as THREE from '../vendor/three.module.js';
import { GRADIENT_MAP, makeCanvas } from './paper.js';
import { mulberry32, rrange, wrapDelta, clamp } from './rng.js';

export const SEA_HEX = '#7f9ea6';
export const REGION_DEFS = [
  { id: 'human', name: '人类城邦', desc: '中欧桁架房屋与集市，烟火人间',
    center: [0, 0], r: 272, ground: '#d9c493', fog: 0xe8d6b0, accent: '#b5532c' },
  { id: 'dwarf', name: '矮人矿脉', desc: '矿山隧道盘根交错，熔炉日夜不熄',
    center: [-560, 0], r: 246, ground: '#a8754f', fog: 0xd8c2a4, accent: '#c26a3a' },
  { id: 'elf', name: '精灵森林', desc: '高山流水，奇珍异兽与金色魔法',
    center: [560, 0], r: 246, ground: '#8ea86a', fog: 0xd6e2bc, accent: '#d9b24a' },
  { id: 'demon', name: '恶魔焦土', desc: '火山环绕，骷髅遍地，游魂飘荡',
    center: [0, 560], r: 238, ground: '#5a3f63', fog: 0x8a7094, accent: '#ff6a1a' },
  { id: 'dragon', name: '巨龙高地', desc: '雪峰连绵，兽人部落盘踞的苦寒高地',
    center: [0, -560], r: 246, ground: '#9a8f96', fog: 0xd8d2d6, accent: '#7a5c8a' },
];
const byId = Object.fromEntries(REGION_DEFS.map(d => [d.id, d]));

// 有机大陆轮廓：多频正弦扰动的径向多边形
const phaseCache = new Map();
function blobPhases(seed) {
  let p = phaseCache.get(seed);
  if (!p) {
    const rng = mulberry32(seed);
    p = { ph1: rng() * 7, ph2: rng() * 9, ph3: rng() * 11 };
    phaseCache.set(seed, p);
  }
  return p;
}
function blobRadial(p, a) {
  return 1 + 0.10 * Math.sin(a * 3 + p.ph1) + 0.065 * Math.sin(a * 5 + p.ph2)
    + 0.04 * Math.sin(a * 9 + p.ph3);
}
function blobPoints(cx, cz, r, seed, n = 64) {
  const p = blobPhases(seed);
  const pts = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const k = blobRadial(p, a);
    pts.push([cx + Math.cos(a) * r * k, cz + Math.sin(a) * r * k]);
  }
  return pts;
}

// 同源解析轮廓（与 blobPoints 同相位）：返回点在轮廓内的羽化因子 1(陆地)→0(海)
// 距离走环形世界 wrapDelta，保证 x→x±1920 结果恒等
export function blobFactor(cx, cz, r, seed, x, z, feather = 20) {
  const dx = wrapDelta(x, cx), dz = wrapDelta(z, cz);
  const dist = Math.hypot(dx, dz);
  const rb = r * blobRadial(blobPhases(seed), Math.atan2(dz, dx));
  const t = clamp((dist - (rb - feather)) / (2 * feather), 0, 1);
  return 1 - t * t * (3 - 2 * t);
}

// 全域陆地 mask：五大陆 + 12 岛屿取最大
export function landMaskAt(x, z, feather = 20) {
  let m = 0;
  for (const d of REGION_DEFS) {
    m = Math.max(m, blobFactor(d.center[0], d.center[1], d.r, d.id.length * 137 + 11, x, z, feather));
  }
  for (let i = 0; i < islands.length; i++) {
    const isl = islands[i];
    m = Math.max(m, blobFactor(isl.x, isl.z, isl.r, 900 + i, x, z, feather * 0.6));
  }
  return m;
}

export function ensureBlobPoints() {
  for (const d of REGION_DEFS) if (!d.pts) d.pts = blobPoints(d.center[0], d.center[1], d.r, d.id.length * 137 + 11);
}

function tracePath(ctx, pts, S) {
  ctx.beginPath();
  pts.forEach(([x, z], i) => {
    const px = x + S / 2, py = S / 2 - z;
    i ? ctx.lineTo(px, py) : ctx.moveTo(px, py);
  });
  ctx.closePath();
}
function inPoly(x, z, pts) {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, zi] = pts[i], [xj, zj] = pts[j];
    if (((zi > z) !== (zj > z)) && (x < (xj - xi) * (z - zi) / (zj - zi) + xi)) inside = !inside;
  }
  return inside;
}

// 岛屿：海象限中的小型沙洲
const ISLAND_SEEDS = [
  [-430, -430, 46], [-300, -640, 34], [-640, -300, 40], [430, -430, 44],
  [300, -650, 32], [660, -280, 38], [-430, 430, 42], [-660, 300, 36],
  [430, 430, 44], [660, 300, 34], [-260, 680, 30], [260, 690, 32],
];
const islands = ISLAND_SEEDS.map(([x, z, r], i) => ({
  x, z, r, pts: blobPoints(x, z, r, 900 + i, 28),
}));

export function regionAt(x, z) {
  for (const d of REGION_DEFS) if (inPoly(x, z, d.pts)) return d.id;
  for (const isl of islands) if (inPoly(x, z, isl.pts)) return 'isle';
  return 'sea';
}
export function regionDef(id) { return byId[id]; }

// 在指定大陆内取均匀随机点（避开边缘 12%）
export function sampleInRegion(rng, id, margin = 0.86) {
  const d = byId[id];
  for (let i = 0; i < 40; i++) {
    const a = rng() * Math.PI * 2, rr = Math.sqrt(rng()) * d.r * margin;
    const x = d.center[0] + Math.cos(a) * rr, z = d.center[1] + Math.sin(a) * rr;
    if (inPoly(x, z, d.pts)) return [x, z];
  }
  return [...d.center];
}
export function sampleIsland(rng, idx) {
  const isl = islands[idx % islands.length];
  const a = rng() * Math.PI * 2, rr = Math.sqrt(rng()) * isl.r * 0.55;
  return [isl.x + Math.cos(a) * rr, isl.z + Math.sin(a) * rr];
}
export { islands };

// 河流 / 熔岩贝塞尔控制点（世界坐标 [x,z]，与印刷同源，供 3D ribbon 复用）
// 精灵区中心 (560,0)
export const RIVER_CTRL = {
  pts: [[760, -180], [620, -60], [520, 90], [330, 120]],
  widths: [10, 2.5],
};
// 恶魔区中心 (0,560)
export const LAVA_CTRL = {
  pts: [[-180, 400], [-60, 480], [-120, 620], [40, 740]],
  widths: [18, 10, 3.5],
};
// 人类区城东河：东山泉绕压平区外（全程离中心 r>200），东南弯后止于东岸线 (266,46)
export const HUMAN_RIVER_CTRL = {
  pts: [[165, -130], [205, -60], [235, 10], [266, 46]],
  widths: [9, 2.5],
};
// 人类城南河：西南丘陵泉眼绕村舍汇入南侧岸线
export const HUMAN_SOUTH_RIVER_CTRL = {
  pts: [[157, 132], [109, 156], [60, 164], [14, 164]],
  widths: [9, 2.5],
};
// 矮人河：矿脉南坡融水，止于西南岸线
export const DWARF_RIVER_CTRL = {
  pts: [[-517, 159], [-560, 155], [-598, 140], [-606, 134]],
  widths: [9, 2.5],
};
// 巨龙河：雪峰融水沿东坡南下
export const DRAGON_RIVER_CTRL = {
  pts: [[-165, -465], [-162, -494], [-158, -505], [-150, -521]],
  widths: [9, 2.5],
};
// 点到贝塞尔河曲线的距离（24 段折线逼近），供聚落摆放避让河道
function distToBezier(ctrl, x, z) {
  const [p0, p1, p2, p3] = ctrl;
  const bez = (a, b, c, d, t) => {
    const u = 1 - t;
    return u * u * u * a + 3 * u * u * t * b + 3 * u * t * t * c + t * t * t * d;
  };
  let best = Infinity, px = p0[0], pz = p0[1];
  for (let i = 1; i <= 24; i++) {
    const t = i / 24;
    const cx = bez(p0[0], p1[0], p2[0], p3[0], t);
    const cz = bez(p0[1], p1[1], p2[1], p3[1], t);
    const dx = cx - px, dz = cz - pz, len2 = dx * dx + dz * dz || 1e-6;
    const tt = Math.min(1, Math.max(0, ((x - px) * dx + (z - pz) * dz) / len2));
    const qx = px + dx * tt, qz = pz + dz * tt;
    best = Math.min(best, Math.hypot(x - qx, z - qz));
    px = cx; pz = cz;
  }
  return best;
}
export const distToElfRiver = (x, z) => distToBezier(RIVER_CTRL.pts, x, z);
export const distToHumanRiver = (x, z) => distToBezier(HUMAN_RIVER_CTRL.pts, x, z);
export const distToHumanSouthRiver = (x, z) => distToBezier(HUMAN_SOUTH_RIVER_CTRL.pts, x, z);
export const distToDwarfRiver = (x, z) => distToBezier(DWARF_RIVER_CTRL.pts, x, z);
export const distToDragonRiver = (x, z) => distToBezier(DRAGON_RIVER_CTRL.pts, x, z);
export const distToLava = (x, z) => distToBezier(LAVA_CTRL.pts, x, z);

// 贝塞尔河曲线采样：返回 t 处中心点与流向角 ang（atan2(tz,tx)），供桥梁垂直跨河定位
export function bezierSample(ctrlPts, t) {
  const [p0, p1, p2, p3] = ctrlPts;
  const u = 1 - t;
  const b0 = u * u * u, b1 = 3 * u * u * t, b2 = 3 * u * t * t, b3 = t * t * t;
  const x = b0 * p0[0] + b1 * p1[0] + b2 * p2[0] + b3 * p3[0];
  const z = b0 * p0[1] + b1 * p1[1] + b2 * p2[1] + b3 * p3[1];
  const tx = 3 * u * u * (p1[0] - p0[0]) + 6 * u * t * (p2[0] - p1[0]) + 3 * t * t * (p3[0] - p2[0]);
  const tz = 3 * u * u * (p1[1] - p0[1]) + 6 * u * t * (p2[1] - p1[1]) + 3 * t * t * (p3[1] - p2[1]);
  return { x, z, ang: Math.atan2(tz, tx) };
}

// ---------------- 印刷 ----------------
function paintSea(ctx, S, rng) {
  ctx.fillStyle = SEA_HEX;
  ctx.fillRect(0, 0, S, S);
  ctx.strokeStyle = 'rgba(240,248,246,0.18)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 2600; i++) {
    const x = rng() * S, y = rng() * S, len = 6 + rng() * 16;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + len / 2, y - 3, x + len, y);
    ctx.stroke();
  }
}

function fringe(ctx, pts, S) {
  tracePath(ctx, pts, S);
  ctx.strokeStyle = 'rgba(244,232,206,0.85)';
  ctx.lineWidth = 9;
  ctx.stroke();
  tracePath(ctx, pts, S);
  ctx.strokeStyle = 'rgba(58,41,28,0.35)';
  ctx.lineWidth = 2;
  ctx.setLineDash([14, 10]);
  ctx.stroke();
  ctx.setLineDash([]);
}

function paintGroundDetails(ctx, S, d, rng) {
  ctx.save();
  tracePath(ctx, d.pts, S);
  ctx.clip();
  const px = (x) => x + S / 2, py = (z) => S / 2 - z;
  // 河流印刷双写（深蓝宽床 + 浅蓝窄流，与 water.js ribbon 同源；轮廓 clip 已在函数入口生效）
  const paintRiver = (ctrl) => {
    const cp = ctrl.pts;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(px(cp[0][0]), py(cp[0][1]));
    ctx.bezierCurveTo(px(cp[1][0]), py(cp[1][1]), px(cp[2][0]), py(cp[2][1]), px(cp[3][0]), py(cp[3][1]));
    ctx.strokeStyle = 'rgba(120,168,186,0.85)'; ctx.lineWidth = ctrl.widths[0]; ctx.stroke();
    ctx.strokeStyle = 'rgba(235,248,250,0.75)'; ctx.lineWidth = ctrl.widths[1]; ctx.stroke();
  };
  // 通用细密纸纹斑点（1-2px，低对比，远看只是质感）
  function flecks(n, colors, rmax = 2.2) {
    for (let i = 0; i < n; i++) {
      const [x, z] = sampleInRegion(rng, d.id, 0.97);
      ctx.fillStyle = colors[(rng() * colors.length) | 0];
      const r = 0.8 + rng() * rmax;
      ctx.beginPath(); ctx.arc(px(x), py(z), r, 0, Math.PI * 2); ctx.fill();
    }
  }
  if (d.id === 'human') {
    // 不规则石板路：细格错列、近满铺的多边形石板 + 细灰浆缝，低对比米黄色阶（远看是质感而非斑点）
    ctx.fillStyle = '#c4ac82';
    ctx.fillRect(px(-286), py(286), 572, 572);
    const cell = 7, stoneCols = ['#e2d1aa', '#dcc9a2', '#e6d6b2', '#d9c69f', '#e0cfab'];
    for (let gz = -286; gz <= 286; gz += cell) {
      const row = Math.round((gz + 286) / cell);
      const off = (row % 2) * cell * 0.5;
      for (let gx = -286; gx <= 286; gx += cell) {
        const x = gx + off + (rng() - 0.5) * 2.2;
        const z = gz + (rng() - 0.5) * 2.2;
        if (!inPoly(x, z, d.pts)) continue;
        const rad = cell * (0.45 + rng() * 0.05);
        ctx.beginPath();
        const ns = 8;
        for (let k = 0; k < ns; k++) {
          const a = (k / ns) * Math.PI * 2;
          const rr = rad * (0.8 + rng() * 0.34);
          const sx = px(x) + Math.cos(a) * rr, sy = py(z) + Math.sin(a) * rr;
          k ? ctx.lineTo(sx, sy) : ctx.moveTo(sx, sy);
        }
        ctx.closePath();
        ctx.fillStyle = stoneCols[(rng() * stoneCols.length) | 0]; ctx.fill();
        ctx.strokeStyle = 'rgba(110,88,58,0.32)'; ctx.lineWidth = 0.8; ctx.stroke();
      }
    }
    // 中心广场圆环
    ctx.strokeStyle = 'rgba(255,244,220,0.6)'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(S / 2, S / 2, 34, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = 'rgba(110,88,58,0.4)'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(S / 2, S / 2, 40, 0, Math.PI * 2); ctx.stroke();
    // 城东河（与 water.js 3D ribbon 同源双写；轮廓 clip 已在函数入口生效）
    const hp = HUMAN_RIVER_CTRL.pts;
    const humanRiverPath = () => {
      ctx.beginPath();
      ctx.moveTo(px(hp[0][0]), py(hp[0][1]));
      ctx.bezierCurveTo(px(hp[1][0]), py(hp[1][1]), px(hp[2][0]), py(hp[2][1]), px(hp[3][0]), py(hp[3][1]));
    };
    ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(120,168,186,0.85)'; ctx.lineWidth = HUMAN_RIVER_CTRL.widths[0]; humanRiverPath(); ctx.stroke();
    ctx.strokeStyle = 'rgba(235,248,250,0.75)'; ctx.lineWidth = HUMAN_RIVER_CTRL.widths[1]; humanRiverPath(); ctx.stroke();
    paintRiver(HUMAN_SOUTH_RIVER_CTRL);
  } else if (d.id === 'dwarf') {
    flecks(1100, ['rgba(70,48,34,0.3)', 'rgba(255,240,220,0.16)'], 1.8);
    flects_gems();
    function flects_gems() {
      for (let i = 0; i < 130; i++) {
        const [x, z] = sampleInRegion(rng, 'dwarf', 0.95);
        ctx.fillStyle = rng() > 0.5 ? 'rgba(138,92,184,0.75)' : 'rgba(58,168,154,0.7)';
        const r = 1.2 + rng() * 1.4;
        ctx.fillRect(px(x) - r, py(z) - r, r * 2, r * 2);
      }
    }
    // 矿车轨道（细线）
    ctx.strokeStyle = 'rgba(50,38,30,0.55)'; ctx.lineWidth = 1.6;
    for (let k = 0; k < 2; k++) {
      const off = (k - 0.5) * 46;
      ctx.beginPath();
      ctx.moveTo(px(d.center[0] - 180), py(d.center[1] + off));
      ctx.quadraticCurveTo(px(d.center[0]), py(d.center[1] + off * 0.4), px(d.center[0] + 170), py(d.center[1] + off * 1.2));
      ctx.stroke();
    }
    paintRiver(DWARF_RIVER_CTRL);
  } else if (d.id === 'elf') {
    flecks(1200, ['rgba(58,88,48,0.32)', 'rgba(180,143,208,0.35)', 'rgba(232,214,136,0.3)'], 1.6);
    // 溪流（从东高山向西入海）
    ctx.lineCap = 'round';
    const rp = RIVER_CTRL.pts;
    const riverPath = () => {
      ctx.beginPath();
      ctx.moveTo(px(rp[0][0]), py(rp[0][1]));
      ctx.bezierCurveTo(px(rp[1][0]), py(rp[1][1]), px(rp[2][0]), py(rp[2][1]), px(rp[3][0]), py(rp[3][1]));
    };
    ctx.strokeStyle = 'rgba(120,168,186,0.85)'; ctx.lineWidth = RIVER_CTRL.widths[0]; riverPath(); ctx.stroke();
    ctx.strokeStyle = 'rgba(235,248,250,0.75)'; ctx.lineWidth = RIVER_CTRL.widths[1]; riverPath(); ctx.stroke();
  } else if (d.id === 'demon') {
    // 干裂细缝：短而细
    ctx.strokeStyle = 'rgba(24,14,30,0.5)'; ctx.lineWidth = 1.2;
    for (let i = 0; i < 160; i++) {
      const [x, z] = sampleInRegion(rng, 'demon', 0.97);
      ctx.beginPath(); ctx.moveTo(px(x), py(z));
      let cx = x, cz = z;
      for (let s = 0; s < 3; s++) {
        cx += rrange(rng, -10, 10); cz += rrange(rng, -10, 10);
        ctx.lineTo(px(cx), py(cz));
      }
      ctx.stroke();
    }
    // 熔岩河：裁剪在大陆轮廓内的缠绕橙带
    const lp = LAVA_CTRL.pts;
    const lava = () => {
      ctx.beginPath();
      ctx.moveTo(px(lp[0][0]), py(lp[0][1]));
      ctx.bezierCurveTo(px(lp[1][0]), py(lp[1][1]), px(lp[2][0]), py(lp[2][1]), px(lp[3][0]), py(lp[3][1]));
      ctx.stroke();
    };
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#7a2410'; ctx.lineWidth = LAVA_CTRL.widths[0]; lava();
    ctx.strokeStyle = '#ff6a1a'; ctx.lineWidth = LAVA_CTRL.widths[1]; lava();
    ctx.strokeStyle = '#ffd07a'; ctx.lineWidth = LAVA_CTRL.widths[2]; lava();
  } else if (d.id === 'dragon') {
    // 石板细裂纹
    ctx.strokeStyle = 'rgba(52,44,56,0.34)'; ctx.lineWidth = 1.2;
    for (let i = 0; i < 260; i++) {
      const [x, z] = sampleInRegion(rng, 'dragon', 0.97);
      const w = 4 + rng() * 7, h = 3 + rng() * 6;
      ctx.strokeRect(px(x), py(z), w, h);
    }
    // 北缘细雪斑
    ctx.fillStyle = 'rgba(236,232,222,0.7)';
    for (let i = 0; i < 80; i++) {
      const a = rng() * Math.PI * 2, rr = rng() * d.r * 0.5;
      const x = d.center[0] + Math.cos(a) * rr, z = d.center[1] + Math.sin(a) * rr - d.r * 0.45;
      if (!inPoly(x, z, d.pts)) continue;
      ctx.beginPath(); ctx.arc(px(x), py(z), 2 + rng() * 4.5, 0, Math.PI * 2); ctx.fill();
    }
    paintRiver(DRAGON_RIVER_CTRL);
  }
  ctx.restore();
}

function paintRoads(ctx, S) {
  ctx.strokeStyle = 'rgba(255,244,220,0.55)';
  ctx.lineWidth = 7;
  ctx.setLineDash([22, 16]);
  ctx.lineCap = 'round';
  for (const d of REGION_DEFS) {
    if (d.id === 'human') continue;
    const [cx, cz] = d.center;
    ctx.beginPath();
    ctx.moveTo(S / 2, S / 2);
    ctx.quadraticCurveTo(S / 2 + cx * 0.35, S / 2 - cz * 0.35, S / 2 + cx * 0.92, S / 2 - cz * 0.92);
    ctx.stroke();
  }
  ctx.setLineDash([]);
}

// 只产印刷纹理（地形网格由 terrain.js 负责位移）
export function buildGroundTexture() {
  const S = 2048;
  const [canvas, ctx] = makeCanvas(S, S);
  const rng = mulberry32(20261206);

  // 轮廓生成（同时供 regionAt 使用）
  ensureBlobPoints();

  paintSea(ctx, S, rng);

  // 岛屿沙洲
  for (const isl of islands) {
    tracePath(ctx, isl.pts, S);
    ctx.fillStyle = '#dccb9c'; ctx.fill();
    ctx.save(); tracePath(ctx, isl.pts, S); ctx.clip();
    ctx.fillStyle = 'rgba(120,150,92,0.65)';
    for (let i = 0; i < 14; i++) {
      const a = rng() * 7, rr = rng() * isl.r * 0.6;
      ctx.beginPath();
      ctx.arc(isl.x + Math.cos(a) * rr + S / 2, S / 2 - (isl.z + Math.sin(a) * rr), 5 + rng() * 9, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    fringe(ctx, isl.pts, S);
  }

  // 大陆
  for (const d of REGION_DEFS) {
    tracePath(ctx, d.pts, S);
    ctx.fillStyle = d.ground; ctx.fill();
    paintGroundDetails(ctx, S, d, rng);
    fringe(ctx, d.pts, S);
  }
  paintRoads(ctx, S);

  const tex = new THREE.CanvasTexture(canvas);
  // PlaneGeometry 经 rotateX(-PI/2) 后默认 flipY 会让画布 Z 轴镜像（南北大陆印刷互换）
  tex.flipY = false;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return { canvas, tex, S };
}

// 外围海纸：同色下沉到地形海床之下，只填补 2048 地形之外的环形背景
export function buildOuterSea(scene, y = -1.3) {
  const outer = new THREE.Mesh(
    new THREE.PlaneGeometry(2048 * 1.5, 2048 * 1.5),
    new THREE.MeshToonMaterial({ color: new THREE.Color(SEA_HEX), gradientMap: GRADIENT_MAP })
  );
  outer.rotation.x = -Math.PI / 2;
  outer.position.y = y;
  scene.add(outer);
  return outer;
}

// 兼容包装：平面印刷地面（3D 改造前的旧路径，测试/回滚用）
export function buildGround(scene) {
  const { canvas, tex, S } = buildGroundTexture();
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(S, S),
    new THREE.MeshToonMaterial({ map: tex, gradientMap: GRADIENT_MAP })
  );
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);
  buildOuterSea(scene, -0.05);
  return { canvas, ground, tex };
}
