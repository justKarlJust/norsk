import { confirmDialog, h, svg, toast } from '../ui/dom';
import { I } from '../ui/icons';
import { card, pageHead, select, toggle } from '../ui/widgets';
import { saveSettings, store, wipeAll } from '../core/db';
import { audioSessionSupported, configureTts, isEnhanced, isStandalone, loadVoices, norwegianVoices, speak, tts } from '../core/tts';
import { recognitionSupported } from '../core/recorder';
import { exportBackup, importBackup, parseBackup } from '../core/backup';
import { C } from '../core/content';
import { applyTheme } from '../theme';

const TEST_TEXT = 'Hei! Velkommen til Bergen – her regner det ofte.';

function voiceSection(): HTMLElement {
  const wrap = card(h('div', { class: 'card-title' }, 'Sprachausgabe'));
  const body = h('div');
  wrap.append(body);

  const render = () => {
    const voices = norwegianVoices(tts.voices);
    const sel = h('select', { class: 'select', 'aria-label': 'Norwegische Stimme' }) as HTMLSelectElement;
    sel.append(h('option', { value: '' }, 'Automatisch (Henrik bevorzugt)'));
    const seen = new Map<string, number>();
    for (const v of voices) {
      // iOS liefert manche Stimmen doppelt mit gleichem Namen: durchnummerieren
      const key = `${v.name}|${v.lang}`;
      const n = (seen.get(key) ?? 0) + 1;
      seen.set(key, n);
      sel.append(
        h('option', { value: v.voiceURI, selected: v.voiceURI === store.settings.voiceURI }, `${v.name}${n > 1 ? ` (${n})` : ''} · ${v.lang}${isEnhanced(v) ? ' · erweitert' : ''}${v.localService === false ? ' · online' : ''}`)
      );
    }
    sel.addEventListener('change', async () => {
      await saveSettings({ voiceURI: sel.value || null });
      configureTts({ voiceURI: sel.value || null });
      render();
      speak('Hei! Sånn høres jeg ut.', { force: true });
    });

    const rateVal = h('span', { class: 'rate-val' }, store.settings.rate.toFixed(2).replace('.', ','));
    const rate = h('input', { type: 'range', min: '0.6', max: '1.1', step: '0.05', value: String(store.settings.rate), class: 'range', 'aria-label': 'Sprechtempo' }) as HTMLInputElement;
    rate.addEventListener('input', () => {
      rateVal.textContent = Number(rate.value).toFixed(2).replace('.', ',');
      configureTts({ rate: Number(rate.value) });
    });
    rate.addEventListener('change', () => saveSettings({ rate: Number(rate.value) }));

    const active = tts.voice
      ? h('div', { class: 'voice-active' }, svg(I.check), h('div', null, h('b', null, tts.voice.name), h('div', { class: 'small muted' }, `${tts.voice.lang} · ${tts.how}`)))
      : h(
          'div',
          { class: 'voice-missing' },
          svg(I.warn),
          h(
            'div',
            null,
            h('b', null, tts.supported ? 'Keine norwegische Stimme gefunden' : 'Sprachausgabe wird nicht unterstützt'),
            h(
              'ol',
              { class: 'small' },
              h('li', null, 'iPhone: Einstellungen → Bedienungshilfen → Gesprochene Inhalte → Stimmen → Norwegisch: Prüfen, ob „Nora“ vorhanden ist.'),
              h('li', null, 'Norsk danach ganz schließen (App-Umschalter nach oben wischen) und neu öffnen, dann „Stimmen neu laden“ tippen.')
            )
          )
        );

    body.replaceChildren(
      active,
      ...(voices.length ? [h('label', { class: 'setting col' }, h('div', { class: 'setting-text' }, 'Stimme'), sel)] : []),
      h('label', { class: 'setting col' }, h('div', { class: 'setting-text row between' }, h('span', null, 'Sprechtempo'), rateVal), rate),
      toggle('Auch bei Stummschalter vorlesen', store.settings.throughMute, async (v) => {
        await saveSettings({ throughMute: v });
        configureTts({ throughMute: v });
      }, 'Spielt während des Vorlesens unhörbares Audio ab, damit iOS die Stimme durchlässt. Laufende Musik wird dabei unterbrochen.'),
      h(
        'div',
        { class: 'row gap' },
        h('button', { class: 'btn primary', onclick: () => speak(TEST_TEXT, { force: true }) }, svg(I.speaker), 'Test'),
        h('button', { class: 'btn ghost', onclick: () => speak(TEST_TEXT, { slow: true, force: true }) }, svg(I.slow), 'Langsam'),
        h(
          'button',
          {
            class: 'btn ghost',
            onclick: async () => {
              await loadVoices(4000);
              render();
              toast(tts.voice ? `Stimme: ${tts.voice.name}` : 'Keine norwegische Stimme gefunden');
            }
          },
          'Stimmen neu laden'
        )
      ),
      h('div', { class: 'small muted' }, `${tts.voices.length} Stimmen insgesamt, davon ${voices.length} norwegisch.`),
      ...(voices.length && !voices.some((v) => /henrik/i.test(v.name))
        ? [h('div', { class: 'small muted' }, 'Henrik fehlt: iOS gibt Web-Apps nur die vorinstallierten Stimmen frei, heruntergeladene (z. B. Henrik) nicht. Auf dem iPhone spricht deshalb Nora.')]
        : []),
      diag
    );
  };
  // Diagnose: was beim letzten Vorlesen passiert ist (hilft bei „kein Ton“)
  const diagStatus = h('div');
  const diag = h(
    'details',
    { class: 'small muted voice-diag' },
    h('summary', null, 'Kein Ton? Diagnose'),
    diagStatus,
    h(
      'ul',
      { class: 'small' },
      h('li', null, `Läuft als: ${isStandalone() ? 'Home-Bildschirm-App' : 'Browser-Tab'}`),
      h('li', null, `Wiedergabe trotz Stummschalter: ${audioSessionSupported() ? 'angefordert' : 'von diesem Browser nicht unterstützt – Stummschalter ausschalten'}`)
    ),
    h(
      'ol',
      { class: 'small' },
      h('li', null, 'Lautstärke hoch (Lautstärketasten, während die App offen ist) und Stummschalter bzw. Aktionstaste prüfen.'),
      h('li', null, '„Test“ tippen und hier den Status ablesen: „fertig ✓“ ohne Ton heißt, iOS hat gesprochen, aber stumm. „blockiert“ heißt, iOS hat die Ausgabe verweigert.'),
      h('li', null, 'Zum Vergleich die Seite in Safari öffnen (nicht vom Home-Bildschirm) und dort testen.'),
      h('li', null, 'Hilft nichts: App ganz schließen (nach oben wischen) und neu öffnen.')
    )
  );
  const renderStatus = () => diagStatus.replaceChildren(h('b', null, 'Status: '), tts.status);
  renderStatus();
  render();
  const onChange = () => {
    if (!wrap.isConnected) tts.listeners.delete(onChange);
    else render();
  };
  tts.listeners.add(onChange);
  const onStatus = () => {
    if (!wrap.isConnected) tts.statusListeners.delete(onStatus);
    else renderStatus();
  };
  tts.statusListeners.add(onStatus);
  return wrap;
}

