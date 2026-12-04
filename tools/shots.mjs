// Real headless-Chrome screenshots for the README and the 1200x630 social preview card. No
// dependencies and no server: it starts a tiny static file server, drives Chrome over the
// DevTools protocol with a brand-new empty profile, replays the judge demo and writes PNGs into
// docs/. It exits non-zero if the page logs a single console error or warning.
//
//   node tools/shots.mjs        (CHROME_PATH optional)
//
// Chrome is closed with Browser.close and the temporary profile folder is deleted afterwards.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import net from 'node:net';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const { buildDemoSteps } = require('../app.js');
const L = require('../attiny-lab.js');
const chromePath = process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const outDir = path.join(root, 'docs');
const tmpRoot = fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()), 'tinypulse-shots-'));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const errors = [];
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.png': 'image/png', '.svg': 'image/svg+xml', '.zip': 'application/zip', '.csv': 'text/csv; charset=utf-8' };

class CDP {
  constructor(url) { this.url = url; this.id = 0; this.pending = new Map(); }
  connect() {
    return new Promise((resolve, reject) => {
      this.ws = new WebSocket(this.url);
      this.ws.onopen = resolve;
      this.ws.onerror = () => reject(new Error('CDP socket failed'));
      this.ws.onmessage = (ev) => {
        const msg = JSON.parse(ev.data);
        if (msg.id !== undefined) {
          const p = this.pending.get(msg.id);
          if (!p) return;
          this.pending.delete(msg.id);
          if (msg.error) p.reject(new Error(JSON.stringify(msg.error)));
          else p.resolve(msg.result);
        } else if (msg.method === 'Runtime.exceptionThrown') errors.push(msg.params.exceptionDetails.text);
        else if (msg.method === 'Runtime.consoleAPICalled' && ['error', 'warning', 'assert'].includes(msg.params.type)) errors.push(msg.params.type);
        else if (msg.method === 'Log.entryAdded' && msg.params.entry.level === 'error') errors.push(msg.params.entry.text);
      };
    });
  }
  send(method, params = {}) {
    const id = ++this.id;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }
  async eval(expression) {
    const r = await this.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.text);
    return r.result.value;
  }
}

function freePort() {
  return new Promise((resolve, reject) => {
    const s = net.createServer();
    s.on('error', reject);
    s.listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => resolve(port)); });
  });
}

