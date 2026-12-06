// 复古双翼纸飞机：按真实双翼机构造重建（分段折叠机身、错开双翼、N 型翼间支柱、尾橇起落架）
// 街机飞行物理/接口/包线不变；螺旋桨绕 Z 轴旋转，飞行员为迷你 3D 折纸人
import * as THREE from '../vendor/three.module.js';
import { toon, printTexture } from './paper.js';
import { taperedBox, pyramidFold, boxFold, cylFold } from './folds.js';
import { heightAt } from './terrain.js';
import { clamp, wrap } from './rng.js';

function wingTexture() {
  return printTexture('wing', (ctx, s) => {
    ctx.fillStyle = '#f0e2c2'; ctx.fillRect(0, 0, s, s);
    ctx.strokeStyle = 'rgba(120,90,55,0.55)'; ctx.lineWidth = 3;
    for (let x = 24; x < s; x += 26) { ctx.beginPath(); ctx.moveTo(x, 10); ctx.lineTo(x, s - 10); ctx.stroke(); }
    // 星形圆徽
    ctx.fillStyle = '#8a3b28';
    ctx.beginPath(); ctx.arc(s / 2, s / 2, 34, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#f6ead2';
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2 - Math.PI / 2, r = i % 2 ? 11 : 24;
      ctx[i ? 'lineTo' : 'moveTo'](s / 2 + Math.cos(a) * r, s / 2 + Math.sin(a) * r);
    }
    ctx.closePath(); ctx.fill();
  });
}

