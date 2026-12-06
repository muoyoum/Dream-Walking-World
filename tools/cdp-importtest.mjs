import { launchChrome, cdpSession } from './cdp-helper.mjs';
const chrome = launchChrome(true);
try {
  const s = await cdpSession();
  await s.wait(2500);
  const r = await s.eval("import('/js/main.js').then(()=>'OK').catch(e=>'ERR: '+e.message+' || '+(e.stack||''))");
  console.log(r);
  s.close();
} finally { chrome.kill(); setTimeout(()=>process.exit(0),400); }
