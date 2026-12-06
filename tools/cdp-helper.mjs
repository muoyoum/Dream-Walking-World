// CDP 无头验证工具（零依赖，Node 24 全局 WebSocket/fetch）
// Chrome profile/cache 全部重定向到项目 E 盘，绝不写 C 盘
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const PORT = 9223;
const URL = 'http://localhost:8000/index.html';

export function launchChrome(headless = true) {
  const profile = ROOT.replace(/\//g, '\\') + '\\.chrome-profile';
  const cache = ROOT.replace(/\//g, '\\') + '\\.chrome-cache';
  const args = [
    `--remote-debugging-port=${PORT}`,
    `--user-data-dir=${profile}`,
    `--disk-cache-dir=${cache}`,
    '--no-first-run', '--no-default-browser-check',
    '--disable-extensions', '--disable-gpu',
    '--window-size=1600,900', '--force-color-profile=srgb',
  ];
  if (headless) args.push('--headless=new');
  return spawn(CHROME, args, { stdio: 'ignore' });
}

export async function cdpSession(onConsole) {
  // 等待调试端口
  for (let i = 0; i < 50; i++) {
    try {
      const r = await fetch(`http://127.0.0.1:${PORT}/json/version`);
      if (r.ok) break;
    } catch { /* retry */ }
    await new Promise(r => setTimeout(r, 200));
  }
  // 新建标签页（新版 Chrome 要求 PUT）
  let target;
  try {
    target = await (await fetch(`http://127.0.0.1:${PORT}/json/new?${encodeURIComponent(URL)}`, { method: 'PUT' })).json();
  } catch {
    target = await (await fetch(`http://127.0.0.1:${PORT}/json/new?${encodeURIComponent(URL)}`)).json();
  }
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  let id = 0;
  const pending = new Map();
  const consoleEvents = [];
  ws.onmessage = (e) => {
    const msg = JSON.parse(e.data);
    if (msg.id && pending.has(msg.id)) {
      const { resolve, reject } = pending.get(msg.id);
      pending.delete(msg.id);
      msg.error ? reject(new Error(JSON.stringify(msg.error))) : resolve(msg.result);
    } else if (msg.method === 'Runtime.consoleAPICalled' || msg.method === 'Runtime.exceptionThrown') {
      consoleEvents.push(msg);
      onConsole?.(msg);
    }
  };
  function send(method, params = {}) {
    const mid = ++id;
    ws.send(JSON.stringify({ id: mid, method, params }));
    return new Promise((resolve, reject) => pending.set(mid, { resolve, reject }));
  }
  await send('Page.enable');
  await send('Runtime.enable');
  await send('Log.enable');
  await send('Network.enable');
  await send('Network.setCacheDisabled', { cacheDisabled: true });
  // 标签页在建连前已开始加载，忽略缓存重载一次，确保拿到最新模块
  await send('Page.reload', { ignoreCache: true });
  return {
    async eval(expr, awaitPromise = true) {
      const r = await send('Runtime.evaluate', {
        expression: expr, awaitPromise, returnByValue: true, timeout: 20000,
      });
      if (r.exceptionDetails) throw new Error('PAGE ERROR: ' + JSON.stringify(r.exceptionDetails.exception?.description || r.exceptionDetails.text));
      return r.result?.value;
    },
    async waitForHook(name) {
      for (let i = 0; i < 100; i++) {
        const ok = await this.eval(`typeof window.${name} !== 'undefined'`, false);
        if (ok) return;
        await this.wait(150);
      }
      throw new Error('hook ' + name + ' never appeared');
    },
    async shot(name) {
      const { data } = await send('Page.captureScreenshot', { format: 'png' });
      const out = ROOT + '/frames/' + name + '.png';
      mkdirSync(dirname(out), { recursive: true });
      writeFileSync(out, Buffer.from(data, 'base64'));
      return out;
    },
    wait(ms) { return new Promise(r => setTimeout(r, ms)); },
    async sendGC() {
      try { await send('HeapProfiler.enable'); await send('HeapProfiler.collectGarbage'); } catch { /* 旧版无此域时忽略 */ }
    },
    consoleEvents,
    close() { try { ws.close(); } catch { /* noop */ } },
  };
}

export async function bootPage(session) {
  // 等场景初始化
  await session.waitForHook('__papercraft');
  await session.eval("document.getElementById('start').click()");
  await session.wait(1200);
}
