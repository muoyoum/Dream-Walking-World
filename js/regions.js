// 五大陆 + 岛屿：全部纸艺立绘的印刷、折叠结构与摆放（确定性种子）
import * as THREE from '../vendor/three.module.js';
import {
  GRADIENT_MAP, toon, printTexture, paperBase, printLayer, makeCanvas, dot,
  blobShape, cardMesh, crossCard, foldedBox, Hinge,
} from './paper.js';
import {
  REGION_DEFS, sampleInRegion, sampleIsland, islands, regionAt,
  distToElfRiver, distToHumanRiver, distToHumanSouthRiver, distToDwarfRiver, distToDragonRiver,
  distToLava,
  bezierSample, RIVER_CTRL, HUMAN_RIVER_CTRL, HUMAN_SOUTH_RIVER_CTRL, LAVA_CTRL,
} from './ground.js';
import { distToAnyRidge } from './terrain.js';
import { mulberry32, rrange, rpick, clamp } from './rng.js';
import {
  foldTree, foldPalm, foldRock, foldWell, foldBarrel, foldCart,
  foldHut, foldLighthouse, foldPuppet, foldCastle,
  foldCottage, foldLamp, foldArchBridge, foldStoneBridge,
  foldGuard, foldPlanter, foldFence, foldHaystack, foldSignpost, foldBench, foldChickenCoop,
  foldMineGate, foldForge, foldOreCart, foldCrystal, foldCrate,
  foldGear, foldOrePile, foldRail, foldRopeCoil, foldToolRack, foldScaffold,
  foldMountain, foldStoneHouse, foldAnvil,
  foldGreatTree, foldMossRock, foldTreehouse, foldDeer, foldFox, foldOwl,
  foldMushroomCluster, foldFlowerCluster, foldWaterfallCliff,
  foldButterfly, foldGlowShrine, foldSwing, foldLilyPond, foldLanternPost,
  foldDruidAltar, foldHedge, foldRabbit,
  foldVolcano, foldObsidianSpire, foldDeadTree, foldBonePile, foldAltar,
  foldDemonLord, foldSkeleton, foldLavaRock, foldSoulTotem, foldThornBramble,
  foldHellgate, foldBoneCage, foldScorchedStump, foldFireGeyser, foldWolf, foldCrag,
  foldSnowPeak, foldPine, foldTent, foldWatchTower, foldBanner, foldCampfire,
  foldPalisade, foldChampion, foldWeaponRack, foldMeatRack, foldTotemPole,
  foldSled, foldSnowBoulder, foldWarDrum,
} from './folds.js';

// ============ 轮廓 Shape ============
function humanoidShape(w, h) {
  const s = new THREE.Shape();
  const hw = w / 2;
  s.moveTo(-hw * 0.55, 0);
  s.lineTo(-hw * 0.5, h * 0.34);                 // 腿外侧
  s.lineTo(-hw * 0.95, h * 0.4);                // 袍摆
  s.lineTo(-hw * 0.8, h * 0.72);                // 身侧
  s.absarc(0, h * 0.8, hw * 0.42, Math.PI, 0, false); // 头
  s.lineTo(hw * 0.8, h * 0.72);
  s.lineTo(hw * 0.95, h * 0.4);
  s.lineTo(hw * 0.55, h * 0.34);
  s.lineTo(hw * 0.55, 0);
  s.closePath();
  return s;
}
function animalShape(w, h) {
  const s = new THREE.Shape();
  s.moveTo(-w / 2, 0);
  s.lineTo(w / 2, 0);
  s.lineTo(w / 2, h * 0.5);
  s.quadraticCurveTo(w * 0.3, h * 0.95, 0, h * 0.82);
  s.quadraticCurveTo(-w * 0.3, h * 0.95, -w / 2, h * 0.5);
  s.closePath();
  return s;
}

