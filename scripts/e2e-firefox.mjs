// Uruchamia prawdziwego Firefoksa (headless, tymczasowy profil) z rozszerzeniem z .output/firefox-mv3
// i otwiera podany URL skapiec.pl. Wypisuje logi konsoli i stan UI rozszerzenia.
//
//   npm run build:firefox && node scripts/e2e-firefox.mjs <url> [--wait=ms] [--click=<css>]... [--headful]
//
// Zmienna FIREFOX_BIN nadpisuje ścieżkę do Firefoksa.
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import puppeteer from 'puppeteer-core';

const args = process.argv.slice(2);
const url = args.find((a) => !a.startsWith('--')) ?? 'https://www.skapiec.pl/';
const waitMs = Number(args.find((a) => a.startsWith('--wait='))?.split('=')[1] ?? 4000);
const headless = !args.includes('--headful');
const clicks = args.filter((a) => a.startsWith('--click=')).map((a) => a.slice('--click='.length));
const firefox = process.env.FIREFOX_BIN ?? '/Applications/Firefox.app/Contents/MacOS/firefox';
const extPath = resolve('.output/firefox-mv3');

if (!existsSync(resolve(extPath, 'manifest.json'))) {
  console.error('Brak builda: uruchom najpierw `npm run build:firefox`.');
  process.exit(1);
}

const browser = await puppeteer.launch({
  browser: 'firefox',
  executablePath: firefox,
  headless,
  extraPrefsFirefox: { 'xpinstall.signatures.required': false },
});

try {
  const extId = await browser.installExtension(extPath);
  console.log('extension:', extId);
  const page = await browser.newPage();
  page.on('console', (m) => console.log(`[console.${m.type()}]`, m.text()));
  page.on('pageerror', (e) => console.log('[pageerror]', e.message));
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  await new Promise((r) => setTimeout(r, waitMs));
  for (const sel of clicks) {
    const ok = await page.evaluate((s) => {
      const el = document.querySelector(s);
      el?.click();
      return !!el;
    }, sel);
    console.log(`click ${sel}:`, ok ? 'ok' : 'NOT FOUND');
    await new Promise((r) => setTimeout(r, 500));
  }
  // Klik mógł przejść na inną stronę — dajemy jej czas na załadowanie i content script.
  if (clicks.length) await new Promise((r) => setTimeout(r, waitMs));

  const state = await page.evaluate(() => {
    const host = document.querySelector('skapiec-plus-panel');
    const root = host?.shadowRoot;
    root?.querySelector('.launcher')?.click();
    return {
      location: location.href,
      ready: document.documentElement.dataset.skapiecPlus,
      panelMode: host?.dataset.mode,
      badge: root?.querySelector('.launcher__badge')?.textContent,
      tabs: [...(root?.querySelectorAll('.tab') ?? [])].map((t) => t.textContent),
      alertBadge: document.querySelector('.skp-plus-alert-badge')?.textContent,
      favButtons: document.querySelectorAll('.skp-plus-fav').length,
      saveSearch: document.querySelector('.skp-plus-save-search')?.textContent,
      saveSearchPlacement: document.querySelector('.skp-plus-save-search')?.parentElement?.className,
    };
  });
  // Zawartość każdej zakładki panelu.
  state.panel = await page.evaluate(async () => {
    const root = document.querySelector('skapiec-plus-panel')?.shadowRoot;
    const out = {};
    for (const tab of root?.querySelectorAll('.tab:not(.tab--icon)') ?? []) {
      tab.click();
      await new Promise((r) => setTimeout(r, 50));
      out[tab.firstChild?.textContent ?? '?'] = [...root.querySelectorAll('.item')].map((i) => ({
        name: i.querySelector('.item__name')?.textContent,
        img: i.querySelector('img.thumb')?.getAttribute('src')?.slice(0, 40) ?? null,
        meta: i.querySelector('.item__meta')?.textContent,
      }));
    }
    return out;
  });
  console.log(JSON.stringify(state, null, 2));
} finally {
  await browser.close();
}
