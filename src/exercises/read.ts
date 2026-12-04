// Lesetext: Text lesen (Wörter antippbar, Absätze vorlesbar, Übersetzung aufklappbar),
// danach Verständnisfragen. Zählt für die Fertigkeit „Lesen“.

import type { TextRaw } from '../types';
import type { Ctx, Result, Task } from '../session/types';
import { C } from '../core/content';
import { h } from '../ui/dom';
import { nbText, speakButtons } from '../ui/nbtext';
import { shuffle } from '../core/util';
import { actions, choices, feedback, prompt } from './common';

/** Text mit Übersetzungsschalter (auch in der Lektionsansicht) */
export function textCard(t: TextRaw, dialect?: boolean): HTMLElement {
  const des: HTMLElement[] = [];
  const paras = t.nb.map((p, i) => {
    const de = h('div', { class: 'read-de', hidden: true }, t.de[i] ?? '');
    des.push(de);
    return h('div', { class: 'read-p' }, h('div', { class: 'read-row' }, nbText(p, { tag: 'p', dialect }), speakButtons(p, { dialect })), de);
  });
  let shown = false;
  const toggle = h('button', { class: 'btn ghost small' }, 'Übersetzung zeigen');
  toggle.addEventListener('click', () => {
    shown = !shown;
    des.forEach((d) => (d.hidden = !shown));
    toggle.textContent = shown ? 'Übersetzung ausblenden' : 'Übersetzung zeigen';
  });
  return h('div', { class: 'reading' }, h('h3', { class: 'read-title' }, nbText(t.title, { dialect })), ...paras, t.de.length ? toggle : null);
}

export async function read(task: Task, ctx: Ctx): Promise<Result> {
  const l = C.lessonById.get(task.lessonId ?? '');
  const t = l?.text;
  if (!t) return { grade: null, ok: null, skill: null };
  const dialect = !!l?.dialect;

  ctx.body.append(
    h('div', { class: 'badge read' }, 'Lesetext'),
    h('div', { class: 'muted small' }, 'Lies den Text. Tippe auf Wörter, die du nicht kennst – danach kommen Fragen.'),
    textCard(t, dialect)
  );
  await new Promise<void>((resolve) =>
    actions(ctx.foot, h('button', { class: 'btn primary wide', onclick: () => resolve() }, t.q.length ? 'Zu den Fragen' : 'Fertig'))
  );
  if (!t.q.length) return { grade: null, ok: null, skill: 'lesen' };

  let right = 0;
  for (let i = 0; i < t.q.length; i++) {
    const q = t.q[i];
    ctx.body.replaceChildren();
    ctx.foot.replaceChildren();
    ctx.body.parentElement!.scrollTop = 0;
    ctx.body.append(prompt(`Frage ${i + 1} von ${t.q.length}`, nbText(q.q, { cls: 'prompt-sentence', dialect })));
    const opts = shuffle(q.a.map((a, j) => ({ label: nbText(a, { dialect }), correct: j === 0 })));
    const back = h('details', { class: 'read-back' }, h('summary', null, 'Text nochmal ansehen'), textCard(t, dialect));
    const pick = choices(ctx.body, opts);
    ctx.body.append(back);
    const r = await pick;
    if (r.correct) right++;
    await feedback(ctx.foot, { verdict: r.correct ? 'correct' : 'wrong', nb: r.correct ? undefined : q.a[0], auto: r.correct, audio: false });
  }
  const ok = right / t.q.length;
  return { grade: null, ok, skill: 'lesen' };
}
