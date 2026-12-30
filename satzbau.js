// Satzbau für den Satz-Unfall: macht aus einzelnen Wörtern richtige deutsche Satzteile.
// Beispiel: „Käse“ -> „der Käse“, „den Käse“, „mit dem Käse“; „Baumarkt“ -> „im Baumarkt“; „tanzt“ -> „tanzen“
window.Satzbau = (() => {
"use strict";
const gross = (x) => /^[a-z][A-Z]/.test(x) ? x : x.charAt(0).toUpperCase() + x.slice(1), klein = (x) => x.charAt(0).toLowerCase() + x.slice(1);
const menge = (s) => new Set(s.split(" "));
let G = null;
// Ergänzungen zum Wörterbuch
const EXTRA = { m: "korn aufsitzmäher fahrlehrer nacktmull warmduscher gurkenhobel akkuschrauber bestatter krampus bh blasebalg haggis gin döner tacker glühwein wackeldackel vokuhila", n: "eisen bügeleisen hufeisen bobbycar mett sushi lakritz navi megafon karaoke poker lotto klopapier bidet", f: "umkleide vuvuzela hotline müllkippe müllhalde alexa luftgitarre", v: "proktologe", w: "oligarch" };
function genus(wort) { // m, f, n, p (Mehrzahl), w/v (männlich mit -en/-n) oder null
  if (!G) { if (!window.GENUS) return null; G = new Map(); for (const [g, l] of Object.entries(window.GENUS)) for (const x of l.split(" ")) G.set(x, g); for (const [g, l] of Object.entries(EXTRA)) for (const x of l.split(" ")) G.set(x, g); }
  const x = wort.toLowerCase().split("-").pop(); if (G.has(x)) return G.get(x);
  let i = 2; // zusammengesetzte Wörter: das längste bekannte Ende zählt
  for (; i <= x.length - 5; i++) { const g = G.get(x.slice(i)); if (g) return g; }
  if (/(chen|lein)$/.test(x) && x.length > 6) return "n";
  for (; i <= x.length - 3; i++) { const g = G.get(x.slice(i)); if (g) return g; }
  return /(ung|heit|keit|schaft|erei)$/.test(x) && x.length > 6 ? "f" : null;
}
const VOR = menge("adam alex alexander alina amelie andrea andreas anja anna anne annette anton antje astrid axel barbara beate ben benjamin bernd bernhard bettina birgit bjoern björn brigitte bruno carina carla carlo carmen carsten chris christa christel christian christiane christina christine christoph claudia clara conny cornelia dagmar daniel daniela david dennis detlef dieter dirk doris eberhard edith elena elfriede elias elisabeth elke ella emil emma emily erich erik erika erna ernst erwin eva fabian felix ferdinand finn florian frank franz franziska frida friedrich fritz gabi gabriele georg gerd gerda gerhard gertrud gisela greta gudrun guido günter günther hanna hannah hannelore hans harald hartmut heide heidi heike heiko heiner heinrich heinz helga helmut herbert hermann hilde holger horst hubert ida ilse ina inge ingo ingrid irene iris isabel jakob jan jana janina jasmin jens jennifer jenny jessica joachim jochen johanna johannes jonas jörg josef judith julia julian jürgen jutta kai karin karl karla katharina kathrin katja katrin kerstin kevin kim klara klaus konrad kurt lara lars laura lea lena leo leon leonie lena lina linda lisa lothar louis luca lucas luis luisa lukas lutz manfred manuel manuela marc marcel marco marcus margarete margot maria marianne marie marina mario marion mark markus marlene martha martin martina mathias matthias max maximilian melanie mia michael michaela mike mila monika moritz nadine nadja natalie nele nicole nico niko nils nina noah norbert olaf oliver oskar ottmar otto patrick patricia paul paula peggy peter petra philipp pia rainer ralf ramona reiner reinhard renate rené richard rita robert robin roland rolf roman ronny rosi rudi rudolf ruth sabine sabrina sandra sarah sascha sebastian siegfried sigrid silke silvia simon simone sina sofia sonja sophie stefan stefanie steffen stephan susanne sven sylvia tamara tanja theo theresa thomas thorsten tim timo tina tobias tom torsten udo ulf uli ulrich ulrike ursula ute uwe vanessa vera veronika viktor viktoria volker walter waltraud werner wilhelm willi wolf wolfgang yvonne");
const TITEL = menge("tante onkel oma opa herr frau papa mama mutti vati omi opi cousin cousine doktor dr könig königin bruder schwester schwager baron graf kapitän meister horst");
const KIN = menge("oma opa papa mama mutti vati omi opi");
const PRAEP = menge("mit ohne beim bei vom von aus im in am an auf für unter hinter neben vor vorm über zum zur nach gegen um durch zwischen seit ans ins");
const ZAHL = /^(\d+|zwei|drei|vier|fünf|sechs|sieben|acht|neun|zehn|elf|zwölf|zwanzig|hundert|tausend|viele|mehrere|einige|paar)$/;
const ART = { der: "m", die: "f", das: "n", den: "m", dem: "m", ein: "", eine: "f", einen: "m", einem: "", einer: "f" };
const BES = /^(mein|dein|sein|unser|euer|ihr|kein|eur)(e|en|em|er|es)?$/;
const HERKUNFT = /^(schwarzwälder|wiener|frankfurter|berliner|thüringer|nürnberger|hamburger|münchner|münchener|schweizer|kölner|dresdner|leipziger|allgäuer|nordhäuser|krakauer|römer)$/i; // „Schwarzwälder Kirschtorte“
const FEST = menge("rosa lila orange beige türkis prima super extra"); // werden nicht gebeugt

// Zerlegt „der nackte Klempner mit Bart“ in Begleiter, Eigenschaftswörter, Hauptwort und Rest
function np(x, namen = []) {
  let t = x.split(/\s+/).filter(Boolean); if (!t.length) t = ["Dingsbums"];
  const o = { det: null, stamm: "", adj: [], noun: "", rest: "", g: null };
  const l0 = t[0].toLowerCase(); let hinweis = null;
  if (t.length > 1) {
    if (l0 in ART) { o.det = /^ein/.test(l0) ? "ein" : "der"; hinweis = ART[l0]; t.shift(); }
    else if (BES.test(l0)) { o.det = "bes"; const m = l0.match(BES); o.stamm = m[1] === "eur" ? "euer" : m[1]; hinweis = m[2] === "e" ? "f" : m[2] === "en" ? "m" : ""; t.shift(); }
    else if (ZAHL.test(l0)) { o.det = "zahl"; o.stamm = l0; o.g = "p"; t.shift(); }
  }
  let e = t.findIndex((w, i) => i > 0 && PRAEP.has(w.toLowerCase())); if (e < 0) e = t.length;
  o.rest = t.slice(e).join(" "); t = t.slice(0, e);
  const erst = t[0].toLowerCase(), eigen = new Set(namen.map((n) => n.toLowerCase().split(" ")[0]));
  if (!o.det && ((t.length === 1 && KIN.has(erst)) || VOR.has(erst) || eigen.has(erst) || (t.length > 1 && TITEL.has(erst) && !/^[a-zäöü]/.test(t[1])))) { o.name = t.map(gross).join(" "); return o; }
  o.noun = gross(t.pop()); o.adj = t;
  const d = genus(o.noun);
  if (!o.g) {
    if (hinweis === "f") o.g = d === "p" ? "p" : "f";
    else if (hinweis) o.g = hinweis === "m" && (d === "w" || d === "v") ? d : hinweis;
    else o.g = d;
    if (!o.g && o.adj.length) { const a = o.adj[o.adj.length - 1]; o.g = /er$/.test(a) ? "m" : /es$/.test(a) ? "n" : /e$/.test(a) ? "f" : null; }
    if (!o.g && o.det) o.g = "m";
  }
  if (o.adj.length) { // Handys schreiben das erste Wort groß: „Nackter Klempner“
    if (o.g) o.adj = o.adj.map((a) => HERKUNFT.test(a) ? gross(a) : /(e|er|es|en|em)$/.test(a) || FEST.has(a.toLowerCase()) || /^[a-zäöü]/.test(a) ? klein(a) : a);
    else { o.name = [...o.adj, o.noun].map((w, i) => i ? w : gross(w)).join(" "); }
  }
  if (!o.g && !o.name) o.name = o.noun;
  return o;
}
const DEF = { N: { m: "der", f: "die", n: "das", p: "die" }, A: { m: "den", f: "die", n: "das", p: "die" }, D: { m: "dem", f: "der", n: "dem", p: "den" } };
const EIN = { N: { m: "", f: "e", n: "", p: "e" }, A: { m: "en", f: "e", n: "", p: "e" }, D: { m: "em", f: "er", n: "em", p: "en" } };
// K: N, A, D oder B (ohne Artikel, für Schlagzeilen)
function beuge(o, K) {
  const rest = o.rest ? " " + o.rest : "";
  if (o.name) return (K === "D" || K === "A" ? o.name.replace(/^Herr /, "Herrn ") : o.name) + rest;
  const schwach = o.g === "w" || o.g === "v", g = schwach ? "m" : o.g, k = K === "B" ? "N" : K, det = K === "B" && o.det !== "bes" && o.det !== "zahl" ? "" : o.det || "der";
  let n = o.noun, art = "", e;
  if (schwach && k !== "N" && !/(en|rn)$/.test(n)) n += o.g === "w" ? "en" : "n";
  if (g === "p" && k === "D" && !/[ns]$/.test(n)) n += "n";
  if (det === "der") { art = DEF[k][g]; e = g === "p" || k === "D" || (k === "A" && g === "m") ? "en" : "e"; }
  else if (det === "zahl") { art = o.stamm; e = k === "D" ? "en" : "e"; }
  else {
    const st = det === "bes" ? o.stamm : "ein"; if (det) { const end = EIN[k][g]; art = (st === "euer" && end ? "eur" : st) + (det === "ein" && g === "p" ? "" : end); }
    e = k === "D" ? "en" : g === "p" ? (det ? "en" : "e") : g === "f" ? "e" : g === "n" ? "es" : k === "A" ? "en" : "er";
  }
  const adj = o.adj.map((a) => FEST.has(a) || HERKUNFT.test(a) || !/(e|er|es|en|em)$/.test(a) ? a : a.replace(/(er|es|en|em|e)$/, "") + e);
  return [art, ...adj, n].filter(Boolean).join(" ") + rest;
}

// ---- Tätigkeiten
const gebeugt = (w) => /^[a-zäöüß]{3,}t$/i.test(w) && !genusFest(w) && !/^(nackt|laut|nicht|oft|gut|bunt|leicht|schlecht|sanft|fest|mit|zart|kalt|alt|echt|spät|verliebt|dort|jetzt|.*haft)$/i.test(w); // „tanzt“, „kündigt“
function genusFest(w) { return /^[A-ZÄÖÜ]/.test(w) && !!genus(w); }
const endung = (w) => /(en|ern|eln|tun|sein)$/i.test(w);
const worte = (x) => x.trim().replace(/[.!?]+$/, "").split(/\s+/);
const grundform = (x) => { const w = worte(x); return endung(w[w.length - 1]) && !gebeugt(w[0]); };
function verb(x) { // immer als Wortgruppe mit Grundform am Ende: „in der Nase bohren“
  let w = worte(x.replace(/^(zu|beim|das|sich)\s+/i, ""));
  if (w.length > 1 && gebeugt(w[0])) w.push(w.shift());
  const l = w[w.length - 1], g = genus(l);
  if (/^[A-ZÄÖÜ]/.test(l) && g && g !== "n" && !(w.length === 1 && endung(l) && !/^(spielkarten|karten)$/i.test(l)) || (!endung(l) && !gebeugt(l) && g)) w.push(/(ball|tennis|golf|schach|karten|poker|billard|skat|gitarre|klavier|lotto)$/i.test(l) ? "spielen" : "machen");
  else if (!endung(l)) w[w.length - 1] = gebeugt(l) ? l.replace(/e?t$/, "") + "en" : l;
  if (w.length === 1 && !endung(w[0])) w.push("machen");
  return w.map((y, i) => i === w.length - 1 ? klein(y) : i === 0 && (!genus(y) || /^schlafen$/i.test(y)) ? klein(y) : y);
}
const inf = (x) => verb(x).join(" ");
function hauptwort(x) { // „In-der-Nase-Bohren“; „Yoga machen“ wird wieder zu „Yoga“
  let w = verb(x); if (w[0] === "sich") w = w.slice(1);
  if (w.length > 1 && w[w.length - 1] === "machen" && !/machen$/i.test(x.trim())) w.pop();
  w = w.slice(); w[w.length - 1] = gross(w[w.length - 1]); return gross(w.join("-"));
}

// ---- Orte
const AUF = /(klo|toilette|wc|örtchen|autobahn|balkon|dach|friedhof|bauernhof|platz|raststätte|party|feier|hochzeit|(weihnachts|floh|wochen|jahr|trödel)markt|kirmes|rummel|fest|insel|mond|straße|strasse|berg|alm|wiese|schiff|sofa|couch|tisch|stuhl|baustelle|terrasse|reeperbahn|beerdigung|konzert|dachboden|traktor|motorrad|fähre|bühne|kippe|müllhalde|fischmarkt)$/i;
const AN = /(strand|meer|haltestelle|tankstelle|bahnhof|flughafen|pol|ballermann|kiosk|imbiss|theke|buffet|büffet|ampel|kasse|grenze|fluss|tresen|(^|swimming)pool|(^|bagger|boden|stau|bade|nord|ost)see)$/i;
const BEI = /(arzt|friseur|frisör|bäcker|metzger|nachbar|nachbarn|urologe|urologen|psychiater|chef|optiker|schwiegermutter|schwiegereltern|tierärztin|ärztin)$/i;
const LADEN = menge("aldi lidl rewe edeka penny netto ikea obi dm rossmann kaufland toom bauhaus mcdonalds mcdonald's burgerking saturn mediamarkt amazon norma hornbach kik deichmann douglas zara");
const INSELN = menge("mallorca malle ibiza sylt rügen kreta hawaii teneriffa borkum norderney fehmarn usedom gran bali kuba korsika sardinien sizilien wangerooge helgoland");
const LAND_F = menge("schweiz türkei ukraine slowakei mongolei"), LAND_P = menge("usa niederlande alpen");
const NAMEN = menge("deutschland italien österreich frankreich spanien portugal griechenland kroatien polen dänemark schweden norwegen finnland island irland england schottland holland belgien ungarn tschechien rumänien bulgarien albanien russland ägypten marokko tunesien thailand vietnam china japan indien australien neuseeland amerika kanada brasilien mexiko argentinien dubai europa afrika asien sibirien grönland bayern sachsen thüringen hessen brandenburg niedersachsen schwaben tirol südtirol berlin hamburg münchen köln frankfurt stuttgart düsseldorf leipzig dresden hannover bremen nürnberg bielefeld dortmund essen duisburg bochum wuppertal bonn münster mannheim karlsruhe kassel erfurt weimar jena magdeburg rostock schwerin kiel lübeck potsdam chemnitz gera zwickau cottbus mainz wiesbaden trier saarbrücken ulm augsburg regensburg würzburg heidelberg freiburg oldenburg osnabrück göttingen braunschweig wolfsburg paderborn buxtehude castrop-rauxel wien salzburg graz innsbruck zürich bern basel genf paris london rom venedig mailand neapel barcelona madrid lissabon amsterdam brüssel prag warschau budapest kopenhagen oslo stockholm helsinki athen istanbul antalya moskau tokio tschernobyl hollywood disneyland");
const UMSTAND = /^(daheim|zuhause|überall|nirgendwo|nirgends|draußen|drinnen|oben|unten|hier|dort|nebenan|irgendwo)$/i;
function wo(x, namen) {
  const t = x.split(/\s+/); if (PRAEP.has(t[0].toLowerCase()) || UMSTAND.test(t[0]) || /^zu$/i.test(t[0])) return klein(x);
  const l = x.toLowerCase(); if (NAMEN.has(l) || /^(new york|las vegas|los angeles|bad \S+|sankt \S+)$/.test(l)) return "in " + x.split(" ").map(gross).join(" "); if (INSELN.has(l)) return "auf " + gross(x); if (LAND_F.has(l)) return "in der " + gross(x); if (LAND_P.has(l)) return "in den " + (l === "usa" ? "USA" : l === "niederlande" ? "Niederlanden" : gross(x));
  const o = np(x, namen), h = o.name || o.noun, kopf = h.toLowerCase().split(" ")[0];
  if (o.name) return (LADEN.has(kopf) || KIN.has(kopf) || VOR.has(kopf) || TITEL.has(kopf) ? "bei " : INSELN.has(kopf) ? "auf " : "in ") + beuge(o, "D");
  const p = BEI.test(h) ? "bei" : AUF.test(h) ? "auf" : AN.test(h) ? "an" : "in", s = p + " " + beuge(o, "D");
  return s.replace(/^in dem /, "im ").replace(/^an dem /, "am ").replace(/^bei dem /, "beim ");
}
const ort = (x, namen) => { const y = x.replace(/^(im|in|am|an|auf|beim|bei|vorm)\s+/i, ""); return UMSTAND.test(y) || PRAEP.has(y.split(/\s+/)[0].toLowerCase()) ? y : beuge(np(y, namen), "B"); };

// ---- Vorlage füllen. Platzhalter: {0N} {0A} {0D} {2N} … mit Artikel, {0} {2} ohne, {1} Hauptwort, {inf} Grundform, {3} Ort, {wo} Ortsangabe, {0:hat|haben}
const A = "\u0001", Z = "\u0002"; // Marken für Fettschrift, werden erst beim Anzeigen ersetzt
const wort = (y) => String(y || "").replace(/[\u0001\u0002]/g, "").trim() || "Dingsbums";
function fuelle(vorlage, roh, namen = [], typen = []) {
  const x = roh.map((y) => wort(y).replace(/[.!?,;:]+$/, "").trim() || "Dingsbums"), n = {}, N = (i) => n[i] ||= np(x[i], namen);
  const mz = (i) => typen[i] === "zahl" ? !/^(1|eins?|eine)$/i.test(x[i]) : N(i).g === "p" && !N(i).name || (N(i).name && / und /.test(" " + N(i).name + " "));
  return vorlage.replace(/\{(\d):([^|}]*)\|([^}]*)\}/g, (_, i, a, b) => mz(i) ? b : a).replace(/\{(\w+|\d[!"])\}/g, (g, k, pos, ganz) => {
    const i = k[0], a = k[1] || "B"; let w;
    if (a === "!") w = x[i];
    else if (a === '"') { // wörtlich, mit Satzzeichen, wenn danach der Satz zu Ende ist
      const ende = /^($|\s+(\{\dN|[A-ZÄÖÜ]))/.test(ganz.slice(pos + g.length)); w = wort(roh[i]).replace(/^["„“”'‚]+|["“”']+$/g, "").replace(/[.,;:]+$/, "");
      return "„" + A + gross(w) + Z + (ende && !/[!?…]$/.test(w) ? "." : "") + "“";
    }
    else if (a === "p") w = klein(x[i]);
    else w = k === "1" || a === "H" ? hauptwort(x[i]) : k === "inf" ? inf(x[1]) : a === "I" ? inf(x[i]) : k === "3" ? ort(x[3], namen) : k === "wo" ? wo(x[3], namen) : a === "O" ? wo(x[i], namen) : beuge(N(i), a);
const vor = ganz.slice(0, pos); if (!pos || /([.!?„“]|\{\d"\})\s?$/.test(vor) || (/:\s?$/.test(vor) && a !== "p")) w = gross(w);
    return A + w + Z;
  }).replace(/\b(von|bei|in|an|zu) \u0001dem /gi, (_, p) => ({ von: "vom", bei: "beim", in: "im", an: "am", zu: "zum" })[p.toLowerCase()].replace(/^./, (c) => p[0] < "a" ? c.toUpperCase() : c) + " " + A);
}
// ---- Karten der Schwarzen Lücke: „ein Sarg| mit Getränkehalter“. Vor dem Strich wird gebeugt, „=“ am Anfang heißt: nie beugen
function karte(k, K = "N") {
  if (k[0] === "=") return k.slice(1);
  const [kopf, rest = ""] = k.split("|"), komma = kopf.endsWith(","), o = np(komma ? kopf.slice(0, -1) : kopf); delete o.name;
  return beuge(o, K) + (komma ? "," : "") + rest;
}
const luecke = (satz, k) => satz.replace(/\{([NAD])\}/, (_, K, pos) => { const w = karte(k, K), nach = satz.slice(pos + 3); return A + (!pos ? gross(w) : w) + Z + (k.includes(",|") && /^ /.test(nach) ? "," : ""); });
return { fuelle, grundform, genus, karte, luecke };
})();
