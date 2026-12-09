#!/usr/bin/env node
// Runs ui-checks.js against a page in a headless Chrome, Chromium or Edge, in light and dark, and prints a report.
// No npm packages: it talks to the browser over the DevTools protocol with Node's built-in WebSocket (Node 22 or newer).
//
//   node checks/run.mjs <url or file> [--width 1280] [--height 900] [--modes light,dark] [--checks tap,contrast,size,overlap,jump,calm,firstscreen,wording] [--watch 4000] [--selector .card]
//
// The browser is found in the usual install places, or set BROWSER to its full path.
// Exit code: 0 when every check passes in every mode, 1 when any check fails, 2 when the run itself fails.
import { spawn } from 'node:child_process';
import { readFileSync, existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const target = args.find((a, i) => !a.startsWith('--') && !(i > 0 && args[i - 1].startsWith('--')));
if (!target) { console.log('usage: node checks/run.mjs <url or file> [--width 1280] [--height 900] [--modes light,dark] [--checks tap,contrast,size,overlap,jump,calm,firstscreen,wording] [--watch 4000] [--selector .card]'); process.exit(2); }
const url = /^[a-z]+:\/\//i.test(target) ? target : pathToFileURL(resolve(target)).href;
const W = +opt('width', 1280), H = +opt('height', 900);
const MODES = opt('modes', 'light,dark').split(',');
const CHECKS = opt('checks', 'tap,contrast,size,overlap,jump,calm,firstscreen,wording').split(',');
const OPTS = { watch: +opt('watch', 4000) }; if (opt('selector')) OPTS.selector = opt('selector');   // calm watch time (ms) and the card selector for calm and firstscreen

const candidates = [
  process.env.BROWSER,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
  '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/usr/bin/microsoft-edge',
].filter(Boolean);
const exe = candidates.find(p => existsSync(p));
if (!exe) { console.log('No Chrome, Chromium or Edge found. Set BROWSER to its full path.'); process.exit(2); }

const port = 30000 + Math.floor(Math.random() * 20000);
const profile = mkdtempSync(join(tmpdir(), 'ui-checks-'));
const browser = spawn(exe, ['--headless=new', '--remote-debugging-port=' + port, '--user-data-dir=' + profile, '--no-first-run', '--no-default-browser-check', '--disable-gpu', 'about:blank'], { stdio: 'ignore' });
const done = code => { try { browser.kill(); } catch {} setTimeout(() => { try { rmSync(profile, { recursive: true, force: true }); } catch {} process.exit(code); }, 300); };
const timer = setTimeout(() => { console.log('Timed out after 120 s.'); done(2); }, 120000);

const sleep = ms => new Promise(r => setTimeout(r, ms));
async function pageSocket() {
  for (let i = 0; i < 60; i++) {
    try { const list = await (await fetch('http://127.0.0.1:' + port + '/json/list')).json(); const p = list.find(t => t.type === 'page'); if (p) return p.webSocketDebuggerUrl; } catch {}
    await sleep(250);
  }
  throw new Error('the browser did not open its DevTools port');
}

try {
  const ws = new WebSocket(await pageSocket());
  await new Promise((r, j) => { ws.onopen = r; ws.onerror = () => j(new Error('could not connect to the browser')); });
  let id = 0; const wait = new Map();
  ws.onmessage = m => { const d = JSON.parse(m.data); if (d.id && wait.has(d.id)) { wait.get(d.id)(d); wait.delete(d.id); } };
  const send = (method, params = {}) => new Promise(r => { const n = ++id; wait.set(n, r); ws.send(JSON.stringify({ id: n, method, params })); });
  const evaluate = async expr => { const d = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true }); if (d.result && d.result.exceptionDetails) throw new Error(d.result.exceptionDetails.exception ? d.result.exceptionDetails.exception.description : 'script error'); return d.result && d.result.result ? d.result.result.value : undefined; };

  const script = readFileSync(join(here, 'ui-checks.js'), 'utf8');
  await send('Page.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: W < 600 });
  let failed = 0;
  for (const mode of MODES) {
    await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: mode }] });
    await send('Page.navigate', { url });
    for (let i = 0; i < 40; i++) { await sleep(250); if (await evaluate('document.readyState') === 'complete') break; }
    await sleep(800);
    await evaluate(script);
    const res = await evaluate('(async () => { const out = []; for (const c of ' + JSON.stringify(CHECKS) + ') out.push(await uiChecks[c](' + JSON.stringify(OPTS) + ')); return out; })()');
    console.log('\n' + url + ' at ' + W + ' x ' + H + ', ' + mode);
    for (const r of res) {
      if (!r.ok) failed++;
      console.log('  ' + (r.ok ? 'OK  ' : 'FAIL') + ' ' + r.name + (r.ok ? '' : ' (' + r.problems.length + ')'));
      r.problems.slice(0, 15).forEach(p => console.log('         ' + p));
      if (r.problems.length > 15) console.log('         ... and ' + (r.problems.length - 15) + ' more');
      (r.notes || []).forEach(n => console.log('         note: ' + n));
    }
  }
  console.log(failed ? '\n' + failed + ' check(s) failed.' : '\nAll checks passed.');
  clearTimeout(timer); ws.close(); done(failed ? 1 : 0);
} catch (e) {
  console.log('Run failed: ' + e.message); clearTimeout(timer); done(2);
}
