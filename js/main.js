// 梦行世界 · 纸艺航行 —— 入口 / 主循环 / HUD / 调试钩子
import * as THREE from '../vendor/three.module.js';
import { buildRig } from './rig.js';
import { buildGroundTexture, REGION_DEFS, islands, regionAt } from './ground.js';
import { buildTerrain, buildRidges, addRidge, heightAt } from './terrain.js';
import { buildWater, buildRibbons } from './water.js';
import { setGroundHeightFn } from './paper.js';
import { buildRegions } from './regions.js';
import { buildFx } from './fx.js';
import { buildPlane } from './plane.js';
import { buildInteract } from './interact.js';
import { buildAudio } from './audio.js';
import { FOLD_SAMPLERS, foldGeoCount } from './folds.js';
import { clamp, wrap, wrapDelta } from './rng.js';

const app = document.getElementById('app');
const rig = buildRig(app);
const { scene, camera, renderer } = rig;

// 相连山脊：人类城邦北岸陆地带（逐点核对 landMask，全链 r>160 压平区外、脚掌不进水），须在地形烘焙前注册
addRidge([[-225, -188], [-110, -200], [10, -205], [120, -202], [185, -190]], { width: 26, height: 15, peaks: 4 });
// 五大陆纵深山脊（CDP 逐点探针核对：脚掌全在陆地轮廓内、rMin≥138 压平区外、离接缝≥177、河脊间距≥45）
addRidge([[-174, -47], [-165, -95], [-138, -138], [-100, -173]], { width: 26, height: 14, peaks: 3 }); // 人类西岸丘陵
addRidge([[-385, 0], [-400, 93], [-462, 169], [-560, 200]], { width: 26, height: 16, peaks: 4 });       // 矮人主矿脉
addRidge([[470, 156], [412, 98], [388, 0], [408, -52]], { width: 26, height: 14, peaks: 3 });            // 精灵东山
addRidge([[-45, 391], [17, 371], [100, 387], [162, 478]], { width: 24, height: 15, peaks: 3 });          // 恶魔火山脊
addRidge([[-180, -560], [-169, -658], [-103, -738], [-49, -733]], { width: 26, height: 16, peaks: 4 }); // 巨龙远雪峰
addRidge([[75, -430], [29, -398], [-30, -388], [-76, -397]], { width: 24, height: 13, peaks: 3 });      // 巨龙东雪峰

const groundTex = buildGroundTexture();
const terrainInfo = buildTerrain(scene, groundTex.tex);
buildRidges(scene);
setGroundHeightFn(heightAt); // 铰链/接触影脚下高度跟随地形（未注入时 paper 退回 y=0）
const water = buildWater(scene);
const ribbons = buildRibbons(scene);
const world = buildRegions(scene);
const fx = buildFx(scene);
const plane = buildPlane();
scene.add(plane.group);
const interact = buildInteract(scene);
const audio = buildAudio();

// ---------------- 输入 ----------------
const input = { pitch: 0, roll: 0, rudder: 0, boost: false, throttleUp: false, throttleDown: false };
const keyMap = {
  KeyW: ['pitch', 1], KeyS: ['pitch', -1],
  KeyA: ['roll', 1], KeyD: ['roll', -1],
  KeyQ: ['rudder', 1], KeyE: ['rudder', -1],
  ShiftLeft: 'boost', ShiftRight: 'boost',
  Space: 'throttleUp', ControlLeft: 'throttleDown', ControlRight: 'throttleDown',
};
const pressed = new Set();
addEventListener('keydown', e => {
  if (e.code === 'KeyR') { plane.reset(); toast('已归位人类城邦空港'); return; }
  if (e.code === 'KeyM') { toast(audio.toggle() ? '音乐开启' : '音乐静音'); return; }
  pressed.add(e.code);
  if (e.code === 'Space' || e.code.startsWith('Control')) e.preventDefault();
});
addEventListener('keyup', e => pressed.delete(e.code));
function readInput() {
  input.pitch = 0; input.roll = 0; input.rudder = 0;
  input.boost = pressed.has('ShiftLeft') || pressed.has('ShiftRight');
  input.throttleUp = pressed.has('Space');
  input.throttleDown = pressed.has('ControlLeft') || pressed.has('ControlRight');
  for (const code of pressed) {
    const m = keyMap[code];
    if (Array.isArray(m)) input[m[0]] += m[1];
  }
  // 鼠标（指针锁定时）辅助俯仰滚转
  if (mouse.active) {
    input.pitch = clamp(input.pitch + mouse.y * 0.8, -1, 1);
    input.roll = clamp(input.roll + mouse.x * 0.8, -1, 1);
    mouse.x *= 0.85; mouse.y *= 0.85;
  }
}
const mouse = { x: 0, y: 0, active: false };
renderer.domElement.addEventListener('click', () => {
  if (!audio.started) return;
  renderer.domElement.requestPointerLock?.();
});
document.addEventListener('pointerlockchange', () => {
  mouse.active = document.pointerLockElement === renderer.domElement;
});
addEventListener('mousemove', e => {
  if (!mouse.active) return;
  mouse.x = clamp(mouse.x + e.movementX / 240, -1, 1);
  mouse.y = clamp(mouse.y - e.movementY / 180, -1, 1);
});

