// Rauchtest im iPhone-Viewport: Startseite, eine komplette Einheit, Wiederholung, alle Ansichten.
// Simuliert iOS-Stimmen (verzögert geladen, ohne voiceschanged-Event).
// Aufruf: npm run build && npx vite preview --port 4173 &  dann  node scripts/e2e-smoke.mjs [url] [outdir]

import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';

const require = createRequire(import.meta.url);
const { chromium, devices } = require('playwright');
const url = process.argv[2] ?? 'http://localhost:4173/';
const out = process.argv[3] ?? 'scripts/.screens';
mkdirSync(out, { recursive: true });

const mockVoices = () => {
  const voices = [
    { name: 'Samantha', lang: 'en-US', voiceURI: 'com.apple.voice.compact.en-US.Samantha', localService: true, default: true },
    { name: 'Anna', lang: 'de-DE', voiceURI: 'com.apple.voice.compact.de-DE.Anna', localService: true, default: false },
    { name: 'Henrik', lang: 'nb-NO', voiceURI: 'com.apple.voice.compact.nb-NO.Henrik', localService: true, default: false },
    { name: 'Henrik (Erweitert)', lang: 'nb-NO', voiceURI: 'com.apple.voice.enhanced.nb-NO.Henrik', localService: true, default: false },
    { name: 'Nora', lang: 'nb-NO', voiceURI: 'com.apple.voice.compact.nb-NO.Nora', localService: true, default: false }
  ];
  const t0 = Date.now();
  window.__spoken = [];
  window.SpeechSynthesisUtterance = class {
    constructor(text) {
      this.text = text;
    }
  };
  const synth = {
    speaking: false,
    pending: false,
    paused: false,
    getVoices: () => (Date.now() - t0 > 700 ? voices : []),
    speak(u) {
      window.__spoken.push({ text: u.text, voice: u.voice?.name, rate: u.rate });
      setTimeout(() => u.onend?.(), 30);
    },
    cancel() {},
    resume() {},
    addEventListener() {},
    removeEventListener() {}
  };
  Object.defineProperty(window, 'speechSynthesis', { value: synth, configurable: true });
};

const browser = await chromium.launch();
const ctx = await browser.newContext({ ...devices['iPhone 14'], colorScheme: 'dark' });
ctx.setDefaultTimeout(8000);
await ctx.addInitScript(mockVoices);
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
page.on('console', (m) => m.type() === 'error' && errors.push(`console: ${m.text()}`));

const shot = (name) => page.screenshot({ path: `${out}/${name}.png` });

await page.goto(url);
await page.waitForSelector('.home-head');
await page.waitForTimeout(1500);
await shot('01-home');

// Einstellungen: Stimme prüfen
await page.goto(url + '#/einstellungen');
await page.waitForSelector('.voice-active, .voice-missing');
const voiceText = await page.textContent('.voice-active, .voice-missing');
console.log('Stimme in Einstellungen:', voiceText?.replace(/\s+/g, ' ').trim());
await page.click('text=Test');
await page.waitForTimeout(200);
await shot('02-settings');

// Lernpfad + Lektion
await page.goto(url + '#/pfad');
await page.waitForSelector('.lesson-row');
await shot('03-path');
await page.click('.lesson-row');
await page.waitForSelector('.unit-row');
await shot('04-lesson');

// Einheit komplett durchspielen
await page.click('.unit-row');
await page.waitForSelector('.session');
const seen = new Set();
let steps = 0;
while (steps++ < 200) {
  if (await page.$('.summary')) break;
  const labelEl = (await page.$('.ex-label')) ?? (await page.$('.badge'));
  const label = labelEl ? (await labelEl.textContent()) ?? '' : '';
  const key = label.split(':')[0].trim().slice(0, 30);
  if (!seen.has(key)) {
    seen.add(key);
    await shot(`10-ex-${String(seen.size).padStart(2, '0')}`);
  }
  // Rückmeldung → Weiter
  const fbBtn = await page.$('.fb .btn');
  if (fbBtn) {
    if (!seen.has('fb')) {
      seen.add('fb');
      await shot('11-feedback');
    }
    await fbBtn.click();
    await page.waitForTimeout(60);
    continue;
  }
  if (await page.$('.fb')) {
    await page.waitForTimeout(950);
    continue;
  }
  const choice = await page.$('.choice:not([disabled])');
  if (choice) {
    await choice.click();
    await page.waitForTimeout(80);
    continue;
  }
  const brick = await page.$('.brick-pool .brick:not(.used)');
  if (brick) {
    const n = (await page.$$('.brick-pool .brick:not(.used)')).length;
    for (let i = 0; i < n; i++) await page.click('.brick-pool .brick:not(.used)');
    await page.click('.ex-foot .btn.primary');
    continue;
  }
  const input = await page.$('input.answer');
  if (input) {
    await input.fill('hei');
    if (!seen.has('keybar')) {
      seen.add('keybar');
      await input.focus();
      await page.waitForTimeout(150);
      await shot('12-typing-keybar');
    }
    await page.click('.keybar .k-action');
    continue;
  }
  const footBtn = await page.$('.ex-foot .btn.primary, .ex-foot .r-good');
  if (footBtn) {
    await footBtn.click();
    await page.waitForTimeout(60);
    continue;
  }
  await page.waitForTimeout(200);
}
await page.waitForSelector('.summary');
await shot('20-summary');
console.log('Übungstypen gesehen:', [...seen].join(' | '));

// weitere Ansichten
for (const [route, name] of [['#/', '21-home-after'], ['#/woerter', '22-words'], ['#/statistik', '23-stats']]) {
  await page.goto(url + route);
  await page.waitForTimeout(500);
  await shot(name);
}

const spoken = await page.evaluate(() => window.__spoken);
console.log(`Vorgelesen: ${spoken.length} Äußerungen, Stimmen: ${[...new Set(spoken.map((s) => s.voice))].join(', ')}`);
console.log(errors.length ? `FEHLER:\n${errors.join('\n')}` : 'Keine JS-Fehler.');
await browser.close();
process.exit(errors.length ? 1 : 0);
