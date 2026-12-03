# Lerninhalte

Die Inhalte liegen getrennt vom Code als JSON. `index.json` listet die Niveaus und ihre Lektionsdateien in Reihenfolge.

## Lektion (`a1/NN-name.json`)

```json
{
  "id": "a1-06", "level": "A1", "nr": 6,
  "title": "Mat og drikke", "titleDe": "Essen, Trinken, Einkaufen",
  "intro": "Ein Satz, worum es geht.",
  "grammarAt": 1,
  "grammar": [{ "title": "Plural", "md": ["Zeilen in Mini-Markdown …"] }],
  "units": [{ "title": "Frühstück", "words": [], "sentences": [] }]
}
```

- `grammarAt`: Index der Einheit (ab 0), vor der die Grammatik gezeigt wird.
- Grammatik-Markdown: `## Überschrift`, `- Liste`, `| Tabelle |`, `> Hinweis`, `**fett**`, `*kursiv*`, `[[norsk]]` = antippbar und vorlesbar.

## Wort

```json
{ "nb": "eple", "pos": "subst", "g": "n", "forms": ["eplet", "epler", "eplene"],
  "de": "Apfel", "en": "apple", "ex": ["Eplene er røde.", "Die Äpfel sind rot."] }
```

| pos | forms |
|---|---|
| `subst` | best. Sg., unbest. Pl., best. Pl. (`"-"` = gibt es nicht); `g`: m/f/n; `plOnly: true` für Pluralwörter |
| `verb` | Präsens, Präteritum, Partizip |
| `adj` | Neutrum, Plural, optional Komparativ, Superlativ |
| andere | keine (`adv`, `prep`, `pron`, `konj`, `subj`, `num`, `interj`, `det`, `uttr` = Wendung, `egn` = Eigenname) |

Optional: `id` (bei gleich geschriebenen Wörtern, z. B. `"dyr-adj"`), `alt` (weitere akzeptierte Schreibweisen), `note`, `check: true` (unsicher – in der App mit ⚠ markiert).

## Satz

```json
{ "nb": "Takk for maten!", "de": "Danke für das Essen!" }
```

## Prüfen

```
npm run validate
npm run ordbok
```

`validate` prüft Struktur und eindeutige IDs. `ordbok` gleicht Genus und Formen aller Substantive, Verben und Adjektive mit ordbokene.no (Bokmålsordboka) ab.