export function settingsView(root: HTMLElement): void {
  const s = store.settings;
  root.append(pageHead('Einstellungen'), voiceSection());

  root.append(
    card(
      h('div', { class: 'card-title' }, 'Lernen'),
      select(
        'Tagesziel',
        [5, 10, 15, 20, 30].map((v) => ({ value: v, label: `${v} Minuten` })),
        s.goalMin,
        (v) => saveSettings({ goalMin: v })
      ),
      select(
        'Wiederholungen pro Sitzung (max.)',
        [20, 30, 40, 60, 100].map((v) => ({ value: v, label: String(v) })),
        s.reviewCap,
        (v) => saveSettings({ reviewCap: v })
      ),
      toggle('Ohne Ton', s.silent, (v) => saveSettings({ silent: v }), 'Hör- und Sprechübungen werden übersprungen, nichts wird automatisch vorgelesen.'),
      toggle('Automatisch vorlesen', s.autoplay, (v) => saveSettings({ autoplay: v }), 'Neue Wörter und Sätze beim Anzeigen vorlesen.'),
      recognitionSupported()
        ? toggle('Spracherkennung (Beta)', s.recognition, (v) => saveSettings({ recognition: v }), 'Beim Nachsprechen zusätzlich prüfen lassen, was erkannt wurde. Funktioniert nicht in jedem Browser zuverlässig.')
        : h('div', { class: 'small muted' }, 'Spracherkennung: in diesem Browser nicht verfügbar (optional).')
    )
  );

  root.append(
    card(
      h('div', { class: 'card-title' }, 'Darstellung'),
      select(
        'Design',
        [
          { value: 'dark', label: 'Dunkel' },
          { value: 'auto', label: 'Wie System' },
          { value: 'light', label: 'Hell' }
        ] as { value: 'dark' | 'auto' | 'light'; label: string }[],
        s.theme,
        async (v) => {
          await saveSettings({ theme: v });
          applyTheme(v);
        }
      )
    )
  );

  const fileIn = h('input', { type: 'file', accept: 'application/json,.json', class: 'hidden' }) as HTMLInputElement;
  fileIn.addEventListener('change', async () => {
    const f = fileIn.files?.[0];
    if (!f) return;
    try {
      const b = parseBackup(await f.text());
      const ok = await confirmDialog(`Sicherung vom ${new Date(b.exportedAt).toLocaleString('de-DE')} einspielen? Der aktuelle Lernstand wird ersetzt.`, 'Einspielen');
      if (!ok) return;
      await importBackup(b);
      toast('Sicherung eingespielt');
      setTimeout(() => location.reload(), 600);
    } catch (e) {
      toast((e as Error).message || 'Import fehlgeschlagen');
    } finally {
      fileIn.value = '';
    }
  });
  const persisted = h('div', { class: 'small muted' }, '');
  navigator.storage?.persisted?.().then((p) => (persisted.textContent = p ? 'Speicher ist als dauerhaft markiert.' : 'Hinweis: Regelmäßig sichern – der Browser kann Daten in seltenen Fällen löschen.'));

  root.append(
    card(
      h('div', { class: 'card-title' }, 'Daten'),
      h('p', { class: 'small muted' }, 'Alles wird nur auf diesem Gerät gespeichert. Sichere deinen Lernstand ab und zu als JSON-Datei (z. B. in iCloud Drive).'),
      h(
        'div',
        { class: 'row gap' },
        h(
          'button',
          {
            class: 'btn primary',
            onclick: async () => {
              const r = await exportBackup();
              if (r !== 'cancelled') toast('Sicherung erstellt');
            }
          },
          'Exportieren'
        ),
        h('button', { class: 'btn ghost', onclick: () => fileIn.click() }, 'Importieren'),
        fileIn
      ),
      persisted,
      h(
        'button',
        {
          class: 'btn danger small',
          onclick: async () => {
            if (!(await confirmDialog('Wirklich den gesamten Lernstand löschen?', 'Weiter'))) return;
            if (!(await confirmDialog('Letzte Warnung: Alles wird gelöscht (Karten, Statistik, Einstellungen).', 'Alles löschen'))) return;
            await wipeAll();
            location.hash = '#/';
            location.reload();
          }
        },
        'Lernstand zurücksetzen'
      )
    )
  );

  root.append(
    card(
      h('div', { class: 'card-title' }, 'Über'),
      h('p', { class: 'small muted' }, `Norsk ${__APP_VERSION__} · ${C.lessons.length} Lektionen · ${C.words.length} Wörter · ${C.sentences.length} Sätze`),
      h('p', { class: 'small muted' }, 'Wortformen geprüft gegen ordbokene.no (Bokmålsordboka, UiB & Språkrådet). Mit ⚠ markierte Einträge sind noch nicht sicher verifiziert.')
    )
  );
}
