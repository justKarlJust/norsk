import { h, svg } from '../ui/dom';
import { I } from '../ui/icons';
import { bar, card, pageHead } from '../ui/widgets';
import { C, lessonsOfLevel } from '../core/content';
import { lessonProgress, levelProgress } from '../core/stats';
import { store } from '../core/db';
import type { Level } from '../types';

const UPCOMING = [
  { title: 'Bergensk', desc: 'Hörverstehen & typische Unterschiede zum Ostnorwegischen – ab A2' },
  { title: 'Bank & Finanzen', desc: 'Fachwortschatz Fixed Income / Treasury – ab B1' },
  { title: 'Lesetexte', desc: 'Kurze Nachrichten- und Alltagstexte – ab A2' }
];

export function pathView(root: HTMLElement): void {
  root.append(pageHead('Lernpfad', { sub: 'CEFR A1 → B2' }));
  for (const lv of C.manifest.levels) {
    const lessons = lessonsOfLevel(lv.id as Level);
    const p = levelProgress(lv.id as Level);
    const sec = card(
      h('div', { class: 'level-head' }, h('span', { class: 'lvl big' }, lv.id), h('div', null, h('div', { class: 'card-title' }, lv.title), lv.desc ? h('div', { class: 'muted small' }, lv.desc) : null))
    );
    if (!lessons.length) {
      sec.append(h('div', { class: 'muted small locked' }, svg(I.lock), 'In Vorbereitung'));
      root.append(sec);
      continue;
    }
    sec.append(
      h('div', { class: 'small muted' }, `${p.started} von ${p.total} Einträgen begonnen · ${p.mastered} gefestigt`),
      bar(p.total ? p.started / p.total : 0),
      bar(p.total ? p.mastered / p.total : 0, 'ok')
    );
    const list = h('div', { class: 'lesson-list' });
    const nextUnit = C.unitOrder.find((u) => !store.units.has(u.id));
    for (const l of lessons) {
      const lp = lessonProgress(l.id);
      const done = lp.done === lp.units;
      const current = nextUnit?.lesson === l.id;
      list.append(
        h(
          'a',
          { class: `lesson-row ${done ? 'done' : ''} ${current ? 'current' : ''}`, href: `#/lektion/${l.id}` },
          h('span', { class: 'lesson-nr' }, done ? svg(I.check) : String(l.nr)),
          h(
            'span',
            { class: 'lesson-txt' },
            h('span', { class: 'nb', lang: 'nb' }, l.title),
            h('span', { class: 'muted small' }, l.titleDe)
          ),
          h('span', { class: 'dots' }, ...l.units.map((u) => h('i', { class: store.units.has(u.id) ? 'on' : '' })))
        )
      );
    }
    sec.append(list);
    root.append(sec);
  }
  root.append(
    card(
      h('div', { class: 'card-title' }, 'Geplante Module'),
      ...UPCOMING.map((u) => h('div', { class: 'upcoming' }, svg(I.lock), h('div', null, h('b', null, u.title), h('div', { class: 'muted small' }, u.desc))))
    )
  );
}