// ============ 印刷：人物 ============
function drawFigure(ctx, s, opt) {
  ctx.clearRect(0, 0, s, s);
  const { robe, robe2, skin, hair, hat, accent } = opt;
  // 身体（长袍梯形）
  printLayer(ctx, c => {
    c.beginPath();
    c.moveTo(86, 232); c.lineTo(170, 232); c.lineTo(150, 118); c.lineTo(106, 118);
    c.closePath();
  }, robe, { rim: false });
  // 长袍分层高光
  ctx.fillStyle = robe2;
  ctx.beginPath(); ctx.moveTo(128, 120); ctx.lineTo(146, 230); ctx.lineTo(128, 230); ctx.closePath(); ctx.fill();
  // 腰带
  ctx.fillStyle = accent; ctx.fillRect(104, 158, 48, 9);
  // 手臂
  printLayer(ctx, c => {
    c.beginPath(); c.roundRect(84, 124, 20, 62, 9); c.fill(); c.stroke();
    c.beginPath(); c.roundRect(152, 124, 20, 62, 9); c.fill(); c.stroke();
  }, robe, { rim: false });
  // 头
  printLayer(ctx, c => { c.beginPath(); c.arc(128, 96, 26, 0, Math.PI * 2); c.fill(); c.stroke(); }, skin, { rim: false });
  // 头发/帽子
  ctx.fillStyle = hair;
  ctx.beginPath(); ctx.arc(128, 90, 27, Math.PI, 0); ctx.fill();
  if (hat) {
    ctx.fillStyle = hat;
    ctx.beginPath(); ctx.arc(128, 82, 17, Math.PI, 0); ctx.fill();
    ctx.fillRect(104, 80, 48, 7);
  }
  // 眼睛
  dot(ctx, 119, 97, 2.6, '#3a291c'); dot(ctx, 137, 97, 2.6, '#3a291c');
  // 道具
  if (opt.prop === 'pick') {
    ctx.strokeStyle = '#6b4a2f'; ctx.lineWidth = 6;
    ctx.beginPath(); ctx.moveTo(168, 210); ctx.lineTo(188, 96); ctx.stroke();
    ctx.strokeStyle = '#8a8a8a'; ctx.lineWidth = 7;
    ctx.beginPath(); ctx.moveTo(176, 100); ctx.quadraticCurveTo(188, 86, 200, 100); ctx.stroke();
  }
  if (opt.prop === 'staff') {
    ctx.strokeStyle = '#7a5a36'; ctx.lineWidth = 6;
    ctx.beginPath(); ctx.moveTo(182, 226); ctx.lineTo(176, 86); ctx.stroke();
    const g = ctx.createRadialGradient(176, 78, 2, 176, 78, 16);
    g.addColorStop(0, '#fff3b0'); g.addColorStop(1, 'rgba(217,178,74,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(176, 78, 16, 0, Math.PI * 2); ctx.fill();
  }
  if (opt.prop === 'axe') {
    ctx.strokeStyle = '#5a4030'; ctx.lineWidth = 6;
    ctx.beginPath(); ctx.moveTo(80, 220); ctx.lineTo(72, 92); ctx.stroke();
    ctx.fillStyle = '#9aa2a8';
    ctx.beginPath(); ctx.moveTo(72, 92); ctx.quadraticCurveTo(50, 84, 58, 108); ctx.quadraticCurveTo(66, 100, 72, 104); ctx.fill();
  }
}

const FIGURE_CONF = {
  human: [
    { robe: '#7d8453', robe2: '#66703f', skin: '#e8c39a', hair: '#7a5230', accent: '#b5532c' },
    { robe: '#a8603c', robe2: '#8a4c2e', skin: '#f0d0ac', hair: '#4a3320', hat: '#8a6a45', accent: '#d9b24a' },
    { robe: '#6b7a96', robe2: '#566478', skin: '#e8c39a', hair: '#c9a06a', hat: '#5a4030', accent: '#efe3c8' },
    { robe: '#96a05c', robe2: '#7c8648', skin: '#f0d0ac', hair: '#5a3a22', accent: '#b5532c' },
  ],
  dwarf: [
    { robe: '#7a4a38', robe2: '#5e3828', skin: '#e0b890', hair: '#c95a2a', hat: '#6e6a66', accent: '#3aa89a', prop: 'pick' },
    { robe: '#5e5248', robe2: '#463c34', skin: '#d8ac82', hair: '#8a8a8a', hat: '#5a5650', accent: '#8a5cb8', prop: 'pick' },
  ],
  elf: [
    { robe: '#7a8a5a', robe2: '#5f6e44', skin: '#f2d6b4', hair: '#e8d488', accent: '#d9b24a', prop: 'staff' },
    { robe: '#b48fd0', robe2: '#9670b4', skin: '#f2d6b4', hair: '#f0e6c8', accent: '#d9b24a', prop: 'staff' },
  ],
  orc: [
    { robe: '#6b5f73', robe2: '#524858', skin: '#7a8a6a', hair: '#2e2a26', hat: '#4a4038', accent: '#9aa2a8', prop: 'axe' },
    { robe: '#5a4a5e', robe2: '#443848', skin: '#8a7a86', hair: '#3a2e26', hat: '#5a4030', accent: '#b89d78', prop: 'axe' },
  ],
  demon: [
    { robe: '#4a2330', robe2: '#341722', skin: '#9a5a4a', hair: '#1c1218', hat: '#2a1620', accent: '#ff5a1a' },
    { robe: '#3a2a4e', robe2: '#281b38', skin: '#8a4a52', hair: '#150e18', hat: '#241426', accent: '#ff8a3a' },
  ],
};

function figureTexture(kind, variant) {
  const key = `fig-${kind}-${variant}`;
  return printTexture(key, (ctx, s) => {
    if (kind === 'ghost') {
      ctx.clearRect(0, 0, s, s);
      ctx.globalAlpha = 0.78;
      printLayer(ctx, c => {
        c.beginPath();
        c.moveTo(92, 230); c.lineTo(164, 230);
        c.quadraticCurveTo(160, 214, 168, 206); c.quadraticCurveTo(160, 198, 166, 190);
        c.lineTo(166, 108); c.arc(128, 108, 38, 0, Math.PI, true); c.lineTo(90, 190);
        c.quadraticCurveTo(96, 198, 88, 206); c.quadraticCurveTo(96, 214, 92, 230);
        c.closePath();
      }, '#d8d4e6', { rim: false, ink: 'rgba(90,80,110,0.7)' });
      ctx.globalAlpha = 1;
      dot(ctx, 116, 104, 4, '#5a5070'); dot(ctx, 140, 104, 4, '#5a5070');
      return;
    }
    if (kind === 'skeleton') {
      ctx.clearRect(0, 0, s, s);
      printLayer(ctx, c => { c.beginPath(); c.arc(128, 92, 26, 0, Math.PI * 2); c.fill(); c.stroke(); }, '#e6ddc8', { rim: false });
      ctx.fillStyle = '#3a291c';
      dot(ctx, 119, 92, 4.5, '#3a291c'); dot(ctx, 137, 92, 4.5, '#3a291c');
      ctx.fillRect(122, 104, 12, 5);
      ctx.strokeStyle = '#e6ddc8'; ctx.lineWidth = 7;
      ctx.beginPath(); ctx.moveTo(128, 118); ctx.lineTo(128, 200); ctx.stroke();
      for (let y = 130; y < 190; y += 16) {
        ctx.beginPath(); ctx.moveTo(110, y); ctx.lineTo(146, y); ctx.stroke();
      }
      ctx.lineWidth = 6;
      ctx.beginPath(); ctx.moveTo(128, 150); ctx.lineTo(102, 180); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(128, 150); ctx.lineTo(154, 180); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(128, 200); ctx.lineTo(114, 230); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(128, 200); ctx.lineTo(142, 230); ctx.stroke();
      return;
    }
    if (kind === 'demon') {
      ctx.clearRect(0, 0, s, s);
      // 蝙蝠翼
      printLayer(ctx, c => {
        c.beginPath();
        c.moveTo(128, 130);
        c.quadraticCurveTo(60, 96, 44, 150); c.quadraticCurveTo(70, 140, 78, 178);
        c.quadraticCurveTo(96, 152, 128, 158); c.closePath();
        c.moveTo(128, 130);
        c.quadraticCurveTo(196, 96, 212, 150); c.quadraticCurveTo(186, 140, 178, 178);
        c.quadraticCurveTo(160, 152, 128, 158); c.closePath();
      }, '#7a2a3a', { rim: false, ink: '#3a1820' });
      drawFigure(ctx, s, { robe: '#4a2648', robe2: '#381c36', skin: '#8a4a5a', hair: '#2a1626', accent: '#ff6a1a' });
      // 羊角
      ctx.strokeStyle = '#c9b896'; ctx.lineWidth = 7; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.arc(108, 70, 12, Math.PI * 0.2, Math.PI * 1.3); ctx.stroke();
      ctx.beginPath(); ctx.arc(148, 70, 12, -Math.PI * 0.3, Math.PI * 0.8, true); ctx.stroke();
      return;
    }
    drawFigure(ctx, s, FIGURE_CONF[kind][variant % FIGURE_CONF[kind].length]);
  }, 256);
}

// ============ 印刷：自然与道具 ============
function natureTexture(key, bg, draw) {
  return printTexture(key, (ctx, s) => {
    paperBase(ctx, s, s, bg, key.length * 31 + 7, 0.8);
    draw(ctx, s);
  });
}

// 树冠：多个实心圆瓣叠成的叶团（深色底团带墨色瓣缝 → 中层叶团 → 受光侧浅瓣 → 小叶点）
function crownLayers(ctx, s, colors, low = false) {
  const lobes = low
    ? [[128, 124, 50], [84, 134, 42], [172, 134, 42], [46, 156, 34], [210, 156, 34], [102, 158, 38], [154, 158, 38], [128, 170, 32]]
    : [[128, 42, 42], [90, 60, 38], [166, 60, 38], [60, 92, 38], [196, 92, 38], [106, 96, 44], [150, 96, 44], [90, 132, 38], [166, 132, 38], [128, 144, 42]];
  const trace = (c, arr, k = 1, dy = 0) => {
    c.beginPath();
    for (const [x, y, r] of arr) c.arc(x, y + dy, r * k, 0, Math.PI * 2);
  };
  // 底团：墨线描出每个叶瓣的分界，浅色唇线只在受光侧
  printLayer(ctx, c => trace(c, lobes), colors[0], { rim: true, lineW: 5 });
  // 中层：整体缩窄上移的同形叶团，平涂无描边，靠明度台阶读作叠纸
  if (colors[1]) {
    ctx.fillStyle = colors[1];
    trace(ctx, lobes, low ? 0.78 : 0.74, low ? -6 : -10);
    ctx.fill();
  }
  // 受光侧（左上）浅叶瓣
  if (colors[2]) {
    const hi = low
      ? [[96, 122, 18], [70, 138, 14], [132, 118, 16]]
      : [[104, 78, 20], [80, 104, 16], [138, 70, 17], [160, 96, 14]];
    ctx.fillStyle = colors[2];
    trace(ctx, hi);
    ctx.fill();
  }
  // 小叶点装饰：深浅两色，固定位置保持确定性
  const dots = low
    ? [[92, 150], [124, 138], [158, 152], [186, 142], [70, 158]]
    : [[96, 88], [140, 84], [172, 108], [110, 128], [148, 130], [82, 118]];
  dots.forEach(([x, y], i) => dot(ctx, x, y, 3.2 + (i % 2), i % 2 ? colors[0] : (colors[2] ?? colors[1] ?? colors[0])));
}

const TEX = {};
function buildTextures() {
  // 树木
  TEX.tree = natureTexture('tree-decid', '#4a6b3a', (ctx, s) => {
    ctx.fillStyle = '#6b4a2f'; ctx.fillRect(118, 148, 20, 104);
    crownLayers(ctx, s, ['#3d5a30', '#5d8048', '#76a05c']);
  });
  TEX.palm = natureTexture('tree-palm', '#5d8048', (ctx, s) => {
    ctx.strokeStyle = '#8a6a45'; ctx.lineWidth = 10; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(128, 232); ctx.quadraticCurveTo(142, 150, 128, 80); ctx.stroke();
    printLayer(ctx, c => {
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        c.moveTo(128, 80);
        c.quadraticCurveTo(128 + Math.cos(a) * 50, 76 + Math.sin(a) * 30, 128 + Math.cos(a) * 82, 84 + Math.sin(a) * 44);
      }
    }, '#5d8048', { rim: false });
    dot(ctx, 128, 86, 7, '#7a4a30'); dot(ctx, 118, 90, 6, '#7a4a30');
  });
  TEX.bush = natureTexture('bush', '#4a6b3a', (ctx, s) => {
    crownLayers(ctx, s, ['#3d5a30', '#67904f'], true);
  });
  TEX.rock = natureTexture('rock', '#b0a89e', (ctx, s) => {
    printLayer(ctx, c => { c.beginPath(); c.moveTo(56, 214); c.lineTo(78, 110); c.lineTo(140, 84); c.lineTo(202, 130); c.lineTo(206, 214); c.closePath(); }, '#8a8480', {});
    ctx.strokeStyle = 'rgba(60,55,52,0.5)'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(96, 120); ctx.lineTo(110, 200); ctx.moveTo(150, 104); ctx.lineTo(146, 200); ctx.stroke();
  });
  TEX.crystal = natureTexture('crystal', '#7a5e88', (ctx, s) => {
    const cols = ['#8a5cb8', '#b48fd0', '#3aa89a', '#6fd4c4'];
    for (let i = 0; i < 4; i++) {
      const x = 86 + i * 38, h = 90 + (i % 2) * 40;
      printLayer(ctx, c => { c.beginPath(); c.moveTo(x, 220); c.lineTo(x - 16, 220); c.lineTo(x - 6, 220 - h); c.lineTo(x + 8, 220 - h - 14); c.lineTo(x + 18, 220 - h); c.lineTo(x + 14, 220); c.closePath(); }, cols[i], { rim: true });
    }
  });
  TEX.flower = natureTexture('flower', '#8ea86a', (ctx, s) => {
    ctx.strokeStyle = '#4a6b3a'; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(128, 230); ctx.lineTo(128, 130); ctx.stroke();
    for (const [x, y, col] of [[128, 108, '#e8b4d0'], [104, 140, '#f0e6a0'], [152, 146, '#d8b4ef']]) {
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        dot(ctx, x + Math.cos(a) * 12, y + Math.sin(a) * 12, 8, col);
      }
      dot(ctx, x, y, 7, '#d9b24a');
    }
  });
  TEX.mushroom = natureTexture('mushroom', '#7a965c', (ctx, s) => {
    ctx.fillStyle = '#efe3c8'; ctx.fillRect(116, 140, 24, 80);
    printLayer(ctx, c => { c.beginPath(); c.arc(128, 140, 52, Math.PI, 0); c.lineTo(180, 146); c.lineTo(76, 146); c.closePath(); }, '#b5532c', {});
    dot(ctx, 104, 124, 6, '#f6ead2'); dot(ctx, 134, 112, 7, '#f6ead2'); dot(ctx, 152, 132, 5, '#f6ead2');
  });
  TEX.mountain = natureTexture('mountain', '#9c7a5e', (ctx, s) => {
    printLayer(ctx, c => { c.beginPath(); c.moveTo(30, 226); c.lineTo(104, 70); c.lineTo(150, 130); c.lineTo(190, 86); c.lineTo(228, 226); c.closePath(); }, '#7a5a44', {});
    printLayer(ctx, c => { c.beginPath(); c.moveTo(60, 226); c.lineTo(128, 108); c.lineTo(196, 226); c.closePath(); }, '#9c7a5e', { rim: false });
    ctx.strokeStyle = 'rgba(255,246,224,0.4)'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(104, 70); ctx.lineTo(120, 100); ctx.moveTo(190, 86); ctx.lineTo(178, 116); ctx.stroke();
  });
  TEX.waterfall = natureTexture('waterfall', '#8aa6b8', (ctx, s) => {
    ['#a8ccdc', '#cfe6ee', '#e8f4f8'].forEach((col, i) => {
      const x = 80 + i * 34;
      printLayer(ctx, c => { c.beginPath(); c.moveTo(x, 40); c.lineTo(x + 24, 40); c.lineTo(x + 18, 220); c.lineTo(x + 4, 220); c.closePath(); }, col, { rim: i === 0, ink: '#6a8a9a' });
    });
  });
  TEX.mine = natureTexture('mine', '#8a6248', (ctx, s) => {
    printLayer(ctx, c => { c.beginPath(); c.moveTo(30, 230); c.lineTo(60, 110); c.arc(128, 110, 68, Math.PI, 0); c.lineTo(226, 230); c.closePath(); }, '#7a563e', {});
    ctx.fillStyle = '#1c1218';
    ctx.beginPath(); ctx.moveTo(78, 230); c_safe(ctx, c => c.arc(128, 230, 50, Math.PI, 0)); ctx.lineTo(178, 230); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#5a3f2a'; ctx.lineWidth = 9;
    ctx.beginPath(); ctx.moveTo(84, 230); ctx.lineTo(96, 150); ctx.moveTo(172, 230); ctx.lineTo(160, 150); ctx.stroke();
    ctx.lineWidth = 7;
    ctx.beginPath(); ctx.moveTo(92, 168); ctx.lineTo(164, 168); ctx.stroke();
  });
  TEX.forge = natureTexture('forge', '#7a5648', (ctx, s) => {
    printLayer(ctx, c => { c.beginPath(); c.moveTo(44, 232); c.lineTo(56, 110); c.lineTo(200, 110); c.lineTo(214, 232); c.closePath(); }, '#6e5244', {});
    ctx.fillStyle = '#241410';
    ctx.beginPath(); ctx.arc(128, 196, 46, Math.PI, 0); ctx.lineTo(174, 232); ctx.lineTo(82, 232); ctx.closePath(); ctx.fill();
    const g = ctx.createRadialGradient(128, 210, 4, 128, 210, 46);
    g.addColorStop(0, '#ffe0a0'); g.addColorStop(0.5, '#ff7a2a'); g.addColorStop(1, 'rgba(122,36,16,0)');
    ctx.fillStyle = g; ctx.fillRect(80, 160, 96, 72);
    ctx.strokeStyle = '#3a291c'; ctx.lineWidth = 5;
    for (let x = 70; x < 190; x += 24) { ctx.beginPath(); ctx.arc(x, 118, 10, Math.PI, 0); ctx.stroke(); }
  });
  TEX.cart = natureTexture('cart', '#8a6a48', (ctx, s) => {
    printLayer(ctx, c => { c.beginPath(); c.moveTo(56, 110); c.lineTo(200, 110); c.lineTo(188, 180); c.lineTo(68, 180); c.closePath(); }, '#6e5244', {});
    dot(ctx, 92, 206, 18, '#3a291c'); dot(ctx, 164, 206, 18, '#3a291c');
    dot(ctx, 92, 206, 7, '#b5532c'); dot(ctx, 164, 206, 7, '#b5532c');
    dot(ctx, 110, 140, 8, '#8a5cb8'); dot(ctx, 138, 135, 9, '#3aa89a'); dot(ctx, 158, 146, 7, '#c9a0dc');
  });
  TEX.lighthouse = natureTexture('lighthouse', '#d8ccb4', (ctx, s) => {
    printLayer(ctx, c => { c.beginPath(); c.moveTo(96, 232); c.lineTo(110, 70); c.lineTo(146, 70); c.lineTo(160, 232); c.closePath(); }, '#efe3c8', {});
    ctx.fillStyle = '#b5532c'; ctx.fillRect(102, 130, 52, 22); ctx.fillRect(108, 180, 44, 20);
    ctx.fillStyle = '#ffe9a8'; ctx.fillRect(106, 52, 44, 22);
    ctx.fillStyle = '#7a3520'; ctx.beginPath(); ctx.moveTo(100, 52); c_safe(ctx, c => c.lineTo(156, 52)); ctx.lineTo(128, 28); ctx.closePath(); ctx.fill();
  });
  TEX.hut = natureTexture('hut', '#b89a6a', (ctx, s) => {
    printLayer(ctx, c => { c.beginPath(); c.moveTo(56, 140); c.lineTo(128, 70); c.lineTo(200, 140); c.closePath(); }, '#a8603c', {});
    printLayer(ctx, c => { c.beginPath(); c.moveTo(64, 140); c.lineTo(64, 226); c.lineTo(192, 226); c.lineTo(192, 140); c.closePath(); }, '#d8c094', { rim: false });
    ctx.fillStyle = '#5a3f2a'; ctx.fillRect(112, 168, 32, 58);
  });
  TEX.well = natureTexture('well', '#c8b490', (ctx, s) => {
    printLayer(ctx, c => { c.beginPath(); c.ellipse(128, 196, 60, 26, 0, 0, Math.PI * 2); c.fill(); c.stroke(); }, '#9a8464', {});
    ctx.fillStyle = '#2e2418'; ctx.beginPath(); ctx.ellipse(128, 190, 40, 15, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#6b4a2f'; ctx.lineWidth = 8;
    ctx.beginPath(); ctx.moveTo(78, 190); ctx.lineTo(78, 70); ctx.moveTo(178, 190); ctx.lineTo(178, 70); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(66, 72); ctx.lineTo(190, 72); ctx.stroke();
  });
  TEX.stall = natureTexture('stall', '#b89060', (ctx, s) => {
    ctx.strokeStyle = '#6b4a2f'; ctx.lineWidth = 8;
    ctx.beginPath(); ctx.moveTo(60, 230); ctx.lineTo(60, 90); ctx.moveTo(196, 230); ctx.lineTo(196, 90); ctx.stroke();
    for (let i = 0; i < 5; i++) {
      printLayer(ctx, c => { c.beginPath(); c.moveTo(52 + i * 38, 92); c.lineTo(70 + i * 38, 56); c.lineTo(90 + i * 38, 92); c.closePath(); }, i % 2 ? '#b5532c' : '#7d8453', { rim: false });
    }
    ctx.fillStyle = '#8a6a45'; ctx.fillRect(56, 150, 144, 16);
    dot(ctx, 96, 140, 9, '#c95a2a'); dot(ctx, 128, 138, 9, '#e8b44a'); dot(ctx, 158, 140, 9, '#96a05c');
  });
  TEX.barrel = natureTexture('barrel', '#c0a078', (ctx, s) => {
    printLayer(ctx, c => { c.beginPath(); c.moveTo(84, 60); c.lineTo(172, 60); c.lineTo(186, 220); c.lineTo(70, 220); c.closePath(); }, '#9a7048', {});
    ctx.strokeStyle = '#4a3526'; ctx.lineWidth = 6;
    ctx.beginPath(); ctx.moveTo(76, 100); ctx.lineTo(180, 100); ctx.moveTo(72, 180); ctx.lineTo(184, 180); ctx.stroke();
  });
  // 生物
  TEX.deer = natureTexture('critter-deer', '#8ea86a', (ctx, s) => {
    printLayer(ctx, c => { c.beginPath(); c.moveTo(70, 220); c.lineTo(84, 120); c.quadraticCurveTo(128, 90, 176, 124); c.lineTo(186, 220); c.closePath(); }, '#a87850', {});
    ctx.strokeStyle = '#6b4a2f'; ctx.lineWidth = 6; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(172, 118); ctx.lineTo(196, 84); ctx.stroke();
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(196, 84); ctx.lineTo(186, 60); ctx.moveTo(196, 84); ctx.lineTo(208, 62); ctx.stroke();
    dot(ctx, 198, 92, 3, '#3a291c');
    ctx.fillStyle = '#e6ddc8'; ctx.beginPath(); ctx.arc(120, 130, 10, 0, Math.PI * 2); ctx.fill();
  });
  TEX.fox = natureTexture('critter-fox', '#8ea86a', (ctx, s) => {
    printLayer(ctx, c => { c.beginPath(); c.moveTo(60, 214); c.lineTo(76, 130); c.quadraticCurveTo(130, 100, 176, 134); c.lineTo(168, 214); c.closePath(); }, '#d07838', {});
    printLayer(ctx, c => { c.beginPath(); c.moveTo(150, 110); c.lineTo(196, 84); c.lineTo(186, 130); c.closePath(); }, '#d07838', { rim: false });
    dot(ctx, 190, 86, 8, '#f6ead2');
    printLayer(ctx, c => { c.beginPath(); c.moveTo(70, 170); c.quadraticCurveTo(30, 180, 40, 214); c.lineTo(72, 208); c.closePath(); }, '#e6ddc8', { rim: false });
    dot(ctx, 178, 122, 3, '#3a291c');
  });
  TEX.owl = natureTexture('critter-owl', '#5d7048', (ctx, s) => {
    printLayer(ctx, c => { c.beginPath(); c.ellipse(128, 130, 62, 78, 0, 0, Math.PI * 2); c.fill(); c.stroke(); }, '#8a6a48', {});
    ctx.fillStyle = '#efe3c8';
    ctx.beginPath(); ctx.ellipse(128, 150, 38, 48, 0, 0, Math.PI * 2); ctx.fill();
    dot(ctx, 108, 104, 12, '#f6ead2'); dot(ctx, 148, 104, 12, '#f6ead2');
    dot(ctx, 108, 104, 5, '#3a291c'); dot(ctx, 148, 104, 5, '#3a291c');
    ctx.fillStyle = '#d9a04a'; ctx.beginPath(); c_safe(ctx, c => c.moveTo(128, 116)); ctx.lineTo(118, 128); ctx.lineTo(138, 128); ctx.closePath(); ctx.fill();
  });
  // ---- 高细节建筑印刷（参考 cankao：半木构架墙 / 瓦楞屋顶 / 石块墙 / 条纹雨棚）----
  const TIMBER = '#46301d';
  TEX.facade = [0, 1, 2].map(v => printTexture('facade' + v, (ctx, s) => {
    paperBase(ctx, s, s, ['#ecdcb8', '#e2d0a6', '#f0e2c4'][v], 510 + v * 37, 0.7);
    const bw = 9;
    ctx.fillStyle = TIMBER;
    ctx.fillRect(0, 0, s, bw); ctx.fillRect(0, s - bw, s, bw);
    ctx.fillRect(0, 0, bw, s); ctx.fillRect(s - bw, 0, bw, s);
    [0.34, 0.62, 0.84].forEach(f => ctx.fillRect(0, s * f - bw / 2, s, bw));
    [0.28, 0.5, 0.72].forEach(f => ctx.fillRect(s * f - bw / 2, 0, bw, s));
    ctx.save(); ctx.lineWidth = bw; ctx.strokeStyle = TIMBER; ctx.lineCap = 'round';
    const braces = v === 0 ? [[0.05, 0.34, 0.26, 0.62], [0.74, 0.62, 0.95, 0.84]]
      : v === 1 ? [[0.05, 0.62, 0.26, 0.84], [0.52, 0.08, 0.7, 0.34]]
        : [[0.3, 0.34, 0.48, 0.62], [0.52, 0.62, 0.7, 0.84], [0.74, 0.08, 0.92, 0.34]];
    braces.forEach(([x1, y1, x2, y2]) => { ctx.beginPath(); ctx.moveTo(s * x1, s * y1); ctx.lineTo(s * x2, s * y2); ctx.stroke(); });
    ctx.restore();
    // 拱顶门洞
    ctx.fillStyle = '#2a1c12';
    ctx.beginPath();
    ctx.moveTo(s * 0.42, s); ctx.lineTo(s * 0.42, s * 0.74);
    ctx.arc(s * 0.5, s * 0.74, s * 0.08, Math.PI, 0);
    ctx.lineTo(s * 0.58, s); ctx.closePath(); ctx.fill();
    // 窗：暗框 + 暖玻璃 + 十字棂
    const win = (cx, cy, rw, rh) => {
      ctx.fillStyle = '#3a2a18'; ctx.fillRect(s * cx - s * rw, s * cy - s * rh, s * rw * 2, s * rh * 2);
      ctx.fillStyle = '#f2cf86'; ctx.fillRect(s * cx - s * rw * 0.7, s * cy - s * rh * 0.7, s * rw * 1.4, s * rh * 1.4);
      ctx.fillStyle = TIMBER;
      ctx.fillRect(s * cx - 2, s * cy - s * rh * 0.7, 4, s * rh * 1.4);
      ctx.fillRect(s * cx - s * rw * 0.7, s * cy - 2, s * rw * 1.4, 4);
    };
    win(0.17, 0.2, 0.07, 0.09); win(0.83, 0.2, 0.07, 0.09);
    win(0.17, 0.48, 0.06, 0.07); win(0.83, 0.48, 0.06, 0.07);
    win(0.17, 0.73, 0.055, 0.06); win(0.83, 0.73, 0.055, 0.06);
    ctx.fillStyle = 'rgba(255,248,228,0.35)'; ctx.fillRect(bw, bw, 5, s - 2 * bw);
  }));
  TEX.shingle = [0, 1, 2].map(v => printTexture('shingle' + v, (ctx, s) => {
    paperBase(ctx, s, s, ['#a8432a', '#8a3a26', '#6e5a52'][v], 610 + v * 23, 0.6);
    const rows = 9, rw = s / rows;
    for (let r = 0; r < rows; r++) {
      const y = r * rw;
      ctx.fillStyle = r % 2 ? 'rgba(0,0,0,0.10)' : 'rgba(255,235,200,0.08)';
      ctx.fillRect(0, y, s, rw);
      ctx.strokeStyle = 'rgba(60,30,18,0.5)'; ctx.lineWidth = 3;
      const off = (r % 2) * 16;
      for (let x = -32 + off; x < s + 32; x += 32) { ctx.beginPath(); ctx.arc(x, y + rw, 16, Math.PI, 0); ctx.stroke(); }
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(s, y); ctx.stroke();
    }
  }));
  TEX.stone = printTexture('stone-block', (ctx, s) => {
    paperBase(ctx, s, s, '#b6ab96', 733, 0.7);
    const r = mulberry32(99);
    ctx.strokeStyle = 'rgba(70,62,52,0.55)'; ctx.lineWidth = 4;
    let y = 0, row = 0;
    while (y < s) {
      const rh = 26 + r() * 14; let x = (row % 2) ? -30 : 0;
      while (x < s) {
        const rw = 40 + r() * 34;
        ctx.fillStyle = r() > 0.5 ? 'rgba(255,250,235,0.10)' : 'rgba(60,52,42,0.10)';
        ctx.fillRect(x + 2, y + 2, rw - 4, rh - 4);
        ctx.strokeRect(x, y, rw, rh);
        x += rw;
      }
      y += rh; row++;
    }
  });
  TEX.awning = printTexture('awning', (ctx, s) => {
    paperBase(ctx, s, s, '#d8b06a', 820, 0.5);
    const cols = ['#b5532c', '#7d8453'];
    for (let i = 0; i < 8; i++) { ctx.fillStyle = cols[i % 2]; ctx.fillRect(i * 32, 0, 32, s * 0.72); }
    ctx.fillStyle = '#6b4a2f';
    for (let i = 0; i < 8; i++) { ctx.beginPath(); ctx.arc(i * 32 + 16, s * 0.72, 12, 0, Math.PI); ctx.fill(); }
    ctx.fillStyle = '#8a6a45'; ctx.fillRect(0, s * 0.78, s, s * 0.22);
  });
  // 与 facade 对齐的暖窗自发光遮罩：黑底，仅玻璃位置留白（emissiveMap 用）
  TEX.facadeGlow = [0, 1, 2].map(v => printTexture('fglow' + v, (ctx, s) => {
    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, s, s);
    ctx.fillStyle = '#fff';
    const gw = (cx, cy, rw, rh) => ctx.fillRect(s * cx - s * rw * 0.7, s * cy - s * rh * 0.7, s * rw * 1.4, s * rh * 1.4);
    gw(0.17, 0.2, 0.07, 0.09); gw(0.83, 0.2, 0.07, 0.09);
    gw(0.17, 0.48, 0.06, 0.07); gw(0.83, 0.48, 0.06, 0.07);
    gw(0.17, 0.73, 0.055, 0.06); gw(0.83, 0.73, 0.055, 0.06);
  }));

  // ---- 矮人矿区印刷：红砖错缝 / 矿脉岩面 / 竖木板 ----
  TEX.brick = printTexture('brick-block', (ctx, s) => {
    paperBase(ctx, s, s, '#b0603c', 1101, 0.7);
    const r = mulberry32(217);
    const bh = 30, bw = 58;
    ctx.strokeStyle = 'rgba(48,22,14,0.78)'; ctx.lineWidth = 3.5;
    for (let y = 0, row = 0; y < s + bh; y += bh, row++) {
      const off = (row % 2) * bw / 2;
      for (let x = -bw + off; x < s + bw; x += bw) {
        ctx.fillStyle = r() > 0.5 ? 'rgba(255,196,150,0.16)' : 'rgba(60,24,12,0.16)';
        ctx.fillRect(x + 2, y + 2, bw - 4, bh - 4);
        ctx.strokeRect(x, y, bw, bh);
      }
    }
  });
  TEX.rockface = printTexture('rock-face', (ctx, s) => {
    paperBase(ctx, s, s, '#7d6c62', 1202, 0.8);
    const r = mulberry32(331);
    // 不规则岩块拼缝（弱化，给矿脉让位）
    ctx.strokeStyle = 'rgba(34,28,24,0.42)'; ctx.lineWidth = 2.5;
    for (let i = 0; i < 15; i++) {
      let x = r() * s, y = r() * s;
      ctx.beginPath(); ctx.moveTo(x, y);
      for (let k = 0; k < 3; k++) { x += (r() - 0.5) * 64; y += (r() - 0.5) * 64; ctx.lineTo(x, y); }
      ctx.stroke();
    }
    // 矿脉：蜿蜒白/青亮线（参考矿洞岩壁上的矿脉），粗而亮抗 toon 阶调压制
    const vein = (col, w) => {
      ctx.strokeStyle = col; ctx.lineWidth = w; ctx.lineCap = 'round';
      let x = r() * s, y = r() * s * 0.4;
      ctx.beginPath(); ctx.moveTo(x, y);
      for (let k = 0; k < 6; k++) { x += (r() - 0.5) * 54; y += 30 + r() * 22; ctx.lineTo(x, y); }
      ctx.stroke();
    };
    vein('rgba(248,244,232,0.98)', 5.5);
    vein('rgba(130,236,218,0.95)', 5);
    vein('rgba(248,244,232,0.85)', 4);
  });
  TEX.woodplank = printTexture('wood-plank', (ctx, s) => {
    paperBase(ctx, s, s, '#9a7048', 1303, 0.7);
    const planks = 5, pw = s / planks;
    for (let i = 0; i < planks; i++) {
      const x = i * pw;
      ctx.fillStyle = i % 2 ? 'rgba(60,38,20,0.13)' : 'rgba(255,220,170,0.08)';
      ctx.fillRect(x, 0, pw, s);
      ctx.strokeStyle = 'rgba(58,36,20,0.62)'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, s); ctx.stroke();
      // 木纹细弯线
      ctx.strokeStyle = 'rgba(70,46,26,0.34)'; ctx.lineWidth = 1.5;
      for (let k = 0; k < 3; k++) {
        const gx = x + pw * (0.25 + k * 0.25);
        ctx.beginPath(); ctx.moveTo(gx, 0);
        ctx.bezierCurveTo(gx + 4, s * 0.3, gx - 4, s * 0.6, gx + 2, s); ctx.stroke();
      }
      // 钉
      ctx.fillStyle = 'rgba(48,30,16,0.85)';
      [0.15, 0.85].forEach(fy => { ctx.beginPath(); ctx.arc(x + pw / 2, s * fy, 2.6, 0, Math.PI * 2); ctx.fill(); });
    }
  });

  // ---- 精灵森林印刷：皱树皮 / 团叶冠 / 苔藓 ----
  TEX.bark = printTexture('forest-bark', (ctx, s) => {
    paperBase(ctx, s, s, '#5f4630', 1404, 0.8);
    const r = mulberry32(417);
    // 纵向不规则脊沟：粗暗线抗 toon 压暗，蜿蜒读作老树皴裂
    ctx.strokeStyle = 'rgba(34,22,14,0.82)'; ctx.lineCap = 'round';
    for (let i = 0; i < 9; i++) {
      const x0 = r() * s;
      ctx.lineWidth = 4 + r() * 3.5;
      ctx.beginPath(); ctx.moveTo(x0, -8);
      let x = x0;
      for (let y = 0; y <= s + 8; y += s / 5) { x += (r() - 0.5) * 22; ctx.lineTo(x, y); }
      ctx.stroke();
    }
    // 受光侧浅脊
    ctx.strokeStyle = 'rgba(150,112,72,0.5)'; ctx.lineWidth = 2.5;
    for (let i = 0; i < 6; i++) {
      const x0 = r() * s;
      ctx.beginPath(); ctx.moveTo(x0, 0);
      ctx.bezierCurveTo(x0 + 8, s * 0.33, x0 - 8, s * 0.66, x0 + 4, s); ctx.stroke();
    }
    // 树节：同心暗环
    for (let i = 0; i < 3; i++) {
      const kx = 30 + r() * (s - 60), ky = 30 + r() * (s - 60);
      ctx.strokeStyle = 'rgba(30,20,12,0.85)'; ctx.lineWidth = 3;
      for (let rr = 5; rr <= 13; rr += 4) { ctx.beginPath(); ctx.ellipse(kx, ky, rr, rr * 0.72, 0, 0, Math.PI * 2); ctx.stroke(); }
      ctx.fillStyle = 'rgba(28,18,10,0.9)'; ctx.beginPath(); ctx.ellipse(kx, ky, 3.4, 2.6, 0, 0, Math.PI * 2); ctx.fill();
    }
  });
  TEX.leaf = printTexture('forest-leaf', (ctx, s) => {
    paperBase(ctx, s, s, '#3d5a30', 1505, 0.7);
    const r = mulberry32(528);
    // 多层团叶：深浅绿圆瓣叠成蓬松叶冠，墨色瓣缝勾勒分界
    const lobe = (cx, cy, rad, col, ink) => {
      ctx.beginPath(); ctx.arc(cx, cy, rad, 0, Math.PI * 2); ctx.fillStyle = col; ctx.fill();
      if (ink) { ctx.strokeStyle = ink; ctx.lineWidth = 3.5; ctx.stroke(); }
    };
    for (let i = 0; i < 22; i++) lobe(r() * s, r() * s, 26 + r() * 30, '#4a6e3a', 'rgba(26,40,20,0.55)');
    for (let i = 0; i < 18; i++) lobe(r() * s, r() * s, 18 + r() * 22, '#5d8048', null);
    for (let i = 0; i < 14; i++) lobe(r() * s, r() * s, 10 + r() * 14, '#76a05c', null);
    // 少量小叶脉亮线
    ctx.strokeStyle = 'rgba(190,220,150,0.4)'; ctx.lineWidth = 2;
    for (let i = 0; i < 10; i++) {
      const x = r() * s, y = r() * s;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + (r() - 0.5) * 26, y - 14 - r() * 12); ctx.stroke();
    }
  });
  TEX.moss = printTexture('forest-moss', (ctx, s) => {
    paperBase(ctx, s, s, '#6f8f4a', 1606, 0.8);
    const r = mulberry32(639);
    // 柔和苔斑：低对比云团，深浅错落读作绒苔而非石块
    for (let i = 0; i < 26; i++) {
      const light = r() > 0.5;
      ctx.fillStyle = light ? 'rgba(150,182,96,0.5)' : 'rgba(74,104,52,0.4)';
      const cx = r() * s, cy = r() * s, rad = 16 + r() * 30;
      ctx.beginPath();
      for (let k = 0; k < 5; k++) { const a = k / 5 * Math.PI * 2; ctx.arc(cx + Math.cos(a) * rad * 0.5, cy + Math.sin(a) * rad * 0.5, rad * 0.6, 0, Math.PI * 2); }
      ctx.fill();
    }
    // 苔尖小点
    for (let i = 0; i < 60; i++) { ctx.fillStyle = 'rgba(170,200,120,0.6)'; ctx.beginPath(); ctx.arc(r() * s, r() * s, 1.6 + r() * 1.8, 0, Math.PI * 2); ctx.fill(); }
  });

  // ---- 恶魔焦土印刷：熔岩裂纹焦岩 / 黑曜石 ----
  TEX.scorch = printTexture('demon-scorch', (ctx, s) => {
    paperBase(ctx, s, s, '#3f2a44', 1707, 0.8);
    const r = mulberry32(741);
    // 弱化焦岩块拼缝
    ctx.strokeStyle = 'rgba(20,12,26,0.5)'; ctx.lineWidth = 2.5;
    for (let i = 0; i < 14; i++) {
      let x = r() * s, y = r() * s;
      ctx.beginPath(); ctx.moveTo(x, y);
      for (let k = 0; k < 3; k++) { x += (r() - 0.5) * 60; y += (r() - 0.5) * 60; ctx.lineTo(x, y); }
      ctx.stroke();
    }
    // 熔岩裂隙：粗亮橙红蜿蜒线（近不透明才扛得住 toon 压暗）
    const vein = (col, w) => {
      ctx.strokeStyle = col; ctx.lineWidth = w; ctx.lineCap = 'round';
      let x = r() * s, y = r() * s * 0.4;
      ctx.beginPath(); ctx.moveTo(x, y);
      for (let k = 0; k < 6; k++) { x += (r() - 0.5) * 50; y += 28 + r() * 24; ctx.lineTo(x, y); }
      ctx.stroke();
    };
    vein('rgba(255,122,32,0.97)', 5.5);
    vein('rgba(255,208,122,0.92)', 4);
    vein('rgba(255,60,20,0.9)', 4.5);
  });
  TEX.obsidian = printTexture('demon-obsidian', (ctx, s) => {
    paperBase(ctx, s, s, '#221a2c', 1808, 0.85);
    const r = mulberry32(852);
    // 锐利晶面折线
    ctx.strokeStyle = 'rgba(70,58,86,0.6)'; ctx.lineWidth = 3;
    for (let i = 0; i < 12; i++) {
      let x = r() * s, y = r() * s;
      ctx.beginPath(); ctx.moveTo(x, y);
      for (let k = 0; k < 3; k++) { const nx = x + (r() - 0.5) * 70, ny = y + (r() - 0.5) * 70; ctx.lineTo(nx, ny); x = nx; y = ny; }
      ctx.stroke();
    }
    // 暗红紫发光矿脉
    const vein = (col, w) => {
      ctx.strokeStyle = col; ctx.lineWidth = w; ctx.lineCap = 'round';
      let x = r() * s, y = r() * s * 0.5;
      ctx.beginPath(); ctx.moveTo(x, y);
      for (let k = 0; k < 5; k++) { x += (r() - 0.5) * 46; y += 26 + r() * 20; ctx.lineTo(x, y); }
      ctx.stroke();
    };
    vein('rgba(255,58,28,0.9)', 4.5);
    vein('rgba(178,92,220,0.85)', 3.5);
  });

  // ---- 巨龙兽人高地印刷：冰裂灰岩 / 兽皮 ----
  TEX.ice = printTexture('dragon-ice', (ctx, s) => {
    paperBase(ctx, s, s, '#7d8896', 1921, 0.82);
    const r = mulberry32(933);
    // 岩块暗缝
    ctx.strokeStyle = 'rgba(58,66,78,0.55)'; ctx.lineWidth = 3;
    for (let i = 0; i < 12; i++) {
      let x = r() * s, y = r() * s;
      ctx.beginPath(); ctx.moveTo(x, y);
      for (let k = 0; k < 3; k++) { x += (r() - 0.5) * 64; y += (r() - 0.5) * 64; ctx.lineTo(x, y); }
      ctx.stroke();
    }
    // 亮冰裂纹：青白折线，粗近不透明扛 toon 压暗
    const crack = (col, w) => {
      ctx.strokeStyle = col; ctx.lineWidth = w; ctx.lineCap = 'round';
      let x = r() * s, y = r() * s * 0.5;
      ctx.beginPath(); ctx.moveTo(x, y);
      for (let k = 0; k < 5; k++) { x += (r() - 0.5) * 48; y += 26 + r() * 22; ctx.lineTo(x, y); }
      ctx.stroke();
    };
    crack('rgba(226,238,246,0.95)', 4.5);
    crack('rgba(178,206,226,0.9)', 3.5);
    // 积雪斑
    ctx.fillStyle = 'rgba(238,242,248,0.85)';
    for (let i = 0; i < 10; i++) {
      const cx = r() * s, cy = r() * s, rad = 8 + r() * 16;
      ctx.beginPath();
      for (let k = 0; k < 5; k++) { const a = k / 5 * Math.PI * 2; ctx.arc(cx + Math.cos(a) * rad * 0.5, cy + Math.sin(a) * rad * 0.5, rad * 0.6, 0, Math.PI * 2); }
      ctx.fill();
    }
  });
  TEX.hide = printTexture('dragon-hide', (ctx, s) => {
    paperBase(ctx, s, s, '#7a6a52', 2047, 0.85);
    const r = mulberry32(1051);
    // 大块不规则兽皮拼片（深浅两色交替）
    const cols = ['rgba(104,88,66,0.9)', 'rgba(122,104,78,0.85)', 'rgba(88,72,56,0.9)'];
    for (let i = 0; i < 7; i++) {
      const cx = r() * s, cy = r() * s, rad = 34 + r() * 46;
      ctx.fillStyle = cols[i % cols.length];
      ctx.beginPath();
      for (let k = 0; k <= 7; k++) {
        const a = k / 7 * Math.PI * 2, rr = rad * (0.72 + r() * 0.5);
        const px = cx + Math.cos(a) * rr, py = cy + Math.sin(a) * rr;
        k === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py);
      }
      ctx.closePath(); ctx.fill();
    }
    // 缝合线：虚线深棕 + 针脚
    ctx.strokeStyle = 'rgba(46,34,24,0.9)'; ctx.lineWidth = 2.5; ctx.setLineDash([7, 6]);
    for (let i = 0; i < 5; i++) {
      let x = r() * s, y = r() * s;
      ctx.beginPath(); ctx.moveTo(x, y);
      for (let k = 0; k < 3; k++) { x += (r() - 0.5) * 70; y += (r() - 0.5) * 70; ctx.lineTo(x, y); }
      ctx.stroke();
    }
    ctx.setLineDash([]);
  });
}

