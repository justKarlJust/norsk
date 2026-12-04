import { Rating, type Grade } from 'ts-fsrs';
import type { Word } from '../types';
import type { Ctx, Result, Task } from '../session/types';
import { h } from '../ui/dom';
import { nbLine, nbText, speakButtons } from '../ui/nbtext';
import { attachKeybar } from '../ui/keybar';
import { speak } from '../core/tts';
import { checkAnswer, normalize } from '../core/check';
import {
  ARTICLE,
  POS_LABEL,
  checkWord,
  femNote,
  findFormInSentence,
  formsLine,
  lemmaDisplay,
  mascAlt
} from '../core/words';
import { shuffle } from '../core/util';
import { wordDistractors } from '../session/distractors';
import { actions, bigPlay, choices, feedback, gradeFor, okFor, prompt, warnCheck } from './common';

const W = (t: Task) => t.item as Word;

function wordCard(w: Word, opts: { showDe?: boolean } = {}): HTMLElement {
  const dialect = !!w.dialect;
  return h(
    'div',
    { class: 'word-card' },
    h('div', { class: 'word-pos' }, POS_LABEL[w.pos], w.g && !w.plOnly ? ` · ${w.g === 'm' ? 'maskulin' : w.g === 'f' ? 'feminin' : 'neutrum'}` : ''),
    h('div', { class: 'word-main' }, nbText(lemmaDisplay(w), { cls: 'word-big', dialect }), speakButtons(lemmaDisplay(w), { dialect })),
    w.forms?.length ? h('div', { class: 'word-forms' }, nbText(formsLine(w), { dialect })) : null,
    femNote(w) ? h('div', { class: 'word-fem' }, femNote(w)) : null,
    opts.showDe !== false
      ? h('div', { class: 'word-de' }, w.de, w.en ? h('span', { class: 'word-en' }, ` · engl. ${w.en}`) : null)
      : null,
    h('div', { class: 'word-ex' }, nbLine(w.ex[0], { dialect }), h('div', { class: 'de-small' }, w.ex[1])),
    w.note ? h('div', { class: 'tip' }, w.note) : null,
    warnCheck(w.check)
  );
}

export { wordCard };

// ---------- Neues Wort ----------
export async function intro(t: Task, ctx: Ctx): Promise<Result> {
  const w = W(t);
  ctx.body.append(h('div', { class: 'badge new' }, 'Neues Wort'), wordCard(w));
  if (ctx.audio && ctx.autoplay) speak(lemmaDisplay(w));
  await new Promise<void>((resolve) => {
    const b = h('button', { class: 'btn primary wide', onclick: () => resolve() }, 'Weiter');
    actions(ctx.foot, b);
    b.focus();
  });
  return { grade: null, ok: null, skill: null };
}

// ---------- Multiple Choice ----------
async function mc(t: Task, ctx: Ctx, mode: 'nb-de' | 'de-nb' | 'listen'): Promise<Result> {
  const w = W(t);
  const dis = wordDistractors(w, 3, mode === 'de-nb' ? 'nb' : 'de');
  const opts = shuffle([w, ...dis]).map((x) => ({
    label: mode === 'de-nb' ? h('span', { class: 'nb', lang: 'nb' }, lemmaDisplay(x)) : x.de,
    correct: x === w
  }));
  if (mode === 'nb-de') {
    ctx.body.append(prompt('Was bedeutet …?', h('div', { class: 'prompt-big' }, nbText(lemmaDisplay(w)), speakButtons(lemmaDisplay(w)))));
    if (ctx.audio && ctx.autoplay) speak(lemmaDisplay(w));
  } else if (mode === 'de-nb') {
    ctx.body.append(
      prompt('Wie heißt das auf Norwegisch?', h('div', { class: 'prompt-big de' }, w.de), w.en ? h('div', { class: 'muted' }, `engl. ${w.en}`) : null)
    );
  } else {
    ctx.body.append(prompt('Hör zu: Was bedeutet das Wort?', bigPlay(lemmaDisplay(w))));
    if (ctx.audio) speak(lemmaDisplay(w));
  }
  ctx.foot.replaceChildren();
  const r = await choices(ctx.body, opts);
  const v = r.correct ? 'correct' : 'wrong';
  await feedback(ctx.foot, {
    verdict: v,
    nb: r.correct && mode === 'nb-de' ? undefined : formsLine(w),
    de: r.correct && mode === 'nb-de' ? undefined : w.de,
    auto: r.correct,
    say: mode === 'de-nb' ? lemmaDisplay(w) : null,
    audio: ctx.audio
  });
  return { grade: gradeFor(v), ok: okFor(v), skill: mode === 'listen' ? 'hoeren' : 'lesen' };
}

