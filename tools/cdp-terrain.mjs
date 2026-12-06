// 3D 地形断言：环形接缝、周期恒等、聚落压平、高度范围、无 NaN、网格顶点/法线
import { launchChrome, cdpSession, bootPage } from './cdp-helper.mjs';

const chrome = launchChrome(true);
let failures = 0;
const ok = (cond, msg) => { console.log((cond ? 'PASS' : 'FAIL') + ' - ' + msg); if (!cond) failures++; };

const PROBE = `(() => {
  const h = window.__papercraft.terrain.heightAt;
  const seamX = [], seamZ = [], periodic = [];
  for (const z of [-959, -700, -450, -120, 0, 137, 460, 800, 959]) {
    seamX.push(Math.abs(h(-960, z) - h(960, z)));
  }
  for (const x of [-959, -700, -450, -120, 0, 137, 460, 800, 959]) {
    seamZ.push(Math.abs(h(x, -960) - h(x, 960)));
  }
  // 周期恒等：平移 ±1920 后多点比对
  const probes = [[-812, 344], [53, -712], [610, 222], [-333, -555], [901, 890], [12, 12]];
  for (const [x, z] of probes) {
    periodic.push(Math.abs(h(x, z) - h(x + 1920, z)));
    periodic.push(Math.abs(h(x, z) - h(x - 1920, z + 1920)));
  }
  // 五区中心 r<55 压平为 0
  const centers = [[0, 0], [-560, 0], [560, 0], [0, 560], [0, -560]];
  const centerFlat = centers.map(([cx, cz]) => {
    let m = 0;
    for (const [dx, dz] of [[0, 0], [30, 18], [-42, 26], [12, -50], [-54, -8]]) {
      m = Math.max(m, Math.abs(h(cx + dx, cz + dz)));
    }
    return m;
  });
  // 全域扫描：范围 + NaN
  let lo = Infinity, hi = -Infinity, nan = 0, samples = 0;
  for (let x = -960; x < 960; x += 17) {
    for (let z = -960; z < 960; z += 19) {
      const y = h(x, z);
      if (!Number.isFinite(y)) { nan++; continue; }
      if (y < lo) lo = y;
      if (y > hi) hi = y;
      samples++;
    }
  }
  // 网格校验
  const terrain = window.__papercraft.scene.children.find(o => o.name === 'terrain');
  const pos = terrain.geometry.attributes.position;
  const nor = terrain.geometry.attributes.normal;
  let badNormal = 0;
  for (let i = 0; i < nor.count; i++) {
    if (![nor.getX(i), nor.getY(i), nor.getZ(i)].every(Number.isFinite)) badNormal++;
  }
  const vertYs = [];
  for (let i = 0; i < pos.count; i++) vertYs.push(pos.getY(i));
  // 相连山脊：存在、折纸面材质、单链三角有界（一条链一几何一绘制）
  const ridgeMeshes = window.__papercraft.scene.children.filter(o => o.name === 'ridge');
  const ridges = ridgeMeshes.map(o => ({
    tris: o.geometry.index ? o.geometry.index.count / 3 : o.geometry.attributes.position.count / 3,
    mat: o.material.type,
  }));
  // 海面：实例数有界、浪随时间变化且接缝周期恒等
  const w = window.__papercraft.water;
  const wo = w.waveOffset;
  const waveMove = Math.abs(wo(400, -300, 1.0) - wo(400, -300, 4.0));
  const waveSeam = Math.abs(wo(-960, 233, 2.5) - wo(960, 233, 2.5));
  const wavePeriod = Math.abs(wo(120, 70, 2.5) - wo(120 + 1920, 70 - 1920, 2.5));
  return {
    seamX, seamZ, periodic, centerFlat,
    lo, hi, nan, samples,
    vertices: pos.count, badNormal,
    meshMinY: Math.min(...vertYs), meshMaxY: Math.max(...vertYs),
    triangles: terrain.geometry.index ? terrain.geometry.index.count / 3 : pos.count / 3,
    ridges,
    foamSpots: w.spots, foamCap: w.foam.instanceMatrix.count,
    waveMove, waveSeam, wavePeriod,
    seaName: w.sea.name, seaSeg: w.sea.geometry.parameters.widthSegments,
  };
})()`;

