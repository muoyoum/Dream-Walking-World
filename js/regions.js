// 五大陆 + 岛屿：全部纸艺立绘的印刷、折叠结构与摆放（确定性种子）
import * as THREE from '../vendor/three.module.js';
import {
  GRADIENT_MAP, toon, printTexture, paperBase, printLayer, makeCanvas, dot,
  rectShape, blobShape, cardMesh, crossCard, foldedBox, Hinge,
} from './paper.js';
import {
  REGION_DEFS, sampleInRegion, sampleIsland, islands, regionAt,
  distToHumanRiver, distToHumanSouthRiver, distToDwarfRiver, distToDragonRiver,
  bezierSample, HUMAN_RIVER_CTRL, HUMAN_SOUTH_RIVER_CTRL,
} from './ground.js';
import { distToAnyRidge } from './terrain.js';
import { mulberry32, rrange, rpick, clamp, wrap } from './rng.js';
import {
  foldTree, foldPalm, foldRock, foldWell, foldBarrel, foldCart,
  foldHut, foldLighthouse, foldPuppet, foldCastle,
  foldCottage, foldLamp, foldArchBridge, foldStoneBridge,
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
  TEX.pine = natureTexture('tree-pine', '#3f5a38', (ctx, s) => {
    ctx.fillStyle = '#5a4030'; ctx.fillRect(120, 200, 16, 34);
    ['#3f5a38', '#4f7048', '#628a58'].forEach((col, i) => {
      const y = 80 + i * 42, w = 88 - i * 14;
      printLayer(ctx, c => { c.beginPath(); c.moveTo(128, y); c.lineTo(128 - w, y + 64); c.lineTo(128 + w, y + 64); c.closePath(); }, col, { rim: i === 0 });
    });
    dot(ctx, 118, 96, 5, '#e8e4da');
  });
  TEX.dead = natureTexture('tree-dead', '#6a5468', (ctx, s) => {
    ctx.strokeStyle = '#3a2a30'; ctx.lineCap = 'round';
    ctx.lineWidth = 12;
    ctx.beginPath(); ctx.moveTo(128, 232); ctx.lineTo(128, 70); ctx.stroke();
    ctx.lineWidth = 8;
    ctx.beginPath(); ctx.moveTo(128, 130); ctx.lineTo(86, 92); ctx.lineTo(70, 60); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(128, 110); ctx.lineTo(172, 80); ctx.lineTo(186, 52); ctx.stroke();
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
  TEX.obsidian = natureTexture('rock-obs', '#4a3a52', (ctx, s) => {
    printLayer(ctx, c => { c.beginPath(); c.moveTo(60, 214); c.lineTo(96, 88); c.lineTo(150, 70); c.lineTo(200, 140); c.lineTo(196, 214); c.closePath(); }, '#2e2238', { ink: '#1a1020' });
    ctx.strokeStyle = 'rgba(255,106,26,0.55)'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(110, 110); ctx.lineTo(128, 160); ctx.lineTo(120, 200); ctx.stroke();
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
  TEX.snowpeak = natureTexture('snowpeak', '#8a8a96', (ctx, s) => {
    printLayer(ctx, c => { c.beginPath(); c.moveTo(28, 228); c.lineTo(118, 44); c.lineTo(168, 120); c.lineTo(230, 228); c.closePath(); }, '#6b6270', {});
    printLayer(ctx, c => { c.beginPath(); c.moveTo(92, 96); c.lineTo(118, 44); c.lineTo(146, 96); c.lineTo(132, 108); c.lineTo(118, 92); c.lineTo(104, 108); c.closePath(); }, '#e8e4da', { rim: false, ink: '#c8c2b8' });
  });
  TEX.volcano = natureTexture('volcano', '#4a3050', (ctx, s) => {
    printLayer(ctx, c => { c.beginPath(); c.moveTo(36, 228); c.lineTo(96, 96); c.lineTo(160, 96); c.lineTo(222, 228); c.closePath(); }, '#3a2640', { ink: '#241428' });
    ctx.fillStyle = '#ff6a1a';
    ctx.beginPath(); ctx.moveTo(96, 96); c_safe(ctx, c => c.lineTo(160, 96)); ctx.lineTo(150, 80); ctx.lineTo(106, 80); ctx.closePath(); ctx.fill();
    const g = ctx.createRadialGradient(128, 86, 2, 128, 86, 30);
    g.addColorStop(0, '#ffd07a'); g.addColorStop(1, 'rgba(255,106,26,0)');
    ctx.fillStyle = g; ctx.fillRect(96, 54, 64, 64);
    ctx.strokeStyle = 'rgba(255,106,26,0.7)'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(118, 130); ctx.lineTo(108, 170); ctx.lineTo(122, 210); ctx.stroke();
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
  TEX.tent = natureTexture('tent', '#9a8a96', (ctx, s) => {
    printLayer(ctx, c => { c.beginPath(); c.moveTo(128, 48); c.lineTo(44, 228); c.lineTo(212, 228); c.closePath(); }, '#b8a8b0', {});
    printLayer(ctx, c => { c.beginPath(); c.moveTo(128, 48); c.lineTo(128, 228); c.lineTo(212, 228); c.closePath(); }, '#8a7a92', { rim: false });
    ctx.fillStyle = '#2e2636';
    ctx.beginPath(); c_safe(ctx, c => c.moveTo(128, 150)); ctx.lineTo(100, 228); ctx.lineTo(156, 228); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#5a4a66'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(128, 48); ctx.lineTo(128, 228); ctx.stroke();
  });
  TEX.tower = natureTexture('tower', '#8a7a68', (ctx, s) => {
    printLayer(ctx, c => { c.beginPath(); c.moveTo(80, 232); c.lineTo(80, 70); c.lineTo(176, 70); c.lineTo(176, 232); c.closePath(); }, '#7a6a58', {});
    ctx.fillStyle = '#3a291c';
    ctx.fillRect(112, 150, 32, 40);
    dot(ctx, 128, 104, 10, '#3a291c');
    ctx.strokeStyle = '#5a4a38'; ctx.lineWidth = 6;
    for (let x = 80; x <= 176; x += 24) { ctx.beginPath(); ctx.moveTo(x, 70); ctx.lineTo(x, 52); ctx.stroke(); }
  });
  TEX.campfire = natureTexture('campfire', '#6a5448', (ctx, s) => {
    ctx.strokeStyle = '#5a3f2a'; ctx.lineWidth = 9;
    ctx.beginPath(); ctx.moveTo(80, 210); ctx.lineTo(176, 226); ctx.moveTo(176, 210); ctx.lineTo(80, 226); ctx.stroke();
    printLayer(ctx, c => { c.beginPath(); c.moveTo(128, 80); c.quadraticCurveTo(104, 140, 112, 208); c.quadraticCurveTo(128, 190, 144, 208); c.quadraticCurveTo(152, 140, 128, 80); c.closePath(); }, '#ff7a2a', { rim: false, ink: '#c34a16' });
    printLayer(ctx, c => { c.beginPath(); c.moveTo(128, 120); c.quadraticCurveTo(116, 160, 122, 204); c.quadraticCurveTo(128, 190, 134, 204); c.quadraticCurveTo(140, 160, 128, 120); c.closePath(); }, '#ffd07a', { rim: false, ink: '#ffb04a' });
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
  TEX.banner = natureTexture('banner', '#9a8aa0', (ctx, s) => {
    ctx.strokeStyle = '#5a4030'; ctx.lineWidth = 7;
    ctx.beginPath(); ctx.moveTo(70, 232); ctx.lineTo(70, 40); ctx.lineTo(170, 40); ctx.stroke();
    printLayer(ctx, c => { c.beginPath(); c.moveTo(100, 48); c.lineTo(170, 48); c.lineTo(170, 150); c.lineTo(135, 132); c.lineTo(100, 150); c.closePath(); }, '#7a5c8a', { rim: false });
    ctx.fillStyle = '#e8d488';
    ctx.beginPath(); c_safe(ctx, c => c.arc(135, 92, 14, 0, Math.PI * 2)); ctx.fill();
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
  TEX.dragon = (() => {
    const [c, ctx] = makeCanvas(256, 256);
    ctx.clearRect(0, 0, 256, 256);
    printLayer(ctx, x => {
      x.beginPath();
      x.moveTo(128, 150);
      x.quadraticCurveTo(50, 100, 30, 160); x.quadraticCurveTo(64, 148, 74, 190);
      x.quadraticCurveTo(98, 168, 128, 176); x.closePath();
      x.moveTo(128, 150);
      x.quadraticCurveTo(206, 100, 226, 160); x.quadraticCurveTo(192, 148, 182, 190);
      x.quadraticCurveTo(158, 168, 128, 176); x.closePath();
    }, '#6b4f7a', { ink: '#3a2a48' });
    printLayer(ctx, x => { x.beginPath(); x.ellipse(128, 168, 52, 34, 0, 0, Math.PI * 2); x.fill(); x.stroke(); }, '#7a5c8a', { ink: '#3a2a48' });
    printLayer(ctx, x => { x.beginPath(); x.moveTo(168, 150); x.quadraticCurveTo(210, 130, 214, 100); x.quadraticCurveTo(196, 128, 176, 128); x.closePath(); }, '#8a6aa0', { rim: false, ink: '#3a2a48' });
    dot(ctx, 206, 106, 4, '#ffd07a');
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  })();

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

function buildDragon(scene, cx, cz, radius, alt, speed, phase) {
  const g = new THREE.Group();
  const card = cardMesh(rectShape(12, 8), TEX.dragon, { transparent: true, alphaTest: 0.4, thickness: 0.1 });
  const card2 = card.clone(); card2.rotation.y = Math.PI / 2;
  g.add(card, card2);
  g.position.set(cx + radius, alt, cz);
  g.userData = { cx, cz, radius, alt, speed, phase };
  scene.add(g);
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

function buildRegion(mgr, rng, id, emitters) {
  const figShape = humanoidShape(3.6, 4.8);
  // 中心招牌群落：固定偏移的确定性摆放，保证抵达大陆中心时视野始终有内容
  const [ccx, ccz] = regionCenter(id);
  let vi = 0;
  const ring = (r, ang, shape, tex, opt = {}) =>
    hingeCard(mgr, ccx + Math.cos(ang) * r, ccz + Math.sin(ang) * r, shape, tex,
      { seed: 700 + vi++ * 131 + id.length * 17, ...opt });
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
    scatter(mgr, rng, id, 30, 14, (x, z, i) =>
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
    scatter(mgr, rng, id, 8, 9, (x, z) =>
      placeGroup(() => buildMarketStall(rng), x, z, 0.6, 3.4, (x | 0) + 29, rng() * 6.28),
    1, 12, avoidAll);
    // 石井（3D 折叠：八棱柱井圈 + 两柱 + V 折亭顶，去 billboard）
    scatter(mgr, rng, id, 5, 18, (x, z) =>
      hingeGroup(mgr, x, z, foldWell, { shadowR: 2.8, seed: x | 0, size: 0.55 }), 1, 0, avoidAll);
    // 镇民（低模折纸人偶，四肢缓摆；沿用四配色），加密让街面处处有人气
    scatter(mgr, rng, id, 78, 6.5, (x, z, i) =>
      hingeGroup(mgr, x, z, () => foldPuppet({ ...FIGURE_CONF.human[i % 4], phase: i * 1.7 }),
        { shadowR: 2, seed: i + 3, size: 0.5 }), 4, 0, avoidAll);
    // 树木退到镇外缘，框住城镇不堵街（三尺寸桶折叠树，替代十字卡）
    scatter(mgr, rng, id, 26, 11, (x, z, i) =>
      hingeGroup(mgr, x, z, () => foldTree(i % 3), { shadowR: 3.6, seed: x | 0, size: 0.7 }), 1, 150, avoidAll);
    // 镇外丛林：r150 外成团小树林（每簇 3 棵），填遍野地空隙
    scatter(mgr, rng, id, 9, 13, (x, z, i) =>
      hingeGroup(mgr, x, z, () => foldTree(i % 3), { shadowR: 3.6, seed: (x | 0) + 41, size: 0.7 }), 3, 150, avoidAll);
    // 桶车杂物（真 3D，四面可读）
    scatter(mgr, rng, id, 28, 6, (x, z, i) =>
      hingeGroup(mgr, x, z, i % 2 ? foldCart : foldBarrel,
        { shadowR: 2, seed: x | 0, size: 0.5 }), 3, 0, avoidAll);
    // 中心广场：石井居中，内外两圈市棚围合，折纸镇民与桶车填满街面
    hingeGroup(mgr, ccx, ccz, foldWell, { shadowR: 2.8, seed: 909, size: 0.55, yaw: 0 });
    [0.5, 2.1, 3.7, 5.3].forEach((a, k) =>
      placeGroup(() => buildMarketStall(rng), ccx + Math.cos(a) * 15, ccz + Math.sin(a) * 15,
        0.6, 3.4, 910 + k, a + Math.PI / 2));
    [1.3, 2.9, 4.5].forEach((a, k) =>
      placeGroup(() => buildMarketStall(rng), ccx + Math.cos(a) * 23, ccz + Math.sin(a) * 23,
        0.6, 3.4, 930 + k, a + Math.PI / 2));
    for (let k = 0; k < 10; k++) {
      const a = k / 10 * Math.PI * 2, rr = 9 + (k % 2) * 9;
      hingeGroup(mgr, ccx + Math.cos(a) * rr, ccz + Math.sin(a) * rr,
        () => foldPuppet({ ...FIGURE_CONF.human[k % 4], phase: k * 1.7 }),
        { shadowR: 2, seed: 700 + k, size: 0.5 });
    }
    [1.9, 5.1].forEach((a, k) =>
      hingeGroup(mgr, ccx + Math.cos(a) * 8, ccz + Math.sin(a) * 8,
        k ? foldCart : foldBarrel, { shadowR: 2, seed: 800 + k, size: 0.5 }));
  } else if (id === 'dwarf') {
    const avoidD = (x, z) => distToDwarfRiver(x, z) < 9.5 || distToAnyRidge(x, z) < 18;
    scatter(mgr, rng, id, 28, 20, (x, z) =>
      hingeCard(mgr, x, z, blobShape(17, 13, (x * 17 | 0) & 65535), TEX.mountain,
        { shadowR: 8.5, size: 0.9, seed: x | 0 }), 1, 0, avoidD);
    scatter(mgr, rng, id, 13, 18, (x, z) =>
      hingeCard(mgr, x, z, rectShape(11, 9), TEX.mine, { shadowR: 6, size: 0.8, seed: x | 0, billboard: true }), 1, 0, avoidD);
    scatter(mgr, rng, id, 8, 22, (x, z) => {
      hingeCard(mgr, x, z, rectShape(8, 9), TEX.forge, { shadowR: 5, size: 0.8, seed: x | 0, emissive: 0x552000, emissiveIntensity: 0.6, billboard: true });
      emitters.smoke.push({ x, z, h: 10 });
      emitters.embers.push({ x, z, h: 4 });
    }, 1, 0, avoidD);
    scatter(mgr, rng, id, 24, 10, (x, z) =>
      hingeCard(mgr, x, z, rectShape(5, 3.8), TEX.cart, { shadowR: 2.8, seed: x | 0, billboard: true }), 1, 0, avoidD);
    scatter(mgr, rng, id, 42, 8, (x, z) =>
      hingeCard(mgr, x, z, blobShape(4.6, 5.8, (x * 23 | 0) & 65535), TEX.crystal,
        { shadowR: 2.6, seed: x | 0, emissive: 0x2a1a40, emissiveIntensity: 0.7 }), 1, 0, avoidD);
    scatter(mgr, rng, id, 72, 6.5, (x, z, i) =>
      hingeCard(mgr, x, z, figShape, figureTexture('dwarf', i % 2),
        { cross: true, transparent: true, alphaTest: 0.4, shadowR: 2, seed: i + 5, sway: 0.3 }), 4, 0, avoidD);
    scatter(mgr, rng, id, 66, 7.5, (x, z) =>
      hingeCard(mgr, x, z, blobShape(4.4, 3.8, (x * 29 | 0) & 65535), TEX.rock, { shadowR: 2.6, seed: x | 0 }), 1, 0, avoidD);
    // 中心矿场群落
    [-2.3, -0.9, 2.4, 0.8].forEach((a, k) =>
      ring(28 + (k % 2) * 6, a, figShape, figureTexture('dwarf', k % 2),
        { cross: true, transparent: true, alphaTest: 0.4, shadowR: 2, sway: 0.3 }));
    ring(40, -1.7, blobShape(4.6, 5.8, 32337), TEX.crystal, { shadowR: 2.6, emissive: 0x2a1a40, emissiveIntensity: 0.7 });
    ring(38, 1.6, blobShape(4.6, 5.8, 32338), TEX.crystal, { shadowR: 2.6, emissive: 0x2a1a40, emissiveIntensity: 0.7 });
    ring(22, -2.7, rectShape(5, 3.8), TEX.cart, { shadowR: 2.8, billboard: true });
    ring(44, 2.9, blobShape(4.4, 3.8, 32339), TEX.rock, { shadowR: 2.6 });
  } else if (id === 'elf') {
    const avoidE = (x, z) => distToAnyRidge(x, z) < 18;
    scatter(mgr, rng, id, 46, 11, (x, z) =>
      hingeCard(mgr, x, z, blobShape(6, 9, (x * 37 | 0) & 65535), TEX.tree,
        { cross: true, shadowR: 3.6, sway: 1.8, size: 0.7, seed: x | 0 }), 1, 0, avoidE);
    // 瀑布两张层叠立绘
    const d = regionCenter(id);
    for (let i = 0; i < 2; i++) {
      hingeCard(mgr, d[0] + 150 - i * 14, d[1] - 130 + i * 10, rectShape(7, 14 - i * 2), TEX.waterfall,
        { shadowR: 3.4, yaw: 0.6, seed: i + 21, emissive: 0x183038, emissiveIntensity: 0.5 });
    }
    scatter(mgr, rng, id, 50, 7, (x, z, i) =>
      hingeCard(mgr, x, z, figShape, figureTexture('elf', i % 2),
        { cross: true, transparent: true, alphaTest: 0.4, shadowR: 2, seed: i + 7, sway: 0.5 }), 3, 0, avoidE);
    scatter(mgr, rng, id, 24, 9, (x, z, i) => {
      const t = i % 3;
      hingeCard(mgr, x, z, animalShape(5.4, 4.4), [TEX.deer, TEX.fox, TEX.owl][t],
        { cross: t !== 2, transparent: false, shadowR: 2.8, seed: i + 9, sway: t === 2 ? 0.8 : 0 });
    }, 1, 0, avoidE);
    scatter(mgr, rng, id, 60, 5.5, (x, z) =>
      hingeCard(mgr, x, z, blobShape(2.8, 3.4, (x * 41 | 0) & 65535), rng() > 0.5 ? TEX.flower : TEX.mushroom,
        { shadowR: 1.6, seed: x | 0, emissive: 0x3a2a10, emissiveIntensity: 0.5 }), 4, 0, avoidE);
    scatter(mgr, rng, id, 40, 6.5, (x, z) =>
      hingeCard(mgr, x, z, blobShape(4, 3.6, (x * 43 | 0) & 65535), TEX.bush,
        { shadowR: 2.2, sway: 1.2, seed: x | 0 }), 3, 0, avoidE);
    // 中心林间空地群落：四棵大树围合，精灵在对角，花草点地
    [0, Math.PI / 2, Math.PI, -Math.PI / 2].forEach(a =>
      ring(42, a, blobShape(6, 9, Math.round(a * 999) & 65535), TEX.tree,
        { cross: true, shadowR: 3.6, sway: 1.8, size: 0.7 }));
    [-2.4, -0.7, 2.4, 0.7].forEach((a, k) =>
      ring(26, a, figShape, figureTexture('elf', k % 2),
        { cross: true, transparent: true, alphaTest: 0.4, shadowR: 2, sway: 0.5 }));
    ring(16, -1.5, blobShape(2.8, 3.4, 33337), TEX.flower, { shadowR: 1.6, emissive: 0x3a2a10, emissiveIntensity: 0.5 });
    ring(18, 1.4, blobShape(2.8, 3.4, 33338), TEX.mushroom, { shadowR: 1.6, emissive: 0x3a2a10, emissiveIntensity: 0.5 });
    ring(48, 2.9, blobShape(4, 3.6, 33339), TEX.bush, { shadowR: 2.2, sway: 1.2 });
    for (let i = 0; i < 12; i++) { const [x, z] = sampleInRegion(rng, id, 0.8); emitters.magic.push({ x, z, h: 3 }); }
  } else if (id === 'demon') {
    const avoidM = (x, z) => distToAnyRidge(x, z) < 18;
    scatter(mgr, rng, id, 11, 32, (x, z) => {
      hingeCard(mgr, x, z, rectShape(16, 12), TEX.volcano,
        { shadowR: 8, size: 0.95, seed: x | 0, emissive: 0x661a00, emissiveIntensity: 0.8 });
      emitters.smoke.push({ x, z, h: 12 });
      emitters.embers.push({ x, z, h: 6 });
    }, 1, 0, avoidM);
    scatter(mgr, rng, id, 42, 9, (x, z) =>
      hingeCard(mgr, x, z, blobShape(5.6, 9, (x * 47 | 0) & 65535), TEX.dead,
        { cross: true, shadowR: 3, sway: 1.0, seed: x | 0 }), 1, 0, avoidM);
    scatter(mgr, rng, id, 52, 7, (x, z) =>
      hingeCard(mgr, x, z, figShape, figureTexture('skeleton'),
        { cross: true, transparent: true, alphaTest: 0.4, shadowR: 2, seed: x | 0, sway: 0.3 }), 4, 0, avoidM);
    scatter(mgr, rng, id, 36, 8, (x, z) =>
      hingeCard(mgr, x, z, figShape, figureTexture('demon'),
        { cross: true, transparent: true, alphaTest: 0.4, shadowR: 2.2, size: 0.72, seed: x | 0, sway: 0.5 }), 3, 0, avoidM);
    scatter(mgr, rng, id, 28, 8, (x, z) =>
      hingeCard(mgr, x, z, figShape, figureTexture('ghost'),
        { cross: true, transparent: true, alphaTest: 0.12, shadowR: 2, seed: x | 0, sway: 1.2 }), 3, 0, avoidM);
    scatter(mgr, rng, id, 66, 7, (x, z) =>
      hingeCard(mgr, x, z, blobShape(4.4, 4, (x * 53 | 0) & 65535), TEX.obsidian, { shadowR: 2.6, seed: x | 0 }), 1, 0, avoidM);
    // 中心祭坛群落
    [-2.3, -0.9, 2.4, 0.8].forEach(a =>
      ring(30, a, figShape, figureTexture('skeleton'),
        { cross: true, transparent: true, alphaTest: 0.4, shadowR: 2, sway: 0.3 }));
    ring(42, -1.7, figShape, figureTexture('demon'),
      { cross: true, transparent: true, alphaTest: 0.4, shadowR: 2.2, size: 0.72, sway: 0.5 });
    ring(40, 1.6, figShape, figureTexture('ghost'),
      { cross: true, transparent: true, alphaTest: 0.12, shadowR: 2, sway: 1.2 });
    ring(24, -2.7, blobShape(4.4, 4, 34337), TEX.obsidian, { shadowR: 2.6 });
    ring(46, 2.9, blobShape(5.6, 9, 34338), TEX.dead, { cross: true, shadowR: 3, sway: 1.0 });
  } else if (id === 'dragon') {
    const avoidR = (x, z) => distToDragonRiver(x, z) < 9.5 || distToAnyRidge(x, z) < 18;
    scatter(mgr, rng, id, 30, 20, (x, z) =>
      hingeCard(mgr, x, z, blobShape(16, 13, (x * 59 | 0) & 65535), TEX.snowpeak,
        { shadowR: 8, size: 0.9, seed: x | 0 }), 1, 0, avoidR);
    scatter(mgr, rng, id, 72, 9, (x, z) =>
      hingeCard(mgr, x, z, blobShape(5, 8, (x * 61 | 0) & 65535), TEX.pine,
        { cross: true, shadowR: 3, sway: 1.1, seed: x | 0 }), 1, 0, avoidR);
    scatter(mgr, rng, id, 20, 14, (x, z) =>
      hingeCard(mgr, x, z, rectShape(8, 8), TEX.tent, { shadowR: 4.4, size: 0.72, seed: x | 0 }), 1, 0, avoidR);
    scatter(mgr, rng, id, 6, 24, (x, z) =>
      hingeCard(mgr, x, z, rectShape(4.4, 11), TEX.tower, { shadowR: 3.2, size: 0.85, seed: x | 0, billboard: true }), 1, 0, avoidR);
    scatter(mgr, rng, id, 16, 12, (x, z) =>
      hingeCard(mgr, x, z, rectShape(3, 7), TEX.banner, { shadowR: 2, sway: 1.6, seed: x | 0, billboard: true }), 1, 0, avoidR);
    scatter(mgr, rng, id, 50, 7, (x, z, i) =>
      hingeCard(mgr, x, z, figShape, figureTexture('orc', i % 2),
        { cross: true, transparent: true, alphaTest: 0.4, shadowR: 2.1, seed: i + 11, sway: 0.3 }), 4, 0, avoidR);
    scatter(mgr, rng, id, 13, 13, (x, z) => {
      hingeCard(mgr, x, z, rectShape(4, 3.6), TEX.campfire,
        { shadowR: 2.4, seed: x | 0, emissive: 0x8a3000, emissiveIntensity: 0.9, billboard: true });
      emitters.smoke.push({ x, z, h: 4 });
    }, 1, 0, avoidR);
    scatter(mgr, rng, id, 62, 7, (x, z) =>
      hingeCard(mgr, x, z, blobShape(4, 3.4, (x * 67 | 0) & 65535), TEX.rock, { shadowR: 2.4, seed: x | 0 }), 1, 0, avoidR);
    // 中心部落群落
    [-2.3, -0.9, 2.4, 0.8].forEach((a, k) =>
      ring(30 + (k % 2) * 6, a, figShape, figureTexture('orc', k % 2),
        { cross: true, transparent: true, alphaTest: 0.4, shadowR: 2.1, sway: 0.3 }));
    ring(42, -1.7, blobShape(5, 8, 35337), TEX.pine, { cross: true, shadowR: 3, sway: 1.1 });
    ring(40, 1.6, blobShape(5, 8, 35338), TEX.pine, { cross: true, shadowR: 3, sway: 1.1 });
    ring(22, -2.7, rectShape(3, 7), TEX.banner, { shadowR: 2, sway: 1.6, billboard: true });
    ring(44, 2.9, rectShape(4, 3.6), TEX.campfire,
      { shadowR: 2.4, emissive: 0x8a3000, emissiveIntensity: 0.9, billboard: true });
    emitters.smoke.push({ x: ccx + Math.cos(2.9) * 44, z: ccz + Math.sin(2.9) * 44, h: 4 });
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

  // 飞行巨龙（北部高地巡逻，非地面立绘）
  const [nx, nz] = regionCenter('dragon');
  const dragons = [
    buildDragon(scene, nx, nz, 95, 48, 0.08, 0),
    buildDragon(scene, nx, nz, 150, 64, 0.06, 2.4),
  ];

  return {
    mgr, emitters, dragons,
    updateDragons(t, dt) {
      for (const g of dragons) {
        const u = g.userData;
        const a = u.phase + t * u.speed;
        g.position.set(wrap(u.cx + Math.cos(a) * u.radius), u.alt + Math.sin(t * 0.7 + u.phase) * 3, wrap(u.cz + Math.sin(a) * u.radius));
        g.rotation.y = -a + Math.PI / 2;
        g.children.forEach((c, i) => { c.rotation.x = Math.sin(t * 3 + i) * 0.18 + (i ? Math.PI / 2 : 0); });
      }
    },
  };
}

export { buildTextures, TEX, figureTexture, humanoidShape, animalShape };
