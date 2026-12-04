/* Lernapp Timm – läuft komplett im Browser, Fortschritt wird pro Gerät gespeichert. */
(function () {
  "use strict";

  const STORE = "lernapp-timm-v1";
  const DAY = 86400000;
  const INTERVALS = [0, 1, 2, 4, 8, 16]; // Tage bis zur nächsten Wiederholung je Box

  // ================= Speicher =================
  function load() {
    try {
      const s = JSON.parse(localStorage.getItem(STORE));
      if (s && s.items && s.events) { s.blitz = s.blitz || []; s.settings = s.settings || {}; return s; }
    } catch (e) {}
    return { items: {}, events: [], blitz: [], settings: {} };
  }
  function save() { try { localStorage.setItem(STORE, JSON.stringify(state)); } catch (e) {} }
  let state = load();

  // ================= Hilfen =================
  const $app = document.getElementById("app");
  const $sheet = document.getElementById("sheet");
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function hash(str) { let h = 5381; for (let i = 0; i < str.length; i++) h = ((h << 5) + h + str.charCodeAt(i)) | 0; return (h >>> 0).toString(36); }
  function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
  const isUpper = (s) => s[0] !== s[0].toLowerCase();
  const caseLike = (stem, ref) => (isUpper(ref) ? stem[0].toUpperCase() + stem.slice(1) : stem);
  const pct = (a, b) => (b ? Math.round((100 * a) / b) : 0);
  const fmtTime = (ms) => { const s = Math.max(0, Math.floor(ms / 1000)); return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0"); };
  const today = () => new Date().toISOString().slice(0, 10);
  const $ = (id) => document.getElementById(id);
  const on = (sel, fn) => $app.querySelectorAll(sel).forEach((el) => (el.onclick = () => fn(el)));

  // Zufall für Aufgaben-Generatoren
  const R = {
    int: (a, b) => a + Math.floor(Math.random() * (b - a + 1)),
    pick: (arr) => arr[Math.floor(Math.random() * arr.length)],
    step: (a, b, s) => a + s * Math.floor(Math.random() * (Math.floor((b - a) / s) + 1)),
    shuffle,
  };
  // Formatierung
  function zahl(n) {
    const r = Math.round(n * 100) / 100;
    const [i, d] = String(Math.abs(r)).split(".");
    return (r < 0 ? "−" : "") + i.replace(/\B(?=(\d{3})+(?!\d))/g, "'") + (d ? "." + d : "");
  }
  const F = {
    chf: (rp) => "Fr. " + (rp / 100).toFixed(2),
    uhr: (min) => { const m = ((min % 1440) + 1440) % 1440; return Math.floor(m / 60) + "." + String(m % 60).padStart(2, "0") + " Uhr"; },
    dauer: (min) => { const h = Math.floor(min / 60), m = min % 60; return h ? (m ? `${h} h ${m} min` : `${h} h`) : `${m} min`; },
    zahl,
    massstab: (M) => "1:" + zahl(M),
  };
  const showAnswer = (typ, v, einheit) =>
    typ === "chf" ? F.chf(v) : typ === "uhrzeit" ? F.uhr(v) : typ === "dauer" ? F.dauer(v) : zahl(v) + (einheit ? " " + einheit : "");

  // Eingaben verstehen
  function parseAnswer(typ, raw) {
    let s = String(raw).toLowerCase().replace(/’/g, "'").replace(/\s+/g, " ").trim();
    if (!s) return null;
    if (typ === "chf") {
      const rp = /rp|rappen/.test(s);
      s = s.replace(/chf|fr\.?|franken|rappen|rp\.?|\.-|–|-$/g, "").replace(",", ".").replace(/'/g, "").trim();
      const n = parseFloat(s);
      if (isNaN(n)) return null;
      return rp ? Math.round(n) : Math.round(n * 100);
    }
    if (typ === "uhrzeit") {
      let m = s.match(/(\d{1,2})\s*(?:[.:h]|uhr)\s*(\d{1,2})/);
      if (m) return +m[1] * 60 + +m[2];
      m = s.match(/^(\d{1,2})\s*(uhr)?$/);
      return m ? +m[1] * 60 : null;
    }
    if (typ === "dauer") {
      let m = s.match(/(\d+)\s*(?:h|std|stunden?)\s*(\d+)?\s*(?:min|m)?/);
      if (m) return +m[1] * 60 + (m[2] ? +m[2] : 0);
      m = s.match(/^(\d+)\s*[:.]\s*(\d{2})$/);
      if (m) return +m[1] * 60 + +m[2];
      m = s.match(/^(\d+)\s*(min|m|minuten)?$/);
      return m ? +m[1] : null;
    }
    s = s.replace(/'/g, "").replace(",", ".");
    const n = parseFloat(s.replace(/[^\d.\-]/g, ""));
    return isNaN(n) ? null : n;
  }
  const sameAnswer = (typ, a, b) => (typ === "zahl" ? Math.abs(a - b) < 0.005 : a === b);
  const inputHint = { chf: "z. B. 4.20", uhrzeit: "z. B. 14.35", dauer: "z. B. 1 h 20 min", zahl: "Zahl" };

  // Wiederholung in wachsenden Abständen
  function pickDue(pool, n) {
    const now = Date.now();
    return shuffle(pool.map((it) => {
      const s = state.items[it.id] || { box: 0, due: 0 };
      return { it, score: (s.due <= now ? 0 : 10) + s.box * 2 + Math.random() * 3 };
    }).sort((a, b) => a.score - b.score).slice(0, n).map((x) => x.it));
  }
  function rate(id, firstTry) {
    const s = state.items[id] || { box: 0, due: 0, n: 0 };
    s.n = (s.n || 0) + 1;
    s.box = firstTry ? Math.min(s.box + 1, INTERVALS.length - 1) : 0;
    s.due = Date.now() + INTERVALS[s.box] * DAY;
    state.items[id] = s;
  }
  const sitzt = (id) => (state.items[id] || {}).box >= 3;

  // Timer für Runden
  let session = null, timerId = null;
  function stopTimer() { if (timerId) clearInterval(timerId); timerId = null; }
  function startTimer(fn) {
    stopTimer();
    timerId = setInterval(() => { const el = $("clock"); if (el && session) el.textContent = fn ? fn() : fmtTime(Date.now() - session.start); }, 500);
  }
  function logEvent(e) {
    state.events.push(Object.assign({ d: today(), s: session.id, m: session.mod.id, t: Date.now() - session.start }, e));
    if (state.events.length > 20000) state.events = state.events.slice(-15000);
  }

  function settings(mod, defaults) {
    const s = (state.settings[mod.id] = state.settings[mod.id] || {});
    Object.entries(defaults).forEach(([k, v]) => { if (s[k] === undefined) s[k] = v; });
    return s;
  }
  function clearScreen() { document.body.classList.remove("sheet-preview"); stopTimer(); window.scrollTo(0, 0); }
  function seg(name, values, current, labels) {
    return `<div class="seg">${values.map((v, i) => `<button data-${name}="${v}" class="${current === v ? "on" : ""}">${labels ? labels[i] : v}</button>`).join("")}</div>`;
  }
  function chipsHtml(names, selected) {
    return `<div class="chips">${names.map((p) => `<button class="chip ${selected.includes(p) ? "on" : ""}" data-chip="${esc(p)}">${esc(p)}</button>`).join("")}<button class="chip" data-chipall>alle</button></div>`;
  }
  function bindChips(st, key, names, rerender) {
    on("[data-chip]", (b) => { const p = b.dataset.chip; st[key] = st[key].includes(p) ? st[key].filter((x) => x !== p) : [...st[key], p]; save(); rerender(); });
    on("[data-chipall]", () => { st[key] = [...names]; save(); rerender(); });
  }
  function meter(p) { return `<div class="meter"><div style="width:${p}%"></div></div>`; }
  function concentrationHtml(ev) {
    const bins = {};
    ev.forEach((e) => { const b = Math.floor(e.t / 300000); bins[b] = bins[b] || [0, 0]; bins[b][1]++; bins[b][0] += e.ok; });
    const rows = Object.keys(bins).map(Number).sort((a, b) => a - b).map((b) => {
      const [ok, all] = bins[b];
      return `<tr><td>${b * 5}–${b * 5 + 5} Min.</td><td style="width:45%">${meter(pct(ok, all))}</td><td>${pct(ok, all)} %</td><td class="muted">${all}</td></tr>`;
    }).join("");
    return rows ? `<h2>Konzentration</h2><p class="muted">Wie gut du nach so vielen Minuten in einer Runde noch triffst (alle Runden zusammen). Sinkt die Quote nach hinten, ist es Zeit für eine Pause.</p>
      <table><tr><th>Zeit</th><th></th><th>Treffer</th><th>Anzahl</th></tr>${rows}</table>` : "";
  }
  function daysHtml(ev) {
    const days = {};
    ev.forEach((e) => { const d = (days[e.d] = days[e.d] || [0, 0, new Set()]); d[1]++; d[0] += e.ok; d[2].add(e.s); });
    const rows = Object.keys(days).sort().reverse().slice(0, 14).map((d) => {
      const [ok, all, ss] = days[d];
      return `<tr><td>${d.slice(8, 10)}.${d.slice(5, 7)}.</td><td>${ss.size}</td><td>${all}</td><td>${pct(ok, all)} %</td></tr>`;
    }).join("");
    return rows ? `<h2>Verlauf</h2><table><tr><th>Tag</th><th>Runden</th><th>Anzahl</th><th>Treffer</th></tr>${rows}</table>` : "";
  }
  function resetButton(mod, back) {
    $("reset").onclick = () => {
      if (!confirm("Wirklich den ganzen Fortschritt für dieses Thema löschen?")) return;
      state.events = state.events.filter((e) => e.m !== mod.id);
      state.blitz = state.blitz.filter((e) => e.m !== mod.id);
      Object.keys(state.items).forEach((k) => { if (k.startsWith(mod.id + ":")) delete state.items[k]; });
      save(); back();
    };
  }
  function showSheet(html) { $sheet.innerHTML = html; document.body.classList.add("sheet-preview"); }
  const sheetHead = (title) => `<h2>${esc(title)}</h2><div class="meta"><span>Name: ______________________</span><span>${new Date().toLocaleDateString("de-CH")}</span></div>`;
  function speak(text) {
    try {
      if (!window.speechSynthesis) return;
      speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text.replace(/\//g, ", "));
      u.lang = "fr-FR"; u.rate = 0.85;
      speechSynthesis.speak(u);
    } catch (e) {}
  }

  // =====================================================================
  // ENGINE 1: Lückentext (Deutsch-Wortpaare)
  // =====================================================================
  const Luecke = {
    prepare(mod) {
      const stemToPair = {};
      Object.entries(mod.paare).forEach(([name, p]) => p.optionen.forEach((o) => (stemToPair[o.toLowerCase()] = name)));
      mod.items = mod.saetze.map((text) => {
        const segs = []; let last = 0;
        text.replace(/\{([^}]+)\}/g, (m, inner, idx) => {
          if (idx > last) segs.push({ text: text.slice(last, idx) });
          const answers = inner.split("/").map((s) => s.trim());
          const pair = stemToPair[answers[0].toLowerCase()];
          if (!pair) console.warn("Kein Wortpaar für", inner, "in", text);
          segs.push({ gap: true, answers, pair });
          last = idx + m.length;
        });
        if (last < text.length) segs.push({ text: text.slice(last) });
        return { id: mod.id + ":" + hash(text), text, segs, pairs: [...new Set(segs.filter((s) => s.gap).map((s) => s.pair))] };
      });
    },
    summary(mod) { return `${mod.items.filter((it) => sitzt(it.id)).length} von ${mod.items.length} Sätzen sitzen`; },
    st(mod) { return settings(mod, { pairs: Object.keys(mod.paare), mode: "waehlen", count: 10, rules: true, printN: 15 }); },
    pool(mod) { const st = this.st(mod); return mod.items.filter((it) => it.pairs.every((p) => st.pairs.includes(p))); },

    literal(segs, i) {
      const t = segs[i].text, W = "[^\\s.,!?;:«»\"“”'’]+";
      const prevGap = i > 0 && segs[i - 1].gap, nextGap = i < segs.length - 1 && segs[i + 1].gap;
      let lead = "", mid = t, tail = "";
      if (prevGap) { const m = t.match(new RegExp("^" + W)); if (m) { lead = m[0]; mid = mid.slice(lead.length); } }
      if (nextGap) { const m = mid.match(new RegExp(W + "$")); if (m) { tail = m[0]; mid = mid.slice(0, -tail.length); } }
      return (lead ? "<b>" + esc(lead) + "</b>" : "") + esc(mid) + (tail ? "<b>" + esc(tail) + "</b>" : "");
    },

    view(mod) {
      clearScreen();
      const st = this.st(mod), names = Object.keys(mod.paare), n = this.pool(mod).length;
      $app.innerHTML = `
        <div class="fach">${esc(mod.fach)}</div><h1>${esc(mod.titel)}</h1>
        <div class="card stack">
          <div><b>Welche Wortpaare?</b></div>${chipsHtml(names, st.pairs)}
          <div class="muted">${n} Sätze passen zu dieser Auswahl</div>
          <div class="row"><span>Antworten:</span>${seg("mode", ["waehlen", "tippen"], st.mode, ["wählen", "tippen"])}</div>
          <div class="row"><span>Sätze pro Runde:</span>${seg("count", [10, 20, 30], st.count)}</div>
        </div>
        <div class="stack">
          <button class="primary big" id="go" ${n ? "" : "disabled"}>Üben</button>
          <button class="big" id="print" ${n ? "" : "disabled"}>Übungsblatt zum Drucken</button>
          <button class="big" id="progress">Mein Fortschritt</button>
        </div>
        <h2>Merksätze</h2>
        ${names.map((p) => `<details class="card tip"><summary>${esc(p)}</summary><p>${esc(mod.paare[p].tipp)}</p></details>`).join("")}`;
      bindChips(st, "pairs", names, () => this.view(mod));
      on("[data-mode]", (b) => { st.mode = b.dataset.mode; save(); this.view(mod); });
      on("[data-count]", (b) => { st.count = +b.dataset.count; save(); this.view(mod); });
      $("go").onclick = () => this.start(mod);
      $("print").onclick = () => this.printView(mod);
      $("progress").onclick = () => this.progress(mod);
    },

    start(mod) {
      const st = this.st(mod), queue = pickDue(this.pool(mod), st.count);
      session = { mod, st, queue, idx: 0, id: Date.now().toString(36), start: Date.now(), requeued: new Set(), ok: 0, all: 0, byPair: {} };
      startTimer();
      this.newItem();
    },
    newItem() {
      const item = session.queue[session.idx];
      session.cur = { item, gaps: item.segs.filter((s) => s.gap).map(() => ({ tries: 0, done: false, ok: false, shown: "", wrong: [] })), g: 0, hint: "" };
      this.render();
    },
    render() {
      const { item, gaps, g } = session.cur, done = g >= gaps.length;
      let gi = 0;
      const sentence = item.segs.map((s, i) => {
        if (!s.gap) return this.literal(item.segs, i);
        const gs = gaps[gi], cls = gs.done ? (gs.ok ? "ok" : "bad") : gi === g ? "current" : "";
        const content = gs.done ? esc(gs.shown) : gi === g ? "?" : "&nbsp;";
        gi++;
        return `<span class="gap ${cls}">${content}</span>`;
      }).join("");
      let controls = "";
      if (!done) {
        const sg = item.segs.filter((s) => s.gap)[g], pair = session.mod.paare[sg.pair];
        controls = session.st.mode === "waehlen"
          ? `<div class="options">${pair.optionen.map((o) => { const v = caseLike(o, sg.answers[0]), w = gaps[g].wrong.includes(v); return `<button data-v="${esc(v)}" class="${w ? "wrong" : ""}" ${w ? "disabled" : ""}>${esc(v)}</button>`; }).join("")}</div>`
          : `<div class="row" style="margin-top:1.2rem"><input class="type" id="typed" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Wortteil eintippen"><button class="primary" id="check">Prüfen</button></div>
             <div class="muted" style="margin-top:.4rem">Nur den fehlenden Teil eintippen. Gross-/Kleinschreibung zählt.</div>`;
      } else {
        const allOk = gaps.every((x) => x.ok);
        controls = `<div class="feedback ${allOk ? "ok" : "bad"}">${allOk ? "Richtig!" : "Die rot markierten Lücken kommen später nochmals."}</div>
          <button class="primary big" id="next" style="margin-top:1rem">${session.idx + 1 < session.queue.length ? "Weiter" : "Fertig"}</button>`;
      }
      $app.innerHTML = `
        <div class="status"><span>Satz ${session.idx + 1} von ${session.queue.length}</span><span id="clock">${fmtTime(Date.now() - session.start)}</span></div>
        <div class="bar"><div style="width:${pct(session.idx, session.queue.length)}%"></div></div>
        <div class="card"><div class="sentence">${sentence}</div></div>
        ${controls}
        ${session.cur.hint ? `<div class="hint">${session.cur.hint}</div>` : ""}
        <div style="margin-top:2rem"><button id="stop">Runde beenden</button></div>`;
      on("[data-v]", (b) => this.answer(b.dataset.v));
      const inp = $("typed");
      if (inp) { inp.focus(); const go = () => inp.value.trim() && this.answer(inp.value.trim()); $("check").onclick = go; inp.onkeydown = (e) => { if (e.key === "Enter") { e.preventDefault(); go(); } }; }
      const nx = $("next");
      if (nx) { nx.onclick = () => this.next(); nx.focus(); }
      $("stop").onclick = () => this.end();
    },
    answer(v) {
      const cur = session.cur, gs = cur.gaps[cur.g], sg = cur.item.segs.filter((s) => s.gap)[cur.g];
      const correct = sg.answers.includes(v), tipp = esc(session.mod.paare[sg.pair].tipp);
      if (correct || gs.tries >= 1) {
        gs.done = true; gs.ok = correct && gs.tries === 0; gs.shown = correct ? v : sg.answers[0];
        cur.hint = correct ? "" : `Richtig ist <b>${esc(sg.answers.join(" oder "))}</b>.<br>${tipp}`;
        logEvent({ p: sg.pair, ok: gs.ok ? 1 : 0 });
        session.all++; if (gs.ok) session.ok++;
        const b = (session.byPair[sg.pair] = session.byPair[sg.pair] || [0, 0]); b[1]++; if (gs.ok) b[0]++;
        cur.g++;
      } else {
        gs.tries++; gs.wrong.push(v);
        cur.hint = `<b>Tipp:</b> ${tipp}<br>Versuch es nochmals.`;
      }
      if (cur.g >= cur.gaps.length) {
        const allOk = cur.gaps.every((x) => x.ok);
        rate(cur.item.id, allOk);
        if (!allOk && !session.requeued.has(cur.item.id)) { session.requeued.add(cur.item.id); session.queue.push(cur.item); }
        save();
      }
      this.render();
    },
    next() { session.idx++; if (session.idx >= session.queue.length) this.end(); else this.newItem(); },
    end() { const m = session.mod; summaryScreen("Lücken", session.byPair, () => this.start(m), () => this.view(m)); },

    progress(mod) {
      clearScreen();
      const ev = state.events.filter((e) => e.m === mod.id);
      const rows = Object.keys(mod.paare).map((p) => {
        const list = ev.filter((e) => e.p === p), last = list.slice(-30), ok = last.filter((e) => e.ok).length;
        const items = mod.items.filter((it) => it.pairs.length === 1 && it.pairs[0] === p);
        return `<tr><td>${esc(p)}</td><td style="width:35%">${list.length ? meter(pct(ok, last.length)) : ""}</td><td>${list.length ? pct(ok, last.length) + " %" : "–"}</td><td>${items.filter((it) => sitzt(it.id)).length}/${items.length}</td></tr>`;
      }).join("");
      $app.innerHTML = `<div class="fach">${esc(mod.fach)} · ${esc(mod.titel)}</div><h1>Mein Fortschritt</h1>
        <h2>Pro Wortpaar</h2><p class="muted">Balken: Treffer bei den letzten 30 Lücken. Rechts: Sätze, die sitzen (3× hintereinander richtig).</p>
        ${ev.length ? `<table><tr><th>Wortpaar</th><th></th><th>Treffer</th><th>sitzt</th></tr>${rows}</table>` : "<p>Noch keine Übungen.</p>"}
        ${daysHtml(ev)}${concentrationHtml(ev)}
        <div class="stack" style="margin-top:1.5rem"><button class="big" id="back">Zurück</button><button id="reset" class="muted">Fortschritt für dieses Thema löschen</button></div>`;
      $("back").onclick = () => this.view(mod);
      resetButton(mod, () => this.progress(mod));
    },

    printView(mod) {
      clearScreen();
      const st = this.st(mod);
      $app.innerHTML = `<div class="fach">${esc(mod.fach)} · ${esc(mod.titel)}</div><h1>Übungsblatt</h1>
        <div class="card stack">
          <div class="muted">Es kommen vor allem Sätze, die noch nicht sitzen. «Neues Blatt» gibt eine neue Mischung.</div>
          <div class="row"><span>Anzahl Sätze:</span>${seg("n", [10, 15, 20, 25], st.printN)}</div>
          <label class="row"><input type="checkbox" id="rules" ${st.rules ? "checked" : ""}> Merksätze aufs Blatt</label>
          <div class="row"><button id="new">Neues Blatt</button><button class="primary" id="doprint">Drucken</button></div>
        </div><button id="back">Zurück</button><p class="muted">Vorschau (Seite 2 ist das Lösungsblatt):</p>`;
      on("[data-n]", (b) => { st.printN = +b.dataset.n; save(); this.printView(mod); });
      $("rules").onchange = (e) => { st.rules = e.target.checked; save(); this.sheet(mod); };
      $("new").onclick = () => this.sheet(mod);
      $("doprint").onclick = () => window.print();
      $("back").onclick = () => this.view(mod);
      this.sheet(mod);
    },
    sheet(mod) {
      const st = this.st(mod), items = pickDue(this.pool(mod), st.printN);
      const used = Object.keys(mod.paare).filter((p) => items.some((it) => it.pairs.includes(p)));
      const line = (it, sol) => it.segs.map((s, i) => s.gap ? (sol ? `<span class="sol">${esc(s.answers.join("/"))}</span>` : `<span class="blank">&nbsp;</span>`) : this.literal(it.segs, i)).join("");
      showSheet(`<div class="sheet">${sheetHead(mod.titel + ": " + used.join(", "))}
        ${st.rules ? `<div class="rules">${used.map((p) => `<p><b>${esc(p)}:</b> ${esc(mod.paare[p].tipp)}</p>`).join("")}</div>` : ""}
        <ol>${items.map((it) => `<li>${line(it, false)}</li>`).join("")}</ol>
        <div class="page-break"><h2>Lösungen</h2><ol>${items.map((it) => `<li>${line(it, true)}</li>`).join("")}</ol></div></div>`);
    },
  };

  // Gemeinsamer Abschluss-Bildschirm
  function summaryScreen(unit, byGroup, again, back) {
    stopTimer(); save();
    const s = session, dur = Date.now() - s.start;
    const rows = Object.entries(byGroup).map(([p, [ok, all]]) => `<tr><td>${esc(p)}</td><td>${ok}/${all}</td><td style="width:40%">${meter(pct(ok, all))}</td></tr>`).join("");
    $app.innerHTML = `<h1>Runde fertig</h1>
      <div class="card"><div style="font-size:1.4rem"><b>${pct(s.ok, s.all)} %</b> beim ersten Versuch richtig</div>
      <div class="muted">${s.ok} von ${s.all} ${unit} · Dauer ${fmtTime(dur)}</div></div>
      ${rows ? `<table><tr><th>Thema</th><th>richtig</th><th></th></tr>${rows}</table>` : ""}
      ${s.extra || ""}
      <div class="stack" style="margin-top:1.2rem"><button class="primary big" id="again">Noch eine Runde</button><button class="big" id="back">Zurück</button></div>`;
    $("again").onclick = again;
    $("back").onclick = back;
    session = null;
  }

  // =====================================================================
  // ENGINE 2: Sachrechnen (Mathe) – Aufgaben werden jedes Mal neu erzeugt
  // =====================================================================
  const Rechnen = {
    prepare(mod) { mod.generatoren.forEach((g, i) => (g.id = mod.id + ":g" + i)); },
    summary(mod) {
      const ev = state.events.filter((e) => e.m === mod.id).slice(-30);
      return ev.length ? `Letzte ${ev.length} Aufgaben: ${pct(ev.filter((e) => e.ok).length, ev.length)} % richtig` : "Noch nicht geübt";
    },
    st(mod) { return settings(mod, { kats: Object.keys(mod.kategorien), count: 8, blitzMin: 2, printN: 8 }); },

    make(mod, n) {
      const st = this.st(mod);
      const gens = mod.generatoren.filter((g) => st.kats.includes(g.kat));
      if (!gens.length) return [];
      // schwächere Aufgabentypen kommen öfter
      const weight = (g) => {
        const ev = state.events.filter((e) => e.g === g.id).slice(-10);
        return 1 + (ev.length ? 2 * (1 - ev.filter((e) => e.ok).length / ev.length) : 1);
      };
      const out = [], order = shuffle(gens.slice());
      for (let i = 0; i < n; i++) {
        let g;
        if (i < order.length) g = order[i];
        else { const ws = gens.map(weight), sum = ws.reduce((a, b) => a + b, 0); let x = Math.random() * sum; g = gens.find((_, j) => (x -= ws[j]) < 0) || gens[0]; }
        out.push(Object.assign({ gen: g }, g.gen(R, F)));
      }
      return shuffle(out);
    },

    view(mod) {
      clearScreen();
      const st = this.st(mod), names = Object.keys(mod.kategorien);
      $app.innerHTML = `
        <div class="fach">${esc(mod.fach)}</div><h1>${esc(mod.titel)}</h1>
        <div class="card stack">
          <div><b>Welche Themen?</b></div>${chipsHtml(names, st.kats)}
          <div class="row"><span>Aufgaben pro Runde:</span>${seg("count", [5, 8, 12], st.count)}</div>
          <div class="muted">Jede Aufgabe ist neu, mit anderen Zahlen. Rechne auf einem Blatt mit und tippe nur das Resultat ein.</div>
        </div>
        <div class="stack">
          <button class="primary big" id="go" ${st.kats.length ? "" : "disabled"}>Üben</button>
          <button class="big" id="blitz">Blitzrunde fürs Tempo</button>
          <button class="big" id="print" ${st.kats.length ? "" : "disabled"}>Prüfungsblatt zum Drucken</button>
          <button class="big" id="progress">Mein Fortschritt</button>
        </div>
        <h2>So geht's</h2>
        ${names.map((k) => `<details class="card tip"><summary>${esc(k)}</summary><p>${esc(mod.kategorien[k])}</p></details>`).join("")}
        <details class="card tip"><summary>Punkte holen an der Prüfung</summary><p>Rechnungsweg aufschreiben (gibt Teilpunkte), Masseinheit nicht vergessen, Antwortsatz mit Schlusspunkt.</p></details>`;
      bindChips(st, "kats", names, () => this.view(mod));
      on("[data-count]", (b) => { st.count = +b.dataset.count; save(); this.view(mod); });
      $("go").onclick = () => this.start(mod);
      $("blitz").onclick = () => this.blitzView(mod);
      $("print").onclick = () => this.printView(mod);
      $("progress").onclick = () => this.progress(mod);
    },

    start(mod) {
      const st = this.st(mod);
      session = { mod, st, queue: this.make(mod, st.count), idx: 0, id: Date.now().toString(36), start: Date.now(), ok: 0, all: 0, byGroup: {} };
      startTimer(() => fmtTime(Date.now() - session.cur.start) + " (Total " + fmtTime(Date.now() - session.start) + ")");
      this.newTask();
    },
    newTask() {
      session.cur = { task: session.queue[session.idx], tries: 0, done: false, ok: false, start: Date.now(), msg: "" };
      this.render();
    },
    render() {
      const c = session.cur, t = c.task;
      const unit = t.typ === "zahl" && t.einheit ? `<span style="align-self:center">${esc(t.einheit)}</span>` : t.typ === "chf" ? `<span style="align-self:center">Fr.</span>` : "";
      $app.innerHTML = `
        <div class="status"><span>Aufgabe ${session.idx + 1} von ${session.queue.length} · ${esc(t.gen.kat)}</span><span id="clock">0:00</span></div>
        <div class="bar"><div style="width:${pct(session.idx, session.queue.length)}%"></div></div>
        <div class="card task">${t.text}</div>
        ${!c.done ? `
          <div class="muted" style="margin-top:.8rem">${esc(t.frage || "Resultat")}:</div>
          <div class="row" style="margin-top:.3rem"><input class="type" id="typed" autocomplete="off" inputmode="${t.typ === "dauer" ? "text" : "decimal"}" placeholder="${inputHint[t.typ]}">${unit}<button class="primary" id="check">Prüfen</button></div>`
        : ""}
        ${c.msg}
        ${c.done ? `<div class="card weg"><b>Rechnungsweg</b><ol>${t.weg.map((l) => `<li>${esc(l)}</li>`).join("")}</ol>
            <b>Antwortsatz</b><p>${esc(t.satz)}</p></div>
          <button class="primary big" id="next">${session.idx + 1 < session.queue.length ? "Weiter" : "Fertig"}</button>` : ""}
        <div style="margin-top:2rem"><button id="stop">Runde beenden</button></div>`;
      const inp = $("typed");
      if (inp) { inp.focus(); const go = () => inp.value.trim() && this.answer(inp.value); $("check").onclick = go; inp.onkeydown = (e) => { if (e.key === "Enter") { e.preventDefault(); go(); } }; }
      const nx = $("next"); if (nx) { nx.onclick = () => this.next(); nx.focus(); }
      $("stop").onclick = () => this.end();
    },
    answer(raw) {
      const c = session.cur, t = c.task, v = parseAnswer(t.typ, raw);
      if (v === null) { c.msg = `<div class="hint">Das verstehe ich nicht. Schreib es so: ${inputHint[t.typ]}</div>`; return this.render(); }
      const correct = sameAnswer(t.typ, v, t.antwort);
      if (correct || c.tries >= 1) {
        c.done = true; c.ok = correct && c.tries === 0;
        const secs = Math.round((Date.now() - c.start) / 1000);
        c.msg = correct
          ? `<div class="feedback ok">Richtig: ${esc(showAnswer(t.typ, t.antwort, t.einheit))} (${secs} Sek.)</div>`
          : `<div class="feedback bad">Richtig wäre: <b>${esc(showAnswer(t.typ, t.antwort, t.einheit))}</b>. Schau dir den Rechnungsweg an.</div>`;
        logEvent({ p: t.gen.kat, g: t.gen.id, ok: c.ok ? 1 : 0, dt: secs });
        session.all++; if (c.ok) session.ok++;
        const b = (session.byGroup[t.gen.kat] = session.byGroup[t.gen.kat] || [0, 0]); b[1]++; if (c.ok) b[0]++;
        if (!c.ok && !session.requeued) { session.requeued = true; session.queue.push(Object.assign({ gen: t.gen }, t.gen.gen(R, F))); }
        save();
      } else {
        c.tries++;
        c.msg = `<div class="hint"><b>Noch nicht.</b> Du hast ${esc(showAnswer(t.typ, v, t.einheit))} geschrieben.<br><b>Tipp:</b> ${esc(t.tipp)}<br>Versuch es nochmals.</div>`;
      }
      this.render();
    },
    next() { session.idx++; if (session.idx >= session.queue.length) this.end(); else this.newTask(); },
    end() {
      const ev = state.events.filter((e) => e.s === session.id && e.dt);
      session.extra = ev.length ? `<p class="muted">Durchschnittlich ${Math.round(ev.reduce((a, e) => a + e.dt, 0) / ev.length)} Sekunden pro Aufgabe.</p>` : "";
      const m = session.mod; summaryScreen("Aufgaben", session.byGroup, () => this.start(m), () => this.view(m));
    },

    // ---- Blitzrunde ----
    blitzView(mod) {
      clearScreen();
      const st = this.st(mod);
      const mine = state.blitz.filter((b) => b.m === mod.id && b.min === st.blitzMin);
      const best = mine.reduce((m, b) => Math.max(m, b.ok), 0);
      $app.innerHTML = `<div class="fach">${esc(mod.fach)}</div><h1>Blitzrunde</h1>
        <div class="card stack">
          <div>Kurze Kopfrechnungen mit Zeiten, Geld und km/h, so viele wie möglich in der vorgegebenen Zeit. Ist eine falsch, siehst du kurz die Lösung, dann geht es weiter.</div>
          <div class="row"><span>Dauer:</span>${seg("bm", [2, 3, 5], st.blitzMin, ["2 Min.", "3 Min.", "5 Min."])}</div>
          ${best ? `<div class="muted">Deine Bestmarke für ${st.blitzMin} Min.: <b>${best} richtig</b></div>` : ""}
        </div>
        <button class="primary big" id="go">Start</button>
        ${mine.length ? `<h2>Letzte Blitzrunden (${st.blitzMin} Min.)</h2><table><tr><th>Tag</th><th>richtig</th><th>von</th><th>Ø Sek.</th></tr>${mine.slice(-8).reverse().map((b) => `<tr><td>${b.d.slice(8, 10)}.${b.d.slice(5, 7)}.</td><td>${b.ok}</td><td>${b.n}</td><td>${b.avg}</td></tr>`).join("")}</table>` : ""}
        <div style="margin-top:1.5rem"><button id="back">Zurück</button></div>`;
      on("[data-bm]", (b) => { st.blitzMin = +b.dataset.bm; save(); this.blitzView(mod); });
      $("go").onclick = () => this.blitzStart(mod);
      $("back").onclick = () => this.view(mod);
    },
    blitzStart(mod) {
      const st = this.st(mod);
      session = { mod, blitz: true, id: Date.now().toString(36), start: Date.now(), end: Date.now() + st.blitzMin * 60000, n: 0, ok: 0, wrong: [], lock: false };
      startTimer(() => {
        const left = session.end - Date.now();
        if (left <= 0) { this.blitzEnd(); return "0:00"; }
        return fmtTime(left);
      });
      this.blitzNext();
    },
    blitzNext() {
      if (!session || !session.blitz) return;
      session.task = R.pick(session.mod.blitz)(R, F);
      session.lock = false;
      const t = session.task;
      $app.innerHTML = `<div class="status"><span>Richtig: ${session.ok} von ${session.n}</span><span id="clock">${fmtTime(session.end - Date.now())}</span></div>
        <div class="card" style="font-size:1.5rem;text-align:center;padding:1.5rem">${esc(t.text)}</div>
        <div class="row"><input class="type" id="typed" autocomplete="off" inputmode="${t.typ === "dauer" ? "text" : "decimal"}" placeholder="${inputHint[t.typ]}">${t.einheit ? `<span style="align-self:center">${esc(t.einheit)}</span>` : ""}<button class="primary" id="check">OK</button></div>
        <div id="fb"></div>
        <div style="margin-top:2rem"><button id="stop">Abbrechen</button></div>`;
      const inp = $("typed"); inp.focus();
      const go = () => {
        if (session.lock || !inp.value.trim()) return;
        const v = parseAnswer(t.typ, inp.value);
        if (v === null) { $("fb").innerHTML = `<div class="hint">Schreib es so: ${inputHint[t.typ]}</div>`; return; }
        session.lock = true; session.n++;
        const ok = sameAnswer(t.typ, v, t.antwort);
        logEvent({ p: "Blitz", ok: ok ? 1 : 0 });
        if (ok) { session.ok++; $("fb").innerHTML = `<div class="feedback ok">Richtig!</div>`; setTimeout(() => this.blitzNext(), 350); }
        else {
          session.wrong.push(`${t.text.replace("?", showAnswer(t.typ, t.antwort, t.einheit))}`);
          $("fb").innerHTML = `<div class="feedback bad">Richtig: <b>${esc(showAnswer(t.typ, t.antwort, t.einheit))}</b></div>`;
          setTimeout(() => this.blitzNext(), 1800);
        }
      };
      $("check").onclick = go; inp.onkeydown = (e) => { if (e.key === "Enter") { e.preventDefault(); go(); } };
      $("stop").onclick = () => { stopTimer(); const m = session.mod; session = null; this.blitzView(m); };
    },
    blitzEnd() {
      stopTimer();
      const s = session; if (!s || !s.blitz) return;
      const st = this.st(s.mod);
      const avg = s.n ? Math.round((st.blitzMin * 60) / s.n) : 0;
      const prevBest = state.blitz.filter((b) => b.m === s.mod.id && b.min === st.blitzMin).reduce((m, b) => Math.max(m, b.ok), 0);
      state.blitz.push({ m: s.mod.id, d: today(), min: st.blitzMin, n: s.n, ok: s.ok, avg });
      save();
      session = null;
      $app.innerHTML = `<h1>Zeit um!</h1>
        <div class="card"><div style="font-size:1.4rem"><b>${s.ok} richtig</b> von ${s.n}</div>
        <div class="muted">ca. ${avg} Sekunden pro Aufgabe${s.ok > prevBest && prevBest ? " · neue Bestmarke!" : ""}</div></div>
        ${s.wrong.length ? `<h2>Das schauen wir nochmals an</h2><div class="card">${s.wrong.map((w) => esc(w)).join("<br>")}</div>` : ""}
        <div class="stack" style="margin-top:1rem"><button class="primary big" id="again">Nochmals</button><button class="big" id="back">Zurück</button></div>`;
      $("again").onclick = () => this.blitzStart(s.mod);
      $("back").onclick = () => this.blitzView(s.mod);
    },

    progress(mod) {
      clearScreen();
      const ev = state.events.filter((e) => e.m === mod.id && e.p !== "Blitz");
      const rows = Object.keys(mod.kategorien).map((k) => {
        const list = ev.filter((e) => e.p === k), last = list.slice(-20), ok = last.filter((e) => e.ok).length;
        const tm = last.filter((e) => e.dt), avg = tm.length ? Math.round(tm.reduce((a, e) => a + e.dt, 0) / tm.length) : null;
        const first = list.filter((e) => e.dt).slice(0, 10), avg0 = first.length ? Math.round(first.reduce((a, e) => a + e.dt, 0) / first.length) : null;
        return `<tr><td>${esc(k)}</td><td style="width:30%">${list.length ? meter(pct(ok, last.length)) : ""}</td><td>${list.length ? pct(ok, last.length) + " %" : "–"}</td><td>${avg !== null ? avg + " s" : "–"}${avg0 !== null && list.length > 15 ? `<div class="muted">am Anfang ${avg0} s</div>` : ""}</td></tr>`;
      }).join("");
      const gens = mod.generatoren.map((g) => {
        const l = ev.filter((e) => e.g === g.id).slice(-10);
        return l.length ? `<tr><td>${esc(g.name)}</td><td>${pct(l.filter((e) => e.ok).length, l.length)} %</td><td class="muted">${l.length}</td></tr>` : "";
      }).join("");
      const bl = state.blitz.filter((b) => b.m === mod.id);
      $app.innerHTML = `<div class="fach">${esc(mod.fach)} · ${esc(mod.titel)}</div><h1>Mein Fortschritt</h1>
        <h2>Pro Thema</h2><p class="muted">Treffer bei den letzten 20 Aufgaben und durchschnittliche Zeit pro Aufgabe.</p>
        ${ev.length ? `<table><tr><th>Thema</th><th></th><th>Treffer</th><th>Ø Zeit</th></tr>${rows}</table>` : "<p>Noch keine Aufgaben gelöst.</p>"}
        ${gens ? `<h2>Pro Aufgabentyp</h2><table><tr><th>Aufgabe</th><th>Treffer</th><th>Anzahl</th></tr>${gens}</table>` : ""}
        ${bl.length ? `<h2>Blitzrunden</h2><table><tr><th>Tag</th><th>Dauer</th><th>richtig</th><th>Ø Sek.</th></tr>${bl.slice(-10).reverse().map((b) => `<tr><td>${b.d.slice(8, 10)}.${b.d.slice(5, 7)}.</td><td>${b.min} Min.</td><td>${b.ok}/${b.n}</td><td>${b.avg}</td></tr>`).join("")}</table>` : ""}
        ${daysHtml(ev)}${concentrationHtml(ev)}
        <div class="stack" style="margin-top:1.5rem"><button class="big" id="back">Zurück</button><button id="reset" class="muted">Fortschritt für dieses Thema löschen</button></div>`;
      $("back").onclick = () => this.view(mod);
      resetButton(mod, () => this.progress(mod));
    },

    printView(mod) {
      clearScreen();
      const st = this.st(mod);
      $app.innerHTML = `<div class="fach">${esc(mod.fach)} · ${esc(mod.titel)}</div><h1>Prüfungsblatt</h1>
        <div class="card stack">
          <div class="muted">Aufgebaut wie die Prüfung: Aufgabe, Rechnungsweg, Antwortsatz, Punkte. Startzeit und Endzeit aufschreiben, dann siehst du, wie schnell du bist.</div>
          <div class="row"><span>Anzahl Aufgaben:</span>${seg("n", [6, 8, 10, 12], st.printN)}</div>
          <div class="row"><button id="new">Neue Aufgaben</button><button class="primary" id="doprint">Drucken</button></div>
        </div><button id="back">Zurück</button><p class="muted">Vorschau (danach kommt das Lösungsblatt):</p>`;
      on("[data-n]", (b) => { st.printN = +b.dataset.n; save(); this.printView(mod); });
      $("new").onclick = () => this.sheet(mod);
      $("doprint").onclick = () => window.print();
      $("back").onclick = () => this.view(mod);
      this.sheet(mod);
    },
    sheet(mod) {
      const st = this.st(mod), tasks = this.make(mod, st.printN);
      const pts = (t) => (t.weg.length >= 3 ? 3 : 2);
      const max = tasks.reduce((a, t) => a + pts(t), 0);
      let lastKat = null;
      const rows = tasks.slice().sort((a, b) => Object.keys(mod.kategorien).indexOf(a.gen.kat) - Object.keys(mod.kategorien).indexOf(b.gen.kat)).map((t, i) => {
        const head = t.gen.kat !== lastKat ? `<tr class="kat"><td colspan="5">${esc(t.gen.kat)}</td></tr>` : "";
        lastKat = t.gen.kat; t.nr = i + 1;
        return head + `<tr class="task-row"><td>${i + 1}.</td><td>${t.text}</td><td></td><td></td><td class="pts">/${pts(t)}</td></tr>`;
      }).join("");
      const sorted = tasks.slice().sort((a, b) => a.nr - b.nr);
      showSheet(`<div class="sheet exam">
        <div class="exam-head"><div><b>Sachrechnen im Kopf</b> · Übungsprüfung</div><div>${new Date().toLocaleDateString("de-CH")}</div></div>
        <div class="exam-meta"><span>Name: ________________</span><span>Start: ______ Ende: ______</span><span>Punkte: ____ / ${max}</span></div>
        <div class="muted small">Rechnungsweg aufschreiben (gibt Teilpunkte). Masse nicht vergessen! Antwortsatz mit Schlusspunkt.</div>
        <table class="exam-table"><tr><th>Nr.</th><th>Aufgabe</th><th>Rechnungsweg / Notizen</th><th>Lösung (Antwortsatz)</th><th>Punkte</th></tr>${rows}</table>
        <div class="page-break"><h2>Lösungen</h2>
          <table class="exam-table sol-table"><tr><th>Nr.</th><th>Rechnungsweg</th><th>Antwortsatz</th></tr>
          ${sorted.map((t) => `<tr><td>${t.nr}.</td><td>${t.weg.map(esc).join("<br>")}</td><td><span class="sol">${esc(t.satz)}</span></td></tr>`).join("")}</table></div>
      </div>`);
    },
  };

  // =====================================================================
  // ENGINE 3: Vokabeln (Französisch)
  // =====================================================================
  const norm = (s) => s.toLowerCase().replace(/[’`´]/g, "'").replace(/\s*\/\s*/g, "/").replace(/\s*,\s*/g, "/").replace(/[.!?]+$/, "").replace(/\s+/g, " ").trim();
  const noAccent = (s) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/œ/g, "oe");
  function mask(fr) {
    return fr.split(" ").map((w, i) => (["le", "la", "les", "un", "une", "l'", "du", "des", "de", "je", "j'ai"].includes(w.toLowerCase()) && i === 0 ? w : w[0] + w.slice(1).replace(/[^\s\/,'-]/g, "_"))).join(" ");
  }

  const Voci = {
    prepare(mod) {
      mod.items = [];
      Object.entries(mod.gruppen).forEach(([grp, list]) => list.forEach(([fr, de, opt]) => {
        opt = opt || {};
        const base = mod.id + ":" + hash(fr + "|" + de);
        const accept = [fr, ...(opt.auch || [])].map(norm);
        mod.items.push({ id: base + ":df", dir: "de-fr", fr, de, grp, accept, info: opt.info });
        mod.items.push({ id: base + ":fd", dir: "fr-de", fr, de, grp, accept, info: opt.info });
      }));
    },
    summary(mod) { const df = mod.items.filter((i) => i.dir === "de-fr"); return `${df.filter((i) => sitzt(i.id)).length} von ${df.length} Wörtern kannst du auf Französisch`; },
    st(mod) { return settings(mod, { grps: mod.standard || Object.keys(mod.gruppen), dir: "beide", count: 20, printDir: "de-fr" }); },
    pool(mod) { const st = this.st(mod); return mod.items.filter((i) => st.grps.includes(i.grp) && (st.dir === "beide" || i.dir === st.dir)); },

    view(mod) {
      clearScreen();
      const st = this.st(mod), names = Object.keys(mod.gruppen), n = this.pool(mod).length;
      $app.innerHTML = `
        <div class="fach">${esc(mod.fach)}</div><h1>${esc(mod.titel)}</h1>
        <div class="card stack">
          <div><b>Welche Wörter?</b></div>${chipsHtml(names, st.grps)}
          <div class="row"><span>Richtung:</span>${seg("dir", ["de-fr", "fr-de", "beide"], st.dir, ["Deutsch → Franz", "Franz → Deutsch", "beide"])}</div>
          <div class="row"><span>Wörter pro Runde:</span>${seg("count", [10, 20, 30], st.count)}</div>
          <div class="muted">Deutsch → Franz: du schreibst das Wort. Franz → Deutsch: du wählst aus. ${n} Karten in dieser Auswahl.</div>
        </div>
        <div class="stack">
          <button class="primary big" id="go" ${n ? "" : "disabled"}>Üben</button>
          <button class="big" id="print">Wörtliblatt zum Drucken</button>
          <button class="big" id="list">Wörterliste ansehen</button>
          <button class="big" id="progress">Mein Fortschritt</button>
        </div>`;
      bindChips(st, "grps", names, () => this.view(mod));
      on("[data-dir]", (b) => { st.dir = b.dataset.dir; save(); this.view(mod); });
      on("[data-count]", (b) => { st.count = +b.dataset.count; save(); this.view(mod); });
      $("go").onclick = () => this.start(mod);
      $("print").onclick = () => this.printView(mod);
      $("list").onclick = () => this.list(mod);
      $("progress").onclick = () => this.progress(mod);
    },

    list(mod) {
      clearScreen();
      $app.innerHTML = `<div class="fach">${esc(mod.fach)} · ${esc(mod.titel)}</div><h1>Wörterliste</h1>
        ${Object.entries(mod.gruppen).map(([g, l]) => `<h2>${esc(g)}</h2><table>${l.map(([fr, de]) => `<tr><td><button class="say" data-say="${esc(fr)}" aria-label="anhören">🔊</button> ${esc(fr)}</td><td>${esc(de)}</td></tr>`).join("")}</table>`).join("")}
        <div style="margin-top:1.5rem"><button class="big" id="back">Zurück</button></div>`;
      on("[data-say]", (b) => speak(b.dataset.say));
      $("back").onclick = () => this.view(mod);
    },

    start(mod) {
      const st = this.st(mod);
      session = { mod, st, queue: pickDue(this.pool(mod), st.count), idx: 0, id: Date.now().toString(36), start: Date.now(), requeued: new Set(), ok: 0, all: 0, byGroup: {} };
      startTimer();
      this.newCard();
    },
    newCard() {
      const it = session.queue[session.idx];
      let opts = null;
      if (it.dir === "fr-de") {
        const others = shuffle(session.mod.items.filter((x) => x.dir === "fr-de" && x.de !== it.de)).sort((a, b) => (a.grp === it.grp ? 0 : 1) - (b.grp === it.grp ? 0 : 1)).slice(0, 3);
        opts = shuffle([it.de, ...others.map((o) => o.de)]);
      }
      session.cur = { it, opts, tries: 0, wrong: [], done: false, ok: false, copy: false, msg: "" };
      this.render();
    },
    render() {
      const c = session.cur, it = c.it;
      const prompt = it.dir === "fr-de"
        ? `<div class="muted">Was heisst auf Deutsch?</div><div class="word">${esc(it.fr)} <button class="say" id="say">🔊</button></div>`
        : `<div class="muted">Wie heisst auf Französisch?</div><div class="word">${esc(it.de)}</div>${it.info ? `<div class="muted">(${esc(it.info)})</div>` : ""}`;
      let controls = "";
      if (!c.done) {
        if (it.dir === "fr-de") controls = `<div class="options words">${c.opts.map((o) => `<button data-v="${esc(o)}" ${c.wrong.includes(o) ? 'class="wrong" disabled' : ""}>${esc(o)}</button>`).join("")}</div>`;
        else controls = `<div class="row" style="margin-top:1rem"><input class="type" id="typed" autocomplete="off" autocapitalize="off" spellcheck="false" lang="fr" placeholder="${c.copy ? "Schreib es einmal ab" : "auf Französisch"}"><button class="primary" id="check">Prüfen</button></div>
          <div class="accents">${["é", "è", "ê", "à", "â", "ç", "î", "ô", "û", "ë", "'"].map((a) => `<button data-acc="${a}">${a}</button>`).join("")}</div>`;
      } else {
        controls = `<button class="primary big" id="next" style="margin-top:1rem">${session.idx + 1 < session.queue.length ? "Weiter" : "Fertig"}</button>`;
      }
      $app.innerHTML = `
        <div class="status"><span>Wort ${session.idx + 1} von ${session.queue.length} · ${esc(it.grp)}</span><span id="clock">${fmtTime(Date.now() - session.start)}</span></div>
        <div class="bar"><div style="width:${pct(session.idx, session.queue.length)}%"></div></div>
        <div class="card">${prompt}</div>
        ${controls}${c.msg}
        <div style="margin-top:2rem"><button id="stop">Runde beenden</button></div>`;
      if ($("say")) $("say").onclick = () => speak(it.fr);
      on("[data-say]", (b) => speak(b.dataset.say));
      on("[data-v]", (b) => this.answer(b.dataset.v));
      const inp = $("typed");
      if (inp) {
        inp.focus();
        const go = () => inp.value.trim() && this.answer(inp.value);
        $("check").onclick = go; inp.onkeydown = (e) => { if (e.key === "Enter") { e.preventDefault(); go(); } };
        on("[data-acc]", (b) => { const p = inp.selectionStart ?? inp.value.length; inp.value = inp.value.slice(0, p) + b.dataset.acc + inp.value.slice(inp.selectionEnd ?? p); inp.focus(); inp.setSelectionRange(p + 1, p + 1); });
      }
      const nx = $("next"); if (nx) { nx.onclick = () => this.next(); nx.focus(); }
      $("stop").onclick = () => this.end();
    },
    finish(ok) {
      const c = session.cur, it = c.it;
      c.done = true; c.ok = ok;
      logEvent({ p: it.grp, dir: it.dir, ok: ok ? 1 : 0 });
      session.all++; if (ok) session.ok++;
      const b = (session.byGroup[it.grp] = session.byGroup[it.grp] || [0, 0]); b[1]++; if (ok) b[0]++;
      rate(it.id, ok);
      if (!ok && !session.requeued.has(it.id)) { session.requeued.add(it.id); session.queue.push(it); }
      save();
    },
    answer(v) {
      const c = session.cur, it = c.it;
      const say = `<button class="say" data-say="${esc(it.fr)}">🔊</button>`;
      if (it.dir === "fr-de") {
        if (v === it.de) { this.finish(c.tries === 0); c.msg = `<div class="feedback ok">Richtig! ${esc(it.fr)} = ${esc(it.de)} ${say}</div>`; }
        else if (c.tries >= 1) { c.wrong.push(v); this.finish(false); c.msg = `<div class="feedback bad">${esc(it.fr)} heisst <b>${esc(it.de)}</b>. ${say}</div>`; }
        else { c.tries++; c.wrong.push(v); c.msg = `<div class="hint"><b>Noch nicht.</b> Tipp: Es fängt mit «${esc(it.de.replace(/^(der|die|das|ein|eine) /i, "").slice(0, 2))}…» an. Versuch es nochmals.</div>`; }
        return this.render();
      }
      const n = norm(v);
      if (c.copy) {
        if (it.accept.includes(n)) { c.done = true; c.msg = `<div class="feedback ok">Gut abgeschrieben! ${say}</div>`; }
        else c.msg = `<div class="hint">Schau genau hin: <b>${esc(it.fr)}</b></div>`;
        return this.render();
      }
      if (it.accept.includes(n)) {
        this.finish(c.tries === 0);
        c.msg = `<div class="feedback ok">Richtig: ${esc(it.fr)} ${say}</div>`;
      } else if (c.tries === 0) {
        c.tries++;
        let tip;
        if (it.accept.some((a) => noAccent(a) === noAccent(n))) tip = "Fast! Achte auf die Akzente (é, è, ê, à, ç …).";
        else if (it.fr.includes("/") && it.fr.split("/").some((p) => norm(p) === n)) tip = "Es fehlt eine Form: Schreib beide Formen (männlich/weiblich), getrennt mit /.";
        else if (/^(le|la|les|un|une) /.test(it.fr) && noAccent(norm(it.fr)).endsWith(noAccent(n))) tip = "Fast! Der Artikel fehlt (le, la, les, un, une).";
        else tip = `So sieht es aus: <b>${esc(mask(it.fr))}</b> (${it.fr.replace(/[\s\/,']/g, "").length} Buchstaben)`;
        c.msg = `<div class="hint"><b>Noch nicht.</b> ${tip}<br>Versuch es nochmals.</div>`;
      } else {
        this.finish(false);
        c.done = false; c.copy = true;
        c.msg = `<div class="feedback bad">Richtig ist: <b>${esc(it.fr)}</b> ${say}<br>Schreib es einmal richtig ab, dann geht's weiter.</div>`;
      }
      this.render();
    },
    next() { session.idx++; if (session.idx >= session.queue.length) this.end(); else this.newCard(); },
    end() { const m = session.mod; summaryScreen("Wörtern", session.byGroup, () => this.start(m), () => this.view(m)); },

    progress(mod) {
      clearScreen();
      const ev = state.events.filter((e) => e.m === mod.id);
      const rows = Object.keys(mod.gruppen).map((g) => {
        const df = mod.items.filter((i) => i.grp === g && i.dir === "de-fr"), fd = mod.items.filter((i) => i.grp === g && i.dir === "fr-de");
        const a = df.filter((i) => sitzt(i.id)).length, b = fd.filter((i) => sitzt(i.id)).length;
        return `<tr><td>${esc(g)}</td><td>${a}/${df.length}</td><td>${b}/${fd.length}</td><td style="width:30%">${meter(pct(a + b, df.length + fd.length))}</td></tr>`;
      }).join("");
      const hard = mod.items.filter((i) => (state.items[i.id] || {}).n && (state.items[i.id] || {}).box === 0).slice(0, 15);
      $app.innerHTML = `<div class="fach">${esc(mod.fach)} · ${esc(mod.titel)}</div><h1>Mein Fortschritt</h1>
        <h2>Wörter, die sitzen</h2><p class="muted">Ein Wort sitzt, wenn du es 3× hintereinander richtig hattest.</p>
        <table><tr><th>Gruppe</th><th>De → Fr</th><th>Fr → De</th><th></th></tr>${rows}</table>
        ${hard.length ? `<h2>Noch schwierig</h2><div class="card">${hard.map((i) => `${esc(i.fr)} = ${esc(i.de)}`).join("<br>")}</div>` : ""}
        ${daysHtml(ev)}${concentrationHtml(ev)}
        <div class="stack" style="margin-top:1.5rem"><button class="big" id="back">Zurück</button><button id="reset" class="muted">Fortschritt für dieses Thema löschen</button></div>`;
      $("back").onclick = () => this.view(mod);
      resetButton(mod, () => this.progress(mod));
    },

    printView(mod) {
      clearScreen();
      const st = this.st(mod);
      $app.innerHTML = `<div class="fach">${esc(mod.fach)} · ${esc(mod.titel)}</div><h1>Wörtliblatt</h1>
        <div class="card stack">
          <div class="muted">Wörter aus deiner Auswahl, gemischt. Schwierige kommen zuerst dran.</div>
          <div class="row"><span>Richtung:</span>${seg("pd", ["de-fr", "fr-de"], st.printDir, ["Deutsch → Franz", "Franz → Deutsch"])}</div>
          <div class="row"><button id="new">Neu mischen</button><button class="primary" id="doprint">Drucken</button></div>
        </div><button id="back">Zurück</button><p class="muted">Vorschau:</p>`;
      on("[data-pd]", (b) => { st.printDir = b.dataset.pd; save(); this.printView(mod); });
      $("new").onclick = () => this.sheet(mod);
      $("doprint").onclick = () => window.print();
      $("back").onclick = () => this.view(mod);
      this.sheet(mod);
    },
    sheet(mod) {
      const st = this.st(mod);
      const pool = mod.items.filter((i) => st.grps.includes(i.grp) && i.dir === st.printDir);
      const items = pickDue(pool, pool.length);
      const df = st.printDir === "de-fr";
      const q = (i) => (df ? i.de : i.fr), a = (i) => (df ? i.fr : i.de);
      showSheet(`<div class="sheet">${sheetHead(mod.titel + (df ? " · Deutsch → Französisch" : " · Französisch → Deutsch"))}
        <table class="voc-table"><tr><th>${df ? "Deutsch" : "Französisch"}</th><th>${df ? "Französisch" : "Deutsch"}</th></tr>${items.map((i) => `<tr><td>${esc(q(i))}</td><td></td></tr>`).join("")}</table>
        <div class="page-break"><h2>Lösungen</h2><table class="voc-table">${items.map((i) => `<tr><td>${esc(q(i))}</td><td><span class="sol">${esc(a(i))}</span></td></tr>`).join("")}</table></div></div>`);
    },
  };

  // =====================================================================
  // Startseite
  // =====================================================================
  const ENGINES = { lueckentext: Luecke, sachrechnen: Rechnen, vokabeln: Voci };
  const modules = (window.LERNSTOFF || []).filter((m) => ENGINES[m.typ]);
  modules.forEach((m) => ENGINES[m.typ].prepare(m));
  const FAECHER = ["Deutsch", "Mathe", "Französisch"];

  function home() {
    clearScreen(); session = null;
    const fs = [...FAECHER, ...new Set(modules.map((m) => m.fach).filter((f) => !FAECHER.includes(f)))];
    $app.innerHTML = `<h1>Hallo Timm</h1>` + fs.map((f) => {
      const list = modules.filter((m) => m.fach === f);
      if (!list.length) return `<div class="card disabled"><div class="fach">${esc(f)}</div><div>Kommt bald</div></div>`;
      return list.map((m) => `<div class="card click" data-mod="${esc(m.id)}"><div class="fach">${esc(f)}</div><div><b>${esc(m.titel)}</b></div><div class="muted">${esc(ENGINES[m.typ].summary(m))}</div></div>`).join("");
    }).join("");
    on("[data-mod]", (el) => { const m = modules.find((x) => x.id === el.dataset.mod); ENGINES[m.typ].view(m); });
  }

  window.App = { home };
  home();
})();
