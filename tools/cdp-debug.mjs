import { launchChrome, cdpSession } from './cdp-helper.mjs';

const chrome = launchChrome(true);
try {
  const session = await cdpSession(msg => {
    if (msg.method === 'Runtime.exceptionThrown') {
      console.log('[exception]', msg.params.exceptionDetails.exception?.description || msg.params.exceptionDetails.text);
    }
    if (msg.method === 'Runtime.consoleAPICalled') {
      console.log('[console.' + msg.params.type + ']', msg.params.args.map(a => a.value || a.description || a.preview?.description).join(' '));
    }
    if (msg.method === 'Log.entryAdded') {
      console.log('[log.' + msg.params.entry.level + ']', msg.params.entry.text, msg.params.entry.url || '');
    }
    if (msg.method === 'Network.loadingFailed') {
      console.log('[netfail]', msg.params.errorText, msg.params.type);
    }
  });
  await session.eval(`window.location.href = 'http://localhost:8000/index.html'`, false);
  await session.wait(9000);
  const info = await session.eval(`JSON.stringify({ready:document.readyState, url:location.href, body:document.body?document.body.children.length:0, scripts:[...document.scripts].map(s=>s.src)})`, false);
  console.log('page:', info);
  const ok = await session.eval('typeof window.__papercraft', false).catch(e => e.message);
  console.log('hook:', ok);
  session.close();
} catch (e) {
  console.error('FAIL:', e.message);
} finally {
  chrome.kill();
  setTimeout(() => process.exit(0), 400);
}
