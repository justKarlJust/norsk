import { h, svg } from '../ui/dom';
import { I } from '../ui/icons';
import { card, ring, toggle } from '../ui/widgets';
import { store, saveSettings } from '../core/db';
import { C } from '../core/content';
import { streak, today } from '../core/stats';
import { dueCards } from '../session/plan';
import { tts } from '../core/tts';
import { isIOS, isStandalone } from '../core/util';
import type { Unit } from '../types';

export function nextUnit(): Unit | null {
  return C.unitOrder.find((u) => !store.units.has(u.id)) ?? null;
}

function greeting(): string {
  const hr = new Date().getHours();
  if (hr >= 5 && hr < 10) return 'God morgen!';
  if (hr >= 10 && hr < 17) return 'God dag!';
  if (hr >= 17 && hr < 23) return 'God kveld!';
  return 'God natt!';
}

export function homeView(root: HTMLElement): void {
  const s = store.settings;
  const st = streak();
  const d = today();
  const goalSec = s.goalMin * 60;
  const mins = Math.floor(d.sec / 60);
  const due = dueCards().length;
  const next = nextUnit();

  const head = h(
    'header',
    { class: 'home-head' },
    h('div', null, h('h1', { class: 'nb', lang: 'nb' }, greeting()), h('div', { class: 'sub' }, 'Norwegisch · Bokmål')),
    h('div', { class: `streak ${st.todayDone ? 'lit' : ''}`, title: 'Tage in Folge mit erreichtem Tagesziel' }, svg(I.flame), String(st.current))
  );

  const goalCard = card(
    h(
      'div',
      { class: 'goal' },
      ring(d.sec / goalSec, h('div', null, h('b', null, String(mins)), h('small', null, `/ ${s.goalMin} min`))),
      h(
        'div',
        { class: 'goal-text' },
        h('div', { class: 'card-title' }, 'Tagesziel'),
        h('div', { class: 'muted' }, st.todayDone ? 'Erreicht – stark! 🎉' : `Noch ${Math.max(0, s.goalMin - mins)} Minuten bis zum Ziel.`),
        h('div', { class: 'muted small' }, `${d.n} Aufgaben heute · ${d.n ? Math.round((d.ok / d.n) * 100) : 0} % richtig`)
      )
    )
  );

  const reviewCard = card(
    h('div', { class: 'card-title' }, 'Wiederholen'),
    due
      ? h('p', { class: 'muted' }, `${due} ${due === 1 ? 'Karte ist' : 'Karten sind'} fällig.`)
      : h('p', { class: 'muted' }, 'Gerade nichts fällig. 👍'),
    h('a', { class: `btn ${due ? 'primary' : 'ghost'} wide`, href: '#/wiederholen', 'aria-disabled': due ? null : 'true' }, due ? `Wiederholen (${Math.min(due, s.reviewCap)})` : 'Nichts fällig')
  );
  if (!due) reviewCard.querySelector('a')!.addEventListener('click', (e) => e.preventDefault());

  let nextCard: HTMLElement;
  if (next) {
    const l = C.lessonById.get(next.lesson)!;
    nextCard = card(
      h('div', { class: 'card-title' }, 'Weiter lernen'),
      h('div', { class: 'next-lesson' }, h('span', { class: 'lvl' }, l.level), ` Lektion ${l.nr} · `, h('span', { class: 'nb', lang: 'nb' }, l.title)),
      h('div', { class: 'muted' }, `${l.titleDe} – Einheit ${next.idx + 1}/${l.units.length}: ${next.title}`),
      h('a', { class: `btn ${due ? 'secondary' : 'primary'} wide`, href: `#/lernen/${next.id}` }, 'Neue Einheit starten')
    );
  } else {
    nextCard = card(h('div', { class: 'card-title' }, 'Alle Einheiten erledigt'), h('p', { class: 'muted' }, 'Weiter mit Wiederholen – neue Lektionen folgen.'));
  }

  const quick = card(
    toggle('Ohne Ton', s.silent, async (v) => {
      await saveSettings({ silent: v });
    }, 'Überspringt Hör- und Sprechübungen (z. B. im Zug).')
  );

  const extras: HTMLElement[] = [];
  if (tts.supported && !tts.voice && !s.silent) {
    extras.push(
      h(
        'a',
        { class: 'card warn-card', href: '#/einstellungen' },
        svg(I.warn),
        h('div', null, h('b', null, 'Keine norwegische Stimme gefunden'), h('div', { class: 'small' }, 'Tippe hier für die Anleitung.'))
      )
    );
  }
  if (isIOS() && !isStandalone() && !s.installHintDismissed) {
    const hint = card(
      h('div', { class: 'card-title' }, 'Als App installieren'),
      h('p', { class: 'small muted' }, 'In Safari: Teilen-Symbol → „Zum Home-Bildschirm“. Dann läuft Norsk offline und im Vollbild.'),
      h('button', { class: 'btn ghost small', onclick: async () => { await saveSettings({ installHintDismissed: true }); hint.remove(); } }, 'Ausblenden')
    );
    extras.push(hint);
  }

  root.append(head, ...extras, goalCard, due ? reviewCard : nextCard, due ? nextCard : reviewCard, quick);
}