export const mcNbDe = (t: Task, c: Ctx) => mc(t, c, 'nb-de');
export const mcDeNb = (t: Task, c: Ctx) => mc(t, c, 'de-nb');
export const listenMc = (t: Task, c: Ctx) => mc(t, c, 'listen');

// ---------- Karteikarte ----------
async function flash(t: Task, ctx: Ctx, dir: 'nb-de' | 'de-nb'): Promise<Result> {
  const w = W(t);
  const front =
    dir === 'nb-de'
      ? h('div', { class: 'prompt-big' }, nbText(lemmaDisplay(w)), speakButtons(lemmaDisplay(w)))
      : h('div', { class: 'prompt-big de' }, w.de);
  ctx.body.append(
    prompt(dir === 'nb-de' ? 'Karteikarte: Was bedeutet das?' : 'Karteikarte: Wie heißt das auf Norwegisch?', front)
  );
  if (dir === 'nb-de' && ctx.audio && ctx.autoplay) speak(lemmaDisplay(w));

  await new Promise<void>((resolve) => {
    const b = h('button', { class: 'btn primary wide', onclick: () => resolve() }, 'Aufdecken');
    actions(ctx.foot, b);
  });
  ctx.body.append(h('div', { class: 'flip' }, wordCard(w)));
  if (dir === 'de-nb' && ctx.audio) speak(lemmaDisplay(w));

  const grade = await new Promise<Grade>((resolve) => {
    const mk = (label: string, g: Grade, cls: string) => h('button', { class: `btn rate ${cls}`, onclick: () => resolve(g) }, label);
    ctx.foot.replaceChildren(
      h('div', { class: 'rate-hint muted' }, 'Wie gut wusstest du es?'),
      h(
        'div',
        { class: 'actions four' },
        mk('Nochmal', Rating.Again, 'r-again'),
        mk('Schwer', Rating.Hard, 'r-hard'),
        mk('Gut', Rating.Good, 'r-good'),
        mk('Leicht', Rating.Easy, 'r-easy')
      )
    );
  });
  const ok = grade === Rating.Again ? 0 : grade === Rating.Hard ? 0.5 : 1;
  return { grade, ok, skill: dir === 'nb-de' ? 'lesen' : 'schreiben' };
}

export const flashNbDe = (t: Task, c: Ctx) => flash(t, c, 'nb-de');
export const flashDeNb = (t: Task, c: Ctx) => flash(t, c, 'de-nb');

// ---------- Genus ----------
export async function genus(t: Task, ctx: Ctx): Promise<Result> {
  const w = W(t);
  ctx.body.append(
    prompt('Welcher Artikel?', h('div', { class: 'prompt-big' }, h('span', { class: 'blank' }, '___'), ' ', nbText(w.nb)), h('div', { class: 'muted' }, w.de))
  );
  ctx.foot.replaceChildren();
  const arts: ('m' | 'f' | 'n')[] = ['m', 'f', 'n'];
  const r = await choices(
    ctx.body,
    arts.map((g) => ({
      label: h('span', { class: 'nb' }, ARTICLE[g]),
      correct: g === w.g || (w.g === 'f' && g === 'm'),
      cls: 'inline'
    }))
  );
  const v = r.correct ? 'correct' : 'wrong';
  await feedback(ctx.foot, {
    verdict: v,
    nb: formsLine(w),
    hint: w.g === 'f' ? 'Feminin: „ei“ – im Bokmål ist „en“ immer auch richtig.' : undefined,
    auto: r.correct && w.g !== 'f',
    say: lemmaDisplay(w),
    audio: ctx.audio
  });
  return { grade: gradeFor(v), ok: okFor(v), skill: 'schreiben' };
}

