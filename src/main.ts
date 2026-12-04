import './styles.css';
import { h, svg, clear, toast } from './ui/dom';
import { I } from './ui/icons';
import { loadAll, store } from './core/db';
import { loadContent } from './core/content';
import { configureTts, loadVoices, stopSpeaking, tts, ttsHooks } from './core/tts';
import { applyTheme } from './theme';
import { homeView } from './views/home';
import { pathView } from './views/path';
import { lessonView } from './views/lesson';
import { wordsView } from './views/words';
import { statsView } from './views/stats';
import { settingsView } from './views/settings';
import { practiceSessionView, readingSessionView, reviewSessionView, unitSessionView } from './views/learn';
import { hideKeybar } from './ui/keybar';

type View = (root: HTMLElement, ...params: string[]) => void | Promise<void>;

const routes: [RegExp, View, string][] = [
  [/^\/?$/, homeView, 'home'],
  [/^\/pfad$/, pathView, 'pfad'],
  [/^\/lektion\/([\w-]+)$/, lessonView, 'pfad'],
  [/^\/lernen\/([\w-]+)$/, unitSessionView, 'session'],
  [/^\/wiederholen$/, reviewSessionView, 'session'],
  [/^\/ueben\/([\w-]+)$/, practiceSessionView, 'session'],
  [/^\/lesen\/([\w-]+)$/, readingSessionView, 'session'],
  [/^\/woerter$/, wordsView, 'woerter'],
  [/^\/statistik$/, statsView, 'statistik'],
  [/^\/einstellungen$/, settingsView, 'einstellungen']
];

const tabs: [string, string, string, string][] = [
  ['home', '#/', 'Heute', I.home],
  ['pfad', '#/pfad', 'Lernpfad', I.path],
  ['woerter', '#/woerter', 'Wörter', I.book],
  ['statistik', '#/statistik', 'Statistik', I.chart],
  ['einstellungen', '#/einstellungen', 'Mehr', I.gear]
];

const view = document.getElementById('view')!;
const tabbar = document.getElementById('tabbar')!;
const scrollPos = new Map<string, number>();
let currentPath = '';

function renderTabs(active: string): void {
  tabbar.replaceChildren(
    ...tabs.map(([id, href, label, icon]) =>
      h('a', { class: `tab ${id === active ? 'active' : ''}`, href, 'aria-current': id === active ? 'page' : null }, svg(icon), h('span', null, label))
    )
  );
}

async function route(): Promise<void> {
  const full = location.hash.replace(/^#/, '') || '/';
  const path = full.split('?')[0];
  scrollPos.set(currentPath, window.scrollY);
  currentPath = path;
  stopSpeaking();
  tts.muted = false; // Dialektmodus nie über die Sitzung hinaus
  hideKeybar();
  document.body.classList.remove('in-session');
  for (const [re, fn, tab] of routes) {
    const m = path.match(re);
    if (!m) continue;
    renderTabs(tab);
    clear(view);
    const page = h('div', { class: `page page-${tab}` });
    view.append(page);
    try {
      await fn(page, ...m.slice(1));
    } catch (e) {
      console.error(e);
      page.append(h('div', { class: 'card' }, 'Fehler: ', String((e as Error).message ?? e)));
    }
    if (tab !== 'session') window.scrollTo(0, scrollPos.get(path) ?? 0);
    return;
  }
  location.hash = '#/';
}

async function boot(): Promise<void> {
  await loadAll();
  applyTheme(store.settings.theme);
  window.matchMedia?.('(prefers-color-scheme: dark)').addEventListener?.('change', () => applyTheme(store.settings.theme));
  configureTts({ voiceURI: store.settings.voiceURI, rate: store.settings.rate, throughMute: store.settings.throughMute });
  ttsHooks.onBlocked = () => toast('Kein Ton? Stummschalter und Lautstärke prüfen – Diagnose unter Mehr → Sprachausgabe.', 6000);
  const voices = loadVoices(4000);
  try {
    await loadContent(import.meta.env.BASE_URL);
  } catch (e) {
    view.replaceChildren(h('div', { class: 'card' }, h('b', null, 'Inhalte konnten nicht geladen werden.'), h('p', null, String((e as Error).message)), h('button', { class: 'btn primary', onclick: () => location.reload() }, 'Neu laden')));
    return;
  }
  window.addEventListener('hashchange', route);
  await route();
  const hadVoice = !!tts.voice;
  voices.then(() => {
    // Startseite aktualisieren, falls sich der Stimmenstatus geändert hat
    if (!!tts.voice !== hadVoice && currentPath === '/') route();
  });
  navigator.storage?.persist?.().catch(() => {});
}

// Service Worker: neue Version anbieten statt ungefragt neu zu laden
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  import('virtual:pwa-register').then(({ registerSW }) => {
    const update = registerSW({
      onNeedRefresh() {
        const banner = h(
          'div',
          { class: 'update-banner' },
          h('span', null, 'Neue Version verfügbar'),
          h('button', { class: 'btn primary small', onclick: () => update(true) }, 'Aktualisieren'),
          h('button', { class: 'icon-btn', 'aria-label': 'Später', onclick: () => banner.remove() }, svg(I.close))
        );
        document.body.append(banner);
      },
      onOfflineReady() {
        toast('Bereit für die Offline-Nutzung');
      }
    });
  });
}

boot();
