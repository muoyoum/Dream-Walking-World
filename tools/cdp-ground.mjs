import { launchChrome, cdpSession, bootPage } from './cdp-helper.mjs';
import { mkdirSync, writeFileSync } from 'node:fs';
const chrome = launchChrome(true);
try {
  const s = await cdpSession();
  await s.waitForHook('__papercraft');
  await s.wait(2500);
  const url = await s.eval(`(()=>{const m=__papercraft.scene.children.find(o=>o.isMesh&&o.material&&o.material.map&&o.geometry&&o.geometry.type==='PlaneGeometry'&&o.geometry.parameters.width===2048);return m.material.map.image.toDataURL('image/png');})()`);
  mkdirSync('frames', { recursive: true });
  writeFileSync('frames/ground-texture.png', Buffer.from(url.split(',')[1],'base64'));
  console.log('saved ground-texture.png');
  s.close();
} finally { chrome.kill(); setTimeout(()=>process.exit(0),400); }
