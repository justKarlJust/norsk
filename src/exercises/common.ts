import { Rating, type Grade } from 'ts-fsrs';
import type { Verdict } from '../core/check';
import { clear, h, svg } from '../ui/dom';
import { I } from '../ui/icons';
import { nbLine } from '../ui/nbtext';
import { speak } from '../core/tts';
import { hideKeybar } from '../ui/keybar';

export const gradeFor = (v: Verdict): Grade =>
  v === 'correct' ? Rating.Good : v === 'almost' ? Rating.Hard : Rating.Again;
export const okFor = (v: Verdict): number => (v === 'correct' ? 1 : v === 'almost' ? 0.5 : 0);

const TITLES: Record<Verdict, string[]> = {
  correct: ['Richtig!', 'Bra!', 'Flott!', 'Supert!', 'Riktig!'],
  almost: ['Fast richtig', 'Nesten!'],
  wrong: ['Leider falsch', 'Nicht ganz']
};

export function prompt(label: string, ...content: (Node | string | null | false)[]): HTMLElement {
  return h('div', { class: 'ex-prompt' }, h('div', { class: 'ex-label' }, label), ...content);
}

/** Rückmeldung unten einblenden; resolved bei „Weiter“ (oder automatisch) */
export function feedback(
  foot: HTMLElement,
  o: {
    verdict: Verdict;
    nb?: string;
    de?: string;
    hint?: string;
    extra?: Node | null;
    auto?: boolean;
    say?: string | null;
    audio: boolean;
  }
): Promise<void> {
  hideKeybar();
  (document.activeElement as HTMLElement | null)?.blur?.();
  clear(foot);
  const titles = TITLES[o.verdict];
  const title = titles[Math.floor(Math.random() * titles.length)];
  return new Promise((resolve) => {
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      document.removeEventListener('keydown', onKey);
      resolve();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        finish();
      }
    };
    const panel = h(
      'div',
      { class: `fb fb-${o.verdict}` },
      h('div', { class: 'fb-title' }, svg(o.verdict === 'wrong' ? I.close : I.check), title),
      o.hint ? h('div', { class: 'fb-hint' }, o.hint) : null,
      o.nb ? nbLine(o.nb, { cls: 'fb-answer' }) : null,
      o.de ? h('div', { class: 'fb-de' }, o.de) : null,
      o.extra ?? null,
      o.auto ? null : h('button', { class: 'btn primary wide', onclick: finish }, 'Weiter')
    );
    foot.append(panel);
    if (o.audio && o.say) speak(o.say);
    if (o.auto) setTimeout(finish, 900);
    else setTimeout(() => document.addEventListener('keydown', onKey), 50);
  });
}

/** Multiple-Choice-Liste; resolved mit dem Index der gewählten Option */
export function choices(
  body: HTMLElement,
  options: { label: Node | string; correct: boolean; cls?: string }[]
): Promise<{ index: number; correct: boolean }> {
  return new Promise((resolve) => {
    const list = h('div', { class: 'choices' });
    const btns = options.map((o, i) => {
      const b = h('button', { class: `choice ${o.cls ?? ''}` }, h('span', { class: 'choice-n' }, String(i + 1)), o.label);
      b.addEventListener('click', () => pickIdx(i));
      return b;
    });
    let picked = false;
    const pickIdx = (i: number) => {
      if (picked) return;
      picked = true;
      document.removeEventListener('keydown', onKey);
      btns.forEach((b, j) => {
        b.disabled = true;
        if (options[j].correct) b.classList.add('is-correct');
        else if (j === i) b.classList.add('is-wrong');
      });
      resolve({ index: i, correct: options[i].correct });
    };
    const onKey = (e: KeyboardEvent) => {
      const n = Number(e.key);
      if (n >= 1 && n <= options.length) pickIdx(n - 1);
    };
    document.addEventListener('keydown', onKey);
    list.append(...btns);
    body.append(list);
  });
}

/** Footer mit Aktionsknöpfen */
export function actions(foot: HTMLElement, ...buttons: HTMLElement[]): void {
  clear(foot);
  foot.append(h('div', { class: 'actions' }, ...buttons));
}

export function bigPlay(text: string): HTMLElement {
  const b = h('button', { class: 'play-big', 'aria-label': 'Abspielen' }, svg(I.speaker));
  const s = h('button', { class: 'icon-btn', 'aria-label': 'Langsam' }, svg(I.slow));
  b.addEventListener('click', () => speak(text));
  s.addEventListener('click', () => speak(text, { slow: true }));
  return h('div', { class: 'play-wrap' }, b, s);
}

export function warnCheck(flag?: boolean): HTMLElement | null {
  return flag
    ? h('div', { class: 'check-warn' }, svg(I.warn), 'Noch nicht sicher verifiziert – bei Zweifel ordbokene.no prüfen.')
    : null;
}

export { nbLine };
