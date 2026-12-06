// 单张印刷地面：五大陆有机轮廓、海峡岛屿、道路河流、熔岩河（严格裁剪在恶魔大陆内）
import * as THREE from '../vendor/three.module.js';
import { GRADIENT_MAP, makeCanvas } from './paper.js';
import { mulberry32, rrange, WORLD_B } from './rng.js';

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
  { id: 'dragon', name: '巨龙高地', desc: '雪峰连绵，兽人部落与翱翔的巨龙',
    center: [0, -560], r: 246, ground: '#9a8f96', fog: 0xd8d2d6, accent: '#7a5c8a' },
];
const byId = Object.fromEntries(REGION_DEFS.map(d => [d.id, d]));

// 有机大陆轮廓：多频正弦扰动的径向多边形
function blobPoints(cx, cz, r, seed, n = 64) {
  const rng = mulberry32(seed);
  const ph1 = rng() * 7, ph2 = rng() * 9, ph3 = rng() * 11;
  const pts = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const k = 1 + 0.10 * Math.sin(a * 3 + ph1) + 0.065 * Math.sin(a * 5 + ph2)
      + 0.04 * Math.sin(a * 9 + ph3);
    pts.push([cx + Math.cos(a) * r * k, cz + Math.sin(a) * r * k]);
  }
  return pts;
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
  } else if (d.id === 'elf') {
    flecks(1200, ['rgba(58,88,48,0.32)', 'rgba(180,143,208,0.35)', 'rgba(232,214,136,0.3)'], 1.6);
    // 溪流（从东高山向西入海）
    ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(120,168,186,0.85)'; ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.moveTo(px(d.center[0] + 200), py(d.center[1] - 180));
    ctx.bezierCurveTo(px(d.center[0] + 60), py(d.center[1] - 60), px(d.center[0] - 40), py(d.center[1] + 90),
      px(d.center[0] - 230), py(d.center[1] + 120));
    ctx.stroke();
    ctx.strokeStyle = 'rgba(235,248,250,0.75)'; ctx.lineWidth = 2.5;
    ctx.stroke();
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
    const lava = () => {
      ctx.beginPath();
      ctx.moveTo(px(d.center[0] - 180), py(d.center[1] - 160));
      ctx.bezierCurveTo(px(d.center[0] - 60), py(d.center[1] - 80), px(d.center[0] - 120), py(d.center[1] + 60),
        px(d.center[0] + 40), py(d.center[1] + 180));
      ctx.stroke();
    };
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#7a2410'; ctx.lineWidth = 18; lava();
    ctx.strokeStyle = '#ff6a1a'; ctx.lineWidth = 10; lava();
    ctx.strokeStyle = '#ffd07a'; ctx.lineWidth = 3.5; lava();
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

export function buildGround(scene) {
  const S = 2048;
  const [canvas, ctx] = makeCanvas(S, S);
  const rng = mulberry32(20261206);

  // 轮廓生成（同时供 regionAt 使用）
  for (const d of REGION_DEFS) d.pts = blobPoints(d.center[0], d.center[1], d.r, d.id.length * 137 + 11);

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
  const mat = new THREE.MeshToonMaterial({ map: tex, gradientMap: GRADIENT_MAP });
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(S, S), mat);
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);

  // 外围海纸：同色仅下沉，避免低角度接缝暗带
  const outer = new THREE.Mesh(
    new THREE.PlaneGeometry(S * 1.5, S * 1.5),
    new THREE.MeshToonMaterial({ color: new THREE.Color(SEA_HEX), gradientMap: GRADIENT_MAP })
  );
  outer.rotation.x = -Math.PI / 2;
  outer.position.y = -0.05;
  scene.add(outer);

  return { canvas, ground, tex };
}
