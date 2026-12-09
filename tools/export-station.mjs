// Builds the station in a headless browser and writes art/station/station_from_game.glb.
// Usage: npm run export:station
import { createServer } from 'vite';
import { createRequire } from 'node:module';
import { writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

// Playwright isn't a project dependency: use any installed copy (npm i -g playwright works).
const { chromium } = createRequire(import.meta.url)('playwright');

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const out = resolve(root, 'art/station/station_from_game.glb');

const server = await createServer({ root, logLevel: 'error', server: { port: 5199, strictPort: false } });
await server.listen();
const url = `${server.resolvedUrls.local[0]}tools/export-station.html`;
const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  page.on('pageerror', (e) => console.error('page error:', e.message));
  await page.goto(url);
  await page.waitForSelector('body[data-ready]', { timeout: 60000 });
  if ((await page.getAttribute('body', 'data-ready')) !== '1') throw new Error(await page.textContent('#status'));
  const bytes = await page.evaluate(() => Array.from(new Uint8Array(window.glb)));
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, Buffer.from(bytes));
  console.log((await page.textContent('#status')) + `\nWrote ${out}`);
} finally {
  await browser.close();
  await server.close();
}
