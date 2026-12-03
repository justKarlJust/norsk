import { h, svg } from './dom';
import { I } from './icons';

export function ring(pct: number, center: Node | string, size = 112): HTMLElement {
  const r = 46;
  const c = 2 * Math.PI * r;
  const p = Math.max(0, Math.min(1, pct));
  const wrap = h('div', { class: 'ring', style: `width:${size}px;height:${size}px` });
  wrap.innerHTML = `<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="${r}" class="ring-bg"/><circle cx="50" cy="50" r="${r}" class="ring-fg" stroke-dasharray="${c}" stroke-dashoffset="${c * (1 - p)}"/></svg>`;
  wrap.append(h('div', { class: 'ring-center' }, center));
  return wrap;
}

export function bar(pct: number, cls = ''): HTMLElement {
  return h('div', { class: `bar ${cls}` }, h('div', { class: 'bar-fill', style: `width:${Math.round(Math.max(0, Math.min(1, pct)) * 100)}%` }));
}

export function pageHead(title: string, opts: { back?: string; sub?: string } = {}): HTMLElement {
  return h(
    'header',
    { class: 'page-head' },
    opts.back ? h('a', { class: 'icon-btn back', href: opts.back, 'aria-label': 'Zurück' }, svg(I.back)) : null,
    h('div', null, h('h1', null, title), opts.sub ? h('div', { class: 'sub' }, opts.sub) : null)
  );
}

export function card(...children: (Node | string | null | false)[]): HTMLElement {
  return h('section', { class: 'card' }, ...children);
}

export function toggle(label: string, value: boolean, onChange: (v: boolean) => void, desc?: string): HTMLElement {
  const input = h('input', { type: 'checkbox', checked: value, class: 'switch' }) as HTMLInputElement;
  input.addEventListener('change', () => onChange(input.checked));
  return h(
    'label',
    { class: 'setting' },
    h('div', { class: 'setting-text' }, h('div', null, label), desc ? h('div', { class: 'muted small' }, desc) : null),
    input
  );
}

export function select<T extends string | number>(
  label: string,
  options: { value: T; label: string }[],
  value: T,
  onChange: (v: T) => void
): HTMLElement {
  const sel = h('select', { class: 'select' }) as HTMLSelectElement;
  for (const o of options) sel.append(h('option', { value: String(o.value), selected: o.value === value }, o.label));
  sel.addEventListener('change', () => {
    const o = options.find((x) => String(x.value) === sel.value);
    if (o) onChange(o.value);
  });
  return h('label', { class: 'setting' }, h('div', { class: 'setting-text' }, label), sel);
}
