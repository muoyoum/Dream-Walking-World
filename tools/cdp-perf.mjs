// 无头性能采样：4 秒 rAF 帧时间分位、draw call / 三角形 / 显存资源 / JS 堆
// 注意：headless --disable-gpu 走 SwiftShader 软件渲染，fps 低于真机 GPU，仅作回归对比
import { launchChrome, cdpSession, bootPage } from './cdp-helper.mjs';

const chrome = launchChrome(true);
const SAMPLE = `(async () => {
  const frames = [];
  let last = performance.now();
  await new Promise(res => {
    const t0 = performance.now();
    function tick(now) {
      frames.push(now - last); last = now;
      if (now - t0 < 4000) requestAnimationFrame(tick); else res();
    }
    requestAnimationFrame(tick);
  });
  frames.sort((a, b) => a - b);
  const p = q => +frames[Math.min(frames.length - 1, Math.floor(frames.length * q))].toFixed(2);
  const r = window.__papercraft.renderer.info;
  return {
    fps: Math.round(1000 / (frames.reduce((a, b) => a + b, 0) / frames.length)),
    p50: p(0.5), p95: p(0.95), max: +frames[frames.length - 1].toFixed(2),
    calls: r.render.calls, triangles: r.render.triangles,
    geometries: r.memory.geometries, textures: r.memory.textures,
    active: window.__papercraft.stats().active,
    popups: window.__papercraft.stats().popups,
    heapMB: performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) : null,
  };
})()`;
try {
  const session = await cdpSession(() => {});
  await session.waitForHook('__papercraft');
  await session.wait(3000);
  await bootPage(session);

  const P = 'window.__papercraft';
  const cases = [
    ['human-held', `${P}.holdFly(); ${P}.gotoRegion('human')`],
    ['dwarf-held', `${P}.holdFly(); ${P}.gotoRegion('dwarf')`],
    ['elf-held', `${P}.holdFly(); ${P}.gotoRegion('elf')`],
    ['demon-held', `${P}.holdFly(); ${P}.gotoRegion('demon')`],
    ['dragon-held', `${P}.holdFly(); ${P}.gotoRegion('dragon')`],
    ['human-fly', `${P}.resumeFly(); ${P}.gotoRegion('human')`],
    ['elf-fly', `${P}.resumeFly(); ${P}.gotoRegion('elf')`],
    ['demon-fly', `${P}.resumeFly(); ${P}.gotoRegion('demon')`],
    ['sea-fly', `${P}.resumeFly(); ${P}.goto(-820,-120,30)`],
  ];
  for (const [name, cmd] of cases) {
    await session.eval(cmd);
    await session.wait(1800); // 等铰链状态切换稳定
    await session.sendGC?.(); // 强制 GC，取稳态堆而非瞬时垃圾
    const s = await session.eval(SAMPLE);
    console.log(name.padEnd(11), JSON.stringify(s));
  }
  session.close();
  chrome.kill();
} catch (e) {
  console.error('PERF FAIL:', e.message);
  chrome.kill();
  process.exit(1);
}
setTimeout(() => process.exit(0), 500);
