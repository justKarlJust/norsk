// Leiste mit æ ø å direkt über der iOS-Tastatur (folgt dem visualViewport).

import { h } from './dom';

let bar: HTMLElement | null = null;
let actionBtn: HTMLButtonElement | null = null;
let target: HTMLInputElement | HTMLTextAreaElement | null = null;
let shift = false;
const actions = new WeakMap<HTMLElement, { label: string; run: () => void }>();

function insert(ch: string): void {
  const el = target;
  if (!el) return;
  const c = shift ? ch.toUpperCase() : ch;
  const start = el.selectionStart ?? el.value.length;
  const end = el.selectionEnd ?? el.value.length;
  el.setRangeText(c, start, end, 'end');
  el.dispatchEvent(new Event('input', { bubbles: true }));
  if (shift) toggleShift();
}

function toggleShift(): void {
  shift = !shift;
  bar?.classList.toggle('shift', shift);
  bar?.querySelectorAll<HTMLElement>('.k-ch').forEach((b) => {
    b.textContent = shift ? b.dataset.ch!.toUpperCase() : b.dataset.ch!;
  });
}

function key(label: string, onPress: () => void, cls = ''): HTMLElement {
  const b = h('button', { class: `k ${cls}`, type: 'button', tabindex: '-1' }, label);
  // pointerdown + preventDefault: Fokus (und Tastatur) bleiben im Eingabefeld
  b.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    onPress();
  });
  b.addEventListener('mousedown', (e) => e.preventDefault());
  return b;
}

function ensureBar(): HTMLElement {
  if (bar) return bar;
  const chars = ['æ', 'ø', 'å'].map((c) => {
    const b = key(c, () => insert(c), 'k-ch');
    b.dataset.ch = c;
    return b;
  });
  actionBtn = h('button', { class: 'k k-action', type: 'button', tabindex: '-1' }, 'OK') as HTMLButtonElement;
  actionBtn.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    if (target) actions.get(target)?.run();
  });
  actionBtn.addEventListener('mousedown', (e) => e.preventDefault());
  bar = h('div', { class: 'keybar', 'aria-hidden': 'true' }, key('⇧', toggleShift, 'k-shift'), ...chars, actionBtn);
  document.body.append(bar);
  const vv = window.visualViewport;
  const place = () => {
    if (!bar) return;
    if (vv) {
      const offset = window.innerHeight - (vv.height + vv.offsetTop);
      bar.style.transform = `translateY(${-Math.max(0, offset)}px)`;
    }
  };
  vv?.addEventListener('resize', place);
  vv?.addEventListener('scroll', place);
  place();
  return bar;
}

/** Eingabefeld mit der æøå-Leiste verbinden */
export function attachKeybar(
  el: HTMLInputElement | HTMLTextAreaElement,
  action?: { label: string; run: () => void }
): void {
  if (action) actions.set(el, action);
  el.setAttribute('autocapitalize', 'off');
  el.setAttribute('autocorrect', 'off');
  el.setAttribute('autocomplete', 'off');
  el.setAttribute('spellcheck', 'false');
  el.setAttribute('lang', 'nb');
  el.addEventListener('focus', () => {
    target = el;
    const b = ensureBar();
    const a = actions.get(el);
    actionBtn!.textContent = a?.label ?? '';
    actionBtn!.classList.toggle('hidden', !a);
    b.classList.add('show');
    document.body.classList.add('keybar-open');
    window.visualViewport?.dispatchEvent(new Event('resize'));
  });
  el.addEventListener('blur', () => {
    setTimeout(() => {
      if (document.activeElement !== el && target === el) {
        target = null;
        bar?.classList.remove('show');
        document.body.classList.remove('keybar-open');
      }
    }, 120);
  });
}

export function hideKeybar(): void {
  target = null;
  bar?.classList.remove('show');
  document.body.classList.remove('keybar-open');
}