// ---------- Tippen (de → nb) ----------
function typeInput(ctx: Ctx, placeholder: string): Promise<string | null> {
  return new Promise((resolve) => {
    const input = h('input', { class: 'answer', type: 'text', placeholder, enterkeyhint: 'done' }) as HTMLInputElement;
    const submit = () => resolve(input.value);
    attachKeybar(input, { label: 'Prüfen', run: () => input.value.trim() && submit() });
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        if (input.value.trim()) submit();
      }
    });
    ctx.body.append(h('div', { class: 'answer-wrap' }, input));
    const check = h('button', { class: 'btn primary', onclick: () => input.value.trim() && submit() }, 'Prüfen');
    const skip = h('button', { class: 'btn ghost', onclick: () => resolve(null) }, 'Weiß nicht');
    actions(ctx.foot, skip, check);
    setTimeout(() => input.focus(), 50);
  });
}

export { typeInput };

export async function typeDeNb(t: Task, ctx: Ctx): Promise<Result> {
  const w = W(t);
  const hint = w.pos === 'subst' ? 'Substantiv – mit Artikel (en/ei/et)' : w.pos === 'verb' ? 'Verb – Infinitiv' : POS_LABEL[w.pos];
  ctx.body.append(
    prompt('Schreib auf Norwegisch:', h('div', { class: 'prompt-big de' }, w.de), h('div', { class: 'muted' }, hint, w.en ? ` · engl. ${w.en}` : ''))
  );
  const input = await typeInput(ctx, 'Norwegisch …');
  const r = input === null ? { verdict: 'wrong' as const, expected: lemmaDisplay(w), hint: undefined } : checkWord(input, w);
  await feedback(ctx.foot, {
    verdict: r.verdict,
    nb: formsLine(w),
    hint: r.hint,
    say: lemmaDisplay(w),
    audio: ctx.audio,
    extra: input && r.verdict !== 'correct' ? h('div', { class: 'your' }, 'Deine Antwort: ', h('s', null, input)) : null
  });
  return { grade: gradeFor(r.verdict), ok: okFor(r.verdict), skill: 'schreiben' };
}

// ---------- Lückentext mit dem Beispielsatz ----------
export async function gapWord(t: Task, ctx: Ctx): Promise<Result> {
  const w = W(t);
  const found = findFormInSentence(w, w.ex[0]);
  if (!found) return typeDeNb(t, ctx);
  const tokens = w.ex[0].split(/\s+/);
  const sentence = h('div', { class: 'gap-sentence nb', lang: 'nb' });
  tokens.forEach((tok, i) => {
    if (i) sentence.append(' ');
    if (i === found.index) {
      const trail = tok.match(/[.,!?;:»"”)…]+$/)?.[0] ?? '';
      sentence.append(h('span', { class: 'blank' }, '_____'), trail);
    } else sentence.append(tok);
  });
  ctx.body.append(
    prompt(
      'Setze das fehlende Wort ein:',
      sentence,
      h('div', { class: 'muted' }, w.ex[1]),
      normalize(found.token) === normalize(w.nb)
        ? h('div', { class: 'gap-hint' }, `Gesucht: ${w.de}`)
        : h('div', { class: 'gap-hint' }, 'Grundform: ', h('b', { class: 'nb' }, lemmaDisplay(w)), ` (${w.de}) – welche Form passt?`)
    )
  );
  const accepted = [found.token];
  if (w.g === 'f' && w.forms?.[0] && found.token.toLowerCase() === w.forms[0].toLowerCase()) {
    const a = mascAlt(w.forms[0]);
    if (a) accepted.push(a);
  }
  const input = await typeInput(ctx, 'Form …');
  const r = input === null ? { verdict: 'wrong' as const, expected: found.token } : checkAnswer(input, accepted);
  await feedback(ctx.foot, {
    verdict: r.verdict,
    nb: w.ex[0],
    hint: r.verdict === 'correct' ? undefined : `Gesucht: ${found.token}`,
    say: w.ex[0],
    audio: ctx.audio
  });
  return { grade: gradeFor(r.verdict), ok: okFor(r.verdict), skill: 'schreiben' };
}

