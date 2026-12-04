/* Lernapp Timm – läuft komplett im Browser, Fortschritt wird pro Gerät gespeichert. */
(function () {
  "use strict";

  const STORE = "lernapp-timm-v1";
  const DAY = 86400000;
  const INTERVALS = [0, 1, 2, 4, 8, 16]; // Tage bis zur nächsten Wiederholung je Box

  // ---------- Speicher ----------
  function load() {
    try {
      const s = JSON.parse(localStorage.getItem(STORE));
      if (s && s.items && s.events) return s;
    } catch (e) {}
    return { items: {}, events: [], settings: {} };
  }
  function save() {
    try { localStorage.setItem(STORE, JSON.stringify(state)); } catch (e) {}
  }
  let state = load();

  // ---------- Hilfen ----------
  const $app = document.getElementById("app");
  const $sheet = document.getElementById("sheet");
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function hash(str) {
    let h = 5381;
    for (let i = 0; i < str.length; i++) h = ((h << 5) + h + str.charCodeAt(i)) | 0;
    return (h >>> 0).toString(36);
  }
  function shuffle(a) {
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }
  const isUpper = (s) => s[0] !== s[0].toLowerCase();
  const caseLike = (stem, ref) => (isUpper(ref) ? stem[0].toUpperCase() + stem.slice(1) : stem);
  const pct = (a, b) => (b ? Math.round((100 * a) / b) : 0);
  const fmtTime = (ms) => {
    const s = Math.floor(ms / 1000);
    return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");
  };
  const today = () => new Date().toISOString().slice(0, 10);

  // ---------- Lernstoff aufbereiten ----------
  const modules = (window.LERNSTOFF || []).map(prepare);

  function prepare(mod) {
    if (mod.typ !== "lueckentext") return mod;
    const stemToPair = {};
    Object.entries(mod.paare).forEach(([name, p]) => p.optionen.forEach((o) => (stemToPair[o.toLowerCase()] = name)));
    mod.items = mod.saetze.map((text) => {
      const segs = [];
      let last = 0;
      text.replace(/\{([^}]+)\}/g, (m, inner, idx) => {
        if (idx > last) segs.push({ text: text.slice(last, idx) });
        const answers = inner.split("/").map((s) => s.trim());
        const pair = stemToPair[answers[0].toLowerCase()];
        if (!pair) console.warn("Kein Wortpaar für", inner, "in", text);
        segs.push({ gap: true, answers, pair });
        last = idx + m.length;
      });
      if (last < text.length) segs.push({ text: text.slice(last) });
      const pairs = [...new Set(segs.filter((s) => s.gap).map((s) => s.pair))];
      return { id: mod.id + ":" + hash(text), text, segs, pairs };
    });
    return mod;
  }

  function settings(mod) {
    const s = (state.settings[mod.id] = state.settings[mod.id] || {});
    if (!s.pairs) s.pairs = Object.keys(mod.paare);
    if (!s.mode) s.mode = "waehlen";
    if (!s.count) s.count = 10;
    if (s.rules === undefined) s.rules = true;
    return s;
  }

  // Wortteile direkt neben einer Lücke fett darstellen (wie auf dem Arbeitsblatt)
  function literalHtml(segs, i) {
    const t = segs[i].text;
    const prevGap = i > 0 && segs[i - 1].gap;
    const nextGap = i < segs.length - 1 && segs[i + 1].gap;
    const W = "[^\\s.,!?;:«»\"“”'’]+";
    let lead = "", mid = t, tail = "";
    if (prevGap) { const m = t.match(new RegExp("^" + W)); if (m) { lead = m[0]; mid = mid.slice(lead.length); } }
    if (nextGap) { const m = mid.match(new RegExp(W + "$")); if (m) { tail = m[0]; mid = mid.slice(0, -tail.length); } }
    return (lead ? "<b>" + esc(lead) + "</b>" : "") + esc(mid) + (tail ? "<b>" + esc(tail) + "</b>" : "");
  }

  // ---------- Auswahl der Sätze (Wiederholung in wachsenden Abständen) ----------
  function pick(mod, pairs, n) {
    const now = Date.now();
    const pool = mod.items.filter((it) => it.pairs.every((p) => pairs.includes(p)));
    return shuffle(
      pool
        .map((it) => {
          const s = state.items[it.id] || { box: 0, due: 0 };
          const score = (s.due <= now ? 0 : 10) + s.box * 2 + Math.random() * 3;
          return { it, score };
        })
        .sort((a, b) => a.score - b.score)
        .slice(0, n)
        .map((x) => x.it)
    );
  }

  function rate(item, firstTry) {
    const s = state.items[item.id] || { box: 0, due: 0, n: 0 };
    s.n = (s.n || 0) + 1;
    if (firstTry) s.box = Math.min(s.box + 1, INTERVALS.length - 1);
    else s.box = 0;
    s.due = Date.now() + INTERVALS[s.box] * DAY;
    state.items[item.id] = s;
  }

  // ---------- Startseite ----------
  function home() {
    document.body.classList.remove("sheet-preview");
    stopTimer();
    const byFach = {};
    modules.forEach((m) => (byFach[m.fach] = byFach[m.fach] || []).push(m));
    let html = "<h1>Hallo Timm</h1>";
    ["Deutsch", "Mathe", "Französisch"].forEach((f) => {
      const list = byFach[f] || [];
      if (!list.length) {
        html += `<div class="card disabled"><div class="fach">${f}</div><div>Kommt bald</div></div>`;
      }
      list.forEach((m, i) => {
        html += `<div class="card click" data-mod="${esc(m.id)}"><div class="fach">${esc(f)}</div><div><b>${esc(m.titel)}</b></div><div class="muted">${summaryLine(m)}</div></div>`;
      });
    });
    Object.keys(byFach).filter((f) => !["Deutsch", "Mathe", "Französisch"].includes(f)).forEach((f) =>
      byFach[f].forEach((m) => {
        html += `<div class="card click" data-mod="${esc(m.id)}"><div class="fach">${esc(f)}</div><div><b>${esc(m.titel)}</b></div></div>`;
      })
    );
    $app.innerHTML = html;
    $app.querySelectorAll("[data-mod]").forEach((el) => (el.onclick = () => moduleView(modules.find((m) => m.id === el.dataset.mod))));
    window.scrollTo(0, 0);
  }

  function summaryLine(mod) {
    if (!mod.items) return "";
    const sure = mod.items.filter((it) => (state.items[it.id] || {}).box >= 3).length;
    return `${sure} von ${mod.items.length} Sätzen sitzen`;
  }

  // ---------- Modul-Seite ----------
  function moduleView(mod) {
    document.body.classList.remove("sheet-preview");
    stopTimer();
    const st = settings(mod);
    const pairNames = Object.keys(mod.paare);
    const available = mod.items.filter((it) => it.pairs.every((p) => st.pairs.includes(p))).length;
    $app.innerHTML = `
      <div class="fach">${esc(mod.fach)}</div>
      <h1>${esc(mod.titel)}</h1>
      <div class="card stack">
        <div><b>Welche Wortpaare?</b></div>
        <div class="chips">${pairNames.map((p) => `<button class="chip ${st.pairs.includes(p) ? "on" : ""}" data-pair="${esc(p)}">${esc(p)}</button>`).join("")}
          <button class="chip" data-all>alle</button></div>
        <div class="muted">${available} Sätze passen zu dieser Auswahl</div>
        <div class="row"><span>Antworten:</span>
          <div class="seg"><button data-mode="waehlen" class="${st.mode === "waehlen" ? "on" : ""}">wählen</button><button data-mode="tippen" class="${st.mode === "tippen" ? "on" : ""}">tippen</button></div></div>
        <div class="row"><span>Sätze pro Runde:</span>
          <div class="seg">${[10, 20, 30].map((n) => `<button data-count="${n}" class="${st.count === n ? "on" : ""}">${n}</button>`).join("")}</div></div>
      </div>
      <div class="stack">
        <button class="primary big" id="go" ${available ? "" : "disabled"}>Üben</button>
        <button class="big" id="print" ${available ? "" : "disabled"}>Übungsblatt zum Drucken</button>
        <button class="big" id="progress">Mein Fortschritt</button>
      </div>
      <h2>Merksätze</h2>
      ${pairNames.map((p) => `<details class="card tip"><summary>${esc(p)}</summary><p>${esc(mod.paare[p].tipp)}</p></details>`).join("")}
    `;
    $app.querySelectorAll("[data-pair]").forEach((b) => (b.onclick = () => {
      const p = b.dataset.pair;
      st.pairs = st.pairs.includes(p) ? st.pairs.filter((x) => x !== p) : [...st.pairs, p];
      save(); moduleView(mod);
    }));
    $app.querySelector("[data-all]").onclick = () => { st.pairs = [...pairNames]; save(); moduleView(mod); };
    $app.querySelectorAll("[data-mode]").forEach((b) => (b.onclick = () => { st.mode = b.dataset.mode; save(); moduleView(mod); }));
    $app.querySelectorAll("[data-count]").forEach((b) => (b.onclick = () => { st.count = +b.dataset.count; save(); moduleView(mod); }));
    document.getElementById("go").onclick = () => startSession(mod);
    document.getElementById("print").onclick = () => printView(mod);
    document.getElementById("progress").onclick = () => progressView(mod);
    window.scrollTo(0, 0);
  }

  // ---------- Üben ----------
  let session = null;
  let timerId = null;
  function stopTimer() { if (timerId) clearInterval(timerId); timerId = null; }

  function startSession(mod) {
    const st = settings(mod);
    const queue = pick(mod, st.pairs, st.count);
    session = {
      mod, st, queue, idx: 0, id: Date.now().toString(36), start: Date.now(),
      requeued: new Set(), total: queue.length, gapsOk: 0, gapsAll: 0, byPair: {},
    };
    stopTimer();
    timerId = setInterval(() => {
      const el = document.getElementById("clock");
      if (el && session) el.textContent = fmtTime(Date.now() - session.start);
    }, 1000);
    newSentence();
  }

  function newSentence() {
    const item = session.queue[session.idx];
    session.cur = { item, gaps: item.segs.filter((s) => s.gap).map(() => ({ tries: 0, done: false, ok: false, shown: "", wrong: [] })), g: 0, hint: "" };
    renderSession();
  }

  function renderSession() {
    const { item, gaps, g } = session.cur;
    const done = g >= gaps.length;
    let gi = 0;
    const sentence = item.segs.map((s, i) => {
      if (!s.gap) return literalHtml(item.segs, i);
      const gs = gaps[gi], cls = gs.done ? (gs.ok ? "ok" : "bad") : gi === g ? "current" : "";
      gi++;
      return `<span class="gap ${cls}">${gs.done ? esc(gs.shown) : gi - 1 === g ? "?" : "&nbsp;"}</span>`;
    }).join("");

    let controls = "";
    if (!done) {
      const seg = item.segs.filter((s) => s.gap)[g];
      const pair = session.mod.paare[seg.pair];
      if (session.st.mode === "waehlen") {
        controls = `<div class="options">${pair.optionen.map((o) => {
          const v = caseLike(o, seg.answers[0]);
          const wrong = gaps[g].wrong.includes(v);
          return `<button data-v="${esc(v)}" class="${wrong ? "wrong" : ""}" ${wrong ? "disabled" : ""}>${esc(v)}</button>`;
        }).join("")}</div>`;
      } else {
        controls = `<div class="row" style="margin-top:1.2rem"><input class="type" id="typed" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Wortteil eintippen"><button class="primary" id="check">Prüfen</button></div>
          <div class="muted" style="margin-top:.4rem">Nur den fehlenden Teil eintippen. Gross-/Kleinschreibung zählt.</div>`;
      }
    } else {
      const allOk = gaps.every((x) => x.ok);
      controls = `<div class="feedback ${allOk ? "ok" : "bad"}">${allOk ? "Richtig!" : "Die rot markierten Lücken kommen später nochmals."}</div>
        <button class="primary big" id="next" style="margin-top:1rem">${session.idx + 1 < session.queue.length ? "Weiter" : "Fertig"}</button>`;
    }

    $app.innerHTML = `
      <div class="status"><span>Satz ${Math.min(session.idx + 1, session.queue.length)} von ${session.queue.length}</span><span id="clock">${fmtTime(Date.now() - session.start)}</span></div>
      <div class="bar"><div style="width:${pct(session.idx, session.queue.length)}%"></div></div>
      <div class="card"><div class="sentence">${sentence}</div></div>
      ${controls}
      ${session.cur.hint ? `<div class="hint">${session.cur.hint}</div>` : ""}
      <div style="margin-top:2rem"><button id="stop">Runde beenden</button></div>
    `;
    $app.querySelectorAll("[data-v]").forEach((b) => (b.onclick = () => answer(b.dataset.v)));
    const inp = document.getElementById("typed");
    if (inp) {
      inp.focus();
      const go = () => inp.value.trim() && answer(inp.value.trim());
      document.getElementById("check").onclick = go;
      inp.onkeydown = (e) => { if (e.key === "Enter") go(); };
    }
    const nx = document.getElementById("next");
    if (nx) { nx.onclick = nextSentence; nx.focus(); }
    document.getElementById("stop").onclick = endSession;
  }

  function answer(v) {
    const cur = session.cur;
    const gs = cur.gaps[cur.g];
    const seg = cur.item.segs.filter((s) => s.gap)[cur.g];
    const correct = seg.answers.includes(v);
    if (correct || gs.tries >= 1) {
      gs.done = true;
      gs.ok = correct && gs.tries === 0;
      gs.shown = correct ? v : seg.answers[0];
      cur.hint = !correct
        ? `Richtig ist <b>${esc(seg.answers.join(" oder "))}</b>.<br>${esc(session.mod.paare[seg.pair].tipp)}`
        : "";
      logGap(seg.pair, gs.ok);
      cur.g++;
    } else {
      gs.tries++;
      gs.wrong.push(v);
      cur.hint = `<b>Tipp:</b> ${esc(session.mod.paare[seg.pair].tipp)}<br>Versuch es nochmals.`;
    }
    if (cur.g >= cur.gaps.length) {
      const allOk = cur.gaps.every((x) => x.ok);
      rate(cur.item, allOk);
      if (!allOk && !session.requeued.has(cur.item.id)) {
        session.requeued.add(cur.item.id);
        session.queue.push(cur.item);
      }
      save();
    }
    renderSession();
  }

  function logGap(pair, ok) {
    const t = Date.now() - session.start;
    state.events.push({ d: today(), s: session.id, m: session.mod.id, t, p: pair, ok: ok ? 1 : 0 });
    if (state.events.length > 20000) state.events = state.events.slice(-15000);
    session.gapsAll++;
    if (ok) session.gapsOk++;
    const b = (session.byPair[pair] = session.byPair[pair] || [0, 0]);
    b[1]++; if (ok) b[0]++;
  }

  function nextSentence() {
    session.idx++;
    session.cur.hint = "";
    if (session.idx >= session.queue.length) endSession();
    else newSentence();
  }

  function endSession() {
    stopTimer();
    save();
    const s = session;
    const dur = Date.now() - s.start;
    const rows = Object.entries(s.byPair).map(([p, [ok, all]]) =>
      `<tr><td>${esc(p)}</td><td>${ok}/${all}</td><td style="width:40%"><div class="meter"><div style="width:${pct(ok, all)}%"></div></div></td></tr>`).join("");
    $app.innerHTML = `
      <h1>Runde fertig</h1>
      <div class="card">
        <div style="font-size:1.4rem"><b>${pct(s.gapsOk, s.gapsAll)} %</b> beim ersten Versuch richtig</div>
        <div class="muted">${s.gapsOk} von ${s.gapsAll} Lücken · Dauer ${fmtTime(dur)}</div>
      </div>
      ${rows ? `<table><tr><th>Wortpaar</th><th>richtig</th><th></th></tr>${rows}</table>` : ""}
      <div class="stack" style="margin-top:1.2rem">
        <button class="primary big" id="again">Noch eine Runde</button>
        <button class="big" id="back">Zurück</button>
      </div>`;
    document.getElementById("again").onclick = () => startSession(s.mod);
    document.getElementById("back").onclick = () => moduleView(s.mod);
    session = null;
  }

  // ---------- Fortschritt ----------
  function progressView(mod) {
    stopTimer();
    const ev = state.events.filter((e) => e.m === mod.id);
    const pairNames = Object.keys(mod.paare);
    const pairRows = pairNames.map((p) => {
      const list = ev.filter((e) => e.p === p);
      const last = list.slice(-30);
      const ok = last.filter((e) => e.ok).length;
      const items = mod.items.filter((it) => it.pairs.length === 1 && it.pairs[0] === p);
      const sure = items.filter((it) => (state.items[it.id] || {}).box >= 3).length;
      return `<tr><td>${esc(p)}</td><td style="width:35%">${list.length ? `<div class="meter"><div style="width:${pct(ok, last.length)}%"></div></div>` : ""}</td><td>${list.length ? pct(ok, last.length) + " %" : "–"}</td><td>${sure}/${items.length}</td></tr>`;
    }).join("");

    // Verlauf pro Tag
    const days = {};
    ev.forEach((e) => { const d = (days[e.d] = days[e.d] || [0, 0, new Set()]); d[1]++; d[0] += e.ok; d[2].add(e.s); });
    const dayRows = Object.keys(days).sort().reverse().slice(0, 14).map((d) => {
      const [ok, all, ss] = days[d];
      return `<tr><td>${d.slice(8, 10)}.${d.slice(5, 7)}.</td><td>${ss.size}</td><td>${all}</td><td>${pct(ok, all)} %</td></tr>`;
    }).join("");

    // Konzentration: Trefferquote nach Minuten seit Rundenbeginn
    const bins = {};
    ev.forEach((e) => { const b = Math.floor(e.t / 300000); (bins[b] = bins[b] || [0, 0]); bins[b][1]++; bins[b][0] += e.ok; });
    const binRows = Object.keys(bins).map(Number).sort((a, b) => a - b).map((b) => {
      const [ok, all] = bins[b];
      return `<tr><td>${b * 5}–${b * 5 + 5} Min.</td><td style="width:45%"><div class="meter"><div style="width:${pct(ok, all)}%"></div></div></td><td>${pct(ok, all)} %</td><td class="muted">${all}</td></tr>`;
    }).join("");

    $app.innerHTML = `
      <div class="fach">${esc(mod.fach)} · ${esc(mod.titel)}</div>
      <h1>Mein Fortschritt</h1>
      <h2>Pro Wortpaar</h2>
      <p class="muted">Balken: Treffer bei den letzten 30 Lücken. Rechts: Sätze, die sitzen (3× hintereinander richtig).</p>
      ${ev.length ? `<table><tr><th>Wortpaar</th><th></th><th>Treffer</th><th>sitzt</th></tr>${pairRows}</table>` : `<p>Noch keine Übungen. Los geht's!</p>`}
      ${dayRows ? `<h2>Verlauf</h2><table><tr><th>Tag</th><th>Runden</th><th>Lücken</th><th>Treffer</th></tr>${dayRows}</table>` : ""}
      ${binRows ? `<h2>Konzentration</h2>
        <p class="muted">Wie gut du nach so vielen Minuten in einer Runde noch triffst (alle Runden zusammen). Wenn die Quote nach hinten sinkt, ist es Zeit für eine Pause.</p>
        <table><tr><th>Zeit</th><th></th><th>Treffer</th><th>Lücken</th></tr>${binRows}</table>` : ""}
      <div class="stack" style="margin-top:1.5rem">
        <button class="big" id="back">Zurück</button>
        <button id="reset" class="muted">Fortschritt für dieses Thema löschen</button>
      </div>`;
    document.getElementById("back").onclick = () => moduleView(mod);
    document.getElementById("reset").onclick = () => {
      if (!confirm("Wirklich den ganzen Fortschritt für dieses Thema löschen?")) return;
      state.events = state.events.filter((e) => e.m !== mod.id);
      Object.keys(state.items).forEach((k) => { if (k.startsWith(mod.id + ":")) delete state.items[k]; });
      save(); progressView(mod);
    };
    window.scrollTo(0, 0);
  }

  // ---------- Übungsblatt ----------
  function printView(mod) {
    stopTimer();
    const st = settings(mod);
    $app.innerHTML = `
      <div class="fach">${esc(mod.fach)} · ${esc(mod.titel)}</div>
      <h1>Übungsblatt</h1>
      <div class="card stack">
        <div class="muted">Es kommen vor allem Sätze, die noch nicht sitzen. Bei jedem Klick auf «Neues Blatt» gibt es eine neue Mischung.</div>
        <div class="row"><span>Anzahl Sätze:</span>
          <div class="seg">${[10, 15, 20, 25].map((n) => `<button data-n="${n}" class="${(st.printN || 15) === n ? "on" : ""}">${n}</button>`).join("")}</div></div>
        <label class="row"><input type="checkbox" id="rules" ${st.rules ? "checked" : ""}> Merksätze aufs Blatt</label>
        <div class="row"><button id="new">Neues Blatt</button><button class="primary" id="doprint">Drucken</button></div>
      </div>
      <button id="back">Zurück</button>
      <p class="muted">Vorschau (Seite 2 ist das Lösungsblatt):</p>`;
    $app.querySelectorAll("[data-n]").forEach((b) => (b.onclick = () => { st.printN = +b.dataset.n; save(); printView(mod); }));
    document.getElementById("rules").onchange = (e) => { st.rules = e.target.checked; save(); buildSheet(mod); };
    document.getElementById("new").onclick = () => buildSheet(mod);
    document.getElementById("doprint").onclick = () => window.print();
    document.getElementById("back").onclick = () => moduleView(mod);
    buildSheet(mod);
    window.scrollTo(0, 0);
  }

  function buildSheet(mod) {
    const st = settings(mod);
    const items = pick(mod, st.pairs, st.printN || 15);
    const usedPairs = Object.keys(mod.paare).filter((p) => items.some((it) => it.pairs.includes(p)));
    const line = (it, sol) => it.segs.map((s, i) => {
      if (!s.gap) return literalHtml(it.segs, i);
      return sol ? `<span class="sol">${esc(s.answers.join("/"))}</span>` : `<span class="blank">&nbsp;</span>`;
    }).join("");
    const date = new Date().toLocaleDateString("de-CH");
    $sheet.innerHTML = `
      <div class="sheet">
        <h2>${esc(mod.titel)}: ${esc(usedPairs.join(", "))}</h2>
        <div class="meta"><span>Name: ______________________</span><span>${date}</span></div>
        ${st.rules ? `<div class="rules">${usedPairs.map((p) => `<p><b>${esc(p)}:</b> ${esc(mod.paare[p].tipp)}</p>`).join("")}</div>` : ""}
        <ol>${items.map((it) => `<li>${line(it, false)}</li>`).join("")}</ol>
        <div class="page-break">
          <h2>Lösungen</h2>
          <ol>${items.map((it) => `<li>${line(it, true)}</li>`).join("")}</ol>
        </div>
      </div>`;
    document.body.classList.add("sheet-preview");
  }

  window.App = { home };
  home();
})();
