// Erzeugt die PNG-Icons aus einer SVG-Vorlage (einmalig, benötigt Playwright/Chromium).
import { createRequire } from 'node:module';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const out = join(dirname(fileURLToPath(import.meta.url)), '..', 'public', 'icons');

const flag = (rx) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="100%" height="100%">
  <rect width="512" height="512" rx="${rx}" fill="#ba0c2f"/>
  <rect x="128" y="0" width="128" height="512" fill="#fff"/><rect x="0" y="192" width="512" height="128" fill="#fff"/>
  <rect x="160" y="0" width="64" height="512" fill="#00205b"/><rect x="0" y="224" width="512" height="64" fill="#00205b"/>
</svg>`;

const jobs = [
  ['icon-192.png', 192, 96],
  ['icon-512.png', 512, 96],
  ['icon-maskable-512.png', 512, 0],
  ['apple-touch-icon.png', 180, 0]
];

const browser = await chromium.launch();
const page = await browser.newPage();
for (const [name, size, rx] of jobs) {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(`<html><body style="margin:0;background:transparent">${flag(rx)}</body></html>`);
  await page.screenshot({ path: join(out, name), omitBackground: rx > 0 });
}
await browser.close();
console.log('Icons erzeugt in', out);
