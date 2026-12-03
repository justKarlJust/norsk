import { h, svg } from '../ui/dom';
import { I } from '../ui/icons';
import { bar, card, pageHead } from '../ui/widgets';
import { C } from '../core/content';
import { store } from '../core/db';
import { forecast, lastDays, levelProgress, SKILL_LABEL, SKILLS, skillStats, skillTotals, streak } from '../core/stats';
import type { Level } from '../types';

const WD = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];

export async function statsView(root: HTMLElement): Promise<void> {
  const st = streak();
  const days = lastDays(14);
  const goal = store.settings.goalMin;
  const maxMin = Math.max(goal, ...days.map((d) => d.sec / 60));
  const totalMin = Math.floor([...store.days.values()].reduce((s, d) => s + d.sec, 0) / 60);

  root.append(pageHead('Statistik'));

  root.append(
    card(
      h(
        'div',
        { class: 'kpis' },
        h('div', { class: 'kpi' }, h('b', null, svg(I.flame), String(st.current)), h('span', null, 'Streak')),
        h('div', { class: 'kpi' }, h('b', null, String(st.best)), h('span', null, 'Bester Streak')),
        h('div', { class: 'kpi' }, h('b', null, String(totalMin)), h('span', null, 'Minuten gesamt')),
        h('div', { class: 'kpi' }, h('b', null, String(store.cards.size)), h('span', null, 'Karten'))
      )
    )
  );

  const chart = h('div', { class: 'daychart' });
  for (const d of days) {
    const m = d.sec / 60;
    const dt = new Date(d.date + 'T12:00:00');
    chart.append(
      h(
        'div',
        { class: 'day' },
        h('div', { class: 'day-bar-wrap' }, h('div', { class: `day-bar ${m >= (d.goal || goal) ? 'met' : ''}`, style: `height:${Math.round((m / maxMin) * 100)}%`, title: `${Math.round(m)} min` })),
        h('span', null, WD[dt.getDay()])
      )
    );
  }
  root.append(card(h('div', { class: 'card-title' }, 'Letzte 14 Tage (Minuten)'), h('div', { class: 'chart-wrap' }, chart), h('div', { class: 'small muted' }, `Grün = Tagesziel (${goal} min) erreicht`)));

  const lv = card(h('div', { class: 'card-title' }, 'Fortschritt pro Niveau'));
  for (const l of C.manifest.levels) {
    const p = levelProgress(l.id as Level);
    if (!p.total) {
      lv.append(h('div', { class: 'lv-row muted small' }, h('span', { class: 'lvl' }, l.id), ' in Vorbereitung'));
      continue;
    }
    lv.append(
      h(
        'div',
        { class: 'lv-row' },
        h('div', { class: 'row between' }, h('span', null, h('span', { class: 'lvl' }, l.id), ` ${l.title}`), h('span', { class: 'small muted' }, `${Math.round((p.mastered / p.total) * 100)} % gefestigt`)),
        h('div', { class: 'small muted' }, `begonnen ${p.started}/${p.total}`),
        bar(p.started / p.total),
        h('div', { class: 'small muted' }, `gefestigt ${p.mastered}/${p.total} (Abstand ≥ 21 Tage)`),
        bar(p.mastered / p.total, 'ok')
      )
    );
  }
  root.append(lv);

  const s30 = await skillStats(30);
  const tot = skillTotals();
  const sk = card(h('div', { class: 'card-title' }, 'Fertigkeiten (letzte 30 Tage)'));
  for (const s of SKILLS) {
    const x = s30[s];
    const acc = x.n ? x.ok / x.n : 0;
    sk.append(
      h(
        'div',
        { class: 'skill-row' },
        h('div', { class: 'row between' }, h('span', null, SKILL_LABEL[s]), h('span', { class: 'small muted' }, x.n ? `${Math.round(acc * 100)} % · ${x.n} Aufgaben` : 'noch keine')),
        bar(acc, `skill-${s}`),
        h('div', { class: 'small muted' }, `insgesamt ${tot[s].n} Aufgaben`)
      )
    );
  }
  if (store.settings.silent) sk.append(h('div', { class: 'tip' }, 'Modus „ohne Ton“ ist aktiv – Hören und Sprechen werden gerade nicht geübt.'));
  root.append(sk);

  const fc = forecast(7);
  root.append(
    card(
      h('div', { class: 'card-title' }, 'Fällige Wiederholungen (7 Tage)'),
      h('div', { class: 'forecast' }, ...fc.map((n, i) => h('div', null, h('b', null, String(n)), h('span', null, i === 0 ? 'heute' : WD[(new Date().getDay() + i) % 7]))))
    )
  );
}
