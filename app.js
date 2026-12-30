(() => {
"use strict";
// ---------------------------------------------------------------- Grundlagen
const SB_URL = "https://gpmfxmdxvmlbkgtntlsz.supabase.co";
const SB_KEY = "sb_publishable_8XwYrPFvDjLIwTUHkE_V-g_IvXRatvB"; // öffentlich gedacht, das Projekt enthält keine Daten
const SB_ANON = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImdwbWZ4bWR4dm1sYmtndG50bHN6Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTg1NDIyNjEsImV4cCI6MjExNDExODI2MX0.xZAOtnGHEB0R-ON-HDMED-EaT91vmcu1qEJrXrgC-qo"; // ebenfalls öffentlich, nur zum Aufruf der Vorlese-Funktion
const I = window.INHALT;
const KR = Object.values(I.kritzel).flat();
const EMJ = Object.entries(I.emoji).flatMap(([g, l]) => l.map((x) => ({ g, e: x[0], w: x.slice(1) })));
const EMO = ["🦄","🐙","🦩","🐸","🦖","🐷","🦊","🐧","🦥","🐔","🦞","🐻"];
const MAXP = 12;
const $ = (s) => document.querySelector(s);
const app = $("#app"), bar = $("#bar"), over = $("#over"), net = $("#net");
const h = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const rnd = (n) => Math.floor(Math.random() * n);
const shuffle = (a) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = rnd(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const pick = (a) => a[rnd(a.length)];
const uid = () => Math.random().toString(36).slice(2, 10);
const clean = (s, n = 90) => String(s ?? "").replace(/\s+/g, " ").trim().slice(0, n);
const store = {
  get(k) { try { return JSON.parse(localStorage.getItem("silvester." + k)); } catch { return null; } },
  set(k, v) { try { localStorage.setItem("silvester." + k, JSON.stringify(v)); } catch {} },
  del(k) { try { localStorage.removeItem("silvester." + k); } catch {} }
};
let me = store.get("me") || { id: uid(), name: "", em: rnd(EMO.length) };
store.set("me", me);

let role = null;      // "host" | "gast" | "pass"
let S = null;         // vollständiger Spielstand, nur beim Gastgeber
let V = null;         // öffentliche Ansicht, auf allen Geräten
let code = null;
let endAt = 0;        // lokale Endzeit der laufenden Phase
let lastHeard = 0;
let passMe = null, passOk = false;

// ---------------------------------------------------------------- Verbindung
let sb = null, ch = null, chOk = false, reT = null, chGen = 0;
function connect() {
  if (role === "pass" || !code) return;
  clearTimeout(reT);
  const gen = ++chGen;
  if (!sb) sb = window.supabase.createClient(SB_URL, SB_KEY, { auth: { persistSession: false, autoRefreshToken: false }, realtime: { params: { eventsPerSecond: 10 } } });
  if (ch) { const old = ch; ch = null; try { sb.removeChannel(old); } catch {} }
  chOk = false;
  const c = sb.channel("show-" + code, { config: { broadcast: { self: false } } });
  ch = c;
  c.on("broadcast", { event: "m" }, ({ payload }) => { if (gen === chGen && payload && typeof payload === "object") onMsg(payload); });
  c.subscribe((st) => {
    if (gen !== chGen) return;
    if (st === "SUBSCRIBED") { chOk = true; if (role === "host") pushState(); else hello(); }
    else if (st === "CHANNEL_ERROR" || st === "TIMED_OUT" || st === "CLOSED") { chOk = false; clearTimeout(reT); reT = setTimeout(connect, 2000); }
    netState();
  });
}
function send(m) { if (ch && chOk) { try { const r = ch.send({ type: "broadcast", event: "m", payload: m }); if (r && r.catch) r.catch(() => {}); } catch {} } }
function hello() { send({ t: "hi", id: me.id, name: me.name, em: me.em }); }
function leaveChannel() { chGen++; clearTimeout(reT); if (ch) { try { sb.removeChannel(ch); } catch {} } ch = null; chOk = false; }

function onMsg(m) {
  if (role === "host") {
    if (m.t === "hi") H.hi(m);
    else if (m.t === "act") H.act(m.id, m.k, m.a);
    else if (m.t === "bye") H.bye(m.id);
    else if (m.t === "ask") Post.answer(m);
  } else if (role === "gast") {
    if (m.t === "state" && m.v) { lastHeard = Date.now(); setView(m.v); }
    else if (m.t === "kick" && m.id === me.id) toHome("Der Gastgeber hat dich aus der Runde genommen.");
    else if (m.t === "end") { toHome("Der Gastgeber hat die Runde beendet."); }
  }
  if (m.t === "ink") Ink.receive(m);
  if (m.t === "item" && role === "gast") Post.receive(m);
}
function netState() {
  let msg = "";
  if (role === "host" && !chOk) msg = "Keine Verbindung. Ich versuche es weiter …";
  if (role === "gast") {
    if (!chOk) msg = "Keine Verbindung. Ich versuche es weiter …";
    else if (V && Date.now() - lastHeard > 13000) msg = "Das Gastgeber-Handy antwortet nicht. Ist der Bildschirm noch an?";
  }
  net.textContent = msg; net.hidden = !msg;
}

// ---------------------------------------------------------------- Raten: nahezu der Wortlaut
// Egal sind Groß- und Kleinschreibung, Satzzeichen, Artikel, „im“ statt „in“. Ergebnis: 2 = richtig, 1 = nur ein Tippfehler, 0 = falsch.
const KURZ = { im: "in", am: "an", beim: "bei", vom: "von", zum: "zu", zur: "zu", durchs: "durch", ins: "in", ans: "an" };
const glatt = (s) => s.toLowerCase().replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue").replace(/ß/g, "ss").replace(/[^a-z0-9]+/g, " ").split(" ").filter((w) => w && !/^(der|die|das|den|dem|des|ein|eine|einen|einem|einer)$/.test(w)).map((w) => KURZ[w] || w);
function abstand(a, b) {
  let v = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) { const n = [i]; for (let j = 1; j <= b.length; j++) n[j] = Math.min(v[j] + 1, n[j - 1] + 1, v[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); v = n; }
  return v[b.length];
}
const trifft = (tipp, wort) => {
  const a = glatt(tipp), b = glatt(wort);
  if (a.join("") === b.join("")) return 2; // auch anders getrennt, z. B. „Wunder Kerze“
  if (a.length !== b.length || !/\s/.test(wort.trim())) return abstand(a.join(""), b.join("")) <= (a.length === b.length && b.join("").length > 6 ? 2 : 1) ? 1 : 0; // auch „Spider-Man“
  return +b.every((w, i) => abstand(a[i], w) <= (w.length < 4 ? (a[i].length !== w.length ? 1 : 0) : w.length < 7 ? 1 : 2));
};

// ---------------------------------------------------------------- Gastgeber
const grundform = window.Satzbau.grundform;
const fett = (x) => h(x).replace(/\u0001/g, "<b>").replace(/\u0002/g, "</b>").replace(/\u0003/g, "<br>"); // Marken aus satzbau.js
const DAUER = { er_write: 110, ge_write: 80, ge_tipp: 100, kl_write: 80, lu_play: 60, lu_vote: 60, satz_write: 130, satz_vote: 50, kr_pick: 45, kr_draw: 90, em_play: 45, po_text: 60, po_draw: 90 };
const SPIELE = {
  emoji: { n: "Emoji-Rätsel", s: ["Ihr seht ein paar Emojis.", "Überlegt, was gemeint ist: ein Film, ein Lied, ein Sprichwort oder ein zusammengesetztes Wort.", "Tippt die Lösung ein. Ihr dürft so oft raten, wie ihr wollt."], p: "Der Schnellste bekommt 500 Punkte, danach wird es immer weniger." },
  satz: { n: "Satz-Unfall", s: ["Jeder tippt vier Dinge ein. Gefragt wird jede Runde etwas anderes, mal ein Körperteil und ein Getränk, mal ein Kosename oder eine Ausrede.", "Das Spiel würfelt alles durcheinander und baut daraus Sätze, Schlagzeilen, Kleinanzeigen und mehr.", "Ihr wählt den Text, der am schlimmsten verunglückt ist."], p: "100 Punkte pro Stimme für alle, die an dem Satz schuld sind." },
  erf: { n: "Miese Erfindungen", s: ["Ihr seht ein Problem, das dringend gelöst werden muss.", "Jeder erfindet ein Produkt dagegen, mit Namen und Werbespruch. Je bescheuerter, desto besser.", "Alle wählen anonym die Erfindung, die sie sofort kaufen würden. Dann kommt raus, wer dahintersteckt."], p: "200 Punkte für jede Stimme, die deine Erfindung bekommt." },
  wer: { n: "Wer hat’s gesagt?", s: ["Alle beantworten heimlich dieselbe persönliche Frage. Ehrlich oder frech, das bleibt euch überlassen.", "Ihr seht alle Antworten ohne Namen und ratet, von wem welche ist.", "Danach wird einer nach dem anderen enttarnt."], p: "100 Punkte für jeden richtigen Tipp, 50 für jeden, der dich nicht erkennt." },
  klug: { n: "Klugscheißer-Quiz", s: ["Ihr seht eine kuriose Frage, auf die es wirklich eine Antwort gibt.", "Die richtige interessiert niemanden. Schreibt die witzigste, frechste oder böseste, die euch einfällt.", "Alle wählen ihren Liebling. Danach kommt raus, wer es war und wie es wirklich ist."], p: "200 Punkte für jede Stimme, die deine Antwort bekommt." },
  luecke: { n: "Schwarze Lücke", s: ["Ihr seht einen Satz mit einer Lücke. Jeder hat eigene Karten auf dem Handy.", "Tippt die Karte an, die am bösesten passt. Gefallen dir deine Karten nicht, darfst du sie einmal tauschen.", "Alle wählen den besten Satz. Erst danach kommt raus, wer welche Karte gelegt hat."], p: "200 Punkte für jede Stimme, die deine Karte bekommt." },
  kritzel: { n: "Kritzel-Katastrophe", s: ["Einer sucht sich einen Begriff aus und malt ihn auf dem Handy.", "Alle anderen sehen live zu und tippen, was es sein soll.", "Es muss fast der genaue Wortlaut sein. Beim Malen sind Buchstaben verboten."], p: "Je schneller geraten, desto mehr Punkte. Auch fürs Malen gibt es welche." },
  post: { n: "Kritzel-Post", s: ["Jeder schreibt einen verrückten Satz.", "Der Nächste malt ihn. Der Übernächste sieht nur das Bild und beschreibt es. So geht es reihum.", "Am Ende blättern wir durch, was aus den Sätzen geworden ist. Tippt auf 😂, wenn ihr lachen müsst."], p: "50 Punkte für jeden, der über deinen Beitrag lacht." }
};
// Horst merkt sich über Runden hinweg, was er schon gesagt hat
const STILLE = "data:audio/wav;base64,UklGRkQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YSAAAACAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgA==";
const Horst = {
  el: null, liste: [],
  zahl: null, // auch ohne Browserspeicher (z. B. privater Modus) im Gedächtnis
  frei(L) { // nie doppelt in einer Show, solange es noch andere gibt, sonst der am seltensten gesagte
    const z = this.zahl ||= store.get("horst") || {}, war = S.gesagt ||= [], n = (x) => z[x[0]] || 0;
    let P = L.filter((x) => !war.includes(x[0])); if (!P.length) P = L.length > 1 ? L.filter((x) => x[0] !== war[war.length - 1]) : L;
    const min = Math.min(...P.map(n)), x = pick(P.filter((y) => n(y) === min));
    z[x[0]] = n(x) + 1; war.push(x[0]); store.set("horst", z); return x;
  },
  offen() { // Mitspieler mit eigenen Sprüchen, die in dieser Show noch nicht dran waren
    const da = new Set(S.players.filter((p) => H.on(p)).map((p) => { const v = p.name.toLowerCase().split(/[^a-zäöüß]+/)[0]; return I.namenAuch[v] || v; }));
    return Object.keys(I.knallerNamen).filter((n) => da.has(n) && !(S.dran || []).includes(n));
  },
  passt(n, k) { // nur Sprüche, die an dieser Stelle Sinn ergeben
    const spiel = ((S.steps || []).slice(0, S.i).filter((x) => x.s === "intro").pop() || {}).g, malen = spiel === "kritzel" || spiel === "post";
    return I.knallerNamen[n].filter((x) => !x[2] || (k === "hallo" ? x[2] === "start" : x[2] === "stand" || (x[2] === "malen" && malen)));
  },
  name(k) { const o = this.offen().filter((n) => this.passt(n, k).length); if (!o.length) return null; const n = pick(o); (S.dran ||= []).push(n); return this.frei(this.passt(n, k)).slice(0, 2); },
  sagt(k) { // erst der Namensspruch, dann (mit Pause oder Überleitung) der allgemeine
    if (k !== "hallo" && k !== "score") return [this.frei(I.knaller[k])];
    const lage = k === "score" ? Kom.stand() : null;
    const out = [], n = this.name(k), rest = S.steps.slice(S.i).filter((x) => x.s === "score").length;
    if (n) out.push(n);
    if (k === "score" && n && this.offen().length >= rest) out.push(this.name(k)); // viele Mitspieler: zwei auf einmal, damit alle drankommen
    if (lage) { // zum Schluss etwas zum echten Punktestand
      const u = I.knallerUeber.filter((x) => !(S.gesagt || []).includes(x[0]));
      if (out.length && u.length && rnd(2)) { const x = this.frei(u); out.push([x[0], x[1] + " " + lage[1], lage[1]]); } else out.push(lage);
      return out.filter(Boolean);
    }
    if (out.length < 2) {
      const zweit = k === "score" && !n ? (S.dran || []).flatMap((x) => this.passt(x, k)).filter((x) => !S.gesagt.includes(x[0])) : [];
      if (zweit.length) out.push(this.frei(zweit).slice(0, 2));
      out.push(this.frei(I.knaller[k]));
    }
    if (out.length > 1 && out[1]) { // höchstens jede Überleitung einmal pro Show, sonst nur Pause
      const u = I.knallerUeber.filter((x) => !(S.gesagt || []).includes(x[0]));
      if (u.length && (k === "hallo" || rnd(4))) { const x = this.frei(u), b = out[1]; out[1] = [x[0] + "+" + b[0], x[1] + " " + b[1]]; }
    }
    return out.filter(Boolean);
  },
  // Ton: ein einziges Audio-Element, das beim ersten Tippen freigeschaltet wird (nötig für iPhones)
  // Einträge der Warteschlange: { id } = Aufnahme, { text } = live vorgelesen, pause = Stille davor
  jetzt: null, gen: 0,
  spiel(L) { if (!S || !S.voice) return; this.stopp(); 
    this.liste = L.flatMap((x, i) => { // [Aufnahme, Text] oder [null, Text] = live; [Aufnahme, Text, Rest] = Überleitung aufgenommen, Rest live
      const live = x[0] ? x[2] : x[1], A = (x[0] || "").split("+").filter(Boolean).map((id, j) => ({ id, pause: i && !j ? 1100 : j ? 350 : 0 }));
      if (live && this.kann()) A.push({ text: this.klar(live), art: "spruch", pause: A.length ? 350 : i ? 1100 : 0 }); else if (x[2]) return [];
      return A;
    });
    this.liste.filter((x) => x.text).forEach((x) => this.holen(x.text, "spruch")); this.weiter();
  },
  lies(T) { // live vorlesen; eine laufende Aufnahme darf vorher ausreden
    const L = T.filter(Boolean).map((text, i) => ({ text: this.klar(text), pause: i ? 700 : 400 })); this.vorab(T);
    if (this.jetzt && this.jetzt.id) this.liste = L; else { this.stopp(); this.liste = L; this.weiter(); }
  },
  redet() { return !!this.jetzt || this.liste.length > 0; },
  async weiter() {
    const x = this.liste.shift(), g = ++this.gen; this.jetzt = x || null; this.laut = false; this.zeig(); if (!x) return;
    this.bereit();
    if (x.pause) await new Promise((f) => setTimeout(f, x.pause));
    const url = x.id ? "audio/" + x.id + ".mp3" : await this.holen(x.text, x.art);
    if (g !== this.gen) return; if (!url) return this.weiter();
    this.leer = false; this.laut = true; this.zeig(); this.el.src = url; const p = this.el.play(); if (p) p.catch(() => { if (g === this.gen) this.weiter(); });
  },
  fertig() { this.weiter(); },
  stopp() { this.gen++; this.liste = []; this.jetzt = null; if (this.el) this.el.pause(); this.zeig(); },
  bereit() { if (this.el) return; this.el = new Audio(); this.el.onended = () => { if (!this.leer) this.fertig(); }; this.el.onerror = () => { if (this.jetzt && !this.leer) this.fertig(); }; },
  // Antippen des Hörers: geht auf jedem Handy, auch bei Gästen; noch mal tippen hält an
  leer: false, laut: false,
  tippen(t) {
    if (this.jetzt && this.jetzt.text === t) return this.stopp();
    this.stopp(); this.bereit();
    // iPhones erlauben Ton nur direkt beim Tippen: erst Stille abspielen, dann ist der Lautsprecher für die Stimme frei
    this.leer = true; this.el.src = STILLE; const p = this.el.play(); if (p) p.catch(() => {});
    this.liste = [{ text: t, pause: 0 }]; this.weiter();
  },
  zeig() { document.querySelectorAll(".ton").forEach((b) => { const an = !!this.jetzt && this.jetzt.text === b.dataset.t; b.textContent = !an ? "🎧" : this.laut ? "⏹" : "…"; b.setAttribute("aria-label", an ? "Vorlesen anhalten" : "Vorlesen"); b.classList.toggle("an", an); }); },
  // ---- Live-Stimme über die Supabase-Funktion „horst“
  live: false, cache: new Map(), fehler: 0,
  kopf: { apikey: SB_ANON, Authorization: "Bearer " + SB_ANON },
  async pruefen() { try { const a = await fetch(SB_URL + "/functions/v1/horst", { headers: this.kopf }); this.live = a.ok && (await a.json()).bereit === true; } catch { this.live = false; } this.fehler = 0; if (S) H.sync(); },
  kann() { return !!(this.live && S && this.fehler < 3); }, // Stimme verfügbar (Vorlesen auf Antippen)
  an() { return !!(this.kann() && S.voice && S.lesen); }, // liest zusätzlich von selbst vor
  klar: (t) => String(t).replace(/[\u0001\u0002]/g, "").replace(/\u0003/g, ". ").replace(/\(Test\)/g, "").replace(/[„“<>]/g, "").replace(/\s+/g, " ").trim().slice(0, 480),
  holen(t, art) {
    if (!this.cache.has(t)) this.cache.set(t, (async () => {
      const ab = new AbortController(), uhr = setTimeout(() => ab.abort(), 16000);
      try {
        const a = await fetch(SB_URL + "/functions/v1/horst", { method: "POST", signal: ab.signal, headers: { ...this.kopf, "Content-Type": "application/json" }, body: JSON.stringify({ text: t, art }) });
        if (!a.ok) throw new Error("stimme"); this.fehler = 0; return URL.createObjectURL(await window.Lautstaerke.angleichen(await a.blob()));
      } catch { this.fehler++; this.cache.delete(t); return null; } finally { clearTimeout(uhr); }
    })());
    return this.cache.get(t);
  },
  vorab(T, art) { const L = T.filter(Boolean), spur = async () => { while (L.length && this.kann()) await this.holen(this.klar(L.shift()), art); }; spur(); spur(); }, // zwei gleichzeitig laden, damit nichts stockt
  // Was wird in welcher Phase vorgelesen?
  phase(t, d) {
    if (!this.kann()) { if (this.jetzt && this.jetzt.text) this.stopp(); return; }
    const T = t === "er_write" ? ["Das Problem: " + d.f] : t === "ge_write" || t === "kl_write" ? [d.f] : t === "lu_play" ? [d.q.replace(/\{[NAD]\}/, "… hm …")]
      : t === "satz_vote" ? d.s.map(satzText) : t === "lu_vote" ? d.opts : t === "ge_tipp" ? d.opts : null;
    if (T && this.an()) return this.lies(T);
    if (this.jetzt && this.jetzt.text) this.stopp();
    if (T) this.vorab(T); // schon mal laden, damit es beim Antippen sofort losgeht
  },
  laden() { [...Object.values(I.knaller), ...Object.values(I.knallerNamen), I.knallerUeber].flat().filter((x) => x[0]).forEach((x, i) => setTimeout(() => fetch("audio/" + x[0] + ".mp3").catch(() => {}), 400 + i * 120)); }
};
const line = (k) => Horst.sagt(k);
// Kommentare zu echten Ereignissen: [null, Text]; ohne Aufnahme, daher live gesprochen (oder nur als Sprechblase)
const Kom = {
  n(id) { const p = S.players.find((x) => x.id === id); return p ? p.name.replace(/ \(Test\)/, "") : ""; },
  sag(k, w = {}) { const x = Horst.frei(window.KOMMENTARE[k].map((t) => ["k:" + t, t])); return [null, x[1].replace(/\{([ABN])\}/g, (_, c) => w[c] ?? "")]; },
  stand() { // sucht sich aus allem, was gerade stimmt, etwas aus
    const R = S.players.slice().sort((a, b) => b.score - a.score), [a, b] = R, z = R[R.length - 1], alt = S.alt || {}, vor = S.fuehrt;
    if (R.length < 2 || !a.score) return null;
    const n = (p) => this.n(p.id), dicht = a.score - b.score, zuletzt = R.map((p) => [p, p.score - (alt[p.id] || 0)]).sort((x, y) => y[1] - x[1]), M = [];
    if (!dicht) M.push(["gleich", { A: n(a), B: n(b) }]);
    else {
      const neu = vor && vor !== a.id && this.n(vor);
      if (neu) M.push(["wechsel", { A: n(a), B: neu }], ["wechsel", { A: n(a), B: neu }]);
      if (vor === a.id) M.push(["bleibt", { A: n(a), B: n(z) }]); else if (!neu) M.push(["fuehrt", { A: n(a), N: a.score }]);
      if (dicht <= 200) M.push(["knapp", { A: n(a), B: n(b), N: dicht }]);
      if (dicht >= 1000) M.push(["weit", { A: n(a), B: n(b), N: dicht }]);
    }
    if (z.score < R[R.length - 2].score) M.push([z.score ? "letzt" : "null", { A: n(z), N: z.score }]);
    if (vor && zuletzt[0][1] >= 500 && zuletzt[0][1] > zuletzt[1][1]) M.push(["sprung", { A: n(zuletzt[0][0]), N: zuletzt[0][1] }]);
    S.alt = Object.fromEntries(R.map((p) => [p.id, p.score])); S.fuehrt = a.id;
    const war = S.komArt, L = M.filter((x) => x[0] !== war), x = pick(L.length ? L : M); S.komArt = x[0]; return this.sag(...x);
  },
  urteil(d) { // Erfindungen, Quiz, Schwarze Lücke
    const [w] = d.res, art = d.erf ? "erf" : "antw", leer = d.res.filter((q) => q.by && !q.v.length && this.n(q.by)); if (!w || !w.v.length) return null;
    if (leer.length === 1 && !rnd(3)) return this.sag(art + "Null", { A: this.n(leer[0].by) });
    return !w.by ? this.sag("horst") : this.n(w.by) ? this.sag(art + "Sieg", { A: this.n(w.by) }) : null;
  },
  satz(res) { const w = res[0], by = w && w.v ? shuffle([...new Set(w.by.filter(Boolean))].map((x) => this.n(x)).filter(Boolean)) : []; return by.length > 1 ? this.sag("satz", { A: by[0], B: by[1] }) : null; },
  wer(q) { const T = Object.values(q.tipp), ja = T.filter((x) => x === q.by).length, A = this.n(q.by); return !A ? null : this.sag(!T.length ? "geTeils" : !ja ? "geNie" : ja === T.length && ja > 1 ? "geAlle" : "geTeils", { A }); },
  emoji(d) { return d.right.length ? (rnd(2) ? this.sag("emSchnell", { A: this.n(d.right[0]) }) : null) : this.sag("emNie"); },
  bild(d) { return d.right.length ? this.sag("krJa", { A: this.n(d.who), B: this.n(d.right[0]) }) : this.sag("krNie", { A: this.n(d.who) }); },
  los(k) { if (k && S.voice) Horst.spiel([k]); },
};

const GRUND = ["wer", "tun", "ding", "ort"], artenVon = (m) => (window.MISCHUNGEN[m] || { k: GRUND }).k;
const satzReserve = (t) => GRUND.includes(t) ? I.satzReserve[GRUND.indexOf(t)] : window.KATEGORIEN[t].r;
const H = {
  create(mode) {
    const A = "ABCDEFGHJKLMNPQRSTUVWXYZ";
    code = mode === "pass" ? "----" : Array.from({ length: 4 }, () => A[rnd(A.length)]).join("");
    role = mode === "pass" ? "pass" : "host";
    S = { ver: 2, mode, code, players: [], ph: { k: uid(), type: "lobby", d: {} }, done: [], active: [], end: null, left: null, paused: false,
      games: mode === "pass" ? ["satz", "erf"] : ["emoji", "satz", "erf", "wer", "kritzel", "post"], len: "normal", slow: true, voice: true, lesen: false, used: store.get("used") || {}, stat: {}, at: Date.now() };
    if (mode !== "pass") this.add(me.id, me.name, me.em);
    S.say = line("lobby"); Horst.laden(); Horst.pruefen(); Horst.spiel(S.say);
    connect(); this.sync();
  },
  resume(s) { S = s; Horst.pruefen(); code = s.code; role = s.mode === "pass" ? "pass" : "host"; if (S.end) { S.left = Math.max(5000, S.end - Date.now()); S.end = null; S.paused = true; } S.players.forEach((p) => p.seen = Date.now()); connect(); this.sync(); },
  add(id, name, em) {
    if (S.players.length >= MAXP) return null;
    name = clean(name, 14) || "Namenlos";
    let n = name, i = 2;
    while (S.players.some((p) => p.name.toLowerCase() === n.toLowerCase())) n = name + " " + i++;
    const p = { id: String(id).slice(0, 20), name: n, em: Number.isInteger(em) && EMO[em] ? em : rnd(EMO.length), score: 0, seen: Date.now() };
    S.players.push(p);
    S.stat[p.id] = { lach: 0, spion: 0, luecke: 0, raten: 0, satz: 0 };
    return p;
  },
  on(p) { return S.mode === "pass" || p.bot || p.id === me.id || Date.now() - p.seen < 20000; },
  hi(m) {
    if (!m.id) return;
    if ((S.ban || []).includes(m.id)) return send({ t: "kick", id: m.id });
    let p = S.players.find((x) => x.id === m.id), neu = false;
    if (!p) { p = this.add(m.id, m.name, m.em); neu = true; } else { neu = !this.on(p); p.seen = Date.now(); }
    if (neu || m.need) this.sync();
  },
  bye(id) { if (id === me.id) return; S.players = S.players.filter((p) => p.id !== id); S.active = S.active.filter((x) => x !== id); this.sync(); this.check(); },
  P(id) { return S.players.find((p) => p.id === id); },
  give(id, n) { const p = this.P(id); if (p) { p.score += n; (S.gain ||= {})[id] = (S.gain[id] || 0) + n; } },
  phase(type, d, active) {
    const base = type;
    S.ph = { k: uid(), type, d };
    S.done = []; S.active = active || S.players.map((p) => p.id);
    const sec = DAUER[base];
    S.end = sec && S.mode !== "pass" ? Date.now() + sec * 1000 * (S.slow && base !== "kr_pick" ? 1.5 : 1) : null;
    if (S.end && Horst.kann()) S.end += { satz_vote: 40, lu_vote: 30, ge_tipp: 30 }[base] * 1000 || 0; // Zeit zum Zuhören
    S.left = null; S.acts = {}; passOk = false; passMe = null;
    this.sync(); Horst.phase(type, d);
  },
  view() {
    const left = S.paused ? S.left : S.end ? Math.max(0, S.end - Date.now()) : null;
    return { code: S.code, mode: S.mode, k: S.ph.k, type: S.ph.type, d: S.ph.d, left, paused: S.paused, done: S.done, active: S.active, say: S.say, vor: Horst.live, gain: S.gain || {}, games: S.games, len: S.len, slow: S.slow,
      step: S.steps ? [S.i, S.steps.length] : null, players: S.players.map((p) => ({ id: p.id, name: p.name, em: p.em, score: p.score, on: this.on(p) })) };
  },
  sync() {
    S.at = Date.now();
    store.set("host", S);
    setView(this.view());
    clearTimeout(this.t); this.t = setTimeout(pushState, 60);
  },
  // ---- Karten der Schwarzen Lücke: jeder hat immer sieben, niemand dieselbe wie ein anderer
  zieh(n) {
    const alle = window.LUECKE.karten, weg = new Set(Object.values(S.hand).flat()), used = S.used.karten ||= [];
    let frei = alle.filter((k) => !weg.has(k) && !used.includes(k)); if (frei.length < n) { S.used.karten = []; frei = alle.filter((k) => !weg.has(k)); }
    const out = shuffle(frei).slice(0, n); S.used.karten.push(...out); store.set("used", S.used); return out;
  },
  geben(neu) { S.hand ||= {}; S.tausch ||= []; if (neu) S.hand[neu] = this.zieh(7); S.players.forEach((p) => { const H_ = S.hand[p.id] ||= []; H_.push(...this.zieh(7 - H_.length)); }); },
  // ---- Ablauf
  draw(kind, list, n, key = (x) => x) {
    const used = S.used[kind] ||= [];
    let free = list.filter((x) => !used.includes(key(x)));
    if (free.length < n) { S.used[kind] = []; free = list; }
    const out = shuffle(free).slice(0, n);
    S.used[kind].push(...out.map(key)); store.set("used", S.used);
    return out;
  },
  start() {
    const L = { kurz: [3, 2, 3, 4, 2, 2], normal: [5, 4, 5, 6, 3, 3], lang: [8, 6, 8, 10, 5, 5] }[S.len];
    const st = [{ s: "hallo" }];
    for (const g of S.games) {
      st.push({ s: "intro", g });
      if (g === "erf") this.draw("probleme", I.probleme, L[4]).forEach((q) => st.push({ s: "erf", q }));
      if (g === "wer") this.draw("fragen", I.fragen, L[5]).forEach((q) => st.push({ s: "wer", q }));
      if (g === "klug") this.draw("quiz", I.quiz, L[0], (x) => x[0]).forEach((q) => st.push({ s: "klug", q }));
      if (g === "luecke") this.draw("luecke", window.LUECKE.saetze, L[0]).forEach((q) => st.push({ s: "luecke", q }));
      if (g === "emoji") { // reihum aus allen Gruppen, damit es abwechselt
        const by = shuffle(Object.keys(I.emoji)); for (let i = 0; i < L[3]; i++) { const G = by[i % by.length]; st.push({ s: "emoji", q: this.draw("emoji" + G, EMJ.filter((x) => x.g === G), 1, (x) => x.e)[0] }); }
      }
      if (g === "post") st.push({ s: "post" });
      if (g === "satz") for (let i = 0; i < L[1]; i++) st.push({ s: "satz" });
      if (g === "kritzel") for (let i = 0; i < Math.min(L[2], S.players.length); i++) st.push({ s: "kritzel", i });
      st.push({ s: "score" });
    }
    st.pop(); st.push({ s: "finale" });
    S.steps = st; S.i = -1; S.hand = {}; S.tausch = []; S.dran = []; S.gesagt = []; S.alt = null; S.fuehrt = null; S.komArt = null; S.krDone = [];
    S.players.forEach((p) => { p.score = 0; S.stat[p.id] = { lach: 0, spion: 0, luecke: 0, raten: 0, satz: 0 }; });
    this.next();
  },
  next() {
    S.i++; S.gain = {}; S.paused = false;
    const s = S.steps[S.i];
    if (!s) return;
    if (s.s === "hallo") { S.say = line("hallo"); this.phase("hallo", { host: me.id }); }
    else if (s.s === "intro") { S.say = line(s.g); this.phase("intro", { g: s.g }); }
    else if (s.s === "score") { S.say = line("score"); this.phase("score", {}); }
    else if (s.s === "finale") this.finale();
    else if (s.s === "erf") this.phase("er_write", { f: s.q });
    else if (s.s === "wer") this.phase("ge_write", { f: s.q });
    else if (s.s === "klug") this.phase("kl_write", { f: s.q[0] });
    else if (s.s === "luecke") { this.geben(); this.phase("lu_play", { q: s.q, hand: S.hand, tausch: S.tausch }); }
    else if (s.s === "satz") this.phase("satz_write", { f: this.fragen() });
    else if (s.s === "emoji") { S.word = s.q.w; this.phase("em_play", { e: s.q.e, g: s.q.g, word: s.q.w, right: [], feed: [] }); }
    else if (s.s === "post") {
      const ids = shuffle(S.players.filter((p) => this.on(p)).map((p) => p.id)), cap = { kurz: 3, normal: 5, lang: 7 }[S.len];
      S.post = { pid: uid(), ids, ch: ids.map(() => []) };
      this.phase("po_text", { pid: S.post.pid, step: 0, total: Math.max(3, Math.min(cap, ids.length)), ids }, ids);
    }
    else if (s.s === "kritzel") {
      const here = S.players.filter((p) => this.on(p));
      const p = (S.test && !S.krDone.includes(me.id) && here.find((x) => x.id === me.id)) || shuffle(here.filter((x) => !S.krDone.includes(x.id)))[0] || pick(here);
      S.krDone.push(p.id);
      S.offered = [];
      this.phase("kr_pick", { who: p.id, opts: this.words() }, [p.id]);
    }
    if (S.voice && ["hallo", "intro", "score", "finale"].includes(s.s)) Horst.spiel(S.say);
  },
  // Aus jeder Gruppe ein Begriff; schon gemalte und gerade abgelehnte kommen nicht wieder
  words() {
    const used = S.used.gemalt ||= [];
    const out = Object.entries(I.kritzel).map(([g, l]) => {
      const names = l.map((x) => x[0]);
      let free = names.filter((x) => !used.includes(x) && !S.offered.includes(x));
      if (!free.length) { S.offered = S.offered.filter((x) => !names.includes(x)); free = names.filter((x) => !used.includes(x)); }
      if (!free.length) { S.used.gemalt = used.filter((x) => !names.includes(x)); free = names; }
      return { g, w: pick(free) };
    });
    S.offered.push(...out.map((o) => o.w));
    return out;
  },
  act(id, k, a) {
    if (!S || k !== S.ph.k || S.paused) return;
    if (S.ph.type === "po_show") { // Lacher: einmal pro Person und Seite, nicht für sich selbst
      const d = S.ph.d, L = d.l[a], e = S.post.ch[d.c][a]; if (!this.P(id) || !L || !e || a > d.i || e.by === id || L.includes(id)) return;
      L.push(id); if (e.by) { this.give(e.by, 50); if (S.stat[e.by]) S.stat[e.by].lach++; } this.sync(); return;
    }
    if (!S.active.includes(id) || S.done.includes(id)) return;
    const t = S.ph.type, d = S.ph.d;
    if (t === "lu_play") {
      if (a === "*tausch*") { if (S.tausch.includes(id)) return; S.tausch.push(id); const alt = S.hand[id]; S.hand[id] = []; S.hand[id] = this.zieh(7).filter((k) => !alt.includes(k)); this.geben(); d.hand = S.hand; d.tausch = S.tausch; this.sync(); return; }
      if (!S.hand[id] || !S.hand[id][a]) return; S.acts[id] = S.hand[id][a];
    }
    else if (t === "er_write") { if (!Array.isArray(a)) return; const x = [clean(a[0], 40), clean(a[1], 90)].map((y) => y.replace(/[\u0001-\u0003]/g, "")); if (!x[0] && !x[1]) return; S.acts[id] = "\u0001" + (x[0] || "Produkt ohne Namen") + "\u0002" + (x[1] ? "\u0003„" + x[1] + "“" : ""); }
    else if (t === "ge_tipp") { if (!Array.isArray(a)) return; S.acts[id] = S.opts.map((q, i) => q.by !== id && this.P(a[i]) ? a[i] : null); }
    else if (t === "ge_write" || t === "kl_write") { const x = clean(a); if (!x) return; S.acts[id] = x; }
    else if (t === "satz_write") { if (!Array.isArray(a)) return; S.acts[id] = [0, 1, 2, 3].map((i) => clean(a[i], 45)); }
    else if (t === "lu_vote") { if (!d.opts[a] || S.opts[a].by === id) return; S.acts[id] = a; }
    else if (t === "satz_vote") { if (!d.s[a]) return; S.acts[id] = a; }
    else if (t === "kr_pick") { if (a === "*neu*") { d.opts = this.words(); this.sync(); return; } if (!d.opts.some((o) => o.w === a)) return; S.acts[id] = a; }
    else if (t === "po_text") { const x = clean(a); if (!x) return; S.acts[id] = x; }
    else if (t === "po_draw") { const x = sauber(a); if (!x.length) return; S.acts[id] = x; }
    else if (t === "em_play" || t === "kr_draw") return this.guess(id, clean(a, 60));
    else return;
    S.done.push(id); this.sync(); this.check();
  },
  guess(id, txt) {
    const d = S.ph.d; if (!txt || id === d.who) return;
    const ziel = [].concat(S.word), it = KR.find((x) => x[0] === S.word) || [0, ziel[0].toLowerCase().split(" ").filter((w) => w.length > 3)], low = txt.toLowerCase();
    const hits = it[1].filter((g) => g.split("|").some((w) => low.includes(w))).length;
    const treffer = Math.max(...ziel.map((z) => trifft(txt, z)));
    if (treffer === 2) {
      const pts = Math.max(150, 500 - d.right.length * 100);
      d.right.push(id); this.give(id, pts); if (d.who) this.give(d.who, 150); S.stat[id].raten++; S.done.push(id);
      d.feed.push({ id, ok: 1 });
    } else d.feed.push({ id, x: txt, near: treffer === 1 ? 3 : hits && hits === it[1].length ? 2 : hits > 0 ? 1 : 0 });
    d.feed = d.feed.slice(-14); this.sync(); this.check();
  },
  check() {
    if (!S || S.paused || !DAUER[S.ph.type]) return;
    const open = S.active.filter((id) => { const p = this.P(id); return p && this.on(p) && !S.done.includes(id); });
    if (!open.length) { clearTimeout(this.c); const k = S.ph.k; this.c = setTimeout(() => { if (S && S.ph.k === k) { if (/_vote$|_tipp$/.test(S.ph.type) && Horst.redet()) this.check(); else this.advance(); } }, 500); }
  },
  fragen() { // jede Runde eine andere Mischung aus Kategorien; -1 ist die klassische mit Person, Tätigkeit, Ding und Ort
    S.mix = this.draw("mix", [-1, ...window.MISCHUNGEN.map((_, i) => i)], 1)[0];
    return artenVon(S.mix).map((t) => {
      const i = GRUND.indexOf(t); if (i < 0) { const K = window.KATEGORIEN[t]; return { t, f: pick(K.f), b: "z. B. " + pick(K.b) }; }
      const ohne = artenVon(S.mix).includes("beruf") ? /Beruf|Büro/ : /^$/, x = this.draw("feld" + i, [I.satzFelder[i], ...I.satzVarianten[i]].filter((y) => !ohne.test(y.f)), 1, (y) => y.f)[0];
      return { t, f: x.f, b: x.b.length > 29 ? x.b.split(" oder ")[0] : x.b };
    });
  },
  arten(n) { // normale Sätze und andere Textsorten im Wechsel, die anderen reihum
    const andere = Object.keys(I.textsorten).filter((x) => x !== "Satz"), out = []; let satz = rnd(2);
    for (let i = 0; i < n; i++, satz = !satz) { if (satz) out.push("Satz"); else { if (!(S.sorten ||= []).length) S.sorten = shuffle(andere); out.push(S.sorten.pop()); } }
    return out;
  },
  advance() {
    const t = S.ph.type, d = S.ph.d, A = S.acts || {};
    if (t === "lu_play") {
      let o = Object.entries(A).map(([by, k]) => ({ by, k })); o.forEach((q) => S.hand[q.by] = S.hand[q.by].filter((k) => k !== q.k));
      if (o.length < 3) this.zieh(3 - o.length).forEach((k) => o.push({ by: null, k }));
      S.opts = o = shuffle(o); const own = {}; o.forEach((q, i) => { q.x = window.Satzbau.luecke(d.q, q.k); if (q.by) own[q.by] = i; });
      this.phase("lu_vote", { q: d.q, opts: o.map((q) => q.x), own });
    } else if (t === "ge_write") {
      const o = S.opts = shuffle(Object.entries(A).map(([by, x]) => ({ by, x }))), own = {}; o.forEach((q, i) => own[q.by] = i);
      if (o.length < 2) { this.phase("ge_r", { f: d.f, i: -1, res: o.map((q) => ({ ...q, tipp: {} })) }); S.koms = []; return; }
      this.phase("ge_tipp", { f: d.f, opts: o.map((q) => q.x), own });
    } else if (t === "ge_tipp") {
      this.phase("ge_r", { f: d.f, i: -1, res: S.opts.map((q, i) => ({ x: q.x, by: q.by, tipp: Object.fromEntries(Object.entries(A).filter(([id, T]) => id !== q.by && T[i]).map(([id, T]) => [id, T[i]])) })) });
      S.koms = S.ph.d.res.map((q) => Kom.wer(q)); if (S.voice && Horst.kann()) Horst.vorab(S.koms.filter(Boolean).map((x) => x[1]), "spruch"); // vorher laden, damit es beim Enttarnen sitzt
    } else if (t === "ge_r" && d.i < d.res.length - 1) { // einer nach dem anderen wird enttarnt
      const q = d.res[++d.i]; Object.entries(q.tipp).forEach(([id, x]) => { if (x === q.by) { this.give(id, 100); if (S.stat[id]) S.stat[id].spion++; } else this.give(q.by, 50); }); d.kom = (S.koms || [])[d.i] || null; this.sync(); Kom.los(d.kom);
    } else if (t === "er_write" || t === "kl_write") {
      let o = Object.entries(A).map(([by, x]) => ({ by, x })); shuffle(t === "er_write" ? I.erfindungen.map((x) => "\u0001" + x[0] + "\u0002\u0003„" + x[1] + "“") : I.ausreden).forEach((x) => { if (o.length < 3 && !o.some((q) => q.x === x)) o.push({ by: null, x }); });
      S.opts = o = shuffle(o); const own = {}; o.forEach((q, i) => { if (q.by) own[q.by] = i; });
      this.phase("lu_vote", { f: d.f, erf: t === "er_write" ? 1 : 0, opts: o.map((q) => q.x), own });
    } else if (t === "lu_vote") {
      const res = S.opts.map((q) => ({ x: q.x, by: q.by, v: [] })); Object.entries(A).forEach(([id, i]) => res[i].v.push(id));
      res.forEach((q) => { if (q.by) { S.stat[q.by] && (S.stat[q.by].luecke += q.v.length); } }); res.sort((a, b) => b.v.length - a.v.length);
      const q = S.steps[S.i].q; this.phase("lu_r", { res, auf: 0, f: d.f, erf: d.erf, wahr: d.f && !d.erf ? q[1] : null }); S.kom = Kom.urteil(S.ph.d); if (S.kom && S.voice && Horst.kann()) Horst.vorab([S.kom[1]], "spruch");
    } else if (t === "lu_r" && !d.auf) { // erst jetzt kommt raus, wer es war
      d.auf = 1; d.res.forEach((q) => q.by && q.v.length && this.give(q.by, q.v.length * 200)); d.kom = S.kom || null; this.sync(); if (Horst.an() && d.wahr) Horst.lies(["Und so ist es wirklich: " + d.wahr]); else Kom.los(d.kom);
    } else if (t === "satz_write") {
      const ids = shuffle(Object.keys(A)), n = Math.min(6, Math.max(3, ids.length)), typ = artenVon(S.mix), M = window.MISCHUNGEN[S.mix], wer = S.players.map((p) => p.name);
      const cols = [0, 1, 2, 3].map((f) => {
        const c = ids.map((id) => ({ by: id, x: A[id][f] })).filter((q) => q.x), r = shuffle(satzReserve(typ[f]));
        const sh = c.length ? f % c.length : 0, rot = c.slice(sh).concat(c.slice(0, sh));
        while (rot.length < n) rot.push({ by: null, x: r[rot.length % r.length] });
        return rot;
      });
      S.satz = Array.from({ length: n }, (_, i) => cols.map((c) => c[i]));
      const L = M ? this.draw("mix" + S.mix, M.v, n, (y) => y[1]) : this.arten(n).map((art) => [art, this.draw("art" + art, I.textsorten[art], 1)[0]]);
      S.zeilen = L.map(([art, v], i) => [art, window.Satzbau.fuelle(v, S.satz[i].map((q) => q.x), wer, typ)]);
      this.phase("satz_vote", { s: S.zeilen });
    } else if (t === "satz_vote") {
      const res = S.satz.map((s, i) => ({ s: S.zeilen[i], by: s.map((q) => q.by), v: 0 }));
      Object.values(A).forEach((i) => res[i].v++);
      res.forEach((r) => new Set(r.by.filter(Boolean)).forEach((id) => { this.give(id, r.v * 100); if (S.stat[id]) S.stat[id].satz += r.v; }));
      res.sort((a, b) => b.v - a.v);
      { const kom = Kom.satz(res); this.phase("satz_r", { res, kom }); Kom.los(kom); }
    } else if (t === "kr_pick") {
      S.word = A[d.who] || pick(d.opts).w; (S.used.gemalt ||= []).push(S.word); store.set("used", S.used);
      this.phase("kr_draw", { who: d.who, word: S.word, right: [], feed: [] }, S.players.map((p) => p.id).filter((x) => x !== d.who));
    } else if (t === "em_play") { const kom = Kom.emoji(d); this.phase("em_r", { e: d.e, g: d.g, word: ziel1(S.word), right: d.right, kom }); Kom.los(kom); }
    else if (t === "po_text" || t === "po_draw") {
      const B = S.post, n = B.ids.length, ideen = shuffle(I.ideen);
      B.ch.forEach((c, i) => {
        const by = B.ids[(i + d.step) % n], x = A[by];
        c.push(t === "po_draw" ? { d: x || [], by: x ? by : null } : { x: x || (d.step ? "Keine Ahnung. Vermutlich Opa." : ideen[i % ideen.length]), by: x ? by : null });
      });
      const step = d.step + 1, here = B.ids.filter((id) => this.P(id));
      if (step < d.total) { this.phase(step % 2 ? "po_draw" : "po_text", { pid: B.pid, step, total: d.total, ids: B.ids }, here); B.ch.forEach((_, c) => setTimeout(() => Post.push(c, step - 1), 100 + c * 90)); }
      else { this.phase("po_show", { pid: B.pid, c: 0, i: 0, n, total: d.total, l: B.ch[0].map(() => []) }); Post.push(0, 0); Post.push(0, 1); if (Horst.an()) Horst.lies([S.post.ch[0][0].x]); else Horst.vorab([S.post.ch[0][0].x]); }
    } else if (t === "po_show") {
      if (d.i < d.total - 1) d.i++; else if (d.c < d.n - 1) { d.c++; d.i = 0; d.l = d.l.map(() => []); } else { S.post = null; this.next(); return; }
      if (d.i + 1 < d.total) Post.push(d.c, d.i + 1); else if (d.c + 1 < d.n) Post.push(d.c + 1, 0);
      this.sync(); { const e = S.post.ch[d.c][d.i]; if (e.x && Horst.an()) Horst.lies([e.x]); else { if (Horst.jetzt && Horst.jetzt.text) Horst.stopp(); if (e.x) Horst.vorab([e.x]); } }
    }
    else if (t === "kr_draw") { const kom = Kom.bild(d); this.phase("kr_r", { who: d.who, word: S.word, right: d.right, kom }); Kom.los(kom); }
    else if (S.steps) this.next();
  },
  finale() {
    const rest = shuffle(I.award), pro = this.draw("prophezeiung", I.prophezeiung, Math.min(S.players.length, I.prophezeiung.length)), aw = {}, taken = new Set();
    const best = (k, t, x) => { const p = S.players.filter((q) => !taken.has(q.id) && S.stat[q.id][k] > 1).sort((a, b) => S.stat[b.id][k] - S.stat[a.id][k])[0]; if (p) { taken.add(p.id); aw[p.id] = [t, x(S.stat[p.id][k])]; } };
    best("luecke", "Goldenes Mundwerk", (n) => `${n} Stimmen für die frechsten Antworten des Abends`);
    best("lach", "Goldener Lachsack", (n) => `${n} Lacher bei der Kritzel-Post, die meisten davon unfreiwillig`);
    best("spion", "Geheimdienst-Medaille", (n) => `${n}-mal die Verwandtschaft durchschaut`);
    best("raten", "Adlerauge am Bande", (n) => `${n}-mal erkannt, was das sein sollte`);
    best("satz", "Blech-Literaturpreis", (n) => `Mitschuld an Textunfällen mit ${n} Stimmen`);
    S.players.forEach((p, i) => { if (!aw[p.id]) aw[p.id] = rest.pop() || I.award[0]; });
    S.say = line("finale"); { const w = S.players.slice().sort((a, b) => b.score - a.score)[0]; if (w && w.score) S.say.unshift(Kom.sag("sieg", { A: Kom.n(w.id), N: w.score })); }
    const d = {}; S.players.forEach((p, i) => d[p.id] = { a: aw[p.id], p: pro[i % pro.length] });
    this.phase("finale", { a: d });
  },
  pause(on) {
    if (on === S.paused) return;
    if (on) { S.left = S.end ? Math.max(3000, S.end - Date.now()) : null; S.end = null; S.paused = true; Horst.stopp(); }
    else { S.paused = false; if (S.left) S.end = Date.now() + S.left; S.left = null; S.players.forEach((p) => p.id === me.id && (p.seen = Date.now())); }
    this.sync(); if (!on) this.check();
  },
  tick() {
    if (!S.paused && S.end && Date.now() > S.end + 1800) { this.advance(); return; }
    const on = S.players.map((p) => this.on(p) ? 1 : 0).join("");
    if (on !== this.last) { this.last = on; this.sync(); this.check(); }
  },
  finish() { send({ t: "end" }); store.del("host"); setTimeout(() => toHome(), 150); }
};
// ---------------------------------------------------------------- Übungsmodus: Computer-Mitspieler, laufen nur beim Gastgeber
const Bots = {
  k: null, due: {}, n: {}, bild: null, bt: 0,
  dazu() { ["Nico", "Jenny", "Peter", "Kerstin"].filter((n) => n.toLowerCase() !== me.name.toLowerCase().split(" ")[0]).slice(0, 3).forEach((n) => { const p = H.add("bot" + uid(), n + " (Test)", rnd(EMO.length)); if (p) p.bot = 1; }); S.len = "kurz"; S.test = 1; },
  figur() { // ein Strichmännchen mit Zubehör
    const f = () => pick(["#10261E", "#D62246", "#1C7ED6", "#2B9348", "#F2A900", "#8B5E3C"]), st = [], z = (c, p, w = 9) => st.push({ i: uid(), c, w, p: p.map(Math.round) });
    const kreis = (x, y, a, b) => Array.from({ length: 25 }, (_, i) => [x + a * Math.cos(i / 12 * Math.PI), y + b * Math.sin(i / 12 * Math.PI)]).flat(), x = 330 + rnd(160), c = f(), arm = () => 380 + rnd(260);
    z(c, kreis(x, 250, 90 + rnd(50), 90 + rnd(30))); z("#10261E", kreis(x - 35, 235, 8, 8)); z("#10261E", kreis(x + 35, 235, 8, 8)); z("#D62246", [x - 40, 290, x, 290 + rnd(60) - 30, x + 40, 290]);
    z(c, [x, 360, x, 640]); z(c, [x - 170, arm(), x, 440, x + 170, arm()]); z(c, [x - 110, 860, x, 640, x + 110, 860]);
    const o = rnd(4), g = f(); if (o === 0) z(g, [680, 560, 880, 560, 880, 780, 680, 780, 680, 560], 14); if (o === 1) z(g, kreis(780, 640, 100, 60), 14); if (o === 2) z(g, [650, 800, 780, 500, 910, 800, 650, 800], 14); if (o === 3) z(g, Array.from({ length: 14 }, (_, i) => [640 + i * 22, 650 + (i % 2 ? 60 : -60)]).flat(), 14);
    return st;
  },
  tick() {
    if (!S || S.paused || !S.players.some((p) => p.bot)) return;
    const t = S.ph.type, d = S.ph.d, now = Date.now(), k = S.ph.k + (t === "po_show" ? ":" + d.c + ":" + d.i : "");
    if (this.k !== k) { this.k = k; this.due = {}; this.n = {}; this.bild = null; }
    if (t === "kr_draw" && (H.P(d.who) || {}).bot && now - this.bt > 1300) { // malt Strich für Strich
      this.bild ||= this.figur(); this.bt = now; const s = this.bild.shift(); if (s) { const m = { t: "ink", k: S.ph.k, s: [s] }; Ink.receive(m); send(m); }
    }
    for (const p of S.players.filter((q) => q.bot)) {
      const id = p.id; if (!S.active.includes(id) || S.done.includes(id) || (!DAUER[t] && t !== "po_show")) continue;
      if (!this.due[id]) { this.due[id] = now + 2500 + rnd(t === "po_show" ? 3000 : 7000); continue; }
      if (now < this.due[id]) continue;
      const n = this.n[id] = (this.n[id] || 0) + 1; this.due[id] = now + 1e9; let a;
      if (t === "lu_play") a = rnd(7);
      else if (t === "er_write") a = pick(I.erfindungen);
      else if (t === "ge_write") a = pick(I.testantworten.filter((x) => !Object.values(S.acts).includes(x)));
      else if (t === "ge_tipp") a = S.opts.map(() => pick(S.players).id);
      else if (t === "kl_write") a = pick(I.ausreden.filter((x) => !Object.values(S.acts).includes(x)));
      else if (t === "lu_vote") a = pick(S.opts.map((q, i) => q.by === id ? -1 : i).filter((i) => i >= 0));
      else if (t === "satz_write") a = artenVon(S.mix).map((t, f) => pick(satzReserve(t).filter((x) => !Object.values(S.acts).some((y) => y[f] === x))));
      else if (t === "satz_vote") a = rnd(d.s.length);
      else if (t === "kr_pick") a = pick(d.opts).w;
      else if (t === "po_text") a = d.step ? pick(["Ein Strichmännchen mit Problemen", "Opa nach dem dritten Raclette", "Jemand sucht die Fernbedienung", "Ein sehr trauriger Yogakurs", "Der Nachbar ohne Hose"]) : pick(I.ideen);
      else if (t === "po_draw") a = this.figur();
      else if (t === "po_show") { if (rnd(3)) H.act(id, S.ph.k, d.i); continue; }
      else { // raten: erst daneben, später vielleicht richtig
        if (n === 1) { a = pick(["Kartoffelsalat", "Schwiegermutter", "ein Unfall?", "Käsefondue", "Horst Knaller", "Regenschirm"]); this.due[id] = now + 18000 + rnd(25000); }
        else if (rnd(2)) a = ziel1(S.word); else continue;
      }
      H.act(id, S.ph.k, a);
      if (S.ph.k !== this.k && t !== "po_show") return;
    }
  }
};
function pushState() { if (role === "host" && S) send({ t: "state", v: H.view() }); }

// ---------------------------------------------------------------- Aktionen der Spieler
let pend = null, draft = {}, pendT = 0;

const self = () => role === "pass" ? passMe : me.id;
function act(a) {
  if (!V) return;

  if (role !== "gast") { const id = self(); draft = {}; if (role === "pass") { passOk = false; passMe = null; } H.act(id, V.k, a); return; }
  pend = { k: V.k, a }; pendT = Date.now(); send({ t: "act", id: me.id, k: V.k, a }); paint();
}
function autoSend() {
  if (!V || V.done.includes(me.id) || !V.active.includes(me.id) || (pend && pend.k === V.k)) return;

  if (V.type === "er_write" && draft.e && draft.e.some(Boolean)) act(draft.e);
  if (V.type === "ge_tipp" && $(".wt")) act([...document.querySelectorAll(".wt")].reduce((a, x) => { a[+x.dataset.n] = x.value || null; return a; }, V.d.opts.map(() => null)));
  if ((V.type === "po_text" || V.type === "ge_write" || V.type === "kl_write") && draft.x) act(draft.x);
  if (V.type === "po_draw" && Ink.st.length) act(sauber(Ink.st));
  if (V.type === "satz_write" && draft.s && draft.s.some(Boolean)) act(draft.s);
}

// ---------------------------------------------------------------- Malen
const ziel1 = (w) => [].concat(w)[0];
function sauber(st) { // prüft und begrenzt fremde Zeichnungen
  if (!Array.isArray(st)) return []; let n = 0; const o = [];
  for (const s of st.slice(0, 400)) { if (!s || !Array.isArray(s.p)) continue; const p = s.p.slice(0, 1600).map((x) => Math.max(-50, Math.min(1050, Math.round(Number(x) || 0)))); if (p.length < 2 || (n += p.length) > 9000) continue; o.push({ i: String(s.i).slice(0, 10), c: /^#[0-9a-f]{6}$/i.test(s.c) ? s.c : "#10261E", w: Math.min(60, Number(s.w) || 9), p }); }
  return o;
}
function male(c, st) {
  const x = c.getContext("2d"), f = c.width / 1000;
  x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height); x.lineCap = x.lineJoin = "round";
  for (const s of st) { if (!s || !Array.isArray(s.p)) continue; x.strokeStyle = /^#[0-9a-f]{6}$/i.test(s.c) ? s.c : "#000000"; x.lineWidth = (Number(s.w) || 9) * f; x.beginPath(); x.moveTo(s.p[0] * f, s.p[1] * f); if (s.p.length < 4) x.lineTo(s.p[0] * f + .1, s.p[1] * f); for (let i = 2; i < s.p.length; i += 2) x.lineTo(s.p[i] * f, s.p[i + 1] * f); x.stroke(); }
}
// Kritzel-Post: Sätze und Bilder gehen einzeln übers Netz, nicht mit dem Spielstand
const Post = {
  it: {}, pid: null, t: 0,
  get(c, i) { if (role === "host") return S.post && S.post.ch[c] && S.post.ch[c][i]; return this.pid === V.d.pid ? this.it[c + ":" + i] : null; },
  push(c, i) { const e = S && S.post && S.post.ch[c] && S.post.ch[c][i]; if (e) send({ t: "item", pid: S.post.pid, c, i, e }); },
  answer(m) { if (S && S.post && m.pid === S.post.pid) this.push(m.c, m.i); },
  receive(m) {
    if (!m.e || !m.pid) return; if (this.pid !== m.pid) { this.pid = m.pid; this.it = {}; }
    this.it[m.c + ":" + m.i] = m.e.d ? { d: sauber(m.e.d), by: m.e.by } : { x: clean(m.e.x), by: m.e.by };
    if (V && V.d.pid === m.pid) paint();
  },
  mine() { const n = V.d.ids.length, i = V.d.ids.indexOf(me.id); return i < 0 ? null : [((i - V.d.step) % n + n) % n, V.d.step - 1]; },
  need() {
    if (!V || !V.d || !V.d.pid) return [];
    if (V.type === "po_show") return Array.from({ length: V.d.i + 1 }, (_, i) => [V.d.c, i]).filter(([c, i]) => !this.get(c, i));
    if (!V.d.step || !V.d.ids) return []; const m = this.mine(); return m && !this.get(...m) ? [m] : [];
  },
  tick() { if (role !== "gast" || Date.now() - this.t < 1500) return; const n = this.need(); if (n.length) { this.t = Date.now(); n.forEach(([c, i]) => send({ t: "ask", id: me.id, pid: V.d.pid, c, i })); } }
};
const Ink = {
  k: null, st: [], cur: null, color: "#10261E", w: 9, t: 0,
  reset(k) { if (this.k !== k) { this.k = k; this.st = []; this.cur = null; } },
  receive(m) {
    if (!V || V.type !== "kr_draw" || !Array.isArray(m.s) || m.k !== V.k) return;
    this.reset(m.k);
    if (m.all) this.st = m.s; else { const s = m.s[0]; if (!s) return; const i = this.st.findIndex((x) => x.i === s.i); if (i < 0) this.st.push(s); else this.st[i] = s; }
    this.paint();
  },
  paint() {
    const c = $("#cv"); if (c) male(c, this.st);
  },
  live() { return V && V.type === "kr_draw"; }, // nur dort sehen andere beim Malen zu
  all() { if (this.k && this.live()) send({ t: "ink", k: this.k, all: 1, s: this.st }); },
  bind(c) {
    const pos = (e) => { const r = c.getBoundingClientRect(); return [Math.round((e.clientX - r.left) / r.width * 1000), Math.round((e.clientY - r.top) / r.height * 1000)]; };
    c.onpointerdown = (e) => { e.preventDefault(); try { c.setPointerCapture(e.pointerId); } catch {} this.cur = { i: uid(), c: this.color, w: this.w, p: pos(e) }; this.st.push(this.cur); this.paint(); };
    c.onpointermove = (e) => { if (!this.cur) return; const p = pos(e), q = this.cur.p, n = q.length; if (this.st.reduce((a, x) => a + x.p.length, 0) > 8800) return; if (Math.hypot(p[0] - q[n - 2], p[1] - q[n - 1]) < 7 || n > 1600) return; q.push(...p); this.paint(); if (this.live() && Date.now() - this.t > 260) { this.t = Date.now(); send({ t: "ink", k: this.k, s: [this.cur] }); } };
    c.onpointerup = c.onpointercancel = () => { if (this.cur) { if (this.live()) send({ t: "ink", k: this.k, s: [this.cur] }); this.cur = null; } };
  }
};

// ---------------------------------------------------------------- Ansicht
let shown = "";
function setView(v) {
  if (!Array.isArray(v.say)) v.say = v.say ? [["", v.say]] : []; // Runden aus einer älteren Version
  const neu = !V || V.k !== v.k;
  V = v;
  if (neu) { if (role === "gast") Horst.stopp(); if (v.type !== "kr_r") Ink.reset(v.k); pend = null; draft = {}; }
  if (v.type === "kr_draw") Ink.reset(v.k);
  if (pend && v.done.includes(me.id)) pend = null;
  endAt = v.left != null ? Date.now() + v.left : 0;
  if (role === "gast" && !v.players.some((p) => p.id === me.id)) hello();
  paint();
}
const P = (id) => V.players.find((p) => p.id === id) || { name: "Jemand", em: 0, id: "" };
const nm = (id) => h(P(id).name);
const chip = (p, x = "") => `<span class="chip ${x}"><i>${EMO[p.em] || "🦄"}</i>${h(p.name)}</span>`;
const isHost = () => role === "host" || role === "pass";
const knaller = (say = V.say) => `<figure class="knaller"><svg viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="34" r="22" fill="#FFD9B0"/><path d="M9 30C8 10 26 4 34 7c14-3 24 9 21 23-5-3-8-9-9-13-9 6-24 4-30 1-2 4-4 9-7 12Z" fill="#5A2A12"/><circle cx="24" cy="33" r="3" fill="#10261E"/><circle cx="41" cy="33" r="3" fill="#10261E"/><path d="M18 43c5-5 11-4 14-1 3-3 9-4 14 1-5 4-11 3-14 0-3 3-9 4-14 0Z" fill="#5A2A12"/><path d="m32 57-11-6v13l11-5 11 5V51Z" fill="#E8347A"/></svg><figcaption>${say.map((x) => `<p>${h(x[1])}</p>`).join("")}</figcaption></figure>`;
// Text mit Hörer zum Antippen; der Hörer liegt neben der Karte, damit er keine Stimme auslöst
const satzText = (s) => (s[0] === "Satz" ? "" : s[0] + ": ") + s[1];
const mt = (text, html) => V.vor && text ? `<div class="mt">${html}<button class="ton" data-a="ton" data-t="${h(Horst.klar(text))}" aria-label="Vorlesen">🎧</button></div>` : html;
const kom = () => V.d.kom ? knaller([V.d.kom]) : "";
const schritte = (l) => `<ol class="schritte">${l.map((x) => `<li>${x}</li>`).join("")}</ol>`;
const nextBtn = (t = "Weiter") => isHost() ? `<button class="go" data-a="next">${t}</button>` : `<p class="hint">Weiter geht es, wenn der Gastgeber tippt.</p>`;

function key() {
  const id = self(), done = V.done.includes(id), p = pend && pend.k === V.k;
  if (role === "pass" && DAUER[V.type]) return [V.k, passOk, passMe, V.done.length].join();
  if (V.type === "lobby") return "lobby";
  if (V.type === "po_show") return [V.k, V.d.c, V.d.i, Post.need().length].join();
  if (V.d.pid) return [V.k, done, p, V.active.includes(id), Post.need().length].join();
  if (V.type === "ge_r") return [V.k, V.d.i].join();
  if (V.type === "lu_r") return [V.k, V.d.auf].join();
  if (V.type === "lu_play" && !done && !p) return [V.k, V.active.includes(id), V.d.tausch.includes(id)].join();
  if (V.type === "kr_pick") return [V.k, done, p, V.d.opts[0].w].join();
  return [V.k, done, p, V.active.includes(id)].join();
}
function paint() {
  document.body.classList.toggle("ingame", !!V);
  if (!V) return;
  if (role === "pass" && DAUER[V.type] && !passMe) passMe = V.active.find((x) => !V.done.includes(x)) || null;
  const k = key();
  if (k !== shown) {
    const samePhase = shown.split(",")[0] === k.split(",")[0];
    shown = k; app.innerHTML = screen(); app.dataset.type = V.type; if (!samePhase) window.scrollTo(0, 0);
    const c = $("#cv"); if (c) { Ink.paint(); if ((V.type === "kr_draw" && V.d.who === me.id) || V.type === "po_draw") Ink.bind(c); }
    app.querySelectorAll("canvas[data-c]").forEach((x) => { const e = Post.get(+x.dataset.c, +x.dataset.i); if (e) male(x, e.d || []); });
    if (V.type === "po_show" && !V.d.i) window.scrollTo(0, 0); if (V.type === "lu_r") window.scrollTo(0, 0); if (V.type === "ge_r" && V.d.i >= 0) { const l = app.querySelector(".neu"); if (l) l.scrollIntoView({ block: "center" }); }
    if (V.type === "po_show" && V.d.i > 0) { const l = app.querySelector(".blatt:last-of-type"); if (l) l.scrollIntoView({ block: "center" }); }
    const f = app.querySelector("[data-focus]"); if (f && matchMedia("(pointer:fine)").matches) f.focus();
  }
  live(); chrome(); overlay();
}
// Teile, die sich ändern, ohne dass Eingaben verloren gehen
function live() {
  const w = $("#wait");
  if (w) { const o = V.active.filter((x) => !V.done.includes(x) && P(x).id); w.innerHTML = o.length ? `Wir warten noch auf ${o.map((x) => chip(P(x), P(x).on ? "" : "off")).join(" ")}` : "Alle fertig!"; }
  const f = $("#feed");
  if (f && V.d.feed) f.innerHTML = V.d.feed.slice().reverse().map((g) => g.ok ? `<li class="ok">${nm(g.id)} hat es erraten!</li>` : g.near === 3 ? (g.id === me.id ? `<li><b>${h(g.x)}</b> <em>Nur ein Tippfehler! Schnell ausbessern.</em></li>` : `<li><b>${nm(g.id)}</b> <em>hat es fast, da ist nur ein Tippfehler drin!</em></li>`) : g.near === 2 ? (g.id === me.id ? `<li><b>${h(g.x)}</b> <em>Ganz nah! Jetzt noch der genaue Wortlaut.</em></li>` : `<li><b>${nm(g.id)}</b> <em>ist ganz nah dran!</em></li>`) : `<li><b>${nm(g.id)}:</b> ${h(g.x)}${g.near ? ' <em>fast!</em>' : ""}</li>`).join("");
  if (V.type === "po_show") app.querySelectorAll("[data-a=lach]").forEach((b) => { const L = V.d.l[+b.dataset.n] || []; b.innerHTML = `😂 <b>${L.length}</b>`; b.setAttribute("aria-pressed", L.includes(me.id)); });
  const l = $("#lp");
  if (l) l.innerHTML = V.players.map((p) => `<li>${chip(p, p.on ? "" : "off")}${isHost() && p.id !== me.id ? `<button class="x" data-a="kick" data-v="${h(p.id)}" aria-label="${h(p.name)} entfernen">×</button>` : ""}</li>`).join("") || "<li>Noch niemand da.</li>";
  const s = $("#startb"); if (s) { const n = V.players.length; s.disabled = n < 3 || !V.games.length; s.textContent = n < 3 ? `Noch ${3 - n} ${3 - n === 1 ? "Person" : "Personen"} nötig` : "Show starten"; }
  Horst.zeig();
  document.querySelectorAll("[data-set^=lesen]").forEach((b) => b.hidden = !Horst.live);
  document.querySelectorAll("[data-set]").forEach((b) => { const [a, x] = b.dataset.set.split(":"); b.setAttribute("aria-pressed", a === "g" ? V.games.includes(x) : a === "len" ? V.len === x : a === "slow" ? String(V.slow) === x : a === "lesen" ? !!(S && S.lesen) : !!(S && S.voice)); });
}
function chrome() {
  const m = P(me.id), show = V.type !== "lobby";
  $("#who").innerHTML = role === "pass" ? "Ein-Handy-Modus" : m.id ? `<i>${EMO[m.em]}</i> ${h(m.name)} <b>${m.score}</b>` : "";
  $("#code").textContent = role === "pass" ? "" : "Code " + V.code;
  $("#menu").hidden = false;
  bar.hidden = false; $("#fuse").hidden = !(show && V.left != null);
}
function screen() {
  const t = V.type, d = V.d, id = self(), done = V.done.includes(id) || (pend && pend.k === V.k);
  if (role === "pass" && DAUER[t]) {
    if (!passMe) return `<div class="mid"><h1>Alle fertig!</h1></div>`;
    if (!passOk) return `<div class="mid"><div class="big">${EMO[P(passMe).em]}</div><h1>Gib das Handy an ${nm(passMe)}</h1><p class="sub">Alle anderen gucken bitte kurz weg.</p><button class="go" data-a="passok">Ich bin ${nm(passMe)}</button></div>`;
  }
  const luecke = (w) => `<p class="luecke" aria-label="${w.split(" ").length} Wörter">${w.split(" ").map((x) => `<span>${x.replace(/[^-]/g, "_")}</span>`).join("")}</p>`;
  const tools = () => `<div class="tools">${["#10261E", "#D62246", "#1C7ED6", "#2B9348", "#F2A900", "#8B5E3C", "#ffffff"].map((c) => `<button class="col" data-a="col" data-v="${c}" aria-pressed="${c === Ink.color}" style="background:${c}" aria-label="${{ "#10261E": "Schwarz", "#D62246": "Rot", "#1C7ED6": "Blau", "#2B9348": "Grün", "#F2A900": "Gelb", "#8B5E3C": "Braun", "#ffffff": "Radierer" }[c]}">${c === "#ffffff" ? "🧽" : ""}</button>`).join("")}</div><div class="two"><button class="soft" data-a="undo">Rückgängig</button><button class="soft" data-a="clr">Alles weg</button></div>`;
  const bild = (c, i) => `<canvas width="800" height="800" data-c="${c}" data-i="${i}" aria-label="Zeichnung"></canvas>`;
  const wait = (x) => `<div class="mid"><h1>${x}</h1><p id="wait" class="wait"></p>${isHost() && role !== "pass" ? `<button class="soft" data-a="skip">Nicht länger warten</button>` : ""}</div>`;
  if (DAUER[t] && !["kr_draw", "kr_pick", "em_play"].includes(t)) {
    if (!V.active.includes(id)) return wait("Du steigst gleich ein");
    if (done) return wait(pick(["Ist notiert.", "Eingetütet!", "Kein Zurück mehr.", "Horst ist entsetzt."]));
  }
  switch (t) {
    case "lobby": return lobby();
    case "hallo": { const g = V.players.find((p) => p.id === d.host), namen = V.games.map((x) => SPIELE[x].n);
      return `<div class="mid"><h1 class="huge">So läuft’s</h1>${schritte(role === "pass" ? ["Ihr reicht ein Handy herum. Oben steht immer, wer dran ist.", "Wer dran ist, tippt heimlich. Alle anderen gucken weg.", "Die Auflösung lest ihr zusammen. Dafür gibt es Punkte."] : ["Jeder spielt an seinem eigenen Handy. Was zu tun ist, steht immer auf dem Bildschirm.", "Oben brennt eine Wunderkerze ab. So lange habt ihr Zeit.", `${isHost() ? "Du bist Gastgeber und tippst" : `${g ? h(g.name) : "Der Gastgeber"} tippt`} auf Weiter. Alle anderen müssen dafür nichts tun.`, "Seite aus Versehen zu? Einfach den Link wieder öffnen, eure Punkte bleiben da."])}<div class="label"><b>${namen.length === 1 ? "Heute im Programm" : `${namen.length} Spiele und ein Finale`}</b><p>${namen.join(", ")}</p></div>${knaller()}${nextBtn("Verstanden, los!")}</div>`; }
    case "intro": { const g = SPIELE[d.g]; return `<div class="mid"><h1 class="huge">${g.n}</h1>${schritte(g.s)}${g.b ? `<div class="label"><b>Beispiel: ${g.b[0]}</b><p>Deine Lüge: „${g.b[1]}“</p><p>Die Wahrheit: ${g.b[2]}</p></div>` : ""}<p class="pts">${g.p}</p>${knaller()}${nextBtn("Los geht’s")}</div>`; }
    case "er_write": return `<h2 class="q">Das Problem:</h2>${mt("Das Problem: " + d.f, `<p class="lsatz">${h(d.f)}</p>`)}<label for="er0">Name deiner Erfindung</label><input id="er0" class="er" data-focus maxlength="40" autocomplete="off" placeholder="z. B. Der Raus-Föhn 3000"><label for="er1">Werbespruch</label><textarea id="er1" class="er" maxlength="90" rows="2" placeholder="z. B. Pustet auch die letzte Tante vor die Tür."></textarea><button class="soft" data-a="erfwurf">🎲 Erfindung würfeln</button><button class="go" data-a="erf">Zum Patent anmelden</button>`;
    case "ge_write": return `${mt(d.f, `<p class="lsatz">${h(d.f)}</p>`)}<label for="tx">Deine Antwort</label><textarea id="tx" data-focus maxlength="90" rows="3" placeholder="Niemand sieht, dass sie von dir ist. Noch nicht."></textarea><button class="go" data-a="lie">Abgeben</button>`;
    case "ge_tipp": return `<h2 class="q">${h(d.f)}</h2><h1>Von wem ist das?</h1><div class="list">${d.opts.map((o, i) => d.own[id] === i ? "" : mt(o, `<div class="label"><p>${h(o)}</p><select class="wt" data-n="${i}" aria-label="Wer hat das gesagt?"><option value="">Wer war’s?</option>${V.players.filter((p) => p.id !== id).map((p) => `<option value="${h(p.id)}">${EMO[p.em]} ${h(p.name)}</option>`).join("")}</select></div>`)).join("")}</div><p id="wth" class="label pink" role="alert" hidden>Da fehlt noch ein Tipp. Du kannst trotzdem abgeben, tippe dann einfach noch mal.</p><button class="go" data-a="tipps">Tipps abgeben</button>`;
    case "ge_r": { const fertig = d.i >= d.res.length - 1;
      return `<h2 class="q">${h(d.f)}</h2><h1>${d.i < 0 ? "Jetzt wird enttarnt" : fertig ? "Alle enttarnt" : "Und das war …"}</h1><div class="list">${d.res.map((q, i) => { const T = Object.entries(q.tipp), ja = T.filter(([, x]) => x === q.by); return mt(q.x, `<div class="label ${i <= d.i ? "gold" : ""} ${i === d.i ? "neu" : ""}"><p>${h(q.x)}</p>${i <= d.i ? `<b class="autor">${EMO[P(q.by).em]} ${nm(q.by)}</b><small>${!T.length ? "Niemand hat getippt." : ja.length ? `Erkannt von ${ja.map(([x]) => nm(x)).join(", ")}.` : "Niemand hat es erkannt!"}${T.length > ja.length ? ` Verdächtigt: ${[...new Set(T.filter(([, x]) => x !== q.by).map(([, x]) => x))].map(nm).join(", ")}.` : ""}</small>` : ""}</div>`); }).join("") || `<p class="lead">Niemand hat geantwortet. Feiglinge.</p>`}</div>${kom()}${isHost() ? `<button class="go" data-a="next">${fertig ? "Weiter" : d.i < 0 ? "Ersten enttarnen" : "Nächsten enttarnen"}</button>` : `<p class="hint">Der Gastgeber enttarnt.</p>`}`; }
    case "kl_write": return `${mt(d.f, `<p class="lsatz">${h(d.f)}</p>`)}<label for="tx">Deine beste falsche Antwort</label><textarea id="tx" data-focus maxlength="90" rows="3" placeholder="Hauptsache lustig"></textarea><button class="soft" data-a="idee">🎲 Ausrede würfeln</button><button class="go" data-a="lie">Abgeben</button>`;
    case "lu_play": { const hand = d.hand[id] || [];
      return `${mt(d.q.replace(/\{[NAD]\}/, "… hm …"), `<p class="lsatz">${h(d.q).replace(/\{[NAD]\}/, `<span class="loch"><i>Lücke</i></span>`)}</p>`)}<h2 class="q">Deine Karten</h2><div class="hand">${hand.map((k, i) => `<button class="karte" data-a="act" data-n="${i}">${h(window.Satzbau.karte(k))}</button>`).join("")}</div>${d.tausch.includes(id) ? "" : `<button class="soft" data-a="tausch">Alle Karten tauschen (geht nur einmal)</button>`}`; }
    case "lu_vote": return `${d.f ? `<h2 class="q">${d.erf ? "Welche Erfindung kaufst du sofort?" : "Welche Antwort ist die beste?"}</h2><h1>${h(d.f)}</h1>` : `<h1>Welcher Satz ist der böseste?</h1>`}<div class="list">${d.opts.map((o, i) => mt(o, `<button class="label" data-a="act" data-n="${i}" ${d.own[id] === i ? "disabled" : ""}>${fett(o)}${d.own[id] === i ? `<small>${d.erf ? "Deine eigene Erfindung" : d.f ? "Deine eigene Antwort" : "Deine eigene Karte"}</small>` : ""}</button>`)).join("")}</div>`;
    case "lu_r": { const max = d.res[0] ? d.res[0].v.length : 0;
      return `${d.f ? `<h2 class="q">${h(d.f)}</h2>` : ""}<h1>${d.auf ? "Diese Leute brauchen Hilfe" : "Das Urteil ist gefallen"}</h1>${d.auf && d.wahr ? `${mt("Und so ist es wirklich: " + d.wahr, `<div class="label pink"><b>Und so ist es wirklich</b><p>${h(d.wahr)}</p></div>`)}` : ""}<div class="list">${d.res.map((r) => mt(r.x, `<div class="label ${max && r.v.length === max ? "gold" : ""}"><p>${fett(r.x)}</p><small>${r.v.length} ${r.v.length === 1 ? "Stimme" : "Stimmen"}</small>${d.auf ? `<div class="chips">${r.by ? chip(P(r.by)) : "Das war Horst Knaller."}</div>` : ""}</div>`)).join("")}</div>${kom()}${d.auf ? nextBtn() : isHost() ? `<button class="go" data-a="next">Wer war das?</button>` : `<p class="hint">Gleich kommt raus, ${d.f ? "wer was geschrieben hat" : "wer welche Karte gelegt hat"}.</p>`}`; }
    case "satz_write": return `<h1>Vier Zutaten für den Unfall</h1><p class="sub">Ein Wort reicht jeweils. Alles landet in verschiedenen Texten.</p>${(d.f || I.satzFelder).map((f, i) => `<label for="s${i}">${h(f.f)}</label><input id="s${i}" class="sz" data-t="${f.t || GRUND[i]}" ${f.t === "zahl" ? 'inputmode="numeric"' : ""} maxlength="45" autocomplete="off" placeholder="${h(f.b)}" ${i ? "" : "data-focus"}>${(f.t || GRUND[i]) === "tun" ? `<p id="gfh" class="label pink" role="alert" hidden></p>` : ""}`).join("")}<button class="go" data-a="satz">Abgeben</button>`;
    case "satz_vote": return `<h1>Was ist der schlimmste Unfall?</h1><div class="list">${d.s.map((s, i) => mt(satzText(s), `<button class="label satz" data-a="act" data-n="${i}">${s[0] === "Satz" ? "" : `<small>${h(s[0])}</small>`}${fett(s[1])}</button>`)).join("")}</div>`;
    case "satz_r": return `<h1>Der Totalschaden</h1><div class="list">${d.res.map((r, i) => mt(satzText(r.s), `<div class="label ${!i && r.v ? "gold" : ""} satz">${r.s[0] === "Satz" ? "" : `<small>${h(r.s[0])}</small>`}${fett(r.s[1])}<div class="chips"><small>${r.v} ${r.v === 1 ? "Stimme" : "Stimmen"}, schuld: ${[...new Set(r.by)].map((x) => x ? nm(x) : "Horst").join(", ")}</small></div></div>`)).join("")}</div>${kom()}${nextBtn()}`;
    case "kr_pick": return d.who === me.id ? (done ? `<div class="mid"><h1>Gleich geht’s los</h1></div>` : `<h1>Du malst! Such dir etwas aus.</h1><div class="list">${d.opts.map((o) => `<button class="label" data-a="act" data-v="${h(o.w)}"><small>${h(o.g)}</small><b>${h(o.w)}</b></button>`).join("")}</div><button class="soft" data-a="neu">Andere Begriffe zeigen</button>`) : `<div class="mid"><div class="big">${EMO[P(d.who).em]}</div><h1>${nm(d.who)} malt gleich</h1><p class="sub">Senkt eure Erwartungen.</p></div>`;
    case "kr_draw": { const D = d.who === me.id, cv = `<canvas id="cv" width="800" height="800" class="${D ? "dr" : ""}" aria-label="Zeichenfläche"></canvas>`;
      if (D) return `<h2 class="q">Male:</h2><h1>${h(d.word)}</h1>${cv}${tools()}<ul id="feed"></ul>${isHost() ? `<button class="soft" data-a="skip">Auflösen</button>` : ""}`;
      return `<h2 class="q">${nm(d.who)} malt. Was soll das sein?</h2>${luecke(d.word)}${cv}${V.done.includes(id) ? `<h1>Erraten! Pssst.</h1>` : !V.active.includes(id) ? "" : `<form id="gf" class="row"><input id="gi" data-focus maxlength="40" autocomplete="off" enterkeyhint="send" placeholder="Dein Tipp" aria-label="Dein Tipp"><button class="go">Raten</button></form>`}<ul id="feed"></ul>${isHost() ? `<button class="soft" data-a="skip">Auflösen</button>` : ""}`; }
    case "em_play": return `<h2 class="q">${h(d.g)}</h2><p class="emo">${h(d.e)}</p>${luecke(d.word[0])}${!V.active.includes(id) ? `<p class="sub">Du steigst gleich ein.</p>` : V.done.includes(id) ? `<h1>Erraten! Pssst.</h1>` : `<form id="gf" class="row"><input id="gi" data-focus maxlength="60" autocomplete="off" enterkeyhint="send" placeholder="Dein Tipp" aria-label="Dein Tipp"><button class="go">Raten</button></form>`}<ul id="feed"></ul>${isHost() ? `<button class="soft" data-a="skip">Auflösen</button>` : ""}`;
    case "em_r": return `<h2 class="q">${h(d.g)}</h2><p class="emo">${h(d.e)}</p><h1>${h(d.word)}</h1><p class="lead">${d.right.length ? `Erraten von ${d.right.map(nm).join(", ")}.` : "Niemand hat es erraten. Schade."}</p>${kom()}${nextBtn()}`;
    case "po_text": {
      if (!d.step) return `<h1>Schreib einen verrückten Satz</h1><p class="sub">Jemand anderes muss ihn gleich malen.</p><label for="tx">Dein Satz</label><textarea id="tx" data-focus maxlength="90" rows="3" placeholder="z. B. ${h(I.ideen[0])}"></textarea><button class="soft" data-a="idee">🎲 Idee würfeln</button><button class="go" data-a="lie">Abschicken</button>`;
      const m = Post.mine(); if (Post.need().length) return `<div class="mid"><h1>Deine Post kommt gleich …</h1></div>`;
      return `<h1>Was siehst du hier?</h1>${bild(...m)}${(Post.get(...m).d || []).length ? "" : `<p class="sub">Hier hat jemand nur gedacht statt gemalt. Erfinde einfach etwas.</p>`}<label for="tx">Beschreib das Bild in einem Satz</label><textarea id="tx" data-focus maxlength="90" rows="2"></textarea><button class="go" data-a="lie">Abschicken</button>`; }
    case "po_draw": { const m = Post.mine(); if (Post.need().length) return `<div class="mid"><h1>Deine Post kommt gleich …</h1></div>`;
      return `<h2 class="q">Male diesen Satz:</h2><h1>${h(Post.get(...m).x)}</h1><canvas id="cv" width="800" height="800" class="dr" aria-label="Zeichenfläche"></canvas>${tools()}<button class="go" data-a="bild">Bild abschicken</button>`; }
    case "po_show": { const E = Array.from({ length: d.i + 1 }, (_, i) => [Post.get(d.c, i), i]), last = d.i === d.total - 1;
      return `<h2 class="q">Kritzel-Post ${d.c + 1} von ${d.n}</h2>${E.map(([e, i]) => !e ? `<p class="sub">Seite wird geladen …</p>` : `<section class="blatt"><p class="wer">${e.by ? `${EMO[P(e.by).em]} ${nm(e.by)}` : "Horst Knaller"} ${e.d ? (e.d.length ? "malt" : "malt leider gar nichts") : i ? "sieht" : "schreibt"}:</p>${e.d ? bild(d.c, i) : mt(e.x, `<p class="spruch">${h(e.x)}</p>`)}<button class="lach" data-a="lach" data-n="${i}" ${e.by === me.id ? "disabled" : ""} aria-label="Darüber lachen"></button></section>`).join("")}${isHost() ? `<button class="go" data-a="next">${!last ? "Weiterblättern" : d.c < d.n - 1 ? "Nächste Geschichte" : "Fertig"}</button>` : `<p class="hint">Der Gastgeber blättert um.</p>`}`; }
    case "kr_r": return `<h2 class="q">Das war doch ganz klar:</h2><h1>${h(d.word)}</h1><canvas id="cv" width="800" height="800" aria-label="Zeichnung"></canvas><p class="lead">${d.right.length ? `Erkannt von ${d.right.map(nm).join(", ")}.` : `Niemand hat es erkannt. ${nm(d.who)} bleibt bitte bei Buchstaben.`}</p>${kom()}${nextBtn()}`;
    case "score": return `<h1 class="huge">Zwischenstand</h1>${rank()}${knaller()}${nextBtn("Nächstes Spiel")}`;
    case "finale": { const R = V.players.slice().sort((a, b) => b.score - a.score), A = (p) => d.a[p.id]; 
      return `<h2 class="q">Die Show gewinnt</h2><h1 class="huge">${R[0] ? EMO[R[0].em] + " " + h(R[0].name) : ""}!</h1>${rank()}<h1>Preise und Aussichten für 2027</h1><div class="list">${R.filter(A).map((p) => `<div class="label"><b>${EMO[p.em]} ${h(p.name)}: ${h(A(p).a[0])}</b><p>${h(A(p).a[1])}.</p><p class="pro">${h(A(p).p)}</p></div>`).join("")}</div>${knaller()}${isHost() ? `<button class="go" data-a="again">Noch eine Show</button>` : ""}`; }
  }
  return "";
}
const rank = () => { const R = V.players.slice().sort((a, b) => b.score - a.score), m = Math.max(1, R[0] ? R[0].score : 1); return `<ol class="rank">${R.map((p) => `<li><i>${EMO[p.em]}</i><span>${h(p.name)}</span><div><s style="width:${p.score / m * 100}%"></s></div><b>${p.score}</b></li>`).join("")}</ol>`; };
const link = () => location.origin + location.pathname + "#" + V.code;
function lobby() {
  const H_ = isHost(), pass = role === "pass"; let qr = "";
  if (H_ && !pass) { const q = qrcode(0, "M"); q.addData(link()); q.make(); qr = q.createSvgTag({ cellSize: 4, margin: 2, scalable: true }); }
  const tg = (a, l) => `<button class="tog" data-a="set" data-set="${a}" aria-pressed="false">${l}</button>`;
  return `${pass ? `<h1>Wer spielt mit?</h1><form id="pf" class="row"><input id="pn" maxlength="14" autocomplete="off" placeholder="Name" aria-label="Name" data-focus><button class="go">Dazu</button></form>` :
    H_ ? `${S.test ? `<p class="label"><b>Übungsrunde</b><br>Drei Computer-Mitspieler machen automatisch mit. Tippe auf „Show starten“.</p>` : ""}<h2 class="q">Zum Mitspielen scannen oder Code eintippen</h2><div class="ticket"><div class="qr">${qr}</div><div class="cd">${V.code}</div></div><button class="soft" data-a="share">Link verschicken</button>` : `<div class="mid"><h1>Du bist drin!</h1><p class="sub">Gleich geht’s los. Lass die Seite offen.</p></div>`}
  <h2>Mit dabei</h2><ul id="lp"></ul>${knaller()}
  ${H_ ? `<button id="startb" class="go" data-a="start">Show starten</button><details><summary>Show einstellen</summary><p class="lb">Spiele</p><div class="togs">${pass ? "" : tg("g:emoji", "Emoji-Rätsel")}${tg("g:satz", "Satz-Unfall")}${tg("g:erf", "Miese Erfindungen")}${tg("g:wer", "Wer hat’s gesagt?")}${tg("g:klug", "Klugscheißer-Quiz")}${tg("g:luecke", "Schwarze Lücke")}${pass ? "" : tg("g:kritzel", "Kritzel-Katastrophe") + tg("g:post", "Kritzel-Post")}</div><p class="lb">Länge</p><div class="togs">${tg("len:kurz", "Kurz")}${tg("len:normal", "Normal")}${tg("len:lang", "Lang")}</div>${pass ? "" : `<p class="lb">Tempo</p><div class="togs">${tg("slow:true", "Gemütlich")}${tg("slow:false", "Flott")}</div>`}<p class="lb">Moderator</p><div class="togs">${tg("voice:1", "Horst spricht laut")}${tg("lesen:1", "Horst liest von selbst vor")}</div></details>` : ""}`;
}

// ---------------------------------------------------------------- Startseite
function home(msg = "") {
  const hash = (location.hash.slice(1).match(/^[A-Za-z]{4}$/) || [""])[0].toUpperCase(), old = store.get("host"), res = old && old.ver === 2 && old.mode && Date.now() - old.at < 12 * 3600e3;
  shown = ""; bar.hidden = true; $("#fuse").hidden = true; over.hidden = true; net.hidden = true; $("#menu").hidden = true; app.dataset.type = "home";
  app.innerHTML = `<header class="hero"><h1>Die Silvester-Show</h1><p>Lügen, lästern, kritzeln: das Familienspiel für die letzten Stunden des Jahres.</p></header>${msg ? `<p class="label pink" role="alert">${h(msg)}</p>` : ""}
  ${res && !hash ? `<button class="go" data-a="resume">Laufende Runde fortsetzen</button>` : ""}
  <label for="nm">Dein Name</label><input id="nm" maxlength="14" autocomplete="off" value="${h(me.name)}" placeholder="z. B. Tante Inge">
  <p class="lb">Dein Tier</p><div class="emos">${EMO.map((e, i) => `<button data-a="em" data-v="${i}" aria-pressed="${i === me.em}">${e}</button>`).join("")}</div>
  <form id="jf"><label for="cd">Code der Runde</label><div class="row"><input id="cd" class="code" maxlength="4" autocomplete="off" autocapitalize="characters" spellcheck="false" value="${hash}" placeholder="ABCD"><button class="go">Mitspielen</button></div></form>
  ${hash ? "" : `<div class="two"><button class="soft" data-a="host">Neue Runde eröffnen</button><button class="soft" data-a="pass">Mit nur einem Handy</button></div><button class="soft" data-a="test">🤖 Allein ausprobieren</button>`}`;
}
function toHome(msg) { Horst.stopp(); leaveChannel(); role = null; S = null; V = null; pend = null; store.del("room"); history.replaceState(null, "", location.pathname); document.body.classList.remove("ingame"); home(msg); }
function name() { const n = clean($("#nm").value, 14); if (!n) { $("#nm").focus(); $("#nm").classList.add("bad"); return false; } me.name = n; store.set("me", me); return true; }
let joinT;
function join(c) {
  code = c; role = "gast"; V = null; lastHeard = Date.now(); store.set("room", { c, at: Date.now() }); shown = "";
  app.innerHTML = `<div class="mid"><h1>Ich suche die Runde ${h(c)} …</h1></div>`; connect(); clearTimeout(joinT);
  joinT = setTimeout(() => { if (role === "gast" && !V) toHome(`Keine Runde mit dem Code ${c} gefunden. Prüfe den Code und ob das Gastgeber-Handy an ist.`); }, 12000);
}

// ---------------------------------------------------------------- Mitternacht
let party = 0, partyOff = false;
const midnight = () => { const n = new Date(); return new Date(n.getFullYear() + 1, 0, 1).getTime(); };
function overlay() {
  const n = Date.now(), left = midnight() - n;
  if (left < 60000 && !partyOff) { party = 1; if (role === "host" && S && !S.paused) H.pause(true); }
  if (party && new Date(n).getMonth() === 0 && party !== 2 && !partyOff) { party = 2; over.dataset.m = ""; if (S) Horst.spiel(I.knaller.neujahr); }
  let m = "";
  if (party === 2) m = "ny"; else if (party === 1) m = "cd"; else if (V && V.paused) m = "ps" + isHost();
  if (over.dataset.m !== m) {
    over.dataset.m = m; over.hidden = !m; over.className = m === "ny" ? "ny" : "";
    if (m === "ny") over.innerHTML = `<div class="konf" aria-hidden="true">${Array.from({ length: 40 }, (_, i) => `<i style="left:${rnd(100)}%;animation-delay:${-rnd(5000)}ms;animation-duration:${3000 + rnd(3000)}ms;background:${["#FFC93C", "#FF7BAC", "#fff", "#7FD8E8"][i % 4]}"></i>`).join("")}</div><h1 class="huge">Frohes neues Jahr!</h1><p class="lead">Handys weg, Gläser hoch, alle drücken. Horst Knaller drückt mit.</p><button class="go" data-a="partyoff">Weiterspielen</button>`;
    else if (m === "cd") over.innerHTML = `<p class="lead">Gläser bereit?</p><div id="cdn"></div>`;
    else if (m) over.innerHTML = `<h1 class="huge">Pause</h1><p class="lead">Zeit für Nachschub.</p>${isHost() ? `<button class="go" data-a="unpause">Weiterspielen</button>` : ""}`;
  }
  const c = $("#cdn"); if (c) c.textContent = Math.max(0, Math.ceil(left / 1000));
}
function clock() {
  const l = midnight() - Date.now(), e = $("#mid"); if (l > 36 * 3600e3) { e.textContent = ""; return; }
  const m = Math.ceil(l / 60000); e.textContent = m >= 60 ? `Noch ${Math.floor(m / 60)} Std. ${m % 60} Min. bis Mitternacht` : `Noch ${m} Min. bis Mitternacht`;
}

// ---------------------------------------------------------------- Eingaben
const A = {
  host() { if (name()) { H.create("multi"); wake(); } },
  pass() { H.create("pass"); wake(); },
  test() { if (name()) { H.create("multi"); Bots.dazu(); shown = ""; H.sync(); wake(); } },
  resume() { const s = store.get("host"); if (s) { H.resume(s); wake(); } },
  em(b) { me.em = +b.dataset.v; store.set("me", me); document.querySelectorAll(".emos button").forEach((x, i) => x.setAttribute("aria-pressed", i === me.em)); },
  start() { if (S.players.length >= 3 && S.games.length) H.start(); },
  set(b) { const [a, x] = b.dataset.set.split(":"); if (a === "g") { const all = ["emoji", "satz", "erf", "wer", "klug", "luecke", "kritzel", "post"], s = new Set(S.games); s.has(x) ? s.delete(x) : s.add(x); S.games = all.filter((g) => s.has(g)); } if (a === "len") S.len = x; if (a === "slow") S.slow = x === "true"; if (a === "lesen") S.lesen = !S.lesen; if (a === "voice") { S.voice = !S.voice; if (S.voice) Horst.spiel(S.say); else Horst.stopp(); } H.sync(); },
  kick(b) { const id = b.dataset.v; (S.ban ||= []).push(id); send({ t: "kick", id }); H.bye(id); },
  async share() { const d = { title: "Die Silvester-Show", text: `Spiel mit! Code ${V.code}`, url: link() }; try { if (navigator.share) await navigator.share(d); else { await navigator.clipboard.writeText(link()); toast("Link kopiert"); } } catch {} },
  next() { if (!V || S.ph.k !== V.k || Date.now() - (A.lt || 0) < 400) return; A.lt = Date.now(); H.advance(); },
  skip() { H.advance(); },
  act(b) { act(b.dataset.n != null ? +b.dataset.n : b.dataset.v); },
  neu() { if (role === "host") H.act(me.id, V.k, "*neu*"); else send({ t: "act", id: me.id, k: V.k, a: "*neu*" }); },
  ton(b) { Horst.tippen(b.dataset.t); },
  idee() { const x = pick((V.type === "kl_write" ? I.ausreden : I.ideen).filter((q) => q !== $("#tx").value)); $("#tx").value = x; draft.x = x; },
  bild() { const x = sauber(Ink.st); if (!x.length) return toast("Mal erst etwas!"); act(x); },
  tausch() { if (role === "gast") send({ t: "act", id: me.id, k: V.k, a: "*tausch*" }); else H.act(self(), V.k, "*tausch*"); },
  lach(b) { const n = +b.dataset.n; if (role === "host") H.act(me.id, V.k, n); else send({ t: "act", id: me.id, k: V.k, a: n }); },
  erf() { const v = [...document.querySelectorAll(".er")], e = v.find((x) => !x.value.trim()); if (e) return e.focus(); act([clean(v[0].value, 40), clean(v[1].value)]); },
  erfwurf() { const x = pick(I.erfindungen.filter((y) => y[0] !== $("#er0").value)); $("#er0").value = x[0]; $("#er1").value = x[1]; draft.e = x; },
  tipps() { const v = [...document.querySelectorAll(".wt")], n = $("#wth"); if (v.some((x) => !x.value) && n.hidden) { n.hidden = false; return; } const a = V.d.opts.map(() => null); v.forEach((x) => { a[+x.dataset.n] = x.value || null; }); act(a); },
  lie() { const x = clean($("#tx").value); if (!x) return $("#tx").focus(); act(x); },
  satz() { const v = [...document.querySelectorAll(".sz")], e = v.find((x) => !x.value.trim()); if (e) return e.focus(); const g = $("#gfh"), t = v.find((x) => x.dataset.t === "tun"); if (t && !grundform(t.value) && g.hidden) { g.textContent = "Nimm lieber die Grundform, z. B. „tanzen“ statt „tanzt“. Sonst tippe noch mal auf Abgeben."; g.hidden = false; return t.focus(); } act(v.map((x) => clean(x.value, 45))); },
  passok() { passOk = true; paint(); },
  col(b) { Ink.color = b.dataset.v; Ink.w = Ink.color === "#ffffff" ? 45 : 9; document.querySelectorAll(".col").forEach((x) => x.setAttribute("aria-pressed", x === b)); },
  undo() { Ink.st.pop(); Ink.paint(); Ink.all(); }, clr() { Ink.st = []; Ink.paint(); Ink.all(); },
  again() { S.steps = null; S.gain = {}; S.say = line("lobby"); H.phase("lobby", {}); },
  unpause() { H.pause(false); }, partyoff() { partyOff = true; party = 0; overlay(); if (role === "host") H.pause(false); },
  menu() { $("#dlg").innerHTML = `<h2>Menü</h2>${isHost() ? `${S.ph.type !== "lobby" ? `<button class="soft" data-a="mpause">Pause machen</button>${S.steps && S.i > 0 && S.i < S.steps.length - 1 ? `<button class="soft" data-a="mskip">Zum nächsten Spiel springen</button>` : ""}` : ""}<button class="soft" data-a="mend">Runde für alle beenden</button>` : `<button class="soft" data-a="mleave">Runde verlassen</button>`}<button class="go" data-a="mclose">Zurück zum Spiel</button>`; $("#dlg").showModal(); },
  mclose() { $("#dlg").close(); }, mpause() { $("#dlg").close(); H.pause(true); },
  mskip() { $("#dlg").close(); let i = S.i + 1; while (i < S.steps.length && !["score", "finale"].includes(S.steps[i].s)) i++; S.i = i - 1; H.next(); },
  mend() { $("#dlg").close(); H.finish(); }, mleave() { $("#dlg").close(); send({ t: "bye", id: me.id }); setTimeout(() => toHome(), 150); }
};
function toast(t) { const e = $("#toast"); e.textContent = t; e.hidden = false; setTimeout(() => e.hidden = true, 1800); }
document.addEventListener("click", (e) => { const b = e.target.closest("[data-a]"); if (b && !b.disabled && A[b.dataset.a]) A[b.dataset.a](b); });
document.addEventListener("input", (e) => { if (e.target.id === "tx") draft.x = clean(e.target.value); if (e.target.classList.contains("er")) draft.e = [...document.querySelectorAll(".er")].map((x) => clean(x.value)); if (e.target.classList.contains("sz")) draft.s = [...document.querySelectorAll(".sz")].map((x) => clean(x.value, 45)); });
document.addEventListener("submit", (e) => {
  e.preventDefault(); const f = e.target.id;
  if (f === "jf") { const c = $("#cd").value.trim().toUpperCase(); if (!/^[A-Z]{4}$/.test(c)) return $("#cd").focus(); if (name()) { join(c); wake(); } }
  if (f === "pf") { const v = clean($("#pn").value, 14); if (v) { H.add(uid(), v, S.players.length % EMO.length); H.sync(); $("#pn").value = ""; $("#pn").focus(); } }
  if (f === "gf") { const v = clean($("#gi").value, 60); if (Math.max(...[].concat(V.d.word).map((z) => trifft(v, z))) !== 1) $("#gi").value = ""; /* bei Tippfehlern zum Ausbessern stehen lassen */ $("#gi").focus(); if (v) { if (role === "host") H.act(me.id, V.k, v); else send({ t: "act", id: me.id, k: V.k, a: v }); } }
});

// ---------------------------------------------------------------- Takt
let wl = null; async function wake() { try { wl = await navigator.wakeLock.request("screen"); } catch {} }
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible" && role) { wake(); if (role !== "pass") { if (!chOk) connect(); else if (role === "gast") send({ t: "hi", id: me.id, name: me.name, em: me.em, need: 1 }); else pushState(); } } });
window.addEventListener("online", () => role && connect());
setInterval(() => {
  if (S && isHost()) { H.tick(); Bots.tick(); }
  if (V && endAt && !V.paused) { const total = (DAUER[V.type] || 60) * 1000 * (V.slow && V.type !== "kr_pick" ? 1.5 : 1), left = Math.max(0, endAt - Date.now()); $("#burn").style.setProperty("--p", Math.min(1, left / total)); $("#sec").textContent = Math.ceil(left / 1000); $("#fuse").classList.toggle("hot", left < 11000); if (left <= 0) autoSend(); }
  if (pend && role === "gast" && Date.now() - pendT > 2000) { pendT = Date.now(); send({ t: "act", id: me.id, k: pend.k, a: pend.a }); }
  Post.tick(); clock(); if (V) overlay(); netState();
}, 250);
setInterval(() => { if (role === "host") pushState(); }, 4000);
setInterval(() => { if (role === "gast") hello(); }, 5000);
setInterval(() => { if (V && V.type === "kr_draw" && (V.d.who === me.id || (S && (H.P(V.d.who) || {}).bot)) && !Ink.cur && Ink.st.length) Ink.all(); }, 3000);

// ---------------------------------------------------------------- Start
const room = store.get("room"), hs = (location.hash.slice(1).match(/^[A-Za-z]{4}$/) || [""])[0].toUpperCase();
if (room && me.name && Date.now() - room.at < 12 * 3600e3 && (!hs || hs === room.c)) join(room.c); else home();
window.addEventListener("hashchange", () => { if (!role) home(); });
})();