async function main() {
  let server = null;
  let chrome = null;
  let cdp = null;
  const written = [];
  try {
    fs.mkdirSync(outDir, { recursive: true });
    server = http.createServer((req, res) => {
      const rel = decodeURIComponent(String(req.url || '/').split('?')[0]).replace(/^\/+/, '') || 'index.html';
      const file = path.resolve(root, rel);
      if (!file.startsWith(root + path.sep) || rel.split('/').some((s) => s.startsWith('.')) || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
        res.writeHead(404, { 'content-type': 'text/plain' }).end('not found');
        return;
      }
      res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream', 'cache-control': 'no-store' });
      fs.createReadStream(file).pipe(res);
    });
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const origin = `http://127.0.0.1:${server.address().port}`;
    const port = await freePort();
    chrome = spawn(chromePath, [
      '--headless=new', '--mute-audio', '--no-first-run', '--no-default-browser-check',
      `--user-data-dir=${path.join(tmpRoot, 'chrome-profile')}`, `--remote-debugging-port=${port}`,
      '--disable-component-update', '--disable-sync', '--disable-background-networking',
      '--disable-extensions', '--hide-scrollbars', '--force-color-profile=srgb', 'about:blank'
    ], { stdio: ['ignore', 'ignore', 'ignore'] });
    let wsUrl = null;
    for (let i = 0; i < 150 && !wsUrl; i += 1) {
      try { wsUrl = (await fetch(`http://127.0.0.1:${port}/json/list`).then((r) => r.json())).find((x) => x.type === 'page')?.webSocketDebuggerUrl; } catch { /* Chrome is still starting */ }
      if (!wsUrl) await sleep(200);
    }
    if (!wsUrl) throw new Error('Chrome did not expose a page target');
    cdp = new CDP(wsUrl);
    await cdp.connect();
    await Promise.all(['Page.enable', 'Runtime.enable', 'Network.enable', 'Log.enable'].map((m) => cdp.send(m)));

    const viewport = (width, height, mobile = false) => cdp.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile });
    const load = async () => {
      await cdp.send('Page.navigate', { url: `${origin}/` });
      for (let i = 0; i < 100; i += 1) { if (await cdp.eval(`document.documentElement.dataset.labReady === 'true'`)) break; await sleep(100); }
      await cdp.eval('document.activeElement && document.activeElement.blur(); window.scrollTo(0, 0)');
      await sleep(400);
    };
    const waitFor = async (expression, limitMs) => {
      for (let i = 0; i < limitMs / 100; i += 1) { if (await cdp.eval(expression)) return true; await sleep(100); }
      return false;
    };
    // No clip: the emulated viewport is the frame, so a shot shows exactly what a viewer sees,
    // including the pinned proof card while the page is scrolled to the lab.
    const shot = async (name, width, height) => {
      const { data } = await cdp.send('Page.captureScreenshot', { format: 'png' });
      fs.writeFileSync(path.join(outDir, name), Buffer.from(data, 'base64'));
      written.push(`docs/${name}`);
      console.log(`wrote docs/${name} (${width}x${height})`);
    };

    // 1. Social preview card: exactly 1200x630, the page as a judge first sees it.
    await viewport(1200, 630);
    await load();
    await shot('og-preview.png', 1200, 630);

    // 2. Desktop overview.
    await viewport(1440, 900);
    await load();
    await shot('screenshot-overview.png', 1440, 900);

    // 3. The judge demo in flight, on its power step, with the proof card pinned in view.
    await viewport(1440, 900);
    await cdp.eval(`document.getElementById('demoBtn').click()`);
    if (!(await waitFor(`document.querySelectorAll('#demoLog li').length >= 3`, 25000))) throw new Error('the demo never reached step 3');
    await sleep(1200);
    const layout = await cdp.eval(`(() => { const c = document.getElementById('demoCard').getBoundingClientRect(); return { scrollY: Math.round(scrollY), cardTop: Math.round(c.top), cardBottom: Math.round(c.bottom), innerHeight, pinned: getComputedStyle(document.getElementById('demoCard')).position, labTop: Math.round(document.getElementById('labCard').getBoundingClientRect().top) }; })()`);
    if (layout.pinned !== 'fixed' || layout.cardTop < 0 || layout.cardBottom !== layout.innerHeight || layout.labTop > layout.cardTop) throw new Error(`proof card is not pinned in view over the lab: ${JSON.stringify(layout)}`);
    console.log(`proof card pinned in view: ${JSON.stringify(layout)}`);
    await shot('screenshot-demo.png', 1440, 900);
    // Every line the browser showed must equal the sentence Node computes from the lab module.
    const shown = await cdp.eval(`[...document.querySelectorAll('#demoLog li .demo-text')].map((p) => p.textContent)`);
    const expected = buildDemoSteps(L).map((s) => s.text);
    if (shown.length !== 3 || shown.some((text, i) => text !== expected[i])) throw new Error(`browser lines differ from Node: ${JSON.stringify(shown)}`);
    const readouts = await cdp.eval(`({ ma: document.getElementById('labCurMa').textContent, run: document.getElementById('labRunH').textContent })`);
    const oled = expected[2];
    if (!oled.includes(readouts.ma) || !oled.includes(readouts.run)) throw new Error(`lab readouts ${JSON.stringify(readouts)} are not in the proof line`);
    console.log(`demo step 3 readouts match the engine: ${readouts.ma}, ${readouts.run}`);
    if (!(await waitFor(`document.documentElement.dataset.demo === 'done'`, 25000))) throw new Error('the demo never finished');
    await sleep(800); // the lab writes its share hash at most twice a second
    const restored = await cdp.eval(`({ presc: document.querySelector('.lab-chip[data-presc].active').getAttribute('data-presc'), mode: document.querySelector('.lab-chip[data-mode-idx].active').getAttribute('data-mode-idx'), lines: document.querySelectorAll('#demoLog li').length, hash: location.hash })`);
    if (restored.presc !== '16' || restored.mode !== '1' || restored.lines !== 6 || restored.hash !== '#' + L.encodeHash(L.DEFAULT_STATE)) throw new Error(`restore did not return the default state: ${JSON.stringify(restored)}`);
    console.log('demo finished in about 30 seconds and restored the lab state');

    // 4. Phone layout.
    await viewport(390, 844, true);
    await load();
    await shot('screenshot-mobile.png', 390, 844);
  } finally {
    try { if (cdp) await cdp.send('Browser.close'); } catch { /* Chrome is already gone */ }
    if (chrome) chrome.kill('SIGTERM');
    if (server) server.close();
    fs.rmSync(tmpRoot, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  }
  if (errors.length) {
    console.error(`browser errors during capture:\n${errors.join('\n')}`);
    process.exit(1);
  }
  console.log(`${written.length} screenshots written, zero browser errors.`);
}

main();
