// Norwegischer Text, bei dem jedes Wort antippbar ist (Vorlesen + Kurzübersetzung).
// Langes Drücken = langsam.

import { h, svg } from './dom';
import { I } from './icons';
import { speak, stopSpeaking, tts } from '../core/tts';
import { lookup } from '../core/content';
import { lemmaDisplay } from '../core/words';

let pop: HTMLElement | null = null;
let popTimer = 0;

/** Dialektkontext (Bergensk/Nynorsk): kein Vorlesen, Nachschlagen in Dialektwörtern */
let dialectMode = false;
export function setDialectMode(on: boolean): void {
  dialectMode = on;
  tts.muted = on;
  if (on) stopSpeaking();
}

function closePop(): void {
  pop?.remove();
  pop = null;
  clearTimeout(popTimer);
}

function showPop(anchor: HTMLElement, token: string, dialect: boolean): void {
  closePop();
  const hits = lookup(token, dialect);
  if (!hits.length) return;
  const w = hits[0];
  pop = h(
    'div',
    { class: 'pop', role: 'tooltip' },
    h('b', null, lemmaDisplay(w)),
    ' ',
    h('span', null, w.de)
  );
  document.body.append(pop);
  const r = anchor.getBoundingClientRect();
  const pw = pop.offsetWidth;
  const left = Math.max(8, Math.min(window.innerWidth - pw - 8, r.left + r.width / 2 - pw / 2));
  pop.style.left = `${left}px`;
  pop.style.top = `${r.top + window.scrollY - pop.offsetHeight - 8}px`;
  if (r.top - pop.offsetHeight - 8 < 0) pop.style.top = `${r.bottom + window.scrollY + 8}px`;
  popTimer = window.setTimeout(closePop, 2600);
}

document.addEventListener('pointerdown', (e) => {
  if (pop && !(e.target as HTMLElement).closest('.tok')) closePop();
});

/** Tipp/Langdruck-Handler, der auf iOS zuverlässig ist */
export function pressable(el: HTMLElement, onTap: () => void, onLong?: () => void): void {
  let timer = 0;
  let long = false;
  let moved = false;
  el.addEventListener('pointerdown', () => {
    long = false;
    moved = false;
    if (onLong) timer = window.setTimeout(() => {
      long = true;
      onLong();
    }, 480);
  });
  el.addEventListener('pointermove', () => (moved = true));
  const end = () => clearTimeout(timer);
  el.addEventListener('pointerup', end);
  el.addEventListener('pointercancel', end);
  el.addEventListener('click', (e) => {
    e.preventDefault();
    if (!long && !moved) onTap();
  });
  el.addEventListener('contextmenu', (e) => e.preventDefault());
}

const TOKEN_RE = /([\p{L}\p{N}'’-]+)|([^\p{L}\p{N}'’-]+)/gu;

/** Satz als antippbare Wörter. dialect: nicht vorlesen, Dialektwörter nachschlagen */
export function nbText(text: string, opts: { cls?: string; tag?: 'span' | 'div' | 'p'; dialect?: boolean } = {}): HTMLElement {
  const dia = opts.dialect ?? dialectMode;
  const el = h(opts.tag ?? 'span', { class: `nb ${dia ? 'dia' : ''} ${opts.cls ?? ''}`, lang: dia ? 'nn' : 'nb' });
  for (const m of text.matchAll(TOKEN_RE)) {
    if (m[1]) {
      const tok = h('span', { class: 'tok' }, m[1]);
      const word = m[1];
      pressable(
        tok,
        () => {
          if (!dia) speak(word);
          showPop(tok, word, dia);
        },
        () => {
          if (!dia) speak(word, { slow: true });
        }
      );
      el.append(tok);
    } else {
      el.append(m[2]);
    }
  }
  return el;
}

/** Lautsprecher- und Langsam-Knopf für einen Satz (im Dialektkontext leer) */
export function speakButtons(text: string, opts: { big?: boolean; dialect?: boolean } = {}): HTMLElement {
  if (opts.dialect ?? dialectMode) return h('span', { class: 'speak-btns' });
  const b1 = h('button', { class: `icon-btn ${opts.big ? 'big' : ''}`, 'aria-label': 'Vorlesen' }, svg(I.speaker));
  const b2 = h('button', { class: `icon-btn ${opts.big ? 'big' : ''}`, 'aria-label': 'Langsam vorlesen' }, svg(I.slow));
  b1.addEventListener('click', () => speak(text));
  b2.addEventListener('click', () => speak(text, { slow: true }));
  return h('span', { class: 'speak-btns' }, b1, b2);
}

/** Satz mit Knöpfen in einer Zeile */
export function nbLine(text: string, opts: { cls?: string; big?: boolean; dialect?: boolean } = {}): HTMLElement {
  return h('div', { class: `nb-line ${opts.cls ?? ''}` }, nbText(text, { dialect: opts.dialect }), speakButtons(text, { big: opts.big, dialect: opts.dialect }));
}
