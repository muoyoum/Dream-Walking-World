// 前向预判弹起验收：最高速 82.5u/s 下，所有前方立绘在飞机抵达前完全站起（p>0.95），身后件折回
import { launchChrome, cdpSession, bootPage } from './cdp-helper.mjs';

const chrome = launchChrome(true);
let failures = 0;
const ok = (cond, msg) => { console.log((cond ? 'PASS' : 'FAIL') + ' - ' + msg); if (!cond) failures++; };

// 与 paper.js PopupManager 常量同源（页面未导出，纯数学复刻）
const FWD = 215, SIDE = 105, BACK = 25, NEAR = 95, FOLD_R = 160, FOLD_BACK = 80;
const MAX_SPEED = 82.5;

// 页面侧探针：常量与 paper.js PopupManager 同值硬编码（页面访问不到 Node 常量）
const STATIC_PROBE = `(() => {
  const FWD = 215, SIDE = 105, MAX_SPEED = 82.5;
  const mgr = window.__papercraft.mgr;
  const yaw = 0, sy = Math.sin(yaw), cy = Math.cos(yaw);
  // 全域静态核算：每个件在航向上的触发前距 → 最高速抵达时间
  const rows = [];
  let minEntryCore = Infinity, minEntryAll = Infinity;
  for (const it of mgr.items) {
    const dx = it.x, dz = it.z; // 飞机在原点、yaw=0
    const f = dx * sy + dz * cy;
    const s = dx * cy - dz * sy;
    if (f <= 0) continue; // 只统计前方航路上的件
    // 椭圆半短轴 115 > 近盘半径 95，前方象限内近盘完全被椭圆包含，入口只算椭圆
    let entry = null;
    if (Math.abs(s) < SIDE) entry = FWD * Math.sqrt(1 - (s / SIDE) ** 2);
    if (entry != null) {
      const t = entry / MAX_SPEED;
      minEntryAll = Math.min(minEntryAll, t);
      if (Math.abs(s) < 80) minEntryCore = Math.min(minEntryCore, t);
      rows.push({ f: +f.toFixed(1), s: +s.toFixed(1), entryT: +t.toFixed(2) });
    }
  }
  return { total: mgr.items.length, inWake: rows.length, minEntryCore, minEntryAll };
})()`;

// 动态：把一架“冻结的飞机”瞬移到人类城邦，前方 150-220 的件应在 1.5s 内站起而飞机原地未动
const DYN_PICK = `(() => {
  const pc = window.__papercraft;
  pc.holdFly();
  pc.goto(0, 0, 26);
  pc.plane.state.yaw = 0;
  pc.plane.applyTransform();
  const mgr = pc.mgr;
  const cand = mgr.items
    .map((it, i) => ({ it, i, f: it.z - 0, s: it.x - 0 }))
    .filter(q => q.f >= 130 && q.f <= 200 && Math.abs(q.s) < 60)
    .sort((a, b) => a.f - b.f)[0];
  if (!cand) return null;
  return { idx: cand.i, f: cand.f, s: cand.s, p0: cand.it.hinge.p, target0: cand.it.hinge.target };
})()`;

const DYN_CHECK = `(() => {
  const mgr = window.__papercraft.mgr;
  // 身后件必须折回；尾流外仍打开的件不得越过折回门；打开者多数在前方
  let behindOpen = 0, openTotal = 0, frontOpen = 0, violations = 0;
  for (const it of mgr.items) {
    const f = it.z, s = it.x, d2 = f * f + s * s;
    const inWake = f > -25 && (d2 < 95 * 95 || (f * f / 46225 + s * s / 11025 < 1));
    if (it.hinge.target === 1) {
      openTotal++;
      if (f > 0) frontOpen++;
      if (!inWake && (f < -(${FOLD_BACK}) - 1 || d2 > (${FOLD_R} + 10) ** 2)) violations++;
    }
    if (f < -120 && it.hinge.target === 1) behindOpen++;
  }
  return { behindOpen, openTotal, frontOpen, violations };
})()`;

try {
  const session = await cdpSession();
  await session.waitForHook('__papercraft');
  await bootPage(session);
  await session.wait(800);

  // ---- 静态时序核算（原点 yaw=0，覆盖全域件位） ----
  const stat = await session.eval(STATIC_PROBE);
  console.log('wake static:', JSON.stringify(stat));
  // 3D 化后每件铰链合并多张旧卡，总件数 1446→1349，尾流内密度等比下降；门限随整合后人口重标定
  ok(stat.inWake > 180, `尾流覆盖件数充足（实际 ${stat.inWake}/${stat.total}）`);
  ok(stat.minEntryCore >= 1.3,
    `核心走廊 |s|<80 最短触发时间 ≥1.3s（实际 ${stat.minEntryCore.toFixed(2)}s，弹簧+错峰需 ~1.22s）`);
  console.log(`椭圆侧缘最短触发 ${stat.minEntryAll.toFixed(2)}s（侧缘 105 单位在镜头视野外，仅报告不设门）`);

  // ---- 动态：先远遁让目标件折平，再瞬移回来计时 ----
  await session.eval("window.__papercraft.holdFly(); window.__papercraft.goto(-700, 700, 26)");
  await session.wait(2000);
  const pick = await session.eval(DYN_PICK);
  if (!pick) {
    ok(false, '前方 130-200 单位窗口内找到测试样件（RNG 漂移后窗口落空，需加宽 DYN_PICK）');
  } else {
  ok(pick && pick.p0 < 0.05 && pick.target0 === 0,
    `前方 ${pick ? pick.f.toFixed(0) : '?'} 单位的样件初始平躺（p=${pick ? pick.p0.toFixed(3) : 'null'}）`);
  await session.wait(1500);
  const after = await session.eval(`(() => {
    const it = window.__papercraft.mgr.items[${pick.idx}];
    return { p: it.hinge.p, target: it.hinge.target, visible: it.hinge.group.visible };
  })()`);
  const travelSec = pick.f / MAX_SPEED;
  ok(after.target === 1 && after.p > 0.95 && after.visible,
    `1.5s 内完全站起 p=${after.p.toFixed(3)}（最高速飞抵需 ${travelSec.toFixed(2)}s，余量 ${(travelSec - 1.5).toFixed(2)}s）`);

  // ---- 身后折回 / 开门一致性 ----
  await session.wait(600);
  const chk = await session.eval(DYN_CHECK);
  console.log('wake dynamic:', JSON.stringify(chk));
  ok(chk.behindOpen === 0, `身后 120 单位内无打开件（实际 ${chk.behindOpen}）`);
  ok(chk.violations === 0, `所有打开件都在折回门内（越界 ${chk.violations}）`);
  ok(chk.frontOpen / chk.openTotal >= 0.7, `打开件以前方为主（${chk.frontOpen}/${chk.openTotal}）`);
  }

  const errs = session.consoleEvents.filter(e => e.method === 'Runtime.exceptionThrown');
  ok(errs.length === 0, `控制台无未捕获异常（实际 ${errs.length}）`);
  session.close();
} catch (e) {
  console.error('POPUP FAIL:', e.message);
  failures++;
}
chrome.kill();
setTimeout(() => process.exit(failures ? 1 : 0), 500);
