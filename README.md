# Lernapp Timm

Lern-Webapp für Deutsch, Mathe und Französisch (6. Klasse). Läuft im Browser auf Handy und Computer, ohne Login.

## Fächer
- **Deutsch – Wortpaare 6–11:** Lückensätze (den/denn, viel/fiel, war/wahr, seid/seit, Mann/man, lernen/lehren/leeren)
- **Mathe – Sachrechnen im Kopf:** Geld, Zeit, Geschwindigkeit, Massstab. Jede Aufgabe wird neu erzeugt (andere Zahlen). Dazu eine Blitzrunde fürs Tempo und ein Prüfungsblatt im Stil der LU.
- **Französisch – Unité 3:** fünf Übungsarten, frei kombinierbar:
  - Lesen (Franz → Deutsch auswählen)
  - Schreiben (Deutsch → Franz; neue Wörter zuerst auswählen, ab 2× richtig schreiben)
  - Hören / Diktat (Wort hören, zuerst auswählen, später schreiben)
  - Nachsprechen (anhören, sich aufnehmen, vergleichen; braucht Mikrofon)
  - Sprechen (deutsches Wort laut auf Französisch sagen; automatische Kontrolle nur in Chrome/Edge, sonst Selbstkontrolle)
  - Wörtliblatt zum Drucken

## Was die App kann
- **Üben:** Lückensätze. Beim ersten Fehler kommt ein Tipp, dann darf Timm nochmals probieren. Falsche Sätze kommen am Ende der Runde nochmals.
- **Wiederholen nach Plan:** Sätze, die sitzen, kommen seltener (nach 1, 2, 4, 8, 16 Tagen), schwierige öfter.
- **Übungsblatt drucken:** Jedes Mal eine neue Mischung, mit Merksätzen und Lösungsblatt auf Seite 2.
- **Fortschritt:** Trefferquote pro Wortpaar, Verlauf pro Tag und eine Auswertung, wie gut die Konzentration nach 5, 10, 15 … Minuten noch ist.

Der Fortschritt wird **pro Gerät und Browser** gespeichert. Handy und Computer zählen also getrennt.

## Auf GitHub Pages veröffentlichen (nur über die Weboberfläche)
1. Auf github.com ein neues Repository anlegen, z. B. `Lernapp-Timm` (öffentlich, sonst geht Pages nur mit Bezahlabo).
2. «uploading an existing file» → den ganzen Inhalt dieses Ordners hineinziehen (inkl. Ordner `inhalte`) → Commit.
3. Settings → Pages → Source: «Deploy from a branch», Branch `main`, Ordner `/ (root)` → Save.
4. Nach 1–2 Minuten läuft die App unter `https://<konto>.github.io/Lernapp-Timm/`.

## Neuen Lernstoff ergänzen
1. Fotos vom neuen Stoff an Claude schicken.
2. Claude erstellt eine neue Datei für den Ordner `inhalte/` (z. B. `franz-unite-3.js`).
3. Die Datei auf GitHub in den Ordner `inhalte` hochladen.
4. In `index.html` (Stift-Symbol) eine Zeile ergänzen, z. B.
   `<script src="inhalte/franz-unite-3.js"></script>`

### Format Lückentext
```js
window.LERNSTOFF = window.LERNSTOFF || [];
window.LERNSTOFF.push({
  id: "eindeutige-id", fach: "Deutsch", titel: "Titel", typ: "lueckentext",
  paare: { "den/denn": { optionen: ["den", "denn"], tipp: "Merksatz …" } },
  saetze: [ "Gib mir bitte {den} Bleistift, {denn} ich will etwas aufschreiben." ]
});
```
Lücken stehen in `{…}`. Mehrere richtige Lösungen: `{Lern/Lehr}`.
