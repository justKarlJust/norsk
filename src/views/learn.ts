import { h, svg } from '../ui/dom';
import { I } from '../ui/icons';
import { card, pageHead, ring } from '../ui/widgets';
import { runSession, type SessionSummary } from '../session/engine';
import { dueCards, planPractice, planReading, planReview, planUnit } from '../session/plan';
import { C } from '../core/content';
import { putUnit, store } from '../core/db';
import { streak, today } from '../core/stats';
import { nextUnit } from './home';

function summaryView(root: HTMLElement, sum: SessionSummary, title: string, actions: HTMLElement[]): void {
  const s = store.settings;
  const d = today();
  const st = streak();
  const pct = sum.scored ? Math.round((sum.ok / sum.scored) * 100) : 0;
  root.replaceChildren(
    h(
      'div',
      { class: 'summary' },
      h('div', { class: 'summary-icon' }, svg(I.check)),
      h('h1', null, title),
      h(
        'div',
        { class: 'summary-stats' },
        h('div', null, h('b', null, String(sum.tasks)), h('span', null, 'Aufgaben')),
        h('div', null, h('b', null, `${pct} %`), h('span', null, 'richtig')),
        h('div', null, h('b', null, String(Math.max(1, Math.round(sum.sec / 60)))), h('span', null, 'Minuten')),
        sum.newCards ? h('div', null, h('b', null, String(sum.newCards)), h('span', null, 'neu gelernt')) : null
      ),
      card(
        h(
          'div',
          { class: 'goal' },
          ring(d.sec / (s.goalMin * 60), h('div', null, h('b', null, String(Math.floor(d.sec / 60))), h('small', null, `/ ${s.goalMin} min`)), 96),
          h(
            'div',
            { class: 'goal-text' },
            h('div', { class: 'card-title' }, st.todayDone ? 'Tagesziel erreicht!' : 'Tagesziel'),
            h('div', { class: 'streak-line' }, svg(I.flame), ` ${st.current} ${st.current === 1 ? 'Tag' : 'Tage'} in Folge`)
          )
        )
      ),
      h('div', { class: 'summary-actions' }, ...actions)
    )
  );
}

function link(label: string, href: string, cls = 'primary'): HTMLElement {
  return h('a', { class: `btn ${cls} wide`, href }, label);
}

function followUps(): HTMLElement[] {
  const out: HTMLElement[] = [];
  const due = dueCards().length;
  const next = nextUnit();
  if (due) out.push(link(`Wiederholen (${Math.min(due, store.settings.reviewCap)})`, '#/wiederholen'));
  if (next) out.push(link('Nächste Einheit', `#/lernen/${next.id}`, due ? 'secondary' : 'primary'));
  out.push(link('Zur Übersicht', '#/', 'ghost'));
  return out;
}

export async function unitSessionView(root: HTMLElement, unitId: string): Promise<void> {
  const unit = C.unitById.get(unitId);
  if (!unit) {
    root.append(pageHead('Einheit nicht gefunden', { back: '#/pfad' }));
    return;
  }
  const lesson = C.lessonById.get(unit.lesson)!;
  const tasks = planUnit(unit, !store.settings.silent);
  const sum = await runSession(root, tasks, { title: unit.title, mode: 'unit' });
  if (sum.aborted) {
    location.hash = `#/lektion/${lesson.id}`;
    return;
  }
  const prev = store.units.get(unit.id);
  await putUnit({ id: unit.id, lesson: unit.lesson, done: Date.now(), count: (prev?.count ?? 0) + 1 });
  summaryView(root, sum, `Einheit geschafft!`, followUps());
}

export async function reviewSessionView(root: HTMLElement): Promise<void> {
  const tasks = planReview(store.settings.reviewCap, !store.settings.silent);
  if (!tasks.length) {
    root.append(pageHead('Wiederholen', { back: '#/' }), card(h('p', null, 'Gerade ist nichts fällig. Lerne eine neue Einheit oder schau später wieder rein.')), link('Zur Übersicht', '#/', 'ghost'));
    return;
  }
  const sum = await runSession(root, tasks, { title: 'Wiederholen', mode: 'review' });
  if (sum.aborted && sum.tasks === 0) {
    location.hash = '#/';
    return;
  }
  summaryView(root, sum, sum.aborted ? 'Pause – gut gemacht!' : 'Wiederholung geschafft!', followUps());
}

export async function readingSessionView(root: HTMLElement, lessonId: string): Promise<void> {
  const tasks = planReading(lessonId);
  if (!tasks.length) {
    location.hash = `#/lektion/${lessonId}`;
    return;
  }
  const sum = await runSession(root, tasks, { title: 'Lesetext', mode: 'practice' });
  if (sum.aborted) {
    location.hash = `#/lektion/${lessonId}`;
    return;
  }
  summaryView(root, sum, 'Text gelesen!', [link('Zur Lektion', `#/lektion/${lessonId}`, 'secondary'), ...followUps()]);
}

export async function practiceSessionView(root: HTMLElement, lessonId: string): Promise<void> {
  const tasks = planPractice(lessonId, !store.settings.silent);
  if (!tasks.length) {
    location.hash = `#/lektion/${lessonId}`;
    return;
  }
  const sum = await runSession(root, tasks, { title: 'Üben', mode: 'practice' });
  if (sum.aborted && sum.tasks === 0) {
    location.hash = `#/lektion/${lessonId}`;
    return;
  }
  summaryView(root, sum, 'Übung beendet', [link('Nochmal üben', `#/ueben/${lessonId}?${Date.now()}`), ...followUps()]);
}
