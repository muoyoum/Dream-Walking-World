// 复古双翼纸飞机：红机身奶油机翼 + 街机飞行物理
import * as THREE from '../vendor/three.module.js';
import { GRADIENT_MAP, toon, printTexture, makeCanvas } from './paper.js';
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
  const dark = toon('#4a3526'), skin = toon('#e8c39a');

  // 机身（折叠纸盒感：分段薄卡）
  const body = new THREE.Mesh(new THREE.BoxGeometry(1.7, 1.5, 5.2), red);
  body.position.y = 0.6;
  const nose = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.95, 1.4, 10), red);
  nose.rotation.x = Math.PI / 2; nose.position.set(0, 0.6, -3.1);
  const tail = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.9, 1.6), red);
  tail.position.set(0, 0.55, 2.9);
  group.add(body, nose, tail);

  // 机翼（印刷肋条 + 圆徽）
  const wingMat = toon('#ffffff', { map: wingTexture() });
  const wingGeo = new THREE.BoxGeometry(9.2, 0.12, 2.1);
  const upper = new THREE.Mesh(wingGeo, wingMat); upper.position.set(0, 2.0, -0.3);
  const lower = new THREE.Mesh(wingGeo, wingMat); lower.position.set(0, 0.55, -0.3);
  group.add(upper, lower);

  // 翼间支柱
  const strutGeo = new THREE.BoxGeometry(0.12, 1.6, 0.12);
  for (const sx of [-3.6, 3.6]) for (const sz of [-0.9, 0.5]) {
    const st = new THREE.Mesh(strutGeo, dark);
    st.position.set(sx, 1.25, sz);
    group.add(st);
  }

  // 尾翼
  const fin = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.5, 1.3), red);
  fin.position.set(0, 1.5, 3.3);
  const stab = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.1, 1.1), cream);
  stab.position.set(0, 0.95, 3.4);
  group.add(fin, stab);

  // 螺旋桨
  const prop = new THREE.Group();
  for (let i = 0; i < 2; i++) {
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.28, 2.6, 0.08), cream);
    blade.rotation.z = (i * Math.PI) / 2;
    prop.add(blade);
  }
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.3, 8), redDark);
  hub.rotation.x = Math.PI / 2;
  prop.add(hub);
  prop.position.set(0, 0.6, -3.95);
  group.add(prop);

  // 飞行员：飞行帽 + 风镜小纸人
  const head = new THREE.Mesh(new THREE.CircleGeometry(0.42, 12), skin);
  head.position.set(0, 1.55, -1.2);
  const cap = new THREE.Mesh(new THREE.CircleGeometry(0.45, 12, 0, Math.PI), dark);
  cap.position.set(0, 1.62, -1.21);
  const gog = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.14, 0.06), toon('#d8e2ea'));
  gog.position.set(0, 1.58, -1.55);
  group.add(head, cap, gog);

  // 轮组
  const wheelGeo = new THREE.CylinderGeometry(0.55, 0.55, 0.25, 12);
  for (const sx of [-1.1, 1.1]) {
    const w = new THREE.Mesh(wheelGeo, dark);
    w.rotation.z = Math.PI / 2;
    w.position.set(sx, -0.35, -0.6);
    const hubc = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.28, 8), red);
    hubc.rotation.z = Math.PI / 2;
    hubc.position.copy(w.position);
    group.add(w, hubc);
  }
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
    group.rotation.y = state.yaw;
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
      prop.rotation.y = s.propSpin;
      applyTransform();
    },
    applyTransform,
  };
}