// ctx 别名安全（个别路径在 fill 前复用）
function c_safe(ctx, fn) { fn(ctx); }

// ============ 立绘构建器 ============
import { PopupManager } from './paper.js';

const yawRng = mulberry32(424242);
function hingeCard(mgr, x, z, shape, tex, opt = {}) {
  const h = new Hinge({ size: opt.size ?? 0.5, swayAmp: opt.sway ?? 0, seed: opt.seed ?? 1, billboard: opt.billboard ?? false });
  const mesh = opt.cross
    ? crossCard(shape, tex, { emissive: opt.emissive, emissiveIntensity: opt.emissiveIntensity })
    : cardMesh(shape, tex, {
      emissive: opt.emissive, emissiveIntensity: opt.emissiveIntensity,
      transparent: opt.transparent, alphaTest: opt.alphaTest,
    });
  mesh.scale.setScalar(opt.scale ?? 1);
  h.add(mesh);
  h.place(x, z, opt.yaw ?? yawRng() * Math.PI * 2);
  h.shadowR = opt.shadowR ?? 3;
  mgr.register(h);
  return h;
}

// 3D 折纸件铰链工厂：与 hingeCard 平行，builder 返回底座在 y=0 的 Group；木偶动画钩子透传 Hinge
function hingeGroup(mgr, x, z, builder, opt = {}) {
  const h = new Hinge({ size: opt.size ?? 0.6, swayAmp: opt.sway ?? 0, seed: opt.seed ?? 1 });
  const g = builder();
  h.add(g);
  h.place(x, z, opt.yaw ?? yawRng() * Math.PI * 2);
  h.shadowR = opt.shadowR ?? 3;
  if (g.userData.animate) h.onAnim = (t) => g.userData.animate(t);
  mgr.register(h);
  return h;
}

