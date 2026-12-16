// 无头交互验证：五区发现 → 15 穿环 → 5 纹章 → 音频启动；全程统计控制台错误
import { launchChrome, cdpSession, bootPage } from './cdp-helper.mjs';

const chrome = launchChrome(true);
let failures = 0;
const ok = (cond, msg) => { console.log((cond ? 'PASS' : 'FAIL') + ' - ' + msg); if (!cond) failures++; };
try {
  const session = await cdpSession(msg => {
    if (msg.method === 'Runtime.exceptionThrown') {
      console.log('[exception]', msg.params.exceptionDetails.exception?.description || msg.params.exceptionDetails.text);
    }
    if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') {
      console.log('[console.error]', msg.params.args.map(a => a.value || a.description).join(' '));
    }
  });
  await session.waitForHook('__papercraft');
  await session.wait(3000);
  await bootPage(session);
  await session.eval("window.__papercraft.holdFly()");
  await session.wait(500);

  // ---- 1. 五区发现（human 在点击启程时已发现）----
  const order = ['dwarf', 'elf', 'demon', 'dragon'];
  for (const id of order) {
    await session.eval(`window.__papercraft.gotoRegion('${id}')`);
    await session.wait(1200);
  }
  await session.eval("window.__papercraft.gotoRegion('human')");
  await session.wait(800);
  const discovered = await session.eval('window.__papercraft.stats().discovered');
  ok(discovered.length === 5 && order.every(id => discovered.includes(id)),
    `五区全部发现（got ${discovered.length}: ${discovered.join(',')}）`);

  // ---- 2. 15 个穿环：从环侧 14 单位分两步逼近，模拟飞穿 ----
  let prev = (await session.eval('window.__papercraft.stats()')).rings;
  ok(prev === 0, '穿环计数初始为 0');
  for (let i = 0; i < 15; i++) {
    const t = await session.eval(`(() => { const r = window.__papercraft.interact.debugRing(${i}); return { x: r.x, y: r.y, z: r.z }; })()`);
    await session.eval(`window.__papercraft.goto(${t.x + 7}, ${t.z}, ${t.y})`);
    await session.wait(350);
    await session.eval(`window.__papercraft.goto(${t.x}, ${t.z}, ${t.y})`);
    await session.wait(450);
    const now = await session.eval('window.__papercraft.stats().rings');
    ok(now === i + 1, `穿环 #${i + 1} 计数 +1（rings=${now}）`);
    prev = now;
  }
  const ringsLeft = await session.eval('window.__papercraft.interact.rings.filter(r => !r.passed).length');
  ok(ringsLeft === 0, '全部 15 环标记 passed');

  // ---- 3. 5 枚纹章：逼近拾取 ----
  for (let i = 0; i < 5; i++) {
    const t = await session.eval(`(() => { const c = window.__papercraft.interact.debugCrest(${i}); return { x: c.x, y: c.y, z: c.z }; })()`);
    await session.eval(`window.__papercraft.goto(${t.x + 10}, ${t.z}, ${t.y})`);
    await session.wait(300);
    await session.eval(`window.__papercraft.goto(${t.x}, ${t.z}, ${t.y})`);
    await session.wait(400);
    const now = await session.eval('window.__papercraft.stats().crests');
    ok(now === i + 1, `纹章 #${i + 1} 拾取（crests=${now}）`);
  }
  const crestsLeft = await session.eval('window.__papercraft.interact.crests.filter(c => !c.got).length');
  ok(crestsLeft === 0, '全部 5 纹章标记 got 且隐藏');

  // ---- 4. 音频：点击启程后系统启动，BGM 为循环 MP3、音量可调 ----
  const audioStarted = await session.eval('window.__papercraft.audio.started');
  ok(audioStarted === true, '音频系统已启动（BGM/音效就绪）');
  const bgm = await session.eval(`(() => {
    const a = window.__papercraft.audio;
    const el = a.bgm;
    const before = a.volume;
    a.setVolume(0.3);
    const afterSet = el ? +el.volume.toFixed(2) : null;
    a.setVolume(before);
    return {
      src: el ? el.getAttribute('src') : null,
      loop: el ? el.loop : null,
      afterSet,
      restored: el ? +el.volume.toFixed(2) : null,
      muted: a.muted,
    };
  })()`);
  ok(bgm.src && bgm.src.endsWith('bgm-night-flight.mp3'), `BGM 源为 MP3（${bgm.src}）`);
  ok(bgm.loop === true, 'BGM 循环播放（loop=true）');
  ok(bgm.afterSet === 0.3 && bgm.restored === 0.6, `音量可调且恢复（setVolume 后 ${bgm.afterSet}，恢复 ${bgm.restored}）`);
  ok(bgm.muted === false, '初始非静音');

  const errors = session.consoleEvents.filter(m =>
    m.method === 'Runtime.exceptionThrown' ||
    (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error'));
  ok(errors.length === 0, `全程零控制台错误（实际 ${errors.length}）`);

  const final = await session.eval('window.__papercraft.stats()');
  console.log('final stats:', JSON.stringify(final));
  session.close();
  chrome.kill();
} catch (e) {
  console.error('TEST FAIL:', e.message);
  chrome.kill();
  failures++;
}
setTimeout(() => process.exit(failures ? 1 : 0), 500);
