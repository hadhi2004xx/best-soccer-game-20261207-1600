// shots.mjs — headless screenshot run for Obsidian Derby (Node 22 + Playwright).
// Serves game/ on localhost, loads each ?shot= preset in a 1280x720 viewport,
// fails on any console error or failed request, and writes 4 JPEGs into
// screenshots/. Run from the entry directory:
//   ~/workspace/ubh/tools/node22/bin/node shots.mjs
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('/home/hatch/workspace/ubh/tools/pw/node_modules/playwright');
import { createServer } from 'node:http';
import { readFileSync, statSync, writeFileSync, mkdirSync } from 'node:fs';
import { extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = fileURLToPath(new URL('.', import.meta.url));
const gameRoot = join(here, 'game');
const shotsDir = join(here, 'screenshots');
mkdirSync(shotsDir, { recursive: true });

const MIME = { '.html': 'text/html', '.js': 'text/javascript' };
const server = createServer((req, res) => {
  const path = req.url.split('?')[0];
  const file = resolve(join(gameRoot, path === '/' ? 'index.html' : path.slice(1)));
  if (!file.startsWith(gameRoot)) { res.writeHead(403); res.end(); return; }
  try {
    const body = readFileSync(file);
    res.writeHead(200, { 'content-type': MIME[extname(file)] ?? 'application/octet-stream', 'content-length': body.length });
    res.end(body);
  } catch {
    res.writeHead(404); res.end();
  }
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const port = server.address().port;

const shots = [
  { name: '1-kickoff.jpg', query: '?shot=start&seed=7' },
  { name: '2-buildup.jpg', query: '?shot=play&seed=7' },
  { name: '3-goal.jpg', query: '?shot=goal&seed=7' },
  { name: '4-fulltime.jpg', query: '?shot=end&seed=7' },
];

const browser = await chromium.launch({
  executablePath: undefined,
  args: ['--no-sandbox', '--disable-gpu'],
});
let failures = 0;
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.on('console', (msg) => {
    if (msg.type() === 'error') { console.error('CONSOLE ERROR:', msg.text()); failures++; }
  });
  page.on('pageerror', (err) => { console.error('PAGE ERROR:', err.message); failures++; });
  page.on('requestfailed', (req) => { console.error('REQUEST FAILED:', req.url()); failures++; });
  for (const shot of shots) {
    await page.goto(`http://127.0.0.1:${port}/${shot.query}`, { waitUntil: 'load' });
    await page.waitForTimeout(600);
    const state = await page.evaluate(() => {
      const G = window.__derby.state;
      return { phase: G.phase, score: G.score, clock: Math.round(G.clock.minute * 10) / 10, passInFlight: !!G.passInFlight };
    });
    console.log(shot.name, JSON.stringify(state));
    await page.screenshot({ path: join(shotsDir, shot.name), type: 'jpeg', quality: 85 });
    const bytes = statSync(join(shotsDir, shot.name)).size;
    console.log(`  ${shot.name}: ${bytes} bytes`);
    if (bytes > 262144) { console.error('  OVER 256 KiB!'); failures++; }
  }
} finally {
  await browser.close();
  server.close();
}
if (failures > 0) { console.error(`shots.mjs: ${failures} failure(s)`); process.exit(1); }
console.log('shots.mjs: 4 screenshots, 0 console errors');
