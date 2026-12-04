import type { Exercise, ExType, Task, Ctx, Result } from '../session/types';
import { C } from '../core/content';
import { h } from '../ui/dom';
import { renderMd } from '../ui/md';
import { actions } from './common';
import { flashDeNb, flashNbDe, gapWord, genus, intro, listenMc, mcDeNb, mcNbDe, typeDeNb } from './word';
import { bricks, dictation, gapSent, listenMcS, mcS } from './sentence';
import { shadow } from './speak';
import { read } from './read';

async function grammar(t: Task, ctx: Ctx): Promise<Result> {
  const l = C.lessonById.get(t.lessonId ?? '');
  if (l) {
    ctx.body.append(h('div', { class: 'badge gram' }, 'Grammatik'));
    for (const g of l.grammar) ctx.body.append(h('section', { class: 'gram-card' }, h('h3', null, g.title), renderMd(g.md)));
  }
  await new Promise<void>((resolve) => actions(ctx.foot, h('button', { class: 'btn primary wide', onclick: () => resolve() }, 'Verstanden')));
  return { grade: null, ok: null, skill: null };
}

export const EXERCISES: Record<ExType, Exercise> = {
  grammar,
  intro,
  'mc-nb-de': mcNbDe,
  'mc-de-nb': mcDeNb,
  'listen-mc': listenMc,
  'flash-nb-de': flashNbDe,
  'flash-de-nb': flashDeNb,
  genus,
  'type-de-nb': typeDeNb,
  'gap-word': gapWord,
  'mc-s': mcS,
  'listen-mc-s': listenMcS,
  bricks,
  'gap-sent': gapSent,
  dictation,
  shadow,
  read
};
