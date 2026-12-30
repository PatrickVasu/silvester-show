// Bringt live gesprochene Texte auf die Lautstärke der festen Aufnahmen (gemessen nach ITU-R BS.1770, Ziel -16,3 LUFS)
(() => {
  "use strict";
  const ZIEL = -16.3, DECKEL = 0.82, MAXDB = 20;
  function filter(x, b0, b1, b2, a1, a2) { // ein Biquad
    const y = new Float32Array(x.length); let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
    for (let i = 0; i < x.length; i++) { const v = x[i], o = b0 * v + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2; x2 = x1; x1 = v; y2 = y1; y1 = o; y[i] = o; }
    return y;
  }
  function lufs(x, sr) {
    // Hörfilter: Höhenanhebung, dann Tiefensperre
    let K = Math.tan(Math.PI * 1681.974450955533 / sr); const Q = 0.7071752369554196, Vh = Math.pow(10, 3.999843853973347 / 20), Vb = Math.pow(Vh, 0.4996667741545416);
    let a0 = 1 + K / Q + K * K;
    let y = filter(x, (Vh + Vb * K / Q + K * K) / a0, 2 * (K * K - Vh) / a0, (Vh - Vb * K / Q + K * K) / a0, 2 * (K * K - 1) / a0, (1 - K / Q + K * K) / a0);
    K = Math.tan(Math.PI * 38.13547087602444 / sr); const q = 0.5003270373238773; a0 = 1 + K / q + K * K;
    y = filter(y, 1, -2, 1, 2 * (K * K - 1) / a0, (1 - K / q + K * K) / a0);
    const n = Math.round(sr * 0.4), h = Math.round(n / 4), L = [], db = (p) => -0.691 + 10 * Math.log10(p), mit = (A) => A.reduce((s, v) => s + v, 0) / A.length;
    for (let i = 0; i === 0 || i + n <= y.length; i += h) { let s = 0; const e = Math.min(i + n, y.length); for (let j = i; j < e; j++) s += y[j] * y[j]; L.push(s / (e - i)); }
    let A = L.filter((p) => p > 0 && db(p) > -70); if (!A.length) return null;
    const g = db(mit(A)) - 10; A = A.filter((p) => db(p) > g); return db(mit(A));
  }
  function begrenzen(x, sr) { // drückt nur kurze Spitzen herunter, damit nichts übersteuert
    const B = Math.max(1, Math.round(sr * 0.002)), n = Math.ceil(x.length / B), g = new Float32Array(n).fill(1), W = 8;
    for (let k = 0; k < n; k++) { let p = 0; for (let i = k * B; i < Math.min(x.length, (k + 1) * B); i++) p = Math.max(p, Math.abs(x[i])); if (p > DECKEL) g[k] = DECKEL / p; }
    const m = g.map((_, k) => { let v = 1; for (let j = Math.max(0, k - W - 1); j <= Math.min(n - 1, k + W + 1); j++) v = Math.min(v, g[j]); return v; });
    const s = m.map((_, k) => { let v = 0, c = 0; for (let j = Math.max(0, k - W); j <= Math.min(n - 1, k + W); j++) { v += m[j]; c++; } return v / c; });
    for (let i = 0; i < x.length; i++) { const k = i / B - 0.5, a = Math.max(0, Math.floor(k)), b = Math.min(n - 1, a + 1), t = Math.min(1, Math.max(0, k - a)); x[i] = Math.max(-0.99, Math.min(0.99, x[i] * (s[a] * (1 - t) + s[b] * t))); }
    return x;
  }
  function gleich(ein, sr) {
    let x = Float32Array.from(ein);
    for (let i = 0; i < 3; i++) { const l = lufs(x, sr); if (l === null) break; const d = Math.max(-MAXDB, Math.min(MAXDB, ZIEL - l)); if (Math.abs(d) < 0.3) break; const f = Math.pow(10, d / 20); for (let j = 0; j < x.length; j++) x[j] *= f; x = begrenzen(x, sr); }
    return x;
  }
  function wav(x, sr) {
    const b = new ArrayBuffer(44 + x.length * 2), v = new DataView(b), t = (o, s) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
    t(0, "RIFF"); v.setUint32(4, 36 + x.length * 2, true); t(8, "WAVEfmt "); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, sr, true); v.setUint32(28, sr * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); t(36, "data"); v.setUint32(40, x.length * 2, true);
    for (let i = 0; i < x.length; i++) v.setInt16(44 + i * 2, x[i] * 32767, true);
    return new Blob([b], { type: "audio/wav" });
  }
  async function angleichen(blob) { // klappt etwas nicht, kommt der Ton unverändert zurück
    try {
      const O = window.OfflineAudioContext || window.webkitOfflineAudioContext, c = new O(1, 44100, 44100), roh = await blob.arrayBuffer();
      const a = await Promise.race([new Promise((ja, nein) => { const p = c.decodeAudioData(roh, ja, nein); if (p && p.then) p.then(ja, nein); }), new Promise((_, nein) => setTimeout(() => nein(new Error("zeit")), 3000))]);
      return wav(gleich(a.getChannelData(0), a.sampleRate), a.sampleRate);
    } catch { return blob; }
  }
  window.Lautstaerke = { lufs, gleich, wav, angleichen };
})();
