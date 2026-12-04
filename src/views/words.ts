import { h } from '../ui/dom';
import { pageHead } from '../ui/widgets';
import { C } from '../core/content';
import { fold, normalize } from '../core/check';
import { store } from '../core/db';
import { wordRow } from './lesson';
import { attachKeybar } from '../ui/keybar';

export function wordsView(root: HTMLElement): void {
  root.append(pageHead('Wörter', { sub: `${C.words.length} Wörter · antippen zum Anhören` }));
  const input = h('input', { class: 'search', type: 'search', placeholder: 'Suchen (norwegisch oder deutsch) …' }) as HTMLInputElement;
  attachKeybar(input);
  const filterSel = h(
    'select',
    { class: 'select' },
    h('option', { value: 'all' }, 'Alle'),
    h('option', { value: 'learned' }, 'Begonnen'),
    h('option', { value: 'new' }, 'Noch nicht gelernt'),
    ...C.manifest.levels.filter((l) => l.lessons.length).map((l) => h('option', { value: `lv:${l.id}` }, `Niveau ${l.id}`)),
    ...(C.manifest.modules ?? []).map((m) => h('option', { value: `mod:${m.id}` }, m.title))
  ) as HTMLSelectElement;
  const list = h('div', { class: 'card word-list' });
  const count = h('div', { class: 'muted small' });
  root.append(h('div', { class: 'search-row' }, input, filterSel), count, list);

  const render = () => {
    const q = fold(normalize(input.value));
    const f = filterSel.value;
    const hits = C.words.filter((w) => {
      if (f === 'learned' && !store.cards.has(w.key)) return false;
      if (f === 'new' && store.cards.has(w.key)) return false;
      if (f.startsWith('lv:') && (w.level !== f.slice(3) || w.module)) return false;
      if (f.startsWith('mod:') && w.module !== f.slice(4)) return false;
      if (!q) return true;
      return [w.nb, w.de, w.en ?? '', ...(w.forms ?? [])].some((x) => fold(normalize(x)).includes(q));
    });
    count.textContent = `${hits.length} Treffer`;
    list.replaceChildren(...hits.slice(0, 200).map(wordRow));
    if (hits.length > 200) list.append(h('div', { class: 'muted small' }, 'Weitere Treffer: Suche verfeinern.'));
  };
  input.addEventListener('input', render);
  filterSel.addEventListener('change', render);
  render();
}