// 半木构城镇房屋：印刷立面（木梁+拱门洞+三排暖窗）+ 瓦楞屋顶，高层高低错落
function buildTownHouse(rng) {
  const v = Math.floor(rng() * 3);
  const w = rrange(rng, 5.5, 8);
  const hh = rrange(rng, 7.5, 12);                 // 2-3 层，撑起城镇天际线
  const d = rrange(rng, 5, 7);
  const roofH = rrange(rng, 2.6, 3.6);
  return foldedBox(w, hh, d, '#cab58c', {
    wallMap: TEX.facade[v], wallEmissiveMap: TEX.facadeGlow[v],
    roofMap: TEX.shingle[v], roofH,
  });
}

// 集市场棚：低木台折叠盒 + 条纹雨棚屋顶（真实 3D，四面可见，无需 billboard）
function buildMarketStall(rng) {
  const g = foldedBox(4.6, 2.4, 3.4, '#8a6a45', { roofMap: TEX.awning, roofH: 1.7 });
  // 台面上的货品小卡（果筐/麻袋），用 toon 色块点出
  const goods = toon(rpick(rng, ['#c95a2a', '#e8b44a', '#96a05c']));
  for (let i = 0; i < 3; i++) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.7, 0.8), goods);
    m.position.set(-1.3 + i * 1.3, 2.75, 0);
    m.castShadow = true; m.receiveShadow = true;
    g.add(m);
  }
  return g;
}

// 石砌教堂：石块墙 + 板岩尖顶 + 前方钟楼，城镇制高点地标
function buildChurch() {
  const g = foldedBox(8.5, 11, 9.5, '#b6ab96', { wallMap: TEX.stone, roofMap: TEX.shingle[2], roofH: 3.4 });
  const stoneMat = toon('#ffffff', { map: TEX.stone });
  const tower = new THREE.Mesh(new THREE.BoxGeometry(3.6, 6, 3.6), stoneMat);
  tower.position.set(0, 14, 2.6);
  tower.castShadow = true; tower.receiveShadow = true;
  const spire = new THREE.Mesh(new THREE.ConeGeometry(2.9, 7.5, 4), toon('#5f5650'));
  spire.position.set(0, 20.7, 2.6);
  spire.rotation.y = Math.PI / 4;
  spire.castShadow = true;
  const cross = new THREE.Mesh(new THREE.BoxGeometry(0.2, 2, 0.2), toon('#43301f'));
  cross.position.set(0, 25.2, 2.6);
  const crossBar = cross.clone(); crossBar.rotation.z = Math.PI / 2; crossBar.position.y = 25.6;
  g.add(tower, spire, cross, crossBar);
  return g;
}

// ============ 区域组装 ============
// cluster>1 时每个锚点周围放一组（4-15 单位半径），组成可读的小群落，群落间留空地
// keepoutR：以大陆中心为圆心的禁布半径，给中心广场/招牌群落留空
function scatter(mgr, rng, regionId, n, minDist, builder, cluster = 1, keepoutR = 0, avoidFn = null) {
  const placed = [];
  const [rcx, rcz] = regionCenter(regionId);
  let guard = 0;
  while (placed.length < n && guard++ < n * 10) {
    const [ax, az] = sampleInRegion(rng, regionId, 0.88);
    const spots = cluster === 1 ? [[ax, az]] : Array.from({ length: cluster }, () => {
      const a = rng() * Math.PI * 2, rr = 4 + rng() * 11;
      return [ax + Math.cos(a) * rr, az + Math.sin(a) * rr];
    });
    for (const [x, z] of spots) {
      if (placed.length >= n) break;
      if (regionAt(x, z) !== regionId) continue;
      if (keepoutR && (x - rcx) ** 2 + (z - rcz) ** 2 < keepoutR * keepoutR) continue;
      if (avoidFn && avoidFn(x, z)) continue;
      if (placed.some(p => (p[0] - x) ** 2 + (p[1] - z) ** 2 < minDist * minDist)) continue;
      builder(x, z, placed.length);
      placed.push([x, z]);
    }
  }
}

