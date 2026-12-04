import type { Task, Ctx, Result } from './types';
import { AUDIO_ONLY } from './types';
import { EXERCISES } from '../exercises';
import { clear, confirmDialog, h, svg } from '../ui/dom';
import { I } from '../ui/icons';
import { hideKeybar } from '../ui/keybar';
import { store, putCard, saveSettings } from '../core/db';
import { newCard, rate } from '../core/srs';
import { recordActivity } from '../core/stats';
import { stopSpeaking } from '../core/tts';
import { retryTask, silentVariant } from './plan';
import { setDialectMode } from '../ui/nbtext';
import { C } from '../core/content';

export interface SessionSummary {
  tasks: number;
  scored: number;
  ok: number;
  sec: number;
  newCards: number;
  aborted: boolean;
}

export interface SessionOpts {
  title: string;
  /** bei neuen Einheiten nur noch nicht vorhandene Karten bewerten */
  mode: 'unit' | 'review' | 'practice';
}

const EXIT = Symbol('exit');

export async function runSession(root: HTMLElement, tasks: Task[], opts: SessionOpts): Promise<SessionSummary> {
  clear(root);
  document.body.classList.add('in-session');
  const queue = tasks.slice();
  const rated = new Set<string>();
  const sum: SessionSummary = { tasks: 0, scored: 0, ok: 0, sec: 0, newCards: 0, aborted: false };

  const bar = h('div', { class: 'progress-fill' });
  const soundBtn = h('button', { class: 'icon-btn', 'aria-label': 'Ton an/aus' });
  const renderSound = () => {
    soundBtn.replaceChildren(svg(store.settings.silent ? I.mute : I.speaker));
    soundBtn.classList.toggle('off', store.settings.silent);
  };
  renderSound();
  soundBtn.addEventListener('click', async () => {
    await saveSettings({ silent: !store.settings.silent });
    if (store.settings.silent) stopSpeaking();
    renderSound();
  });

  let exitResolve: (v: typeof EXIT) => void = () => {};
  const exitP = new Promise<typeof EXIT>((r) => (exitResolve = r));
  const closeBtn = h('button', { class: 'icon-btn', 'aria-label': 'Beenden' }, svg(I.close));
  closeBtn.addEventListener('click', async () => {
    if (sum.tasks === 0 || (await confirmDialog('Sitzung beenden? Der bisherige Fortschritt bleibt gespeichert.', 'Beenden', 'Weiterlernen'))) {
      exitResolve(EXIT);
    }
  });

  const body = h('div', { class: 'ex-body' });
  const foot = h('div', { class: 'ex-foot' });
  root.append(
    h(
      'div',
      { class: 'session' },
      h('header', { class: 'session-head' }, closeBtn, h('div', { class: 'progress' }, bar), soundBtn),
      h('div', { class: 'ex-scroll' }, body),
      foot
    )
  );

  let doneCount = 0;
  try {
    while (queue.length) {
      let task = queue.shift()!;
      // Dialekt (Bergensk/Nynorsk): Henrik spricht Bokmål – also nichts vorlesen, keine Hörübungen
      const dialect = !!task.item?.dialect || (task.type === 'read' && !!C.lessonById.get(task.lessonId ?? '')?.dialect);
      setDialectMode(dialect);
      const audio = !store.settings.silent && !dialect;
      if (!audio && AUDIO_ONLY.includes(task.type)) {
        const alt = silentVariant(task);
        if (!alt) continue;
        task = alt;
      }
      bar.style.width = `${Math.round((doneCount / (doneCount + queue.length + 1)) * 100)}%`;
      clear(body);
      clear(foot);
      body.scrollTop = 0;
      body.parentElement!.scrollTop = 0;
      const ctx: Ctx = { audio, autoplay: store.settings.autoplay, body, foot };
      const t0 = Date.now();
      const res = await Promise.race([EXERCISES[task.type](task, ctx), exitP]);
      stopSpeaking();
      hideKeybar();
      if (res === EXIT) {
        sum.aborted = true;
        break;
      }
      const r = res as Result;
      const sec = Math.min((Date.now() - t0) / 1000, 90);
      doneCount++;
      sum.tasks++;
      sum.sec += sec;
      if (r.ok !== null) {
        sum.scored++;
        sum.ok += r.ok;
      }

      let isNew = false;
      if (task.item && task.rate && r.grade !== null && !rated.has(task.item.key)) {
        const existing = store.cards.get(task.item.key);
        if (!(opts.mode === 'unit' && existing && existing.reps > 0)) {
          const base = existing ?? newCard(task.item);
          isNew = !existing || existing.reps === 0;
          await putCard(rate(base, r.grade));
          if (isNew) sum.newCards++;
        }
        rated.add(task.item.key);
      }
      await recordActivity({
        key: task.item?.key,
        ex: task.type,
        skill: r.skill,
        ok: r.ok,
        sec,
        rating: r.grade ?? 0,
        isNew
      });

      if (r.ok === 0) {
        const rt = retryTask(task);
        if (rt) queue.splice(Math.min(3, queue.length), 0, rt);
      }
    }
  } finally {
    document.body.classList.remove('in-session');
    hideKeybar();
    setDialectMode(false);
  }
  bar.style.width = '100%';
  return sum;
}