// ---------------- HUD ----------------
const $ = id => document.getElementById(id);
let bannerTimer = 0;
function banner(name, desc) {
  $('rb-name').textContent = name;
  $('rb-desc').textContent = desc;
  const el = $('region-banner');
  el.classList.add('show');
  bannerTimer = 3.2;
}
let toastTimer = 0;
function toast(msg) {
  const el = $('toast');
  el.textContent = msg;
  el.classList.add('show');
  toastTimer = 2.2;
}
function updateCounters() {
  $('c-region').textContent = interact.state.discovered.size;
  $('c-ring').textContent = interact.state.ringsPassed;
  $('c-crest').textContent = interact.state.crestsGot;
}
interact.on(ev => {
  if (ev.type === 'discover') { banner(ev.name, ev.desc); audio.chime('discover'); }
  if (ev.type === 'enter') { banner(ev.name, ev.desc); }
  if (ev.type === 'ring') { toast(`穿过纸环 ${ev.count}/15`); audio.chime('ring'); }
  if (ev.type === 'crest') { toast(`拾取纹章 ${ev.count}/5`); audio.chime('crest'); }
  audio.setRegion(ev.region);
  updateCounters();
});

// 小地图 10Hz 重绘
const mm = $('minimap'), mctx = mm.getContext('2d');
const MM = mm.width, HALF = 960;
const toMap = v => (v + HALF) / (2 * HALF) * MM;
function drawMinimap() {
  mctx.clearRect(0, 0, MM, MM);
  mctx.fillStyle = '#7f9ea6'; mctx.fillRect(0, 0, MM, MM);
  for (const d of REGION_DEFS) {
    mctx.beginPath();
    d.pts.forEach(([x, z], i) => i ? mctx.lineTo(toMap(x), toMap(z)) : mctx.moveTo(toMap(x), toMap(z)));
    mctx.closePath();
    mctx.fillStyle = d.ground; mctx.fill();
    mctx.strokeStyle = '#f4e8ce'; mctx.lineWidth = 1.5; mctx.stroke();
  }
  mctx.fillStyle = '#dccb9c';
  for (const isl of islands) {
    mctx.beginPath();
    isl.pts.forEach(([x, z], i) => i ? mctx.lineTo(toMap(x), toMap(z)) : mctx.moveTo(toMap(x), toMap(z)));
    mctx.closePath(); mctx.fill();
  }
  for (const r of interact.rings) {
    mctx.fillStyle = r.passed ? '#efe3c8' : REGION_DEFS.find(d => d.id === r.region).accent;
    mctx.beginPath(); mctx.arc(toMap(r.x), toMap(r.z), 2.4, 0, Math.PI * 2); mctx.fill();
  }
  for (const c of interact.crests) {
    if (c.got) continue;
    mctx.fillStyle = '#e8b84a';
    mctx.beginPath(); mctx.arc(toMap(c.x), toMap(c.z), 3.2, 0, Math.PI * 2); mctx.fill();
  }
  // 飞机
  const p = plane.state.pos;
  mctx.save();
  mctx.translate(toMap(p.x), toMap(p.z));
  mctx.rotate(plane.state.yaw + Math.PI); // 与模型渲染补偿一致，箭头指向真实运动方向
  mctx.fillStyle = '#b03a2a';
  mctx.beginPath(); mctx.moveTo(0, -5); mctx.lineTo(3.6, 4.5); mctx.lineTo(-3.6, 4.5); mctx.closePath(); mctx.fill();
  mctx.restore();
}

// ---------------- 相机 ----------------
const camTarget = new THREE.Vector3();
const camDesired = new THREE.Vector3();
const fwd = new THREE.Vector3();
function updateCamera(dt) {
  const s = plane.state;
  fwd.set(Math.sin(s.yaw), 0, Math.cos(s.yaw));
  // 约 46° 俯角长焦：地面铺满画面，少露地平线
  camDesired.copy(s.pos).addScaledVector(fwd, -27);
  camDesired.y += 28;
  camera.position.lerp(camDesired, Math.min(1, dt * 2.4));
  camTarget.copy(s.pos).addScaledVector(fwd, 17);
  camTarget.y += 2.5;
  camera.lookAt(camTarget);
}

