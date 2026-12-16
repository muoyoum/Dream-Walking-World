// 动画纸海：GPU 正弦浪（整数波矢，环形接缝无缝）+ 海岸泡沫 InstancedMesh
// 浪公式 CPU/GPU 同源：泡沫起伏与水面一致；零 CPU 顶点回传，每帧只更新 1 个 uniform
import * as THREE from '../vendor/three.module.js';
import { GRADIENT_MAP, makeCanvas, toon } from './paper.js';
import {
  SEA_HEX, landMaskAt, RIVER_CTRL, LAVA_CTRL, HUMAN_RIVER_CTRL,
  HUMAN_SOUTH_RIVER_CTRL, DWARF_RIVER_CTRL, DRAGON_RIVER_CTRL,
} from './ground.js';
import { heightAt } from './terrain.js';
import { mulberry32 } from './rng.js';

// 海面印刷：哑光同底 + 稀疏柔白短浪痕，随贴图偏移缓慢滚动
function seaTexture() {
  const S = 512;
  const [c, ctx] = makeCanvas(S, S);
  ctx.fillStyle = SEA_HEX;
  ctx.fillRect(0, 0, S, S);
  const rng = mulberry32(31017);
  ctx.strokeStyle = 'rgba(240,248,246,0.20)';
  ctx.lineWidth = 2;
  ctx.lineCap = 'round';
  for (let i = 0; i < 130; i++) {
    const x = rng() * S, y = rng() * S, len = 10 + rng() * 30;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + len / 2, y - 4, x + len, y);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.flipY = false;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 4);
  tex.anisotropy = 4;
  return tex;
}

const PERIOD = 1920;
const TWO_PI = Math.PI * 2;
const SEA_BASE_Y = -0.72;

// 两组整数波矢：周期 1920 无缝，振幅合计 0.24（波谷 -0.96 仍在外海纸 -1.3 之上）
const WAVES = [
  { kx: 2, kz: 1, amp: 0.14, speed: 0.9, ph: 0.6 },
  { kx: 1, kz: 3, amp: 0.10, speed: 1.35, ph: 2.4 },
];
export function waveOffset(x, z, t) {
  let y = 0;
  for (const w of WAVES) {
    y += w.amp * Math.sin(TWO_PI * (w.kx * x + w.kz * z) / PERIOD + w.ph + w.speed * t);
  }
  return y;
}