try {
  const session = await cdpSession();
  await session.waitForHook('__papercraft');
  await session.wait(2500);
  await bootPage(session);
  await session.wait(800);

  const r = await session.eval(PROBE);
  ok(r.seamX.every(d => d < 1e-9), `X 接缝 |h(-960,z)-h(960,z)|<1e-9（最大 ${Math.max(...r.seamX).toExponential(2)}）`);
  ok(r.seamZ.every(d => d < 1e-9), `Z 接缝 |h(x,-960)-h(x,960)|<1e-9（最大 ${Math.max(...r.seamZ).toExponential(2)}）`);
  ok(r.periodic.every(d => d < 1e-9), `周期 1920 恒等（最大差 ${Math.max(...r.periodic).toExponential(2)}）`);
  ok(r.centerFlat.every(m => m < 1e-9), `五区中心 r<55 完全压平（最大 |h|=${Math.max(...r.centerFlat).toExponential(2)}）`);
  ok(r.nan === 0, `全域 ${r.samples} 采样无 NaN（实际 ${r.nan}）`);
  ok(r.lo >= -1.3 && r.hi <= 10, `高度范围落在 [-1.3, 10]（实际 [${r.lo.toFixed(3)}, ${r.hi.toFixed(3)}]）`);
  ok(r.vertices === 97 * 97, `地形顶点数 = 97²=9409（实际 ${r.vertices}）`);
  ok(r.triangles === 18432, `地形三角形 = 18432（实际 ${r.triangles}）`);
  ok(r.badNormal === 0, `法线全部有限（异常 ${r.badNormal}）`);
  // 窄山脊宽 26 < 探针步长 17~19，网格顶点可能比稀疏探针更贴近链心，允许 meshMax 略高于采样 hi
  ok(Math.abs(r.meshMinY - r.lo) < 0.05 && r.meshMaxY <= r.hi + 1.2 && r.meshMaxY <= 10,
    `网格烘焙高度与 heightAt 一致（mesh [${r.meshMinY.toFixed(2)}, ${r.meshMaxY.toFixed(2)}] vs 采样 hi ${r.hi.toFixed(2)}）`);

  // 相连山脊
  ok(r.ridges.length >= 1 && r.ridges.every(q => q.mat === 'MeshToonMaterial' && q.tris <= 200),
    `相连山脊存在且单链三角 ≤200、折纸 toon 材质（实际 ${JSON.stringify(r.ridges)}）`);

  // 海面 / 泡沫
  ok(r.seaName === 'water' && r.seaSeg === 48, `动画海存在且为 48 段（seg=${r.seaSeg}）`);
  ok(r.foamSpots > 0 && r.foamCap <= 360, `泡沫实例有界 1..360（实际 ${r.foamSpots}/${r.foamCap}）`);
  ok(r.waveMove > 0.05, `浪高随时间变化（Δ=${r.waveMove.toFixed(3)}）`);
  ok(r.waveSeam < 1e-9 && r.wavePeriod < 1e-9,
    `浪公式接缝/周期恒等（seam=${r.waveSeam.toExponential(1)}, period=${r.wavePeriod.toExponential(1)}）`);

  await session.eval("window.__papercraft.holdFly(); window.__papercraft.gotoRegion('human')");
  await session.wait(1200);
  await session.shot('terrain-01-human');
  await session.eval("window.__papercraft.goto(700, -200, 40)");
  await session.wait(1200);
  await session.shot('terrain-02-coast');
  // 两个时刻的海面截图（浪相位不同，肉眼对照波纹位置）
  await session.eval("window.__papercraft.goto(-820, -120, 26)");
  await session.wait(1000);
  await session.eval("window.__papercraft.water.paused = true; window.__papercraft.water.setTime(1.0)");
  await session.shot('terrain-03-sea-t1');
  await session.eval("window.__papercraft.water.setTime(9.0)");
  await session.shot('terrain-04-sea-t2');
  await session.eval("window.__papercraft.water.paused = false");
  console.log('range:', JSON.stringify({ lo: +r.lo.toFixed(3), hi: +r.hi.toFixed(3) }));
  session.close();
} catch (e) {
  console.error('TERRAIN FAIL:', e.message);
  failures++;
}
chrome.kill();
setTimeout(() => process.exit(failures ? 1 : 0), 500);
