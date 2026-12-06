// 无头截图五大陆 + 海岛 + 起点，输出 frames/ 并打印控制台错误与场景统计
import { launchChrome, cdpSession, bootPage } from './cdp-helper.mjs';

const chrome = launchChrome(true);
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
  await session.wait(3000); // 等待世界构建（约千个立绘）
  const buildStats = await session.eval('window.__papercraft.stats()');
  console.log('build stats:', JSON.stringify(buildStats));
  await bootPage(session);

  await session.eval("window.__papercraft.holdFly()"); // 冻结飞行，定位截图
  const shots = [
    ['00-human', "gotoRegion('human')"],
    ['01-dwarf', "gotoRegion('dwarf')"],
    ['02-elf', "gotoRegion('elf')"],
    ['03-demon', "gotoRegion('demon')"],
    ['04-dragon', "gotoRegion('dragon')"],
    ['05-isle', "goto(-430,-430,30)"],
    ['06-sea', "goto(-820,-120,30)"],
    ['07-city-low', "goto(0,0,16)"],
  ];
  for (const [name, cmd] of shots) {
    await session.eval(`window.__papercraft.${cmd}`);
    await session.wait(2600); // 等待铰链弹起 settle
    const out = await session.shot(name);
    const st = await session.eval('window.__papercraft.stats()');
    console.log(name, '->', out, '| active popups:', st.active, '| region:', st.region);
  }
  // 弹起复现验证：飞回再飞离再飞回（保持冻结）
  await session.eval("window.__papercraft.goto(0,0,26)");
  await session.wait(2000);
  const firstActive = (await session.eval('window.__papercraft.stats()')).active;
  await session.eval("window.__papercraft.goto(300,300,26)");
  await session.wait(2200);
  await session.eval("window.__papercraft.goto(0,0,26)");
  await session.wait(2200);
  const secondActive = (await session.eval('window.__papercraft.stats()')).active;
  console.log(`re-popup check: first=${firstActive} second=${secondActive}`, secondActive > 0 ? 'PASS' : 'FAIL');

  const errors = session.consoleEvents.filter(m =>
    m.method === 'Runtime.exceptionThrown' ||
    (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error'));
  console.log('console errors:', errors.length);
  session.close();
} catch (e) {
  console.error('TEST FAIL:', e.message);
} finally {
  chrome.kill();
  setTimeout(() => process.exit(0), 500);
}
