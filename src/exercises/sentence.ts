import type { Sentence } from '../types';
import type { Ctx, Result, Task } from '../session/types';
import { h } from '../ui/dom';
import { nbLine } from '../ui/nbtext';
import { speak } from '../core/tts';
import { checkAnswer, diffWords, normalize } from '../core/check';
import { lookup } from '../core/content';
import { pick, shuffle } from '../core/util';
import { sentenceDistractors, tokenDistractors, tokenize } from '../session/distractors';
import { actions, bigPlay, choices, feedback, gradeFor, okFor, prompt, warnCheck } from './common';
import { typeInput } from './word';

const S = (t: Task) => t.item as Sentence;

// ---------- Satz verstehen (lesen / hören) ----------
async function mcSentence(t: Task, ctx: Ctx, listen: boolean): Promise<Result> {
  const s = S(t);
  const opts = shuffle([s, ...sentenceDistractors(s, 3)]).map((x) => ({ label: x.de, correct: x === s }));
  if (listen) {
    ctx.body.append(prompt('Hör zu: Was bedeutet der Satz?', bigPlay(s.nb)));
    if (ctx.audio) speak(s.nb);
  } else {
    ctx.body.append(prompt('Was bedeutet der Satz?', nbLine(s.nb, { cls: 'prompt-sentence', big: true }), warnCheck(s.check)));
    if (ctx.audio && ctx.autoplay) speak(s.nb);
  }
  ctx.foot.replaceChildren();
  const r = await choices(ctx.body, opts);
  const v = r.correct ? 'correct' : 'wrong';
  await feedback(ctx.foot, {
    verdict: v,
    nb: listen || !r.correct ? s.nb : undefined,
    de: r.correct ? undefined : s.de,
    auto: r.correct && !listen,
    audio: ctx.audio
  });
  return { grade: gradeFor(v), ok: okFor(v), skill: listen ? 'hoeren' : 'lesen' };
}

export const mcS = (t: Task, c: Ctx) => mcSentence(t, c, false);
export const listenMcS = (t: Task, c: Ctx) => mcSentence(t, c, true);

// ---------- Satz aus Bausteinen ----------
export async function bricks(t: Task, ctx: Ctx): Promise<Result> {
  const s = S(t);
  const tokens = tokenize(s.nb);
  const extra = t.hard ? tokenDistractors(s, 2) : [];
  const pool = shuffle([...tokens, ...extra]).map((w, i) => ({ w, i }));
  const placed: { w: string; i: number }[] = [];

  ctx.body.append(prompt('Bilde den Satz:', h('div', { class: 'prompt-big de sm' }, s.de)));
  const answer = h('div', { class: 'brick-answer', 'aria-label': 'Deine Antwort' });
  const poolEl = h('div', { class: 'brick-pool' });
  ctx.body.append(answer, poolEl);

  const check = h('button', { class: 'btn primary', disabled: true }, 'Prüfen');
  const render = () => {
    answer.replaceChildren(
      ...placed.map((p) => {
        const b = h('button', { class: 'brick placed nb' }, p.w);
        b.addEventListener('click', () => {
          placed.splice(placed.indexOf(p), 1);
          render();
        });
        return b;
      })
    );
    poolEl.replaceChildren(
      ...pool.map((p) => {
        const used = placed.includes(p);
        const b = h('button', { class: `brick nb ${used ? 'used' : ''}`, disabled: used }, p.w);
        b.addEventListener('click', () => {
          placed.push(p);
          if (ctx.audio) speak(p.w);
          render();
        });
        return b;
      })
    );
    check.disabled = placed.length === 0;
  };
  render();

  const built = await new Promise<string>((resolve) => {
    check.addEventListener('click', () => resolve(placed.map((p) => p.w).join(' ')));
    actions(ctx.foot, h('button', { class: 'btn ghost', onclick: () => resolve('') }, 'Weiß nicht'), check);
  });
  const ok = [s.nb, ...(s.alt ?? [])].some((x) => normalize(x) === normalize(built));
  const v = ok ? 'correct' : 'wrong';
  await feedback(ctx.foot, { verdict: v, nb: s.nb, say: s.nb, audio: ctx.audio });
  return { grade: gradeFor(v), ok: okFor(v), skill: 'schreiben' };
}

// ---------- Lückentext im Satz ----------
const strip = (t: string) => t.replace(/^[«"“„(]+|[.,!?;:»"”)…]+$/g, '');

function chooseGap(s: Sentence): number {
  const tokens = s.nb.split(/\s+/).map(strip);
  if (s.gap) {
    const i = tokens.findIndex((t) => normalize(t) === normalize(s.gap!));
    if (i >= 0) return i;
  }
  const known = tokens.map((t, i) => ({ t, i })).filter(({ t }) => t.length >= 3 && lookup(t).length);
  const cands = known.length ? known : tokens.map((t, i) => ({ t, i })).filter(({ t }) => t.length >= 2);
  return (cands.length ? pick(cands) : { i: 0 }).i;
}

export async function gapSent(t: Task, ctx: Ctx): Promise<Result> {
  const s = S(t);
  const raw = s.nb.split(/\s+/);
  const gi = chooseGap(s);
  const target = strip(raw[gi]);
  const el = h('div', { class: 'gap-sentence nb', lang: 'nb' });
  raw.forEach((tok, i) => {
    if (i) el.append(' ');
    if (i === gi) {
      const lead = tok.match(/^[«"“„(]+/)?.[0] ?? '';
      const trail = tok.match(/[.,!?;:»"”)…]+$/)?.[0] ?? '';
      el.append(lead, h('span', { class: 'blank' }, '_____'), trail);
    } else el.append(tok);
  });
  ctx.body.append(prompt('Ergänze die Lücke:', el, h('div', { class: 'muted' }, s.de)));
  const input = await typeInput(ctx, 'fehlendes Wort …');
  const r = input === null ? { verdict: 'wrong' as const, expected: target } : checkAnswer(input, [target]);
  await feedback(ctx.foot, {
    verdict: r.verdict,
    nb: s.nb,
    hint: r.verdict === 'correct' ? undefined : `Gesucht: ${target}`,
    say: s.nb,
    audio: ctx.audio
  });
  return { grade: gradeFor(r.verdict), ok: okFor(r.verdict), skill: 'schreiben' };
}

// ---------- Diktat ----------
export async function dictation(t: Task, ctx: Ctx): Promise<Result> {
  const s = S(t);
  ctx.body.append(prompt('Diktat: Hör zu und schreib den Satz.', bigPlay(s.nb)));
  if (ctx.audio) setTimeout(() => speak(s.nb), 250);
  const input = await typeInput(ctx, 'Was hörst du?');
  const r = input === null ? { verdict: 'wrong' as const, expected: s.nb } : checkAnswer(input, [s.nb, ...(s.alt ?? [])]);
  const diff =
    input && r.verdict !== 'correct'
      ? h(
          'div',
          { class: 'diff nb' },
          ...diffWords(input, r.expected).flatMap((d, i) => [i ? ' ' : '', h('span', { class: d.ok ? 'd-ok' : 'd-bad' }, d.w)])
        )
      : null;
  await feedback(ctx.foot, {
    verdict: r.verdict,
    nb: diff ? undefined : s.nb,
    de: s.de,
    hint: r.hint,
    extra: diff ? h('div', null, diff, h('div', { class: 'your' }, 'Deine Antwort: ', input ?? '')) : null,
    audio: ctx.audio
  });
  return { grade: gradeFor(r.verdict), ok: okFor(r.verdict), skill: 'hoeren' };
}
