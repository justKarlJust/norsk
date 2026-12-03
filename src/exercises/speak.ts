// Nachsprechen (Shadowing): Original hören → aufnehmen → vergleichen.

import type { Sentence } from '../types';
import type { Ctx, Result, Task } from '../session/types';
import { h, svg } from '../ui/dom';
import { I } from '../ui/icons';
import { nbLine } from '../ui/nbtext';
import { speak, stopSpeaking } from '../core/tts';
import { Recorder, recognitionSupported, recognizeOnce, recorderSupported } from '../core/recorder';
import { checkAnswer } from '../core/check';
import { store } from '../core/db';
import { actions, prompt } from './common';
import { sleep } from '../core/util';

export async function shadow(t: Task, ctx: Ctx): Promise<Result> {
  const s = t.item as Sentence;
  const rec = new Recorder();
  let recorded = false;
  const status = h('div', { class: 'shadow-status muted' }, 'Hör dir das Original an und sprich dann nach.');

  const bOrig = h('button', { class: 'btn sh' }, svg(I.play), 'Original');
  const bRec = h('button', { class: 'btn sh rec' }, svg(I.mic), 'Aufnehmen');
  const bMe = h('button', { class: 'btn sh', disabled: true }, svg(I.play), 'Ich');
  const bBoth = h('button', { class: 'btn sh', disabled: true }, svg(I.repeat), 'Beide');
  const bRecog = h('button', { class: 'btn sh ghost' }, 'Erkennen');
  const recogOut = h('div', { class: 'recog' });

  bOrig.addEventListener('click', () => speak(s.nb));
  bMe.addEventListener('click', () => rec.play());
  bBoth.addEventListener('click', async () => {
    await speak(s.nb);
    await sleep(350);
    await rec.play();
  });

  let autoStop = 0;
  const stopRec = async () => {
    clearTimeout(autoStop);
    await rec.stop();
    bRec.classList.remove('on');
    bRec.replaceChildren(svg(I.mic), 'Neu aufnehmen');
    recorded = !!rec.url;
    bMe.disabled = bBoth.disabled = !recorded;
    status.textContent = recorded ? 'Vergleiche: „Beide“ spielt Original und Aufnahme nacheinander.' : 'Keine Aufnahme erhalten.';
    if (recorded) setTimeout(() => rec.play(), 150);
  };
  bRec.addEventListener('click', async () => {
    if (rec.recording) return stopRec();
    stopSpeaking();
    try {
      await rec.start();
      bRec.classList.add('on');
      bRec.replaceChildren(svg(I.stop), 'Stopp');
      status.textContent = 'Aufnahme läuft … (tippe auf Stopp)';
      autoStop = window.setTimeout(stopRec, 15000);
    } catch {
      status.textContent = 'Kein Mikrofonzugriff. Erlaube das Mikrofon in den iOS-Einstellungen (Safari → Mikrofon) oder überspringe die Übung.';
    }
  });
  bRecog.addEventListener('click', async () => {
    if (rec.recording) await stopRec();
    recogOut.textContent = 'Ich höre zu …';
    const alts = await recognizeOnce('nb-NO');
    if (!alts.length) {
      recogOut.textContent = 'Nichts erkannt.';
      return;
    }
    const best = alts.map((a) => ({ a, r: checkAnswer(a, [s.nb]) })).sort((x, y) => (x.r.verdict === 'correct' ? -1 : y.r.verdict === 'correct' ? 1 : 0))[0];
    recogOut.replaceChildren(
      h('span', { class: `recog-v v-${best.r.verdict}` }, best.r.verdict === 'correct' ? '✓ verstanden' : best.r.verdict === 'almost' ? '≈ fast' : '✗ anders verstanden'),
      ': ',
      h('span', { class: 'nb' }, best.a)
    );
  });

  const showRecog = store.settings.recognition && recognitionSupported();
  ctx.body.append(
    prompt('Nachsprechen', nbLine(s.nb, { cls: 'prompt-sentence', big: true }), h('div', { class: 'muted' }, s.de)),
    recorderSupported()
      ? h('div', { class: 'shadow-grid' }, bOrig, bRec, bMe, bBoth)
      : h('div', { class: 'tip' }, 'Aufnahme wird in diesem Browser nicht unterstützt. Sprich laut mit und vergleiche mit dem Original.'),
    status
  );
  if (showRecog) ctx.body.append(h('div', { class: 'recog-wrap' }, bRecog, recogOut));
  if (ctx.audio) setTimeout(() => speak(s.nb), 250);

  const res = await new Promise<'good' | 'skip'>((resolve) => {
    actions(
      ctx.foot,
      h('button', { class: 'btn ghost', onclick: () => resolve('skip') }, 'Überspringen'),
      h('button', { class: 'btn primary', onclick: () => resolve('good') }, 'Fertig')
    );
  });
  rec.dispose();
  stopSpeaking();
  if (res === 'skip') return { grade: null, ok: null, skill: null };
  return { grade: null, ok: recorded ? 1 : 0.5, skill: 'sprechen' };
}
