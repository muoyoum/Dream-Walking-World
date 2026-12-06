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
  return {
    seamX, seamZ, periodic, centerFlat,
    lo, hi, nan, samples,
    vertices: pos.count, badNormal,
    meshMinY: Math.min(...vertYs), meshMaxY: Math.max(...vertYs),
    triangles: terrain.geometry.index ? terrain.geometry.index.count / 3 : pos.count / 3,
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
  ok(r.lo >= -1.3 && r.hi <= 6, `高度范围落在 [-1.3, 6]（实际 [${r.lo.toFixed(3)}, ${r.hi.toFixed(3)}]）`);
  ok(r.vertices === 129 * 129, `地形顶点数 = 129²=16641（实际 ${r.vertices}）`);
  ok(r.triangles === 32768, `地形三角形 = 32768（实际 ${r.triangles}）`);
  ok(r.badNormal === 0, `法线全部有限（异常 ${r.badNormal}）`);
  ok(Math.abs(r.meshMinY - r.lo) < 0.05 && Math.abs(r.meshMaxY - r.hi) < 0.05,
    `网格烘焙高度与 heightAt 一致（mesh [${r.meshMinY.toFixed(2)}, ${r.meshMaxY.toFixed(2)}]）`);

  await session.gotoRegion?.();
  await session.eval("window.__papercraft.holdFly(); window.__papercraft.gotoRegion('human')");
  await session.wait(1200);
  await session.shot('terrain-01-human');
  await session.eval("window.__papercraft.goto(700, -200, 40)");
  await session.wait(1200);
  await session.shot('terrain-02-coast');
  console.log('range:', JSON.stringify({ lo: +r.lo.toFixed(3), hi: +r.hi.toFixed(3) }));
  session.close();
} catch (e) {
  console.error('TERRAIN FAIL:', e.message);
  failures++;
}
chrome.kill();
setTimeout(() => process.exit(failures ? 1 : 0), 500);
