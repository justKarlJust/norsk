import { h, svg } from '../ui/dom';
import { I } from '../ui/icons';
import { bar, card, pageHead } from '../ui/widgets';
import { C, itemsOfModule, lessonsOfLevel, lessonsOfModule } from '../core/content';
import { lessonProgress, levelProgress } from '../core/stats';
import { store } from '../core/db';
import { isMastered } from '../core/srs';
import type { Lesson, Level } from '../types';

function lessonList(lessons: Lesson[]): HTMLElement {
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
          h('span', { class: 'nb', lang: l.dialect ? 'nn' : 'nb' }, l.title),
          h('span', { class: 'muted small' }, l.titleDe, l.text ? ' · Lesetext' : '')
        ),
        h('span', { class: 'dots' }, ...l.units.map((u) => h('i', { class: store.units.has(u.id) ? 'on' : '' })))
      )
    );
  }
  return list;
}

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
    sec.append(lessonList(lessons));
    root.append(sec);
  }
  for (const m of C.manifest.modules ?? []) {
    const lessons = lessonsOfModule(m.id);
    if (!lessons.length) continue;
    const items = itemsOfModule(m.id);
    const started = items.filter((i) => store.cards.has(i.key)).length;
    const mastered = items.filter((i) => isMastered(store.cards.get(i.key))).length;
    root.append(
      card(
        h(
          'div',
          { class: 'level-head' },
          h('span', { class: 'lvl big mod' }, svg(I.path)),
          h('div', null, h('div', { class: 'card-title' }, m.title), h('div', { class: 'muted small' }, m.desc ?? '', m.from ? ` · empfohlen ab ${m.from}` : ''))
        ),
        h('div', { class: 'small muted' }, `Zusatzmodul · ${started} von ${items.length} Einträgen begonnen · ${mastered} gefestigt`),
        bar(items.length ? started / items.length : 0),
        lessonList(lessons)
      )
    );
  }
}
