// 无头截图五大陆 + 海岛 + 起点，输出 frames/ 并打印控制台错误与场景统计
import { launchChrome, cdpSession, bootPage } from './cdp-helper.mjs';
import { writeFileSync, mkdirSync } from 'node:fs';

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
    ['08-seam-east', "goto(955,-200,18)"],   // 东向 x=±960 环形接缝低空，地形/海面无跳变
    ['09-water-low', "goto(-820,-120,12)"],  // 掠海：GPU 浪起伏 + 浪痕滚动
    ['10-biplane', "goto(0,-40,22)"],        // 重建双翼机第三人称背影（机身/双翼/支柱/尾翼）
  ];
  for (const [name, cmd] of shots) {
    await session.eval(`window.__papercraft.${cmd}`);
    await session.wait(2600); // 等待铰链弹起 settle
    const out = await session.shot(name);
    const st = await session.eval('window.__papercraft.stats()');
    console.log(name, '->', out, '| active popups:', st.active, '| region:', st.region);
  }
  // 11-foam：追踪相机只看前方、岛岸落在身后；自定义相机对岛岸取景（同步 render + toDataURL，避免被主循环覆盖）
  await session.eval("window.__papercraft.goto(-430,-430,20)");
  await session.wait(1600);
  const foamB64 = await session.eval(`(() => {
    const pc = window.__papercraft;
    pc.camera.position.set(-355, 19, -355);
    pc.camera.lookAt(-432, 0, -432);
    pc.renderer.render(pc.scene, pc.camera);
    return pc.renderer.domElement.toDataURL('image/png').split(',')[1];
  })()`);
  mkdirSync('frames', { recursive: true });
  writeFileSync('frames/11-foam.png', Buffer.from(foamB64, 'base64'));
  console.log('11-foam -> frames/11-foam.png（自定义相机）');

  // 12-north-castle：北门城堡正面 + 身后北岸相连山脊（自定义相机同帧取帧）
  const customShot = async (name, gotoCmd, waitMs, camPos, look) => {
    await session.eval(`window.__papercraft.${gotoCmd}`);
    await session.wait(waitMs);
    const b64 = await session.eval(`(() => {
      const pc = window.__papercraft;
      pc.camera.position.set(${camPos.join(',')});
      pc.camera.lookAt(${look.join(',')});
      pc.renderer.render(pc.scene, pc.camera);
      return pc.renderer.domElement.toDataURL('image/png').split(',')[1];
    })()`);
    writeFileSync(`frames/${name}.png`, Buffer.from(b64, 'base64'));
    console.log(`${name} -> frames/${name}.png（自定义相机）`);
  };
  await customShot('12-north-castle', 'goto(0,-92,30)', 2000, [2, 30, -94], [0, 9, -143]);
  // 13-east-river：城东河高空斜视（河弯 + 东海口），聚落避让河道
  await customShot('13-east-river', 'goto(200,-40,70)', 2000, [232, 96, -26], [205, 0, 10]);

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
