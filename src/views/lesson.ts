import { h, svg } from '../ui/dom';
import { I } from '../ui/icons';
import { card, pageHead } from '../ui/widgets';
import { renderMd } from '../ui/md';
import { nbLine, nbText, speakButtons } from '../ui/nbtext';
import { C } from '../core/content';
import { store } from '../core/db';
import { isMastered } from '../core/srs';
import { lemmaDisplay } from '../core/words';
import { wordCard } from '../exercises/word';
import { textCard } from '../exercises/read';
import type { Word } from '../types';

export function wordRow(w: Word): HTMLElement {
  const c = store.cards.get(w.key);
  const status = !c ? 'st-new' : isMastered(c) ? 'st-ok' : 'st-learn';
  const detail = h('div', { class: 'word-detail' });
  let open = false;
  const row = h(
    'div',
    { class: 'word-row' },
    h(
      'div',
      { class: 'word-row-main' },
      h('i', { class: `st ${status}`, title: !c ? 'neu' : isMastered(c) ? 'gefestigt' : 'in Arbeit' }),
      h('span', { class: 'wr-nb' }, nbText(lemmaDisplay(w), { dialect: !!w.dialect })),
      h('span', { class: 'wr-de' }, w.de),
      w.check ? svg(I.warn, 'icon warn-mini') : null,
      speakButtons(lemmaDisplay(w), { dialect: !!w.dialect })
    ),
    detail
  );
  row.querySelector('.wr-de')!.addEventListener('click', () => {
    open = !open;
    detail.replaceChildren(...(open ? [wordCard(w)] : []));
    row.classList.toggle('open', open);
  });
  return row;
}

export function lessonView(root: HTMLElement, id: string): void {
  const l = C.lessonById.get(id);
  if (!l) {
    root.append(pageHead('Nicht gefunden', { back: '#/pfad' }));
    return;
  }
  const mod = l.module ? C.manifest.modules?.find((m) => m.id === l.module) : undefined;
  root.append(pageHead(l.title, { back: '#/pfad', sub: `${mod ? mod.title : l.level} · Lektion ${l.nr} · ${l.titleDe}` }));
  if (l.intro) root.append(h('p', { class: 'intro muted' }, l.intro));
  if (l.dialect)
    root.append(
      h('div', { class: 'tip' }, 'Dialekt/Nynorsk: Die Stimme spricht Bokmål, deshalb wird hier nichts vorgelesen. Geübt wird Verstehen und Erkennen, nicht Schreiben.')
    );

  const firstOpen = l.units.find((u) => !store.units.has(u.id));
  root.append(
    card(
      h('div', { class: 'card-title' }, 'Einheiten'),
      ...l.units.map((u) => {
        const done = store.units.has(u.id);
        return h(
          'a',
          { class: `unit-row ${done ? 'done' : ''} ${u === firstOpen ? 'current' : ''}`, href: `#/lernen/${u.id}` },
          h('span', { class: 'lesson-nr' }, done ? svg(I.check) : String(u.idx + 1)),
          h('span', { class: 'lesson-txt' }, h('span', null, u.title), h('span', { class: 'muted small' }, `${u.words.length} Wörter · ${u.sentences.length} Sätze · ca. ${Math.round(4 + u.words.length * 0.4 + u.sentences.length * 0.5)} min`)),
          h('span', { class: 'go' }, done ? 'nochmal' : 'Start')
        );
      }),
      [...C.items.values()].some((i) => i.lesson === l.id && store.cards.has(i.key))
        ? h('a', { class: 'btn ghost wide', href: `#/ueben/${l.id}` }, 'Lektion frei üben')
        : null
    )
  );

  if (l.grammar.length) {
    root.append(
      card(
        h('div', { class: 'card-title' }, 'Grammatik'),
        ...l.grammar.map((g) => h('details', { class: 'gram', open: true }, h('summary', null, g.title), renderMd(g.md)))
      )
    );
  }

  if (l.text) {
    root.append(
      card(
        h('div', { class: 'card-title' }, 'Lesetext'),
        textCard(l.text, !!l.dialect),
        h('a', { class: 'btn ghost wide', href: `#/lesen/${l.id}` }, `Lesen & ${l.text.q.length} Fragen beantworten`)
      )
    );
  }

  const words = l.units.flatMap((u) => u.words);
  root.append(card(h('div', { class: 'card-title' }, `Wörter (${words.length})`), h('div', { class: 'muted small' }, 'Tippe auf die Übersetzung für Details.'), ...words.map(wordRow)));

  const sents = l.units.flatMap((u) => u.sentences);
  if (sents.length) {
    root.append(
      card(
        h('div', { class: 'card-title' }, `Sätze (${sents.length})`),
        ...sents.map((s) => h('div', { class: 'sent-row' }, nbLine(s.nb, { dialect: !!s.dialect }), h('div', { class: 'muted small' }, s.de)))
      )
    );
  }
}
