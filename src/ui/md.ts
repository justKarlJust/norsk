// Mini-Markdown für Grammatik-Erklärungen:
// ## Überschrift, - Liste, | Tabelle |, > Tipp, **fett**, *kursiv*, [[norwegisch]] (antippbar),
// {{dialekt}} (antippbar, ohne Vorlesen)

import { esc, h } from './dom';
import { nbText } from './nbtext';

function inline(s: string): string {
  return esc(s)
    .replace(/\[\[(.+?)\]\]/g, (_, t) => `<span data-nb="${t}"></span>`)
    .replace(/\{\{(.+?)\}\}/g, (_, t) => `<span data-dia="${t}"></span>`)
    .replace(/\*\*(.+?)\*\*/g, '<b>$1</b>')
    .replace(/\*(.+?)\*/g, '<i>$1</i>');
}

const unesc = (t: string) => t.replace(/&amp;/g, '&').replace(/&#39;/g, "'").replace(/&quot;/g, '"');

function hydrate(el: HTMLElement): HTMLElement {
  el.querySelectorAll<HTMLElement>('span[data-nb]').forEach((sp) => {
    sp.replaceWith(nbText(unesc(sp.dataset.nb!), { cls: 'nb-inline', dialect: false }));
  });
  el.querySelectorAll<HTMLElement>('span[data-dia]').forEach((sp) => {
    sp.replaceWith(nbText(unesc(sp.dataset.dia!), { cls: 'nb-inline', dialect: true }));
  });
  return el;
}

export function renderMd(lines: string[]): HTMLElement {
  const root = h('div', { class: 'md' });
  let i = 0;
  const L = lines;
  while (i < L.length) {
    const line = L[i];
    if (!line.trim()) {
      i++;
      continue;
    }
    if (line.startsWith('## ')) {
      root.append(h('h4', { html: inline(line.slice(3)) }));
      i++;
    } else if (line.startsWith('> ')) {
      const parts: string[] = [];
      while (i < L.length && L[i].startsWith('> ')) parts.push(L[i++].slice(2));
      root.append(h('div', { class: 'tip', html: parts.map(inline).join('<br>') }));
    } else if (/^[-•] /.test(line)) {
      const ul = h('ul');
      while (i < L.length && /^[-•] /.test(L[i])) ul.append(h('li', { html: inline(L[i++].slice(2)) }));
      root.append(ul);
    } else if (line.startsWith('|')) {
      const rows: string[][] = [];
      while (i < L.length && L[i].startsWith('|')) {
        const r = L[i++];
        if (/^\|[\s:|-]+\|$/.test(r)) continue;
        rows.push(r.replace(/^\||\|$/g, '').split('|').map((c) => c.trim()));
      }
      const table = h('table');
      rows.forEach((r, ri) => {
        const tr = h('tr');
        r.forEach((c) => tr.append(h(ri === 0 ? 'th' : 'td', { html: inline(c) })));
        table.append(tr);
      });
      root.append(h('div', { class: 'table-wrap' }, table));
    } else {
      const parts: string[] = [];
      while (i < L.length && L[i].trim() && !/^(## |> |[-•] |\|)/.test(L[i])) parts.push(L[i++]);
      root.append(h('p', { html: parts.map(inline).join(' ') }));
    }
  }
  return hydrate(root);
}
