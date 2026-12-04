// Lernstoff: Mathe – Sachrechnen im Kopf (wie LU 7, Zahlenbuch S. 18/19)
// Jeder Generator erzeugt bei jedem Aufruf eine neue Aufgabe mit anderen Zahlen.
// r = Zufallshilfen (int, pick, step, shuffle), f = Formatierung (chf, uhr, dauer, zahl, massstab)
// Antworttypen: chf (Rappen), uhrzeit (Minuten seit Mitternacht), dauer (Minuten), zahl (+ einheit)
window.LERNSTOFF = window.LERNSTOFF || [];
(function () {
  const ITEMS = [
    { one: "ein Sandwich", pl: "Sandwiches", name: "Sandwich", pr: [320, 350, 380] },
    { one: "einen Apfel", pl: "Äpfel", name: "Apfel", pr: [40, 50, 60] },
    { one: "eine Birne", pl: "Birnen", name: "Birne", pr: [50, 60, 70] },
    { one: "ein Kuchenstück", pl: "Kuchenstücke", name: "Kuchenstück", pr: [120, 150, 180] },
    { one: "einen Früchteriegel", pl: "Früchteriegel", name: "Früchteriegel", pr: [90, 110, 120] },
    { one: "eine Banane", pl: "Bananen", name: "Banane", pr: [40, 50, 70] },
    { one: "ein Käsebrot", pl: "Käsebrote", name: "Käsebrot", pr: [250, 280, 300] },
    { one: "eine Brezel", pl: "Brezeln", name: "Brezel", pr: [150, 180, 200] }
  ];
  const ZAHL = ["null", "ein", "zwei", "drei", "vier", "fünf"];
  const NAMEN = ["Lina", "Remo", "Mia", "Noah", "Lea", "Luca", "Elin", "Jonas", "Sara", "Nico", "Anna", "Ben"];

  function kiosk(r) {
    return r.shuffle(ITEMS.slice()).slice(0, 6).map((i) => Object.assign({}, i, { p: r.pick(i.pr) }));
  }
  function liste(its, f) {
    return '<div class="preis">' + its.map((i) => `${i.name}: ${f.chf(i.p)}`).join("<br>") + "</div>";
  }
  function einkauf(r, its, k) {
    return r.shuffle(its.slice()).slice(0, k).map((i) => ({ i, q: r.int(1, 4) }));
  }
  function aufzaehlen(teile) {
    return teile.length > 1 ? teile.slice(0, -1).join(", ") + " und " + teile[teile.length - 1] : teile[0];
  }
  function einkaufText(e) {
    return aufzaehlen(e.map((x) => (x.q === 1 ? x.i.one : ZAHL[x.q] + " " + x.i.pl)));
  }
  function summe(e) { return e.reduce((s, x) => s + x.q * x.i.p, 0); }
  function summeWeg(name, e, f) {
    return `${name}: ` + e.map((x) => `${x.q} × ${f.chf(x.i.p)}`).join(" + ") + ` = ${f.chf(summe(e))}`;
  }
  function spanneWeg(a, b, f) {
    if (Math.floor(a / 60) === Math.floor(b / 60)) return [`${f.uhr(a)} bis ${f.uhr(b)} = ${b - a} min`];
    const out = [];
    const nh = Math.ceil(a / 60) * 60;
    if (nh > a) out.push(`${f.uhr(a)} bis ${f.uhr(nh)} = ${nh - a} min`);
    const h = Math.floor((b - nh) / 60);
    if (h > 0) out.push(`${f.uhr(nh)} bis ${f.uhr(nh + h * 60)} = ${h} h`);
    const rest = b - (nh + h * 60);
    if (rest > 0) out.push(`${f.uhr(nh + h * 60)} bis ${f.uhr(b)} = ${rest} min`);
    out.push(`Zusammen: ${f.dauer(b - a)}`);
    return out;
  }
  function gcd(a, b) { return b ? gcd(b, a % b) : a; }
  function stundenText(t) {
    const h = Math.floor(t), half = t % 1 !== 0;
    if (!half) return h === 1 ? "1 Stunde" : `${h} Stunden`;
    return h === 0 ? "½ Stunde" : `${h} ½ Stunden`;
  }

  window.LERNSTOFF.push({
    id: "mathe-sachrechnen",
    fach: "Mathe",
    titel: "Sachrechnen im Kopf",
    typ: "sachrechnen",
    kategorien: {
      "Geld": "Schreib jeden Einkauf einzeln auf: Anzahl × Preis. Dann zusammenzählen. Rappen und Franken nicht mischen: 50 Rp. = Fr. 0.50.",
      "Zeit": "Eine Stunde hat 60 Minuten, nicht 100! Rechne in Etappen: zuerst bis zur vollen Stunde, dann ganze Stunden, dann die restlichen Minuten.",
      "Geschwindigkeit": "km/h heisst: so viele km in 60 Minuten. Zeit = Strecke : Geschwindigkeit. Geschwindigkeit = Strecke : Zeit. Strecke = Geschwindigkeit × Zeit.",
      "Massstab": "1:50'000 heisst: 1 cm auf der Karte = 50'000 cm in Wirklichkeit. Umrechnen: 100 cm = 1 m, 1000 m = 1 km, also 100'000 cm = 1 km."
    },
    generatoren: [
      {
        kat: "Geld", name: "Pausenkiosk: wer zahlt mehr?",
        gen(r, f) {
          let its, a, b, A, B;
          do {
            its = kiosk(r);
            [A, B] = r.shuffle(NAMEN.slice()).slice(0, 2);
            a = einkauf(r, its, 3); b = einkauf(r, its, 3);
          } while (summe(a) === summe(b));
          const sa = summe(a), sb = summe(b);
          const [mehr, weniger] = sa > sb ? [A, B] : [B, A];
          const diff = Math.abs(sa - sb);
          return {
            text: `Preise am Pausenkiosk:${liste(its, f)}${A} kauft ${einkaufText(a)}. ${B} kauft ${einkaufText(b)}. Wer gibt mehr Geld aus? Und wie viel mehr?`,
            frage: "Wie viel mehr?",
            typ: "chf", antwort: diff,
            tipp: "Rechne zuerst für jedes Kind aus, wie viel es bezahlt (Anzahl × Preis). Dann die Differenz.",
            weg: [summeWeg(A, a, f), summeWeg(B, b, f), `${f.chf(Math.max(sa, sb))} − ${f.chf(Math.min(sa, sb))} = ${f.chf(diff)}`],
            satz: `${mehr} gibt ${f.chf(diff)} mehr aus als ${weniger}.`
          };
        }
      },
      {
        kat: "Geld", name: "Rückgeld",
        gen(r, f) {
          let its, e, geld, N;
          do {
            its = kiosk(r); e = einkauf(r, its, r.int(2, 3)); geld = r.pick([500, 1000, 2000]);
          } while (summe(e) >= geld || summe(e) < geld * 0.3);
          N = r.pick(NAMEN);
          const back = geld - summe(e);
          return {
            text: `Preise am Pausenkiosk:${liste(its, f)}${N} hat ${f.chf(geld)} und kauft ${einkaufText(e)}. Wie viel Rückgeld bekommt ${N}?`,
            frage: "Rückgeld",
            typ: "chf", antwort: back,
            tipp: "Zuerst ausrechnen, was der Einkauf kostet. Dann: bezahlt − Einkauf = Rückgeld.",
            weg: [summeWeg("Einkauf", e, f), `${f.chf(geld)} − ${f.chf(summe(e))} = ${f.chf(back)}`],
            satz: `${N} bekommt ${f.chf(back)} zurück.`
          };
        }
      },
      {
        kat: "Geld", name: "Wie viele Kinder?",
        gen(r, f) {
          const a = r.step(20, 50, 10), b = a + r.step(10, 40, 10);
          const n = r.int(18, 26), k = r.int(6, n - 6), m = n - k;
          const T = k * a + m * b;
          return {
            text: `Die Lehrerin kauft für alle Kinder ihrer Klasse entweder einen Tee für ${a} Rp. oder einen Saft für ${b} Rp. (Sie selber trinkt nichts.) ${k} Kinder wählen den Tee, die anderen den Saft. Sie bezahlt insgesamt ${f.chf(T)}. Wie viele Kinder sind in der Klasse?`,
            frage: "Anzahl Kinder",
            typ: "zahl", einheit: "Kinder", antwort: n,
            tipp: "Rechne zuerst aus, wie viel der Tee für alle Tee-Kinder kostet. Der Rest des Geldes ist für den Saft. Wie viele Säfte sind das?",
            weg: [`Tee: ${k} × ${a} Rp. = ${f.chf(k * a)}`, `Rest für Saft: ${f.chf(T)} − ${f.chf(k * a)} = ${f.chf(m * b)}`, `Saft-Kinder: ${m * b} Rp. : ${b} Rp. = ${m}`, `Alle Kinder: ${k} + ${m} = ${n}`],
            satz: `In der Klasse sind ${n} Kinder.`
          };
        }
      },
      {
        kat: "Zeit", name: "Ankunftszeit mit Pausen",
        gen(r, f) {
          const start = r.step(7 * 60, 10 * 60, 5), w = r.step(125, 290, 5);
          const p1 = r.pick([10, 15, 20, 30]), p2 = r.pick([0, 30, 40, 45, 60]);
          const ziel = r.pick(["Niederhorn", "Gurnigel", "Gantrisch", "Längeneggpass", "Stockhorn"]);
          const tot = w + p1 + p2, arr = start + tot;
          const h = Math.floor(tot / 60), m = tot % 60;
          const pausen = p2 ? `eine Kaffeepause von ${p1} Minuten und einen Mittagshalt von ${p2} Minuten` : `eine Pause von ${p1} Minuten`;
          return {
            text: `Eine Wandergruppe startet um ${f.uhr(start)}. Laut Wegweiser dauert die Wanderung zum ${ziel} ${f.dauer(w)}. Unterwegs plant sie ${pausen}. Wann kommt die Gruppe an?`,
            frage: "Ankunft",
            typ: "uhrzeit", antwort: arr,
            tipp: "Zähle zuerst alle Zeiten zusammen (Wanderzeit + Pausen). Dann zur Startzeit dazu: zuerst die Stunden, dann die Minuten. 60 min = 1 h!",
            weg: [`${f.dauer(w)} + ${p1} min${p2 ? ` + ${p2} min` : ""} = ${f.dauer(tot)}`,
              h ? `${f.uhr(start)} + ${h} h = ${f.uhr(start + h * 60)}` : null,
              m ? `${f.uhr(start + h * 60)} + ${m} min = ${f.uhr(arr)}` : null].filter(Boolean),
            satz: `Die Gruppe kommt um ${f.uhr(arr)} an.`
          };
        }
      },
      {
        kat: "Zeit", name: "Wie lange dauert es?",
        gen(r, f) {
          const a = r.step(6 * 60, 18 * 60, 5), d = r.step(25, 200, 5), b = a + d;
          const t = r.pick([
            [`Der Zug fährt um ${f.uhr(a)} ab und kommt um ${f.uhr(b)} an. Wie lange dauert die Fahrt?`, "Die Fahrt dauert"],
            [`Der Film beginnt um ${f.uhr(a)} und ist um ${f.uhr(b)} fertig. Wie lange dauert der Film?`, "Der Film dauert"],
            [`Das Training beginnt um ${f.uhr(a)} und endet um ${f.uhr(b)}. Wie lange dauert es?`, "Das Training dauert"]
          ]);
          return {
            text: t[0], frage: "Dauer",
            typ: "dauer", antwort: d,
            tipp: "Rechne in Etappen: zuerst bis zur nächsten vollen Stunde, dann ganze Stunden, dann die restlichen Minuten.",
            weg: spanneWeg(a, b, f),
            satz: `${t[1]} ${f.dauer(d)}.`
          };
        }
      },
      {
        kat: "Zeit", name: "Zeit aufholen",
        gen(r, f) {
          const now = r.step(10 * 60, 16 * 60, 5), avail = r.step(40, 100, 5), extra = r.step(10, 40, 5);
          const W = avail + extra;
          return {
            text: `Sebastian muss spätestens um ${f.uhr(now + avail)} in Glarus in den Zug steigen. Es ist jetzt ${f.uhr(now)}. Laut Wegweiser braucht er bis Glarus ${f.dauer(W)}. Wie viel Zeit muss er gegenüber der Wegweiser-Zeit aufholen, um den Zug nicht zu verpassen?`,
            frage: "Aufholen",
            typ: "dauer", antwort: extra,
            tipp: "Wie viel Zeit hat er bis zum Zug? Vergleiche das mit der Wanderzeit auf dem Wegweiser. Die Differenz muss er aufholen.",
            weg: [...spanneWeg(now, now + avail, f).map((l) => l.replace("Zusammen", "Zeit bis zum Zug")), `${f.dauer(W)} − ${f.dauer(avail)} = ${f.dauer(extra)}`],
            satz: `Er muss ${f.dauer(extra)} aufholen.`
          };
        }
      },
      {
        kat: "Geschwindigkeit", name: "Wie lange dauert die Fahrt?",
        gen(r, f) {
          let v, t;
          do { v = r.pick([12, 15, 20, 24, 30, 36, 40, 45, 60]); t = r.pick([10, 15, 20, 30, 40, 45, 50, 60, 75, 90, 120]); }
          while ((v * t) % 60 !== 0 || (v * t) / 60 < 2);
          const s = (v * t) / 60, g = gcd(s, v);
          const bruch = v / g === 1 ? `${s / g} h` : `${s / g}/${v / g} h`;
          const fz = v >= 40 ? "Autofahrt" : "Velofahrt";
          return {
            text: `Wie lange dauert eine ${fz} von ${s} km, wenn du durchschnittlich mit ${v} km/h fährst?`,
            frage: "Dauer",
            typ: "dauer", antwort: t,
            tipp: `Zeit = Strecke : Geschwindigkeit. ${v} km/h heisst: ${v} km in 60 Minuten. Welcher Teil davon sind ${s} km?`,
            weg: [`${v} km/h heisst ${v} km in 60 min`, `${s} km : ${v} km/h = ${bruch}`, ...(v / g === 1 ? [] : [`${bruch} = ${f.dauer(t)}`])],
            satz: `Die ${fz} dauert ${f.dauer(t)}.`
          };
        }
      },
      {
        kat: "Geschwindigkeit", name: "Durchschnittsgeschwindigkeit",
        gen(r, f) {
          const t = r.pick([1.5, 2, 2.5, 3, 3.5, 4]);
          const v = t % 1 ? r.step(16, 48, 2) : r.int(15, 45);
          const s = v * t;
          const weg = t % 1
            ? [`${stundenText(t)} = ${t * 2} halbe Stunden`, `${s} km : ${t * 2} = ${s / (t * 2)} km pro halbe Stunde`, `${s / (t * 2)} km · 2 = ${v} km/h`]
            : [`${s} km : ${t} h = ${v} km/h`];
          return {
            text: `Frau Blocher ist Velorennfahrerin und schafft die ${s} km lange Etappe in genau ${stundenText(t)}. Mit welcher durchschnittlichen Geschwindigkeit war sie unterwegs?`,
            frage: "Geschwindigkeit",
            typ: "zahl", einheit: "km/h", antwort: v,
            tipp: "Geschwindigkeit = Strecke : Zeit. Wie viele km fährt sie in einer Stunde? Bei ½ Stunden: rechne zuerst pro halbe Stunde.",
            weg,
            satz: `Sie war mit durchschnittlich ${v} km/h unterwegs.`
          };
        }
      },
      {
        kat: "Geschwindigkeit", name: "Strecke über viele Tage",
        gen(r, f) {
          const d = r.pick([30, 45, 60, 75, 90]);
          const stepV = d === 60 ? 1 : d % 60 === 30 ? 2 : 4;
          const v = r.step(20, 60, stepV);
          const proTag = (v * d) / 60;
          const [wann, tage] = r.pick([["im November", 30], ["im Dezember", 31], ["in zwei Wochen", 14], ["in einer Woche", 7]]);
          const total = proTag * tage;
          return {
            text: `Herr Frank trainiert täglich ${f.dauer(d)} auf seinem Hometrainer bei einer durchschnittlichen Geschwindigkeit von ${v} km/h. Welche Distanz spult er ${wann} ab?`,
            frage: "Distanz",
            typ: "zahl", einheit: "km", antwort: total,
            tipp: "Rechne zuerst die Strecke für einen Tag aus (in 60 min fährt er so viele km wie die Geschwindigkeit). Dann mal die Anzahl Tage.",
            weg: [`In 60 min: ${v} km → in ${d} min: ${v} · ${d} : 60 = ${proTag} km pro Tag`, `${proTag} km · ${tage} Tage = ${f.zahl(total)} km`],
            satz: `Er fährt ${wann} ${f.zahl(total)} km.`
          };
        }
      },
      {
        kat: "Massstab", name: "Karte → Wirklichkeit",
        gen(r, f) {
          const M = r.pick([10000, 25000, 50000, 100000, 200000, 500000]);
          const cm = r.int(2, 20);
          const km = (cm * M) / 100000;
          const [a, b] = r.pick([["Thun", "Bern"], ["Münsingen", "Belp"], ["Spiez", "Interlaken"], ["Biel", "Solothurn"], ["Luzern", "Zug"]]);
          return {
            text: `Die Distanz zwischen ${a} und ${b} beträgt auf einer Karte im Massstab ${f.massstab(M)} genau ${cm} cm. Wie lang ist diese Strecke in Wirklichkeit (in km)?`,
            frage: "Strecke",
            typ: "zahl", einheit: "km", antwort: km,
            tipp: `1 cm auf der Karte = ${f.zahl(M)} cm in Wirklichkeit. Dann umrechnen: 100 cm = 1 m, 1000 m = 1 km.`,
            weg: [`${cm} cm · ${f.zahl(M)} = ${f.zahl(cm * M)} cm`, `= ${f.zahl((cm * M) / 100)} m`, `= ${f.zahl(km)} km`],
            satz: `Die Strecke ist in Wirklichkeit ${f.zahl(km)} km lang.`
          };
        }
      },
      {
        kat: "Massstab", name: "Wirklichkeit → Karte",
        gen(r, f) {
          const M = r.pick([25000, 50000, 100000, 200000]);
          const cm = r.int(2, 15);
          const km = (cm * M) / 100000;
          return {
            text: `Zwei Orte liegen in Wirklichkeit ${f.zahl(km)} km auseinander. Wie viele cm sind es auf einer Karte im Massstab ${f.massstab(M)}?`,
            frage: "Auf der Karte",
            typ: "zahl", einheit: "cm", antwort: cm,
            tipp: "Rechne die km zuerst in cm um (1 km = 100'000 cm). Dann durch die Massstabzahl teilen.",
            weg: [`${f.zahl(km)} km = ${f.zahl(km * 1000)} m = ${f.zahl(km * 100000)} cm`, `${f.zahl(km * 100000)} cm : ${f.zahl(M)} = ${cm} cm`],
            satz: `Auf der Karte sind es ${cm} cm.`
          };
        }
      }
    ],
    // Blitzrunde: kurze Kopfrechnungen fürs Tempo
    blitz: [
      (r, f) => { const a = r.step(6 * 60, 20 * 60, 5), d = r.step(15, 170, 5); return { text: `${f.uhr(a)} + ${f.dauer(d)} = ?`, typ: "uhrzeit", antwort: a + d }; },
      (r, f) => { const a = r.step(6 * 60, 18 * 60, 5), d = r.step(20, 180, 5); return { text: `Von ${f.uhr(a)} bis ${f.uhr(a + d)} = ?`, typ: "dauer", antwort: d }; },
      (r, f) => { const n = r.step(65, 250, 5); return { text: `${n} min = ? h ? min`, typ: "dauer", antwort: n }; },
      (r, f) => { const a = r.pick([500, 1000, 2000]), b = r.step(15, a - 10, 5); return { text: `${f.chf(a)} − ${f.chf(b)} = ?`, typ: "chf", antwort: a - b }; },
      (r, f) => { const q = r.int(2, 6), p = r.step(25, 195, 5); return { text: `${q} × ${f.chf(p)} = ?`, typ: "chf", antwort: q * p }; },
      (r, f) => { let v, t; do { v = r.pick([12, 15, 20, 24, 30, 40, 60]); t = r.pick([10, 15, 20, 30, 40, 45]); } while ((v * t) % 60); return { text: `Mit ${v} km/h in ${t} min = ? km`, typ: "zahl", einheit: "km", antwort: (v * t) / 60 }; }
    ]
  });
})();