// 外缘环带补角：scatter 只采到 0.88r，外圈 12% 结构性留空；fringe 在 [0.82,0.97]r 极坐标专撒小件填空角
function scatterFringe(mgr, rng, regionId, n, minDist, builder, avoidFn = null) {
  const placed = [];
  const [rcx, rcz] = regionCenter(regionId);
  const r = REGION_DEFS.find(q => q.id === regionId).r;
  let guard = 0;
  while (placed.length < n && guard++ < n * 12) {
    const a = rng() * Math.PI * 2;
    const rr = (0.82 + rng() * 0.15) * r;
    const x = rcx + Math.cos(a) * rr, z = rcz + Math.sin(a) * rr;
    if (regionAt(x, z) !== regionId) continue;
    if (avoidFn && avoidFn(x, z)) continue;
    if (placed.some(p => (p[0] - x) ** 2 + (p[1] - z) ** 2 < minDist * minDist)) continue;
    builder(x, z, placed.length);
    placed.push([x, z]);
  }
}

function buildRegion(mgr, rng, id, emitters) {
  const figShape = humanoidShape(3.6, 4.8);
  const [ccx, ccz] = regionCenter(id);
  if (id === 'human') {
    const d = regionCenter(id);
    // 城东河/城南河避让：河床半宽 4.5 + 件脚/接触影余量，9.5 内不落任何聚落件
    const avoidRiver = (x, z) => distToHumanRiver(x, z) < 9.5 || distToHumanSouthRiver(x, z) < 9.5;
    // 城堡 (0,-145) 避让：footprint 约 18×15 + 件自身余量
    const avoidCastle = (x, z) => Math.hypot(x, z + 145) < 20;
    // 山脊避让：脊宽 26（半宽 13）+ 件脚余量，18 内不落件，防止长进棱柱山体
    const avoidRidge = (x, z) => distToAnyRidge(x, z) < 18;
    const avoidAll = (x, z) => avoidRiver(x, z) || avoidCastle(x, z) || avoidRidge(x, z);
    // 把折叠盒建筑（房/教堂/市棚）放进铰链立绘
    const placeGroup = (builder, x, z, size, shadowR, seed, yaw) => {
      const h = new Hinge({ size, seed });
      h.add(builder()); h.place(x, z, yaw); h.shadowR = shadowR; mgr.register(h);
      return h;
    };
    // 地标：两座石砌教堂，一座贴近核心撑起天际线尖顶（先占位，排屋避让）
    const occupied = [];
    [[-30, -34], [74, 54]].forEach(([ox, oz], k) => {
      placeGroup(buildChurch, d[0] + ox, d[1] + oz, 0.95, 8, 11 + k, rng() * 6);
      occupied.push([d[0] + ox, d[1] + oz]);
    });
    // 城堡地标：北门外 r145，门楼朝南面向城邦，身后即北岸相连山脊
    placeGroup(foldCastle, d[0], d[1] - 145, 1, 12, 77, 0);
    occupied.push([d[0], d[1] - 145]);
    // 密集城镇核心：同心环半木构排屋，半径抖动打破整齐感，中央广场留空
    const tryHouse = (x, z, seed) => {
      if (regionAt(x, z) !== id) return;
      if (occupied.some(p => (p[0] - x) ** 2 + (p[1] - z) ** 2 < 12 * 12)) return;
      placeGroup(() => buildTownHouse(rng), x, z, 0.82, 5.5, seed, rng() * 6.28);
      occupied.push([x, z]);
    };
    let hseed = 200;
    for (const [rr, nn] of [[38, 8], [56, 12], [76, 16], [98, 18], [122, 18]]) {
      for (let i = 0; i < nn; i++) {
        const a = (i / nn) * Math.PI * 2 + rr * 0.013;
        const jr = rr + (rng() - 0.5) * 9;
        tryHouse(d[0] + Math.cos(a) * jr, d[1] + Math.sin(a) * jr, hseed++);
      }
    }
    // 镇外村舍遍山遍地：压平区(r160)外的缓坡上成对小村落，每三处混一间茅草村舍拉开高低错落
    scatter(mgr, rng, id, 42, 14, (x, z, i) =>
      i % 3 === 0
        ? hingeGroup(mgr, x, z, foldCottage, { shadowR: 4.5, seed: (x * 7 | 0) + 13, size: 0.82 })
        : placeGroup(() => buildTownHouse(rng), x, z, 0.82, 5.5, (x * 7 | 0) + 13, rng() * 6.28),
    2, 132, avoidAll);
    // 跨河桥：贝塞尔中心线定位，yaw=流向角时桥长轴恰垂直水流；拱桥在城东河，两座平石桥分跨两河
    [
      [HUMAN_RIVER_CTRL, 0.5, foldArchBridge, 6.2],
      [HUMAN_RIVER_CTRL, 0.82, foldStoneBridge, 7],
      [HUMAN_SOUTH_RIVER_CTRL, 0.45, foldStoneBridge, 7],
    ].forEach(([ctrl, t, builder, sr], k) => {
      const s = bezierSample(ctrl.pts, t);
      hingeGroup(mgr, s.x, s.z, builder, { shadowR: sr, seed: 6100 + k, size: 1, yaw: s.ang });
    });
    // 环城路灯：内外排屋环之间一圈暖光街灯，灯臂切向排列，落不上河道/山脊才放
    for (let k = 0; k < 8; k++) {
      const a = k / 8 * Math.PI * 2 + 0.26;
      const lx = ccx + Math.cos(a) * 110, lz = ccz + Math.sin(a) * 110;
      if (regionAt(lx, lz) === id && !avoidAll(lx, lz))
        hingeGroup(mgr, lx, lz, foldLamp, { shadowR: 1.6, seed: 5100 + k, size: 0.5, yaw: a + Math.PI / 2 });
    }
    // 集市场棚：广场四棚 + 街巷散棚
    scatter(mgr, rng, id, 11, 9, (x, z) =>
      placeGroup(() => buildMarketStall(rng), x, z, 0.6, 3.4, (x | 0) + 29, rng() * 6.28),
    1, 12, avoidAll);
    // 石井（3D 折叠：八棱柱井圈 + 两柱 + V 折亭顶，去 billboard）
    scatter(mgr, rng, id, 6, 18, (x, z) =>
      hingeGroup(mgr, x, z, foldWell, { shadowR: 2.8, seed: x | 0, size: 0.55 }), 1, 0, avoidAll);
    // 镇民（低模折纸人偶，四肢缓摆；沿用四配色），中心维持基线密度、增量放到乡野与外缘
    scatter(mgr, rng, id, 56, 12, (x, z, i) =>
      hingeGroup(mgr, x, z, () => foldPuppet({ ...FIGURE_CONF.human[i % 4], phase: i * 1.7 }),
        { shadowR: 2, seed: i + 3, size: 0.5 }), 4, 0, avoidAll);
    // 树木退到镇外缘，框住城镇不堵街（三尺寸桶折叠树，替代十字卡）
    scatter(mgr, rng, id, 36, 11, (x, z, i) =>
      hingeGroup(mgr, x, z, () => foldTree(i % 3), { shadowR: 3.6, seed: x | 0, size: 0.7 }), 1, 150, avoidAll);
    // 镇外丛林：r150 外成团小树林（每簇 3 棵），填遍野地空隙
    scatter(mgr, rng, id, 12, 13, (x, z, i) =>
      hingeGroup(mgr, x, z, () => foldTree(i % 3), { shadowR: 3.6, seed: (x | 0) + 41, size: 0.7 }), 3, 150, avoidAll);
    // 桶车箱杂物（真 3D，四面可读）：车/桶/木箱轮替；keepout95 推出近身盘，镇量不减、只削常驻三角
    scatter(mgr, rng, id, 26, 10, (x, z, i) =>
      hingeGroup(mgr, x, z, i % 3 === 0 ? () => foldCrate({ wood: TEX.woodplank }) : (i % 3 === 1 ? foldCart : foldBarrel),
        { shadowR: 2, seed: x | 0, size: 0.5 }), 3, 95, avoidAll);
    // ---- 民生设施/角色：凑齐 >20 种独立折纸件，镇区小件 + 乡野大件分层布点 ----
    const woodMap = { wood: TEX.woodplank };
    // 城防卫兵：镇外围环形哨位（keepout105 让出密集核心、控局部 draw call），钢盔长矛镇场
    scatter(mgr, rng, id, 6, 22, (x, z) =>
      hingeGroup(mgr, x, z, () => foldGuard(woodMap), { shadowR: 2, seed: (x | 0) + 71, size: 0.55 }), 1, 105, avoidAll);
    // 花台/长椅：街面小家具，让出广场 r48
    scatter(mgr, rng, id, 6, 14, (x, z) =>
      hingeGroup(mgr, x, z, foldPlanter, { shadowR: 1.8, seed: (x | 0) + 72, size: 0.5 }), 1, 48, avoidAll);
    scatter(mgr, rng, id, 6, 14, (x, z) =>
      hingeGroup(mgr, x, z, () => foldBench(woodMap), { shadowR: 1.8, seed: (x | 0) + 73, size: 0.5 }), 1, 48, avoidAll);
    // 路标：岔道口立牌，keepout95 不堵广场
    scatter(mgr, rng, id, 6, 24, (x, z) =>
      hingeGroup(mgr, x, z, () => foldSignpost(woodMap), { shadowR: 1.6, seed: (x | 0) + 74, size: 0.55 }), 1, 95, avoidAll);
    // 乡野四件套：栅栏/草垛/鸡舍 + 复用散岩，退到 r120 外农田缓坡，minDist 约束局部密度
    scatter(mgr, rng, id, 12, 14, (x, z) =>
      hingeGroup(mgr, x, z, () => foldFence(woodMap), { shadowR: 2.4, seed: (x | 0) + 75, size: 0.6 }), 1, 135, avoidAll);
    scatter(mgr, rng, id, 12, 12, (x, z) =>
      hingeGroup(mgr, x, z, () => foldHaystack(woodMap), { shadowR: 2.4, seed: (x | 0) + 76, size: 0.6 }), 1, 128, avoidAll);
    scatter(mgr, rng, id, 10, 12, (x, z) =>
      hingeGroup(mgr, x, z, () => foldChickenCoop(woodMap), { shadowR: 2.2, seed: (x | 0) + 77, size: 0.55 }), 1, 120, avoidAll);
    scatter(mgr, rng, id, 16, 13, (x, z, i) =>
      hingeGroup(mgr, x, z, () => foldRock(i), { shadowR: 2.6, seed: (x | 0) + 78, size: 0.6 }), 2, 150, avoidAll);
    // ---- 外缘环带补角：0.82-0.97r 极坐标撒散岩/树/草垛，填 scatter 留空的外圈 12% 角落 ----
    scatterFringe(mgr, rng, id, 28, 15, (x, z, i) =>
      hingeGroup(mgr, x, z, () => foldRock(i), { shadowR: 2.6, seed: (x | 0) + 81, size: 0.6 }), avoidAll);
    scatterFringe(mgr, rng, id, 22, 18, (x, z, i) =>
      hingeGroup(mgr, x, z, () => foldTree(i % 3), { shadowR: 3.6, seed: (x | 0) + 82, size: 0.7 }), avoidAll);
    scatterFringe(mgr, rng, id, 12, 16, (x, z) =>
      hingeGroup(mgr, x, z, () => foldHaystack(woodMap), { shadowR: 2.4, seed: (x | 0) + 83, size: 0.6 }), avoidAll);
    // 中心广场：石井居中，内外两圈市棚围合，折纸镇民与桶车填满街面
    hingeGroup(mgr, ccx, ccz, foldWell, { shadowR: 2.8, seed: 909, size: 0.55, yaw: 0 });
    [0.5, 2.1, 3.7, 5.3].forEach((a, k) =>
      placeGroup(() => buildMarketStall(rng), ccx + Math.cos(a) * 15, ccz + Math.sin(a) * 15,
        0.6, 3.4, 910 + k, a + Math.PI / 2));
    [1.3, 2.9, 4.5].forEach((a, k) =>
      placeGroup(() => buildMarketStall(rng), ccx + Math.cos(a) * 23, ccz + Math.sin(a) * 23,
        0.6, 3.4, 930 + k, a + Math.PI / 2));
    // 广场人偶用定数循环（不调 rng）：减员不改变 RNG 流，后续区布局不受影响；减 4 名给近身盘留三角余量
    for (let k = 0; k < 6; k++) {
      const a = k / 6 * Math.PI * 2, rr = 9 + (k % 2) * 9;
      hingeGroup(mgr, ccx + Math.cos(a) * rr, ccz + Math.sin(a) * rr,
        () => foldPuppet({ ...FIGURE_CONF.human[k % 4], phase: k * 1.7 }),
        { shadowR: 2, seed: 700 + k, size: 0.5 });
    }
    [1.9, 5.1].forEach((a, k) =>
      hingeGroup(mgr, ccx + Math.cos(a) * 8, ccz + Math.sin(a) * 8,
        k ? foldCart : foldBarrel, { shadowR: 2, seed: 800 + k, size: 0.5 }));
  } else if (id === 'dwarf') {
    const avoidD = (x, z) => distToDwarfRiver(x, z) < 9.5 || distToAnyRidge(x, z) < 18;
    // 12 形矿山铺满大陆（尖峰/台地/双峰/洞门/晶矿/斜脊/层叠/圆丘/针峰/雪顶/岩柱/连岭），中心镇外 r55 起撒
    scatter(mgr, rng, id, 36, 20, (x, z, i) =>
      hingeGroup(mgr, x, z, () => foldMountain(i % 12, { rock: TEX.rockface }),
        { shadowR: 7.5, seed: x | 0 }), 1, 55, avoidD);
    // 矿洞门（岩柱+木支撑，四面可读无需 billboard）
    scatter(mgr, rng, id, 12, 20, (x, z) =>
      hingeGroup(mgr, x, z, () => foldMineGate({ rock: TEX.rockface, wood: TEX.woodplank }), { shadowR: 5.5, seed: x | 0 }), 1, 40, avoidD);
    // 熔炉：烟/火星发射器与 3D 炉体配对（砖纹炉身 + 岩面石罩）
    scatter(mgr, rng, id, 9, 22, (x, z) => {
      hingeGroup(mgr, x, z, () => foldForge({ brick: TEX.brick, rock: TEX.rockface }), { shadowR: 5, seed: x | 0 });
      emitters.smoke.push({ x, z, h: 11 });
      emitters.embers.push({ x, z, h: 4 });
    }, 1, 38, avoidD);
    // 矿工石屋宿舍（石墙+板岩锥顶+暖窗），成对小群落绕镇外排布
    scatter(mgr, rng, id, 20, 12, (x, z) =>
      hingeGroup(mgr, x, z, () => foldStoneHouse({ stone: TEX.stone, rock: TEX.rockface }),
        { shadowR: 4.2, seed: x | 0 }), 2, 44, avoidD);
    // 锻铁砧台：营地工坊小件，成团散落
    scatter(mgr, rng, id, 14, 8, (x, z) =>
      hingeGroup(mgr, x, z, foldAnvil, { shadowR: 1.8, seed: x | 0, size: 0.7 }), 2, 30, avoidD);
    // 矿车沿地面印刷铁轨摆放，车斗带发光矿晶
    scatter(mgr, rng, id, 22, 10, (x, z, i) =>
      hingeGroup(mgr, x, z, () => foldOreCart(i % 2, { wood: TEX.woodplank }), { shadowR: 2.8, seed: x | 0 }), 1, 0, avoidD);
    // 水晶簇（紫/青两色，emissive 微光）
    scatter(mgr, rng, id, 36, 8, (x, z, i) =>
      hingeGroup(mgr, x, z, () => foldCrystal(i % 2), { shadowR: 2.4, seed: x | 0 }), 2, 0, avoidD);
    // 木箱补给点（竖木板印刷）
    scatter(mgr, rng, id, 26, 7, (x, z) =>
      hingeGroup(mgr, x, z, () => foldCrate({ wood: TEX.woodplank }), { shadowR: 2.2, seed: x | 0 }), 3, 0, avoidD);
    // 木桶堆（无印刷素色件，与木箱交错）
    scatter(mgr, rng, id, 22, 7, (x, z) =>
      hingeGroup(mgr, x, z, foldBarrel, { shadowR: 2, seed: x | 0, size: 0.55 }), 3, 0, avoidD);
    // 石井取水点
    scatter(mgr, rng, id, 5, 20, (x, z) =>
      hingeGroup(mgr, x, z, foldWell, { shadowR: 2.8, seed: x | 0, size: 0.55 }), 1, 0, avoidD);
    // 营地路灯：暖光晕开矿道
    scatter(mgr, rng, id, 8, 16, (x, z) =>
      hingeGroup(mgr, x, z, foldLamp, { shadowR: 1.6, seed: x | 0, size: 0.5 }), 1, 0, avoidD);
    // 矮人矿工：折纸人偶（头盔/镐夫配色沿用 FIGURE_CONF.dwarf），加密让矿场处处有人
    scatter(mgr, rng, id, 64, 6.5, (x, z, i) =>
      hingeGroup(mgr, x, z, () => foldPuppet({ ...FIGURE_CONF.dwarf[i % 2], phase: i * 1.7 }),
        { shadowR: 2, seed: i + 5, size: 0.55 }), 4, 0, avoidD);
    // 碎岩块
    scatter(mgr, rng, id, 40, 8, (x, z) =>
      hingeGroup(mgr, x, z, () => foldRock((x * 13 | 0) & 7), { shadowR: 2.4, seed: x | 0 }), 1, 0, avoidD);
    // ---- 矿场工业/营地新词汇：凑齐 >20 种独立折纸件，全部落外缘环带，近身处不增 draw call ----
    const dRock = { rock: TEX.rockface }, dWood = { wood: TEX.woodplank };
    // ---- 外缘环带补角：0.82-0.97r 铺满散岩/矿堆/小矿山与八类新设施，填满外圈 12% 空角 ----
    scatterFringe(mgr, rng, id, 22, 14, (x, z, i) =>
      hingeGroup(mgr, x, z, () => foldRock(i), { shadowR: 2.4, seed: (x | 0) + 71, size: 0.65 }), avoidD);
    scatterFringe(mgr, rng, id, 12, 22, (x, z, i) =>
      hingeGroup(mgr, x, z, () => foldMountain(i % 12, { rock: TEX.rockface }),
        { shadowR: 7.5, seed: (x | 0) + 73 }), avoidD);
    scatterFringe(mgr, rng, id, 6, 18, (x, z) =>
      hingeGroup(mgr, x, z, () => foldOrePile(dRock), { shadowR: 2.4, seed: (x | 0) + 66, size: 0.7 }), avoidD);
    scatterFringe(mgr, rng, id, 5, 18, (x, z) =>
      hingeGroup(mgr, x, z, () => foldGear(dRock), { shadowR: 2.4, seed: (x | 0) + 61, size: 0.7 }), avoidD);
    scatterFringe(mgr, rng, id, 5, 18, (x, z) =>
      hingeGroup(mgr, x, z, () => foldToolRack(dWood), { shadowR: 2.2, seed: (x | 0) + 62, size: 0.7 }), avoidD);
    scatterFringe(mgr, rng, id, 5, 20, (x, z) =>
      hingeGroup(mgr, x, z, () => foldScaffold(dWood), { shadowR: 2.6, seed: (x | 0) + 63, size: 0.7 }), avoidD);
    scatterFringe(mgr, rng, id, 6, 18, (x, z) =>
      hingeGroup(mgr, x, z, () => foldRail(dWood), { shadowR: 2.4, seed: (x | 0) + 64, size: 0.7 }), avoidD);
    scatterFringe(mgr, rng, id, 5, 16, (x, z) =>
      hingeGroup(mgr, x, z, () => foldRopeCoil(dWood), { shadowR: 2, seed: (x | 0) + 65, size: 0.65 }), avoidD);
    // 跨区复用：远郊篝火（挂烟）+ 兽皮帐歇脚点
    scatterFringe(mgr, rng, id, 6, 18, (x, z) => {
      hingeGroup(mgr, x, z, foldCampfire, { shadowR: 1.8, seed: (x | 0) + 67, size: 0.6 });
      emitters.smoke.push({ x, z, h: 4 });
    }, avoidD);
    scatterFringe(mgr, rng, id, 6, 18, (x, z) =>
      hingeGroup(mgr, x, z, () => foldTent({ hide: TEX.hide, wood: TEX.woodplank }),
        { shadowR: 2.6, seed: (x | 0) + 68, size: 0.7 }), avoidD);
    // 中心矿场群落：矿洞门坐镇北侧，双峰/针峰两山夹峙，石屋围合，铁匠铺在侧
    hingeGroup(mgr, ccx, ccz - 34, () => foldMineGate({ rock: TEX.rockface, wood: TEX.woodplank }),
      { shadowR: 5.5, seed: 4101, yaw: 0 });
    hingeGroup(mgr, ccx - 22, ccz - 56, () => foldMountain(2, { rock: TEX.rockface }),
      { shadowR: 7.5, seed: 4301, yaw: 0.4 });
    hingeGroup(mgr, ccx + 22, ccz - 56, () => foldMountain(8, { rock: TEX.rockface }),
      { shadowR: 7.5, seed: 4302, yaw: -0.4 });
    hingeGroup(mgr, ccx, ccz, foldWell, { shadowR: 2.8, seed: 4350, size: 0.55, yaw: 0 });
    [-2.2, 0.2, 2.5].forEach((a, k) =>
      hingeGroup(mgr, ccx + Math.cos(a) * 40, ccz + Math.sin(a) * 40,
        () => foldStoneHouse({ stone: TEX.stone, rock: TEX.rockface }),
        { shadowR: 4.2, seed: 4310 + k, yaw: a + Math.PI / 2 }));
    hingeGroup(mgr, ccx + 16, ccz + 18, () => foldForge({ brick: TEX.brick, rock: TEX.rockface }),
      { shadowR: 5, seed: 4214 });
    emitters.smoke.push({ x: ccx + 16, z: ccz + 18, h: 11 });
    emitters.embers.push({ x: ccx + 16, z: ccz + 18, h: 4 });
    [-1.2, 1.9].forEach((a, k) =>
      hingeGroup(mgr, ccx + Math.cos(a) * 18, ccz + Math.sin(a) * 18,
        foldAnvil, { shadowR: 1.8, seed: 4320 + k, size: 0.7 }));
    [-2.3, -0.9, 2.4, 0.8].forEach((a, k) =>
      hingeGroup(mgr, ccx + Math.cos(a) * 28, ccz + Math.sin(a) * 28,
        () => foldPuppet({ ...FIGURE_CONF.dwarf[k % 2], phase: k * 1.7 }),
        { shadowR: 2, seed: 4330 + k, size: 0.55 }));
    hingeGroup(mgr, ccx + Math.cos(-1.7) * 38, ccz + Math.sin(-1.7) * 38,
      () => foldCrystal(0), { shadowR: 2.4, seed: 4340 });
    hingeGroup(mgr, ccx + Math.cos(1.6) * 36, ccz + Math.sin(1.6) * 36,
      () => foldCrystal(1), { shadowR: 2.4, seed: 4341 });
    hingeGroup(mgr, ccx + Math.cos(-2.7) * 22, ccz + Math.sin(-2.7) * 22,
      () => foldOreCart(0, { wood: TEX.woodplank }), { shadowR: 2.8, seed: 4342 });
    hingeGroup(mgr, ccx + Math.cos(2.9) * 46, ccz + Math.sin(2.9) * 46,
      () => foldRock(3), { shadowR: 2.4, seed: 4343 });
    // 营地灯环：r100 一圈暖光框住矿镇，落不上河道/山脊才放，灯臂切向
    for (let k = 0; k < 10; k++) {
      const a = k / 10 * Math.PI * 2 + 0.21;
      const lx = ccx + Math.cos(a) * 100, lz = ccz + Math.sin(a) * 100;
      if (regionAt(lx, lz) === id && !avoidD(lx, lz))
        hingeGroup(mgr, lx, lz, foldLamp, { shadowR: 1.6, seed: 5300 + k, size: 0.5, yaw: a + Math.PI / 2 });
    }
  } else if (id === 'elf') {
    // 精灵河避让：河床半宽 5 + 件脚余量，9.5 内不落聚落件（与其它四区同口径）
    const avoidE = (x, z) => distToAnyRidge(x, z) < 18 || distToElfRiver(x, z) < 9.5;
    const forestMap = { bark: TEX.bark, leaf: TEX.leaf };
    // 参天拱廊大树：单干巨树/双干拱两种轮替，撑起参考图的林冠隧道（中心空地 r48 外）
    scatter(mgr, rng, id, 20, 20, (x, z, i) =>
      hingeGroup(mgr, x, z, () => foldGreatTree(i % 2, forestMap),
        { shadowR: 6, seed: x | 0, size: 0.85 }), 1, 48, avoidE);
    // 常规折叠树补中层林相
    scatter(mgr, rng, id, 22, 12, (x, z, i) =>
      hingeGroup(mgr, x, z, () => foldTree(i % 3), { shadowR: 3.6, seed: (x | 0) + 7, size: 0.7 }),
    1, 30, avoidE);
    // 架空树屋：高树干 + 木屋 + 叶锥顶 + 暖窗
    scatter(mgr, rng, id, 8, 22, (x, z) =>
      hingeGroup(mgr, x, z, () => foldTreehouse({ bark: TEX.bark, wood: TEX.woodplank, leaf: TEX.leaf }),
        { shadowR: 4.5, seed: x | 0 }), 1, 42, avoidE);
    // 苔藓岩：成对落于林下
    scatter(mgr, rng, id, 24, 9, (x, z) =>
      hingeGroup(mgr, x, z, () => foldMossRock((x * 7 | 0) & 7, { moss: TEX.moss }),
        { shadowR: 2.6, seed: x | 0 }), 2, 0, avoidE);
    // 折纸鹿 / 狐 / 鸮
    scatter(mgr, rng, id, 9, 14, (x, z) =>
      hingeGroup(mgr, x, z, foldDeer, { shadowR: 2.4, seed: x | 0 }), 1, 0, avoidE);
    scatter(mgr, rng, id, 9, 12, (x, z) =>
      hingeGroup(mgr, x, z, foldFox, { shadowR: 2, seed: (x | 0) + 3 }), 1, 0, avoidE);
    scatter(mgr, rng, id, 8, 14, (x, z) =>
      hingeGroup(mgr, x, z, foldOwl, { shadowR: 2, seed: (x | 0) + 5 }), 1, 0, avoidE);
    // 蘑菇簇 / 发光花簇：成团地被
    scatter(mgr, rng, id, 16, 7, (x, z) =>
      hingeGroup(mgr, x, z, foldMushroomCluster, { shadowR: 1.6, seed: x | 0, size: 0.7 }), 2, 0, avoidE);
    scatter(mgr, rng, id, 18, 6, (x, z) =>
      hingeGroup(mgr, x, z, foldFlowerCluster, { shadowR: 1.6, seed: (x | 0) + 11, size: 0.7 }), 2, 0, avoidE);
    // 低矮灌木立绘保留作蕨类地被（贴地、不挡视线）
    scatter(mgr, rng, id, 16, 8, (x, z) =>
      hingeCard(mgr, x, z, blobShape(4, 3.6, (x * 43 | 0) & 65535), TEX.bush,
        { shadowR: 2.2, sway: 1.2, seed: x | 0 }), 3, 0, avoidE);
    // 精灵住民：折纸人偶（法杖配色沿用 FIGURE_CONF.elf）
    scatter(mgr, rng, id, 50, 8, (x, z, i) =>
      hingeGroup(mgr, x, z, () => foldPuppet({ ...FIGURE_CONF.elf[i % 2], phase: i * 1.7 }),
        { shadowR: 2, seed: i + 7, size: 0.55 }), 4, 0, avoidE);
    // ---- 森林新词汇：凑齐 >20 种独立折纸件；小生灵/灯具入林，大型设施退到中远环带 ----
    const eRock = { rock: TEX.rockface };
    scatter(mgr, rng, id, 10, 12, (x, z) =>
      hingeGroup(mgr, x, z, foldButterfly, { shadowR: 1, seed: (x | 0) + 81, size: 0.6 }), 1, 20, avoidE);
    scatter(mgr, rng, id, 10, 16, (x, z) =>
      hingeGroup(mgr, x, z, () => foldLanternPost(forestMap), { shadowR: 1.6, seed: (x | 0) + 82, size: 0.6 }), 1, 30, avoidE);
    scatter(mgr, rng, id, 10, 12, (x, z) =>
      hingeGroup(mgr, x, z, () => foldHedge(forestMap), { shadowR: 2, seed: (x | 0) + 83, size: 0.7 }), 1, 40, avoidE);
    scatter(mgr, rng, id, 10, 12, (x, z) =>
      hingeGroup(mgr, x, z, foldRabbit, { shadowR: 1.4, seed: (x | 0) + 84, size: 0.6 }), 2, 0, avoidE);
    scatter(mgr, rng, id, 8, 16, (x, z) =>
      hingeGroup(mgr, x, z, () => foldSwing(forestMap), { shadowR: 2.2, seed: (x | 0) + 85, size: 0.7 }), 1, 50, avoidE);
    scatter(mgr, rng, id, 8, 16, (x, z) =>
      hingeGroup(mgr, x, z, foldLilyPond, { shadowR: 2.4, seed: (x | 0) + 86, size: 0.7 }), 1, 40, avoidE);
    scatter(mgr, rng, id, 6, 20, (x, z) =>
      hingeGroup(mgr, x, z, () => foldGlowShrine(eRock), { shadowR: 2.4, seed: (x | 0) + 87, size: 0.7 }), 1, 55, avoidE);
    scatter(mgr, rng, id, 6, 22, (x, z) =>
      hingeGroup(mgr, x, z, () => foldDruidAltar(eRock), { shadowR: 2.6, seed: (x | 0) + 88, size: 0.7 }), 1, 55, avoidE);
    // 跨区复用：林间石井泉眼
    scatter(mgr, rng, id, 5, 18, (x, z) =>
      hingeGroup(mgr, x, z, foldWell, { shadowR: 2.8, seed: (x | 0) + 89, size: 0.55 }), 1, 0, avoidE);
    // ---- 外缘环带补角：0.82-0.97r 撒树/苔藓岩/绿篱/兔，填满外圈 12% 空角 ----
    scatterFringe(mgr, rng, id, 20, 18, (x, z, i) =>
      hingeGroup(mgr, x, z, () => foldTree(i % 3), { shadowR: 3.6, seed: (x | 0) + 91, size: 0.7 }), avoidE);
    scatterFringe(mgr, rng, id, 16, 14, (x, z, i) =>
      hingeGroup(mgr, x, z, () => foldMossRock((x * 7 | 0) & 7, { moss: TEX.moss }),
        { shadowR: 2.6, seed: (x | 0) + 92 }), avoidE);
    scatterFringe(mgr, rng, id, 8, 16, (x, z) =>
      hingeGroup(mgr, x, z, () => foldHedge(forestMap), { shadowR: 2, seed: (x | 0) + 93, size: 0.7 }), avoidE);
    scatterFringe(mgr, rng, id, 8, 14, (x, z) =>
      hingeGroup(mgr, x, z, foldRabbit, { shadowR: 1.4, seed: (x | 0) + 94, size: 0.6 }), avoidE);
    // 瀑布崖：横在精灵河泉眼段，yaw=流向角时本地 X 横跨河谷、水幕正面朝下游（刻意落河上，不走河道避让）
    const ws = bezierSample(RIVER_CTRL.pts, 0.14);
    if (regionAt(ws.x, ws.z) === id && distToAnyRidge(ws.x, ws.z) >= 18)
      hingeGroup(mgr, ws.x, ws.z, foldWaterfallCliff, { shadowR: 5, seed: 610, size: 0.95, yaw: ws.ang });
    // 中心林间空地：四棵拱廊大树围合，精灵守对角，鹿狐鸮与花草点地
    [0, Math.PI / 2, Math.PI, -Math.PI / 2].forEach((a, k) =>
      hingeGroup(mgr, ccx + Math.cos(a) * 46, ccz + Math.sin(a) * 46,
        () => foldGreatTree(k % 2, forestMap), { shadowR: 6, seed: 6200 + k, size: 0.9, yaw: a }));
    [-2.4, -0.7, 2.4, 0.7].forEach((a, k) =>
      hingeGroup(mgr, ccx + Math.cos(a) * 28, ccz + Math.sin(a) * 28,
        () => foldPuppet({ ...FIGURE_CONF.elf[k % 2], phase: k * 1.7 }),
        { shadowR: 2, seed: 6210 + k, size: 0.55 }));
    hingeGroup(mgr, ccx + Math.cos(-1.6) * 38, ccz + Math.sin(-1.6) * 38, foldDeer, { shadowR: 2.4, seed: 6220 });
    hingeGroup(mgr, ccx + Math.cos(1.4) * 36, ccz + Math.sin(1.4) * 36, foldFox, { shadowR: 2, seed: 6221 });
    hingeGroup(mgr, ccx + Math.cos(2.9) * 40, ccz + Math.sin(2.9) * 40, foldOwl, { shadowR: 2, seed: 6222 });
    hingeGroup(mgr, ccx + Math.cos(-1.5) * 17, ccz + Math.sin(-1.5) * 17, foldFlowerCluster, { shadowR: 1.6, seed: 6223, size: 0.8 });
    hingeGroup(mgr, ccx + Math.cos(1.4) * 19, ccz + Math.sin(1.4) * 19, foldMushroomCluster, { shadowR: 1.6, seed: 6224, size: 0.8 });
    [2.2, -2.9].forEach((a, k) =>
      hingeGroup(mgr, ccx + Math.cos(a) * 48, ccz + Math.sin(a) * 48,
        () => foldMossRock(k, { moss: TEX.moss }), { shadowR: 2.6, seed: 6225 + k }));
    for (let i = 0; i < 16; i++) { const [x, z] = sampleInRegion(rng, id, 0.8); emitters.magic.push({ x, z, h: 3 }); }
  } else if (id === 'demon') {
    // 熔岩带宽 18（半宽 9）+ 件脚余量，13 内不落件；山脊同其余区 <18
    const avoidM = (x, z) => distToAnyRidge(x, z) < 18 || distToLava(x, z) < 13;
    const scorchMap = { scorch: TEX.scorch };
    // 折纸火山：发光熔岩湖 + 顺坡熔岩流，烟/火星 emitter 挂同源坐标（中心 r60 留空）
    scatter(mgr, rng, id, 10, 34, (x, z) => {
      hingeGroup(mgr, x, z, () => foldVolcano(scorchMap),
        { shadowR: 7, seed: x | 0, size: 0.95 });
      emitters.smoke.push({ x, z, h: 12 });
      emitters.embers.push({ x, z, h: 6 });
    }, 1, 60, avoidM);
    // 黑曜石尖塔：折晶簇带熔岩红裂纹，高低两种轮替
    scatter(mgr, rng, id, 28, 11, (x, z, i) =>
      hingeGroup(mgr, x, z, () => foldObsidianSpire(i % 2, { obsidian: TEX.obsidian }),
        { shadowR: 3, seed: x | 0 }), 2, 40, avoidM);
    // 枯树：无叶虬枝
    scatter(mgr, rng, id, 30, 9, (x, z) =>
      hingeGroup(mgr, x, z, foldDeadTree, { shadowR: 3, seed: (x | 0) + 3 }), 1, 34, avoidM);
    // 骨堆：骷髅 + 交错骸骨，成团散落
    scatter(mgr, rng, id, 22, 7, (x, z) =>
      hingeGroup(mgr, x, z, foldBonePile, { shadowR: 2, seed: (x | 0) + 5, size: 0.85 }), 3, 0, avoidM);
    // 恶魔祭坛：发光符文锥，落位即飘火星
    scatter(mgr, rng, id, 6, 26, (x, z) => {
      hingeGroup(mgr, x, z, () => foldAltar(scorchMap), { shadowR: 3.5, seed: x | 0 });
      emitters.embers.push({ x, z, h: 4 });
    }, 1, 44, avoidM);
    // 恶魔信徒：折纸人偶（暗紫袍 + 熔岩红 accent，配色见 FIGURE_CONF.demon）；略降近身密度给性能门留余量
    scatter(mgr, rng, id, 34, 8, (x, z, i) =>
      hingeGroup(mgr, x, z, () => foldPuppet({ ...FIGURE_CONF.demon[i % 2], phase: i * 1.7 }),
        { shadowR: 2, seed: i + 9, size: 0.6 }), 4, 0, avoidM);
    // 游魂保留半透明立绘 billboard：灵体本就该扁平飘渺，alphaTest 单卡是刻意为之
    scatter(mgr, rng, id, 22, 8, (x, z) =>
      hingeCard(mgr, x, z, figShape, figureTexture('ghost'),
        { cross: true, transparent: true, alphaTest: 0.12, shadowR: 2, seed: x | 0, sway: 1.2 }), 3, 0, avoidM);
    // ---- 恶魔焦土扩展词汇：凑齐 >20 种独立折纸件；BOSS/门框镇场居中层，灌丛杂件退外缘补角 ----
    // 恶魔领主：有翼有角大体型 BOSS，全大陆仅两尊，keepout95 推出近身盘控常驻三角
    scatter(mgr, rng, id, 2, 40, (x, z) =>
      hingeGroup(mgr, x, z, foldDemonLord, { shadowR: 4, seed: (x | 0) + 81, size: 0.8 }), 1, 95, avoidM);
    // 地狱门：发光熔岩门帘地标，三座扼守焦土要道，同样退到近身盘外
    scatter(mgr, rng, id, 3, 30, (x, z) =>
      hingeGroup(mgr, x, z, () => foldHellgate(scorchMap), { shadowR: 4.5, seed: (x | 0) + 82, size: 0.85 }), 1, 95, avoidM);
    // 立骷髅 / 魂灵图腾 / 骨栏囚笼：全部退近身盘外，主力再由外缘环带补角
    scatter(mgr, rng, id, 4, 12, (x, z) =>
      hingeGroup(mgr, x, z, foldSkeleton, { shadowR: 1.8, seed: (x | 0) + 83, size: 0.62 }), 1, 95, avoidM);
    scatter(mgr, rng, id, 6, 12, (x, z) =>
      hingeGroup(mgr, x, z, () => foldSoulTotem(scorchMap), { shadowR: 2.2, seed: (x | 0) + 84, size: 0.65 }), 1, 95, avoidM);
    scatter(mgr, rng, id, 3, 12, (x, z) =>
      hingeGroup(mgr, x, z, foldBoneCage, { shadowR: 2.4, seed: (x | 0) + 85, size: 0.65 }), 1, 95, avoidM);
    // 喷火口：火柱 + 火星 emitter；keepout95 退出近身盘，飞经前方椭圆尾流时仍会弹起
    scatter(mgr, rng, id, 6, 16, (x, z) => {
      hingeGroup(mgr, x, z, () => foldFireGeyser(scorchMap), { shadowR: 3, seed: (x | 0) + 86, size: 0.7 });
      emitters.embers.push({ x, z, h: 5 });
    }, 1, 95, avoidM);
    // 仪式篝火：跨区复用，挂烟
    scatter(mgr, rng, id, 6, 12, (x, z) => {
      hingeGroup(mgr, x, z, () => foldCampfire({ wood: TEX.woodplank }), { shadowR: 2.4, seed: (x | 0) + 87 });
      emitters.smoke.push({ x, z, h: 4 });
    }, 1, 95, avoidM);
    // 暗红旗帜 + 军需木箱：战争营地痕迹（数量多，一并退近身盘外控常驻三角）
    scatter(mgr, rng, id, 8, 11, (x, z) =>
      hingeGroup(mgr, x, z, foldBanner, { shadowR: 2, seed: (x | 0) + 88, size: 0.7 }), 2, 95, avoidM);
    scatter(mgr, rng, id, 10, 8, (x, z) =>
      hingeGroup(mgr, x, z, () => foldCrate({ wood: TEX.woodplank }), { shadowR: 2.2, seed: (x | 0) + 89 }), 3, 95, avoidM);
    // 深色 warg 狼群：近身处仅留一小队，主力狼群退外缘（一并退出近身盘）
    scatter(mgr, rng, id, 3, 14, (x, z) =>
      hingeGroup(mgr, x, z, foldWolf, { shadowR: 2, seed: (x | 0) + 90, size: 0.62 }), 1, 95, avoidM);
    // ---- 外缘环带补角：0.82-0.97r 铺满荆棘/熔岩岩/烧桩/焦岩/狼群，填满外圈 12% 空角 ----
    scatterFringe(mgr, rng, id, 16, 12, (x, z) =>
      hingeGroup(mgr, x, z, foldThornBramble, { shadowR: 2, seed: (x | 0) + 91, size: 0.7 }), avoidM);
    scatterFringe(mgr, rng, id, 14, 13, (x, z, i) =>
      hingeGroup(mgr, x, z, () => foldLavaRock(scorchMap), { shadowR: 2.4, seed: (x | 0) + 92, size: 0.7 }), avoidM);
    scatterFringe(mgr, rng, id, 14, 12, (x, z) =>
      hingeGroup(mgr, x, z, () => foldScorchedStump(scorchMap), { shadowR: 2.2, seed: (x | 0) + 93, size: 0.7 }), avoidM);
    scatterFringe(mgr, rng, id, 16, 13, (x, z, i) =>
      hingeGroup(mgr, x, z, () => foldRock(i), { shadowR: 2.4, seed: (x | 0) + 94, size: 0.65 }), avoidM);
    scatterFringe(mgr, rng, id, 8, 16, (x, z, i) =>
      hingeGroup(mgr, x, z, () => foldCrag(i & 7, { rock: TEX.scorch }), { shadowR: 4, seed: (x | 0) + 95, size: 0.7 }), avoidM);
    // 高 mesh 件（骷髅/骨笼/狼）主力放外缘：铺满角落但中心常驻 draw 不增
    scatterFringe(mgr, rng, id, 8, 11, (x, z) =>
      hingeGroup(mgr, x, z, foldSkeleton, { shadowR: 1.8, seed: (x | 0) + 97, size: 0.62 }), avoidM);
    scatterFringe(mgr, rng, id, 8, 10, (x, z) =>
      hingeGroup(mgr, x, z, foldBoneCage, { shadowR: 2.4, seed: (x | 0) + 98, size: 0.65 }), avoidM);
    scatterFringe(mgr, rng, id, 12, 15, (x, z) =>
      hingeGroup(mgr, x, z, foldWolf, { shadowR: 2, seed: (x | 0) + 96, size: 0.62 }), avoidM);
    // 中心祭坛营地：祭坛居中，四尖塔围合，信徒环侍，枯树骨堆点边
    hingeGroup(mgr, ccx, ccz, () => foldAltar(scorchMap), { shadowR: 3.5, seed: 7100 });
    emitters.embers.push({ x: ccx, z: ccz, h: 4 });
    [0, Math.PI / 2, Math.PI, -Math.PI / 2].forEach((a, k) =>
      hingeGroup(mgr, ccx + Math.cos(a) * 30, ccz + Math.sin(a) * 30,
        () => foldObsidianSpire(k % 2, { obsidian: TEX.obsidian }), { shadowR: 3, seed: 7110 + k }));
    [-2.4, -0.8, 2.4, 0.8].forEach((a, k) =>
      hingeGroup(mgr, ccx + Math.cos(a) * 24, ccz + Math.sin(a) * 24,
        () => foldPuppet({ ...FIGURE_CONF.demon[k % 2], phase: k * 1.7 }),
        { shadowR: 2, seed: 7120 + k, size: 0.6 }));
    [2.2, -2.9].forEach((a, k) =>
      hingeGroup(mgr, ccx + Math.cos(a) * 40, ccz + Math.sin(a) * 40,
        foldDeadTree, { shadowR: 3, seed: 7130 + k }));
    [1.4, -1.6].forEach((a, k) =>
      hingeGroup(mgr, ccx + Math.cos(a) * 20, ccz + Math.sin(a) * 20,
        foldBonePile, { shadowR: 2, seed: 7140 + k, size: 0.85 }));
  } else if (id === 'dragon') {
    const avoidR = (x, z) => distToDragonRiver(x, z) < 9.5 || distToAnyRidge(x, z) < 18;
    const iceMap = { rock: TEX.ice };
    const woodMap = { wood: TEX.woodplank };
    const hideMap = { hide: TEX.hide, wood: TEX.woodplank };
    // 冰裂雪峰：单峰/双峰轮替，撑起高地天际线（中心 r52 留空给部落）
    scatter(mgr, rng, id, 22, 24, (x, z, i) =>
      hingeGroup(mgr, x, z, () => foldSnowPeak(i % 2, iceMap),
        { shadowR: 7, seed: x | 0, size: 0.95 }), 1, 52, avoidR);
    // 针叶松林：三层棱锥深绿，补林相
    scatter(mgr, rng, id, 38, 10, (x, z) =>
      hingeGroup(mgr, x, z, () => foldPine({ leaf: TEX.leaf, wood: TEX.woodplank }),
        { shadowR: 3, seed: (x | 0) + 7, size: 0.8 }), 2, 30, avoidR);
    // 兽皮帐篷：成团成营地
    scatter(mgr, rng, id, 16, 13, (x, z) =>
      hingeGroup(mgr, x, z, () => foldTent(hideMap), { shadowR: 3.6, seed: x | 0, size: 0.85 }),
    2, 40, avoidR);
    // 兽人哨塔：高台锥顶小旗
    scatter(mgr, rng, id, 6, 26, (x, z) =>
      hingeGroup(mgr, x, z, () => foldWatchTower(woodMap), { shadowR: 3.2, seed: x | 0 }),
    1, 38, avoidR);
    // 战旗：垂挂旗布缓摆
    scatter(mgr, rng, id, 14, 11, (x, z) =>
      hingeGroup(mgr, x, z, () => foldBanner(hideMap), { shadowR: 2, seed: (x | 0) + 3 }),
    2, 30, avoidR);
    // 兽人战士：折纸人偶（皮甲/斧手配色见 FIGURE_CONF.orc）
    scatter(mgr, rng, id, 44, 7, (x, z, i) =>
      hingeGroup(mgr, x, z, () => foldPuppet({ ...FIGURE_CONF.orc[i % 2], phase: i * 1.7 }),
        { shadowR: 2, seed: i + 11, size: 0.6 }), 4, 0, avoidR);
    // 篝火：发光火锥 + 烟柱 emitter
    scatter(mgr, rng, id, 12, 13, (x, z) => {
      hingeGroup(mgr, x, z, () => foldCampfire(woodMap), { shadowR: 2.4, seed: x | 0 });
      emitters.smoke.push({ x, z, h: 4 });
    }, 1, 30, avoidR);
    // 雪地里的散岩（复用折纸岩，纯色灰）
    scatter(mgr, rng, id, 36, 7, (x, z) =>
      hingeGroup(mgr, x, z, () => foldRock((x * 3 | 0) & 7), { shadowR: 2.2, seed: x | 0, size: 0.8 }),
    3, 0, avoidR);
    // ---- 兽人高地扩展词汇：凑齐 >20 种独立折纸件；营地武备居中距，杂件/兽群退外缘补角 ----
    // 重装酋长：大体型 BOSS，仅两名镇场
    scatter(mgr, rng, id, 2, 40, (x, z) =>
      hingeGroup(mgr, x, z, foldChampion, { shadowR: 3.4, seed: (x | 0) + 91, size: 0.8 }), 1, 70, avoidR);
    // 营地围栅 / 战鼓 / 图腾柱：中距营寨设施
    scatter(mgr, rng, id, 6, 14, (x, z) =>
      hingeGroup(mgr, x, z, () => foldPalisade(woodMap), { shadowR: 2.6, seed: (x | 0) + 92, size: 0.7 }), 1, 48, avoidR);
    scatter(mgr, rng, id, 5, 14, (x, z) =>
      hingeGroup(mgr, x, z, () => foldWarDrum(hideMap), { shadowR: 2.4, seed: (x | 0) + 93, size: 0.7 }), 1, 40, avoidR);
    scatter(mgr, rng, id, 6, 13, (x, z) =>
      hingeGroup(mgr, x, z, () => foldTotemPole(woodMap), { shadowR: 2.4, seed: (x | 0) + 94, size: 0.7 }), 1, 40, avoidR);
    // 兵器架 / 猎肉架 / 雪橇：工坊与狩猎辎重
    scatter(mgr, rng, id, 5, 13, (x, z) =>
      hingeGroup(mgr, x, z, () => foldWeaponRack(woodMap), { shadowR: 2.2, seed: (x | 0) + 95, size: 0.7 }), 1, 42, avoidR);
    scatter(mgr, rng, id, 5, 13, (x, z) =>
      hingeGroup(mgr, x, z, () => foldMeatRack(woodMap), { shadowR: 2.2, seed: (x | 0) + 96, size: 0.7 }), 1, 42, avoidR);
    scatter(mgr, rng, id, 8, 12, (x, z) =>
      hingeGroup(mgr, x, z, () => foldSled(woodMap), { shadowR: 2.2, seed: (x | 0) + 97, size: 0.7 }), 2, 36, avoidR);
    // 白色苔原狼群（复用 foldWolf 换色）
    scatter(mgr, rng, id, 6, 12, (x, z) =>
      hingeGroup(mgr, x, z, () => foldWolf({ coat: '#e8e6e2', dark: '#9a948c' }), { shadowR: 2, seed: (x | 0) + 98, size: 0.62 }), 2, 30, avoidR);
    // 跨区复用：军需木箱/木桶 + 霜晶簇
    scatter(mgr, rng, id, 10, 9, (x, z) =>
      hingeGroup(mgr, x, z, () => foldCrate({ wood: TEX.woodplank }), { shadowR: 2.2, seed: (x | 0) + 99 }), 3, 30, avoidR);
    scatter(mgr, rng, id, 10, 9, (x, z) =>
      hingeGroup(mgr, x, z, foldBarrel, { shadowR: 2, seed: (x | 0) + 100, size: 0.55 }), 3, 30, avoidR);
    scatter(mgr, rng, id, 10, 9, (x, z, i) =>
      hingeGroup(mgr, x, z, () => foldCrystal(i % 2), { shadowR: 2.4, seed: (x | 0) + 101 }), 2, 34, avoidR);
    // ---- 外缘环带补角：雪帽岩/冰岩/苔原狼/散岩/针叶松铺满外圈 12% 空角 ----
    scatterFringe(mgr, rng, id, 14, 13, (x, z) =>
      hingeGroup(mgr, x, z, () => foldSnowBoulder(iceMap), { shadowR: 2.6, seed: (x | 0) + 102, size: 0.75 }), avoidR);
    scatterFringe(mgr, rng, id, 8, 16, (x, z, i) =>
      hingeGroup(mgr, x, z, () => foldCrag(i & 7, { rock: TEX.ice }), { shadowR: 4, seed: (x | 0) + 103, size: 0.7 }), avoidR);
    scatterFringe(mgr, rng, id, 8, 15, (x, z) =>
      hingeGroup(mgr, x, z, () => foldWolf({ coat: '#e8e6e2', dark: '#9a948c' }), { shadowR: 2, seed: (x | 0) + 104, size: 0.62 }), avoidR);
    scatterFringe(mgr, rng, id, 14, 12, (x, z, i) =>
      hingeGroup(mgr, x, z, () => foldRock(i), { shadowR: 2.4, seed: (x | 0) + 105, size: 0.7 }), avoidR);
    scatterFringe(mgr, rng, id, 16, 14, (x, z, i) =>
      hingeGroup(mgr, x, z, () => foldPine({ leaf: TEX.leaf, wood: TEX.woodplank }), { shadowR: 3, seed: (x | 0) + 106, size: 0.8 }), avoidR);
    // 中心部落：哨塔居中，篝火围合，四帐篷环侍，战旗与战士压阵，松林雪峰外圈
    hingeGroup(mgr, ccx, ccz, () => foldWatchTower(woodMap), { shadowR: 3.2, seed: 8100 });
    [0, Math.PI / 2, Math.PI, -Math.PI / 2].forEach((a, k) =>
      hingeGroup(mgr, ccx + Math.cos(a) * 34, ccz + Math.sin(a) * 34,
        () => foldTent(hideMap), { shadowR: 3.6, seed: 8110 + k, size: 0.85, yaw: a }));
    hingeGroup(mgr, ccx + Math.cos(0.6) * 18, ccz + Math.sin(0.6) * 18,
      () => foldCampfire(woodMap), { shadowR: 2.4, seed: 8120 });
    emitters.smoke.push({ x: ccx + Math.cos(0.6) * 18, z: ccz + Math.sin(0.6) * 18, h: 4 });
    [-2.4, -0.8, 2.4, 0.8].forEach((a, k) =>
      hingeGroup(mgr, ccx + Math.cos(a) * 26, ccz + Math.sin(a) * 26,
        () => foldPuppet({ ...FIGURE_CONF.orc[k % 2], phase: k * 1.7 }),
        { shadowR: 2, seed: 8130 + k, size: 0.6 }));
    [2.2, -2.9].forEach((a, k) =>
      hingeGroup(mgr, ccx + Math.cos(a) * 24, ccz + Math.sin(a) * 24,
        () => foldBanner(hideMap), { shadowR: 2, seed: 8140 + k }));
    [1.2, -1.9, 2.9].forEach((a, k) =>
      hingeGroup(mgr, ccx + Math.cos(a) * 50, ccz + Math.sin(a) * 50,
        () => foldPine({ leaf: TEX.leaf, wood: TEX.woodplank }), { shadowR: 3, seed: 8150 + k, size: 0.85 }));
    [0.4, Math.PI + 0.4].forEach((a, k) =>
      hingeGroup(mgr, ccx + Math.cos(a) * 62, ccz + Math.sin(a) * 62,
        () => foldSnowPeak(k, iceMap), { shadowR: 7, seed: 8160 + k, size: 0.95 }));
  }
}

