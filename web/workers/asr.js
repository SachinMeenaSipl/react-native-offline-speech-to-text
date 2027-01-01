// Speech recognition worker: tinyasr in WebAssembly. One loaded model per pack, one live session or one file at a
// time. The library does the real work (streaming pass, re-decoding, Silero VAD, paragraphs); this moves bytes and JSON.
// Messages in:  init {wasm, mt, threads, vad, para} · model {file, buf} · start {file, lang} · audio {x}
//               replay {file, lang, chunks, finish} · stop · file {file, lang, x} · cancel
// Messages out: ready {threads} · loaded {file} · events {ev, reset} · progress {done} · filedone {lang, rtf} · stopped · error {text}
importScripts("threads.js");
let x = null, vad = null, para = null, S = 0, M = 0, cancelled = false;
const models = {};
const BEAM = 1; // greedy: beam 4 is ~20% slower in WebAssembly for a small gain

function put(b) { const p = x.tinyasr_alloc(b.length); mem().set(b, p); return [p, b.length]; }
function cstr(s) { return put(new TextEncoder().encode(s + "\0")); }
function free([p, n]) { x.tinyasr_dealloc(p, n); }
function withPcm(a, f) {
  const p = x.tinyasr_alloc(a.length * 4);
  new Float32Array(MEM.buffer, p, a.length).set(a);
  try { return f(p); } finally { x.tinyasr_dealloc(p, a.length * 4); }
}
function load(file, buf) {
  if (models[file]) return;
  const a = put(new Uint8Array(buf)), v = put(vad), err = x.tinyasr_alloc(256);
  const m = x.tinyasr_load(a[0], a[1], v[0], v[1], err, 256);
  free(a); free(v);
  const e = str(err); x.tinyasr_dealloc(err, 256);
  if (!m) throw new Error(e || "could not load " + file);
  if (para) {
    const pb = put(para), pe = x.tinyasr_alloc(256);
    x.tinyasr_set_para(m, pb[0], pb[1], pe, 256);
    free(pb); x.tinyasr_dealloc(pe, 256);
  }
  if (H) x.tinyasr_set_parallel_for(m, x.tinyasr_web_parallel_for(), 0, H + 1);
  models[file] = m;
}
function create(make, lang) {
  const l = cstr(lang || ""), err = x.tinyasr_alloc(512);
  mem()[err] = 0;
  const p = make(l[0], err, 512), e = str(err);
  free(l); x.tinyasr_dealloc(err, 512);
  if (!p) throw new Error(e || "could not start recognition");
  return p;
}
const newSession = lang => create((l, err, n) => x.tinyasr_session_new(M, l, x.tinyasr_clock(), BEAM, 0, err, n), lang);
const events = p => JSON.parse(str(p));
function stop() {
  if (!S) return;
  postMessage({ type: "events", ev: events(x.tinyasr_session_finish(S)) });
  x.tinyasr_session_free(S); S = 0;
}

onmessage = async ev => {
  const m = ev.data;
  try {
    if (m.type === "init") {
      vad = new Uint8Array(m.vad);
      para = m.para ? new Uint8Array(m.para) : null;
      x = await instantiate(m, "tinyasr");
      postMessage({ type: "ready", threads: H + 1 });
    } else if (m.type === "model") {
      load(m.file, m.buf);
      postMessage({ type: "loaded", file: m.file });
    } else if (m.type === "start") {
      stop();
      M = models[m.file];
      S = newSession(m.lang);
    } else if (m.type === "replay") {
      if (S) { x.tinyasr_session_free(S); S = 0; }
      M = models[m.file];
      S = newSession(m.lang);
      const out = [];
      for (const c of m.chunks) out.push(...events(withPcm(c, p => x.tinyasr_session_push(S, p, c.length))));
      postMessage({ type: "events", reset: true, ev: out });
      if (m.finish) { stop(); postMessage({ type: "stopped" }); }
    } else if (m.type === "audio") {
      if (S) postMessage({ type: "events", ev: events(withPcm(m.x, p => x.tinyasr_session_push(S, p, m.x.length))) });
    } else if (m.type === "stop") {
      stop(); postMessage({ type: "stopped" });
    } else if (m.type === "file") {
      stop();
      cancelled = false;
      const t = performance.now(), total = m.x.length / 16000;
      const f = create((l, err, n) => x.tinyasr_file_new(models[m.file], l, BEAM, err, n), m.lang);
      const drain = () => {
        for (let r; (r = x.tinyasr_file_next(f));) {
          postMessage({ type: "events", ev: [{ type: "commit", words: JSON.parse(str(r)) }] });
          postMessage({ type: "progress", done: total > 0 ? Math.min(1, x.tinyasr_file_position(f) / total) : 1 });
        }
      };
      try {
        for (let off = 0; off < m.x.length && !cancelled; off += 80000) {
          const ch = m.x.subarray(off, Math.min(off + 80000, m.x.length));
          withPcm(ch, p => x.tinyasr_file_push(f, p, ch.length));
          drain();
          await new Promise(r => setTimeout(r, 0)); // let a "cancel" message in
        }
        if (!cancelled) { x.tinyasr_file_finish(f); drain(); }
        postMessage({ type: "filedone", cancelled, lang: str(x.tinyasr_file_lang(f)), rtf: (performance.now() - t) / 1000 / total });
      } finally {
        x.tinyasr_file_free(f);
      }
    } else if (m.type === "cancel") {
      cancelled = true;
    }
  } catch (err) { postMessage({ type: "error", text: String(err && err.message || err) }); }
};