export function buildWater(scene) {
  // ---------------- 主海（1 draw，GPU 顶点浪） ----------------
  const uniforms = { uTime: { value: 0 } };
  const seaTex = seaTexture();
  const mat = new THREE.MeshToonMaterial({
    color: 0xffffff, gradientMap: GRADIENT_MAP, map: seaTex,
  });
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = uniforms.uTime;
    shader.vertexShader = 'uniform float uTime;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
       float seaY = ${WAVES.map(w =>
        `${w.amp.toFixed(3)} * sin(${TWO_PI.toFixed(5)} * (${w.kx}.0 * position.x + ${w.kz}.0 * position.z) / ${PERIOD}.0 + ${w.ph.toFixed(3)} + ${w.speed.toFixed(3)} * uTime)`
      ).join(' + ')};
       transformed.y += seaY;`
    );
  };
  // 48 段（格距 ~43）：浪最短波长 640，仍有 15 采样/波长，GPU 正弦平滑
  const geo = new THREE.PlaneGeometry(2048, 2048, 48, 48);
  geo.rotateX(-Math.PI / 2);
  const sea = new THREE.Mesh(geo, mat);
  sea.position.y = SEA_BASE_Y;
  sea.name = 'water';
  scene.add(sea);

  // ---------------- 海岸泡沫（单 InstancedMesh，≤360，只在岸线 mask 带内） ----------------
  const MAX_FOAM = 360;
  const foamGeo = new THREE.ConeGeometry(1, 1, 4);
  // 专用材质（不走 toon 缓存）：软泡沫不写深度，避免在岸坡上凿出硬边
  const foamMat = new THREE.MeshToonMaterial({ color: 0xf4f0e6, gradientMap: GRADIENT_MAP });
  foamMat.depthWrite = false;
  const foam = new THREE.InstancedMesh(foamGeo, foamMat, MAX_FOAM);
  foam.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  foam.renderOrder = 2;
  const rng = mulberry32(77123);
  const spots = [];
  const CELL = 38;
  for (let gx = -960; gx < 960 && spots.length < MAX_FOAM; gx += CELL) {
    for (let gz = -960; gz < 960 && spots.length < MAX_FOAM; gz += CELL) {
      const x = gx + (rng() - 0.5) * CELL * 0.8;
      const z = gz + (rng() - 0.5) * CELL * 0.8;
      const m = landMaskAt(x, z, 22);
      // 岸线重塑后水线落在 mask≈0.33，泡沫只撒在湿侧（旧 .55 会贴上已抬高的干沙滩）
      if (m > 0.05 && m < 0.4) {
        spots.push({
          x, z,
          sx: 1.4 + rng() * 1.6, sz: 0.8 + rng() * 1.0,
          rot: rng() * TWO_PI, phase: rng() * TWO_PI,
        });
      }
    }
  }
  foam.count = spots.length;
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
  const scl = new THREE.Vector3(), pos = new THREE.Vector3();
  const HIDE = new THREE.Vector3(0, -50, 0);
  for (let i = 0; i < MAX_FOAM; i++) {
    m4.compose(HIDE, q, new THREE.Vector3(0.001, 0.001, 0.001));
    foam.setMatrixAt(i, m4);
  }

  function update(t) {
    if (api.paused) return;
    uniforms.uTime.value = t;
    // 浪痕贴图缓慢漂移（整数重复，接缝无跳变）
    seaTex.offset.x = (t * 0.006) % 1;
    seaTex.offset.y = (t * 0.0035) % 1;
    for (let i = 0; i < spots.length; i++) {
      const s = spots[i];
      const bob = waveOffset(s.x, s.z, t);
      e.set(0, s.rot, 0);
      q.setFromEuler(e);
      // 浪尖抬高、浪谷压平：缩放随相位呼吸
      const breathe = 0.75 + 0.35 * Math.sin(t * 1.1 + s.phase);
      scl.set(s.sx, 0.32 * breathe, s.sz);
      pos.set(s.x, SEA_BASE_Y + bob + 0.12, s.z);
      m4.compose(pos, q, scl);
      foam.setMatrixAt(i, m4);
    }
    foam.instanceMatrix.needsUpdate = true;
  }
  scene.add(foam);

  const api = {
    sea, foam, spots: spots.length,
    paused: false,
    update, waveOffset,
    setTime(t) { uniforms.uTime.value = t; update(t); },
  };
  return api;
}

// ---------------- 河流 / 熔岩 3D ribbon（沿贝塞尔曲线贴合 heightAt，手工三角带 1 draw/层） ----------------
function flowTexture(kind) {
  const W = 256, H = 64;
  const [c, ctx] = makeCanvas(W, H);
  const rng = mulberry32(kind === 'river' ? 9102 : 9103);
  if (kind === 'river') {
    ctx.fillStyle = '#b6d8e0'; ctx.fillRect(0, 0, W, H);
    ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(255,255,255,0.42)'; ctx.lineWidth = 2;
    for (let i = 0; i < 30; i++) {
      const x = rng() * W, y = rng() * H, len = 14 + rng() * 26;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + len / 2, y - 3, x + len, y); ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(70,120,140,0.28)'; ctx.lineWidth = 2;
    for (let i = 0; i < 20; i++) {
      const x = rng() * W, y = rng() * H, len = 12 + rng() * 20;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + len / 2, y + 3, x + len, y); ctx.stroke();
    }
  } else {
    ctx.fillStyle = '#7a2410'; ctx.fillRect(0, 0, W, H);
    for (let i = 0; i < 22; i++) {
      const x = rng() * W, y = rng() * H, r = 6 + rng() * 12;
      ctx.fillStyle = '#ff6a1a';
      ctx.beginPath(); ctx.ellipse(x, y, r, r * 0.5, rng() * 0.6, 0, TWO_PI); ctx.fill();
      ctx.fillStyle = '#ffd07a';
      ctx.beginPath(); ctx.ellipse(x, y, r * 0.42, r * 0.22, 0, 0, TWO_PI); ctx.fill();
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.flipY = false;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  return tex;
}

// ctrlPts：4 个 [x,z] 贝塞尔控制点；返回贴合地形的水平三角带 mesh
// taperStart：起始端在该比例内宽度由 0 平滑展到全宽（河流源头消硬截面）
function buildRibbon(ctrlPts, width, material, { segments = 36, yLift = 0.18, uvRepeat = 10, taperStart = 0 } = {}) {
  const curve = new THREE.CubicBezierCurve3(
    new THREE.Vector3(ctrlPts[0][0], 0, ctrlPts[0][1]),
    new THREE.Vector3(ctrlPts[1][0], 0, ctrlPts[1][1]),
    new THREE.Vector3(ctrlPts[2][0], 0, ctrlPts[2][1]),
    new THREE.Vector3(ctrlPts[3][0], 0, ctrlPts[3][1]),
  );
  const pts = curve.getSpacedPoints(segments);
  const positions = [], uvs = [], indices = [];
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i];
    const pPrev = pts[Math.max(0, i - 1)], pNext = pts[Math.min(pts.length - 1, i + 1)];
    const tx = pNext.x - pPrev.x, tz = pNext.z - pPrev.z;
    const len = Math.hypot(tx, tz) || 1;
    const nx = -tz / len, nz = tx / len; // 曲线水平法向
    const y = heightAt(p.x, p.z) + yLift;
    const taper = taperStart ? Math.min(1, (i / (pts.length - 1)) / taperStart) : 1;
    const hw = width / 2 * (taper * taper * (3 - 2 * taper));
    positions.push(p.x + nx * hw, y, p.z + nz * hw);
    positions.push(p.x - nx * hw, y, p.z - nz * hw);
    const u = (i / (pts.length - 1)) * uvRepeat;
    uvs.push(u, 0, u, 1);
  }
  for (let i = 0; i < pts.length - 1; i++) {
    const a = i * 2;
    indices.push(a, a + 1, a + 3, a, a + 3, a + 2);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, material);
  mesh.receiveShadow = true;
  mesh.name = 'ribbon';
  return mesh;
}

// 双写期：ground 印刷河/熔岩线保留，ribbon 在上层贴合；截图确认后再删印刷线
export function buildRibbons(scene) {
  const riverTex = flowTexture('river');
  const lavaTex = flowTexture('lava');
  // 河流：深蓝宽床 + 浅蓝滚动窄流层（窄层再抬高 0.06，杜绝共面 z-fighting）
  const riverWide = buildRibbon(RIVER_CTRL.pts, RIVER_CTRL.widths[0], toon('#3f7d92'), { yLift: 0.16 });
  const riverNarrow = buildRibbon(RIVER_CTRL.pts, RIVER_CTRL.widths[1], toon('#ffffff', { map: riverTex }), { yLift: 0.22 });
  // 人类城东河：同色系两层，窄流层复用河滚动纹理；源头 14% 锥化消硬截面
  const humanWide = buildRibbon(HUMAN_RIVER_CTRL.pts, HUMAN_RIVER_CTRL.widths[0], toon('#3f7d92'), { yLift: 0.16, taperStart: 0.14 });
  const humanNarrow = buildRibbon(HUMAN_RIVER_CTRL.pts, HUMAN_RIVER_CTRL.widths[1], toon('#ffffff', { map: riverTex }), { yLift: 0.22, taperStart: 0.14 });
  // 熔岩：暗红宽床 + 发光滚动熔流（map 与 emissiveMap 同源）
  const lavaWide = buildRibbon(LAVA_CTRL.pts, LAVA_CTRL.widths[0], toon('#5a1a0c'), { yLift: 0.16 });
  const lavaGlow = buildRibbon(LAVA_CTRL.pts, LAVA_CTRL.widths[1], toon('#ffffff', {
    map: lavaTex, emissiveMap: lavaTex, emissive: 0xff7a20, emissiveIntensity: 0.85,
  }), { yLift: 0.22 });
  // 新增三河：人类城南河 / 矮人河 / 巨龙河，同色系两层，源头 14% 锥化
  const extra = [
    HUMAN_SOUTH_RIVER_CTRL, DWARF_RIVER_CTRL, DRAGON_RIVER_CTRL,
  ].flatMap(ctrl => [
    buildRibbon(ctrl.pts, ctrl.widths[0], toon('#3f7d92'), { yLift: 0.16, taperStart: 0.14 }),
    buildRibbon(ctrl.pts, ctrl.widths[1], toon('#ffffff', { map: riverTex }), { yLift: 0.22, taperStart: 0.14 }),
  ]);
  for (const m of [riverWide, riverNarrow, humanWide, humanNarrow, lavaWide, lavaGlow, ...extra]) scene.add(m);
  return {
    meshes: [riverWide, riverNarrow, humanWide, humanNarrow, lavaWide, lavaGlow, ...extra],
    update(t) {
      riverTex.offset.x = (t * 0.05) % 1;
      lavaTex.offset.x = (t * 0.06) % 1;
    },
  };
}
