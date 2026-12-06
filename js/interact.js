// 交互：15 个穿环（每区 3）+ 5 枚纹章 + 区域发现
import * as THREE from '../vendor/three.module.js';
import { GRADIENT_MAP, toon } from './paper.js';
import { REGION_DEFS, regionAt, sampleInRegion } from './ground.js';
import { mulberry32, rrange, wrap, wrapDelta } from './rng.js';

export function buildInteract(scene) {
  const rng = mulberry32(8831);
  const rings = [], crests = [];

  // ---- 纸环：每区 3 个，沿区域中心放射布置 ----
  for (const d of REGION_DEFS) {
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 + rng();
      const rr = d.r * (0.45 + rng() * 0.3);
      const x = wrap(d.center[0] + Math.cos(a) * rr);
      const z = wrap(d.center[1] + Math.sin(a) * rr);
      const mat = toon(d.accent, { emissive: new THREE.Color(d.accent), emissiveIntensity: 0.35 });
      const torus = new THREE.Mesh(new THREE.TorusGeometry(4.4, 0.34, 8, 26), mat);
      torus.position.set(x, 22 + rng() * 8, z);
      torus.rotation.y = rng() * Math.PI;
      torus.castShadow = true;
      // 环内飘带
      const ribbon = new THREE.Mesh(new THREE.BoxGeometry(0.5, 3.4, 0.08), toon('#f0e2c2'));
      ribbon.position.set(0, -5.6, 0);
      torus.add(ribbon);
      scene.add(torus);
      rings.push({ mesh: torus, region: d.id, x, z, y: torus.position.y, passed: false, pulse: 0, baseY: torus.position.y });
    }
  }

  // ---- 五纹章：各区中心附近悬浮 ----
  for (const d of REGION_DEFS) {
    const [x, z] = sampleInRegion(rng, d.id, 0.35);
    const shape = new THREE.Shape();
    shape.absarc(0, 0, 2.1, 0, Math.PI * 2, false);
    const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.18, bevelEnabled: false });
    geo.translate(0, 0, -0.09);
    const gold = toon('#e8b84a', { emissive: 0x8a5a10, emissiveIntensity: 0.7 });
    const medal = new THREE.Mesh(geo, [gold, toon('#7a5220')]);
    medal.position.set(x, 18, z);
    medal.castShadow = true;
    // 纹章星形印记
    const star = new THREE.Mesh(new THREE.CircleGeometry(1.1, 10), toon('#8a3b28'));
    star.position.z = 0.12;
    medal.add(star);
    scene.add(medal);
    crests.push({ mesh: medal, region: d.id, x, z, y: 18, got: false, phase: rng() * 7 });
  }

  const state = {
    ringsPassed: 0,
    crestsGot: 0,
    discovered: new Set(),
    currentRegion: 'human',
  };
  const listeners = [];
  const on = (fn) => listeners.push(fn);
  function emit(ev) { for (const fn of listeners) fn(ev); }

  function update(dt, t, pos) {
    const reg = regionAt(pos.x, pos.z);
    if (reg !== state.currentRegion && reg !== 'sea' && reg !== 'isle') {
      state.currentRegion = reg;
      if (!state.discovered.has(reg)) {
        state.discovered.add(reg);
        const d = REGION_DEFS.find(q => q.id === reg);
        emit({ type: 'discover', region: reg, name: d.name, desc: d.desc });
      } else {
        const d = REGION_DEFS.find(q => q.id === reg);
        emit({ type: 'enter', region: reg, name: d.name, desc: d.desc });
      }
    } else if (reg === 'sea' || reg === 'isle') {
      state.currentRegion = reg;
      emit({ type: 'enter', region: reg, name: reg === 'isle' ? '沙洲小岛' : '环海', desc: '大陆之间的蔚蓝水道' });
    }

    // 穿环检测：水平距离 + 高度差
    for (const r of rings) {
      r.mesh.position.y = r.baseY + Math.sin(t * 1.3 + r.x) * 0.8;
      if (r.pulse > 0) {
        r.pulse -= dt * 2.4;
        const s = 1 + Math.sin(r.pulse * Math.PI) * 0.35;
        r.mesh.scale.setScalar(s);
        if (r.pulse <= 0) r.mesh.scale.setScalar(1);
      }
      if (r.passed) continue;
      const dx = wrapDelta(pos.x, r.x), dz = wrapDelta(pos.z, r.z);
      const dy = pos.y - r.mesh.position.y;
      if (dx * dx + dz * dz < 7.4 * 7.4 && Math.abs(dy) < 7) {
        r.passed = true;
        r.pulse = 1;
        state.ringsPassed++;
        r.mesh.material = toon('#f0e2c2');
        emit({ type: 'ring', region: r.region, count: state.ringsPassed });
      }
    }
    // 纹章拾取
    for (const c of crests) {
      if (c.got) continue;
      c.mesh.rotation.y += dt * 1.4;
      c.mesh.position.y = c.y + Math.sin(t * 1.6 + c.phase) * 1.1;
      const dx = wrapDelta(pos.x, c.x), dz = wrapDelta(pos.z, c.z), dy = pos.y - c.mesh.position.y;
      if (dx * dx + dz * dz + dy * dy < 7 * 7) {
        c.got = true;
        c.mesh.visible = false;
        state.crestsGot++;
        emit({ type: 'crest', region: c.region, count: state.crestsGot });
      }
    }
    return state;
  }

  return {
    update, on, state, rings, crests,
    // CDP 验证用：传送到某个未穿过的环前方
    debugRing(idx) {
      const r = rings[((idx % rings.length) + rings.length) % rings.length];
      return { x: wrap(r.x - 14), y: r.y, z: r.z, ring: r };
    },
    debugCrest(idx) {
      const c = crests[((idx % crests.length) + crests.length) % crests.length];
      return { x: wrap(c.x - 10), y: c.y, z: c.z, crest: c };
    },
  };
}