// ---------------- 主循环 ----------------
let last = performance.now(), simT = 0, mmT = 0, running = true, frozen = false;
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  simT += dt;
  readInput();
  if (!frozen) plane.update(dt, input);
  else plane.applyTransform();
  updateCamera(dt);
  const p = plane.state.pos;
  rig.follow(p.x, p.z, dt);
  world.mgr.update(p.x, p.z, dt, simT, simT, plane.state.yaw);
  water.update(simT);
  ribbons.update(simT);
  world.updateDragons(simT, dt);
  const reg = fx.update(dt, simT, p.x, p.y, p.z, world.emitters);
  rig.setRegionFog(reg);
  interact.update(dt, simT, p);
  if (bannerTimer > 0 && (bannerTimer -= dt) <= 0) $('region-banner').classList.remove('show');
  if (toastTimer > 0 && (toastTimer -= dt) <= 0) $('toast').classList.remove('show');
  $('spd').textContent = Math.round(plane.state.speed);
  $('alt').textContent = Math.round(plane.state.pos.y);
  $('spdbar').style.width = clamp(plane.state.speed / 80 * 100, 8, 100) + '%';
  if ((mmT += dt) > 0.1) { mmT = 0; drawMinimap(); }
  renderer.render(scene, camera);
}
requestAnimationFrame(frame);

addEventListener('resize', () => rig.resize());

// ---------------- 启动遮罩 ----------------
$('start').addEventListener('click', () => {
  audio.init();
  audio.setRegion('human');
  $('start').style.display = 'none';
  banner('人类城邦', '中欧桁架房屋与集市，烟火人间');
  interact.state.discovered.add('human');
  updateCounters();
}, { once: true });

// ---------------- 调试钩子（CDP 无头验证用） ----------------
window.__papercraft = {
  scene, camera, renderer,
  plane, interact, fx, audio,
  mgr: world.mgr,
  terrain: { heightAt, info: terrainInfo },
  water,
  goto(x, z, y = 26) {
    plane.state.pos.set(wrap(x), y, wrap(z));
    plane.applyTransform();
  },
  gotoRegion(id, y = 26) {
    const d = REGION_DEFS.find(q => q.id === id);
    this.goto(d.center[0], d.center[1], y);
  },
  holdFly() { frozen = true; },
  resumeFly() { frozen = false; },
  get frozen() { return frozen; },
  regionAt,
  async stepRing(idx = 0) {
    const t = interact.debugRing(idx);
    this.holdFly();
    this.goto(t.x, t.z, t.y);
    await new Promise(r => setTimeout(r, 1600));
    return t.ring.passed;
  },
  async stepCrest(idx = 0) {
    const t = interact.debugCrest(idx);
    this.holdFly();
    this.goto(t.x, t.z, t.y);
    await new Promise(r => setTimeout(r, 800));
    return t.crest.got;
  },
  stats() {
    return {
      popups: world.mgr.items.length,
      active: world.mgr.activeCount,
      rings: interact.state.ringsPassed,
      crests: interact.state.crestsGot,
      discovered: [...interact.state.discovered],
      region: regionAt(plane.state.pos.x, plane.state.pos.z),
    };
  },
  // 折叠样件阵列（cdp-fold 验收）：摆在人类城邦压平区，直接入场景不走铰链
  debugFolds() {
    if (this._foldGroup) scene.remove(this._foldGroup);
    world.mgr.debugHide = true;
    const grp = new THREE.Group();
    grp.name = 'debug-folds';
    const COLS = 6, SP = 15;
    FOLD_SAMPLERS.forEach(([name, build], i) => {
      const col = i % COLS, row = Math.floor(i / COLS);
      const root = build();
      root.name = 'fold-' + name;
      root.position.set((col - (COLS - 1) / 2) * SP, heightAt(0, 0) + 0.07, (row - 0.5) * SP * 1.4);
      grp.add(root);
    });
    scene.add(grp);
    this._foldGroup = grp;
    return { count: FOLD_SAMPLERS.length, geoCount: foldGeoCount() };
  },
  clearFolds() {
    if (this._foldGroup) { scene.remove(this._foldGroup); this._foldGroup = null; }
    world.mgr.debugHide = false;
  },
  foldGeoCount,
};