function regionCenter(id) {
  const d = REGION_DEFS.find(q => q.id === id);
  return d.center;
}

export function buildRegions(scene) {
  buildTextures();
  const rng = mulberry32(7717);
  const mgr = new PopupManager(scene);
  const emitters = { smoke: [], embers: [], magic: [] };

  for (const d of REGION_DEFS) buildRegion(mgr, rng, d.id, emitters);

  // 岛屿：3D 折叠棕榈、小屋、礁石、一座灯塔（位置/种子与旧立绘一致）
  islands.forEach((isl, idx) => {
    const r = mulberry32(3100 + idx);
    const trees = 3 + (idx % 2);
    for (let i = 0; i < trees; i++) {
      const [x, z] = sampleIsland(r, idx);
      hingeGroup(mgr, x, z, foldPalm, { shadowR: 2.6, seed: idx * 10 + i, size: 0.6 });
    }
    if (idx % 3 !== 0) {
      const [x, z] = sampleIsland(r, idx);
      hingeGroup(mgr, x, z, foldHut, { shadowR: 3, seed: idx + 90, size: 0.6 });
    }
    if (idx === 4) {
      hingeGroup(mgr, isl.x, isl.z - 4, foldLighthouse, { shadowR: 2.6, seed: 99, size: 0.7 });
    }
    hingeGroup(mgr, isl.x + rrange(r, -10, 10), isl.z + rrange(r, -10, 10),
      () => foldRock(idx), { shadowR: 1.8, seed: idx + 70, size: 0.5 });
  });

  mgr.buildContactShadows();

  return {
    mgr, emitters,
  };
}

export { buildTextures, TEX, figureTexture, humanoidShape, animalShape };
