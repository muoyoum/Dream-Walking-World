// 3D 折纸件验收：样件阵列 mesh 数 3-7、材质全 MeshToonMaterial、几何缓存有界、人偶动画钩子、无 NaN
import { launchChrome, cdpSession, bootPage } from './cdp-helper.mjs';

const chrome = launchChrome(true);
let failures = 0;
const ok = (cond, msg) => { console.log((cond ? 'PASS' : 'FAIL') + ' - ' + msg); if (!cond) failures++; };

const PROBE = `(() => {
  const pc = window.__papercraft;
  const first = pc.debugFolds();
  const grp = pc.scene.getObjectByName('debug-folds');
  const pieces = [];
  pc.scene.updateMatrixWorld(true);
  for (const root of grp.children) {
    let meshes = 0, badMat = 0, noShadow = 0, nan = 0;
    const mats = new Set();
    root.traverse(o => {
      if (!o.isMesh) return;
      meshes++;
      const m = Array.isArray(o.material) ? o.material : [o.material];
      for (const mm of m) {
        mats.add(mm.type);
        if (mm.type !== 'MeshToonMaterial') badMat++;
      }
      if (!o.castShadow) noShadow++;
      if (!o.matrixWorld.elements.every(Number.isFinite)) nan++;
    });
    pieces.push({ name: root.name, meshes, mats: [...mats], badMat, noShadow, nan,
      hasAnim: typeof root.userData.animate === 'function' });
  }
  // 再建一遍：几何缓存不得增长（分桶复用）
  pc.debugFolds();
  const geoAfterRebuild = pc.foldGeoCount();
  const geoBounded = geoAfterRebuild === first.geoCount && geoAfterRebuild <= 280;
  // 人偶动画：两组姿态应产生不同四肢转角，且不抛错
  const puppets = grp.children.filter(r => r.name.startsWith('fold-puppet'));
  const anim = puppets.map(r => {
    r.userData.animate(1.0);
    const a = r.userData.limbs.armL.rotation.x;
    r.userData.animate(5.0);
    const b = r.userData.limbs.armL.rotation.x;
    return { name: r.name, moves: a !== b, hasLimbs: !!r.userData.limbs };
  });
  return { first, pieces, geoAfterRebuild, geoBounded, anim };
})()`;

try {
  const session = await cdpSession();
  await session.waitForHook('__papercraft');
  await bootPage(session);
  await session.wait(600);

  const r = await session.eval(PROBE);
  ok(r.first.count === 90, `样件 90 件全部建出（实际 ${r.first.count}）`);
  ok(r.pieces.every(p => p.meshes >= 3 && p.meshes <= 7),
    '每件 mesh 数在 3-7：' + r.pieces.map(p => `${p.name}=${p.meshes}`).join(' '));
  ok(r.pieces.every(p => p.badMat === 0), '所有材质均为 MeshToonMaterial');
  ok(r.pieces.every(p => p.noShadow === 0), '所有 mesh 投射阴影');
  ok(r.pieces.every(p => p.nan === 0), '世界坐标无 NaN');
  ok(r.geoBounded, `几何缓存有界且重建不增长（${r.first.geoCount} → ${r.geoAfterRebuild}，上限 280）`);
  ok(r.anim.length === 2 && r.anim.every(a => a.moves && a.hasLimbs),
    '人偶四肢 pivot 齐全且 animate(t) 产生摆动：' + r.anim.map(a => `${a.name}:moves=${a.moves}`).join(' '));

  // 截图：俯览 + 左右近景两段（阵列宽 75，窄长焦一帧收不下；相机落点在飞机前方 17 单位）
  // 注意 goto 参数顺序是 (x, z, y)；debugFolds 已隐藏全场立绘，样件独占压平广场
  await session.eval("window.__papercraft.holdFly()");
  await session.eval("window.__papercraft.goto(0, -30, 22); window.__papercraft.plane.state.yaw = 0; window.__papercraft.plane.applyTransform()");
  await session.wait(900);
  await session.shot('fold-01-overview');
  await session.eval("window.__papercraft.goto(-26, -26, 15); window.__papercraft.plane.state.yaw = 0; window.__papercraft.plane.applyTransform()");
  await session.wait(900);
  await session.shot('fold-02-left');
  await session.eval("window.__papercraft.goto(26, -26, 15); window.__papercraft.plane.state.yaw = 0; window.__papercraft.plane.applyTransform()");
  await session.wait(900);
  await session.shot('fold-03-right');
  // 人偶近景（row1 末两件 x=22.5/37.5, z=10.5）
  await session.eval("window.__papercraft.goto(30, -7, 9); window.__papercraft.plane.state.yaw = 0; window.__papercraft.plane.applyTransform()");
  await session.wait(900);
  await session.shot('fold-04-puppets');

  const errs = session.consoleEvents.filter(e => e.method === 'Runtime.exceptionThrown');
  ok(errs.length === 0, `控制台无未捕获异常（实际 ${errs.length}）`);
  session.close();
} catch (e) {
  console.error('FOLD FAIL:', e.message);
  failures++;
}
chrome.kill();
setTimeout(() => process.exit(failures ? 1 : 0), 500);