export function buildPlane() {
  const group = new THREE.Group();
  const red = toon('#b03a2a'), redDark = toon('#7d2a1e'), cream = toon('#f0e2c2');
  const dark = toon('#4a3526'), skin = toon('#e8c39a'), goggleMat = toon('#d8e2ea');
  const add = (m, x, y, z) => { m.position.set(x, y, z); group.add(m); return m; };
  const M = (geo, mat) => new THREE.Mesh(geo, mat);
  // 沿 z 轴取向的折叠棱柱（taperedBox 原为 y 轴）：forward=true 向 -Z 延伸，否则向 +Z
  // 截面从 rear（wR×dR）收分到 front（wF×dF），长 len
  const zPrism = (wR, dR, wF, dF, len, mat, z, y, forward) => {
    const m = M(taperedBox(wR, dR, wF, dF, len), mat);
    m.rotation.x = forward ? -Math.PI / 2 : Math.PI / 2;
    return add(m, 0, y, z);
  };

  // ---------------- 机身：三段沿 z 搭接的折叠棱柱（主舱 + 机头整流罩 + 尾锥） ----------------
  zPrism(1.55, 1.35, 1.7, 1.5, 3.0, red, -1.9, 0.6, false);    // 主舱 -1.9 → +1.1
  zPrism(1.55, 1.35, 0.85, 0.75, 1.5, red, -1.9, 0.6, true);   // 机头整流罩 -1.9 → -3.4
  zPrism(1.55, 1.35, 0.55, 0.5, 2.0, red, 1.1, 0.6, false);    // 尾锥 +1.1 → +3.1
  // 机头 spinner 小锥（+Y 锥转 -PI/2 → 尖朝前方 -Z）
  const spinner = M(pyramidFold(0.9, 0.9, 0.95), redDark);
  spinner.rotation.x = -Math.PI / 2;
  add(spinner, 0, 0.6, -3.4);

  // ---------------- 双翼：等翼展 9.2，上翼前置错开（stagger） ----------------
  const wingMat = toon('#ffffff', { map: wingTexture() });
  const wingGeo = new THREE.BoxGeometry(9.2, 0.12, 2.1);
  const upper = M(wingGeo, wingMat); add(upper, 0, 2.15, -0.5);
  const lower = M(wingGeo, wingMat); add(lower, 0, 0.55, -0.15);

  // ---------------- N 型翼间支柱：每侧两个翼间格（3 立柱 + 2 斜拉），加 2 根 cabane ----------------
  const strutGeo = new THREE.BoxGeometry(0.12, 1.72, 0.12);
  const diagGeo = new THREE.BoxGeometry(0.1, 1.85, 0.1);
  const yMid = (2.15 + 0.55) / 2;
  for (const side of [-1, 1]) {
    for (const sx of [2.8, 4.4]) {
      for (const sz of [-0.75, 0.35]) {
        add(M(strutGeo, dark), side * sx, yMid, sz);
      }
      const diag = M(diagGeo, dark);
      diag.rotation.x = 0.55; // N 字斜撑，在 z-y 竖直面内
      add(diag, side * sx, yMid, -0.2);
    }
  }
  for (const sx of [-0.55, 0.55]) add(M(strutGeo, dark), sx, 1.45, -0.4); // cabane 支柱

  // ---------------- 尾翼：楔形垂尾坐于尾锥之上 + 水平安定面 ----------------
  add(M(taperedBox(0.12, 1.1, 0.1, 0.25, 1.3), red), 0, 0.8, 2.7);
  add(M(new THREE.BoxGeometry(3.4, 0.1, 1.1), cream), 0, 0.95, 3.3);

  // ---------------- 螺旋桨（双桨叶 + 轮毂），绕 Z 轴转 ----------------
  const prop = new THREE.Group();
  for (let i = 0; i < 2; i++) {
    const blade = M(boxFold(0.28, 2.6, 0.08), cream);
    blade.rotation.z = (i * Math.PI) / 2;
    prop.add(blade);
  }
  const hub = M(cylFold(0.22, 0.22, 0.3, 8), redDark);
  hub.rotation.x = Math.PI / 2;
  prop.add(hub);
  prop.position.set(0, 0.6, -4.45);
  group.add(prop);

  // ---------------- 迷你 3D 折纸飞行员（替换原 CircleGeometry 贴片） ----------------
  const pilot = new THREE.Group();
  const pTorso = M(taperedBox(0.7, 0.55, 0.55, 0.45, 0.9), redDark);
  pTorso.position.y = 0.45;
  const pHead = M(boxFold(0.5, 0.5, 0.5), skin);
  pHead.position.y = 1.12;
  const pCap = M(pyramidFold(0.62, 0.62, 0.45), dark);
  pCap.position.y = 1.36;
  const pGog = M(boxFold(0.36, 0.13, 0.05), goggleMat);
  pGog.position.set(0, 1.14, -0.26);
  pilot.add(pTorso, pHead, pCap, pGog);
  pilot.position.set(0, 0.9, -2.15); // 坐在机头整流罩之上、上翼后缘之后
  group.add(pilot);

  // ---------------- 起落架：两轮 + 横轴 + 支柱 + 尾橇 ----------------
  const wheelGeo = cylFold(0.55, 0.55, 0.25, 12);
  const hubGeo = cylFold(0.22, 0.22, 0.28, 8);
  for (const sx of [-1.1, 1.1]) {
    const w = M(wheelGeo, dark);
    w.rotation.z = Math.PI / 2;
    add(w, sx, -0.35, -0.6);
    const hc = M(hubGeo, red);
    hc.rotation.z = Math.PI / 2;
    add(hc, sx, -0.35, -0.6);
    const leg = M(new THREE.BoxGeometry(0.12, 1.0, 0.12), dark);
    leg.rotation.x = 0.25;
    add(leg, sx * 0.72, 0.15, -0.45);
  }
  add(M(new THREE.BoxGeometry(2.4, 0.1, 0.1), dark), 0, -0.35, -0.6); // 轮轴
  const skid = M(new THREE.BoxGeometry(0.12, 0.12, 0.9), dark);
  skid.rotation.x = 0.5;
  add(skid, 0, 0.2, 3.25);

  group.traverse(o => { if (o.isMesh) { o.castShadow = true; } });

  const state = {
    pos: new THREE.Vector3(0, 26, 130),
    yaw: Math.PI,        // 朝向人类城邦
    pitch: 0, roll: 0,
    speed: 34, throttle: 0.55, boost: 1,
    propSpin: 0,
  };
  const HOME = { pos: state.pos.clone(), yaw: Math.PI };

  function applyTransform() {
    group.position.copy(state.pos);
    group.rotation.order = 'YXZ';
    // 模型机头建在局部 -Z，而 forward=(sin yaw,cos yaw)；补 π 让机头对齐运动方向
    group.rotation.y = state.yaw + Math.PI;
    group.rotation.x = state.pitch;
    group.rotation.z = -state.roll;
  }
  applyTransform();

  return {
    group, state,
    forward(out = new THREE.Vector3()) {
      return out.set(Math.sin(state.yaw), 0, Math.cos(state.yaw));
    },
    reset() {
      state.pos.copy(HOME.pos); state.yaw = HOME.yaw;
      state.pitch = 0; state.roll = 0; state.speed = 34; state.throttle = 0.55;
      applyTransform();
    },
    update(dt, input) {
      const s = state;
      // 油门与加力
      if (input.throttleUp) s.throttle += 0.55 * dt;
      if (input.throttleDown) s.throttle -= 0.55 * dt;
      s.throttle = clamp(s.throttle, 0.25, 1);
      s.boost = input.boost ? 1.65 : 1;
      const targetSpeed = (16 + s.throttle * 34) * s.boost;
      s.speed += (targetSpeed - s.speed) * Math.min(1, dt * 1.4);

      // 俯仰 / 滚转（带自动回正）
      const pitchRate = 0.85, rollRate = 1.7;
      s.pitch += input.pitch * pitchRate * dt;
      s.pitch = clamp(s.pitch, -0.5, 0.5);
      if (!input.pitch) s.pitch *= Math.max(0, 1 - dt * 1.8);
      s.roll += input.roll * rollRate * dt;
      s.roll = clamp(s.roll, -0.95, 0.95);
      if (!input.roll) s.roll *= Math.max(0, 1 - dt * 2.2);

      // 压坡转弯 + 方向舵
      s.yaw += s.roll * 1.05 * dt + input.rudder * 0.85 * dt;

      const fwd = this.forward();
      const climb = Math.sin(s.pitch);
      s.pos.x += fwd.x * Math.cos(s.pitch) * s.speed * dt;
      s.pos.z += fwd.z * Math.cos(s.pitch) * s.speed * dt;
      s.pos.y += climb * s.speed * dt;
      // 动态地板：贴地形/海床高度，留 5.5 净空避免撞丘；天花板 96 不变
      s.pos.y = clamp(s.pos.y, heightAt(s.pos.x, s.pos.z) + 5.5, 96);

      // 环形世界包裹
      s.pos.x = wrap(s.pos.x);
      s.pos.z = wrap(s.pos.z);

      s.propSpin += dt * (6 + s.speed * 0.35);
      prop.rotation.z = s.propSpin;
      applyTransform();
    },
    applyTransform,
  };
}
