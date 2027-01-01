// The speech engine on the page: starts the workers, downloads the models once (kept in the browser's Cache
// Storage), picks the pack for a language, and turns worker messages into promises and callbacks.
import { PACKS, NAMES, MODEL_URL, PREFERRED, COMMIT } from "./languages.js";

const CACHE = "stt-models-" + COMMIT.slice(0, 7);
const THREADS = Math.max(1, Math.min(4, navigator.hardwareConcurrency || 1));

export const languageName = code => NAMES[code] || code;
const base = c => c.toLowerCase().split(/[-_]/)[0];

/** Every language code, sorted by name, with its pack. */
export const LANGUAGES = PACKS.flatMap(p => p.langs.map(code => ({ code, pack: p })))
  .filter((l, i, all) => all.findIndex(o => o.code === l.code) === i)
  .map(l => ({ ...l, pack: packFor(l.code) }))
  .sort((a, b) => languageName(a.code).localeCompare(languageName(b.code)));

/** The pack for a code: the language's preferred pack, else the first that has it. */
export function packFor(code) {
  const pref = PREFERRED[code.toLowerCase()];
  if (pref) return PACKS.find(p => p.file === pref);
  return PACKS.find(p => p.langs.some(l => l.toLowerCase() === code.toLowerCase()))
    || PACKS.find(p => p.langs.some(l => base(l) === base(code)));
}

// tinylid's codes that the models write differently
const LID_TO_MODEL = { no: "no-Bokmål", nb: "no-Bokmål", nn: "no-Nynorsk", kmr: "ku-Kurmanji", ckb: "ku-Sorani", zh: "zh-Hans", uz: "uz-Latn" };
function modelCode(lid) {
  if (LID_TO_MODEL[lid]) return LID_TO_MODEL[lid];
  const exact = LANGUAGES.find(l => l.code.toLowerCase() === lid.toLowerCase());
  if (exact) return exact.code;
  const same = LANGUAGES.find(l => base(l.code) === base(lid));
  return same ? same.code : null;
}

/** Bytes of a URL, from the cache when it's there; onProgress(loaded, total) while downloading. */
async function getBytes(url, onProgress) {
  let cache = null;
  try { cache = await caches.open(CACHE); } catch { /* private mode: no cache */ }
  const hit = cache && await cache.match(url);
  if (hit) return hit.arrayBuffer();
  const r = await fetch(url);
  if (!r.ok) throw new Error(`Download failed (${r.status}): ${url}`);
  const total = +r.headers.get("content-length") || 0;
  const reader = r.body.getReader(), parts = [];
  let loaded = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    parts.push(value); loaded += value.length;
    onProgress?.(loaded, total);
  }
  const blob = new Blob(parts);
  if (cache) cache.put(url, new Response(blob)).catch(() => {});
  return blob.arrayBuffer();
}

async function gunzip(buf) {
  const b = new Uint8Array(buf, 0, Math.min(2, buf.byteLength));
  if (b[0] !== 0x1f || b[1] !== 0x8b) return buf;
  return new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer();
}

const model = (name, onProgress) => getBytes(MODEL_URL + name + ".gz", onProgress).then(gunzip);

async function wasm(name) {
  const relaxed = await fetch(`wasm/${name}-relaxed.wasm`).then(r => r.arrayBuffer()).catch(() => null);
  if (relaxed && WebAssembly.validate(relaxed)) return relaxed;
  return fetch(`wasm/${name}.wasm`).then(r => r.arrayBuffer());
}

/** Has this browser what the engine needs? (SIMD itself is checked when the engine starts.) */
export function supported() {
  return typeof WebAssembly === "object" && typeof Worker === "function" && typeof DecompressionStream === "function";
}

export class Engine {
  constructor() {
    this.loaded = new Set();
    this.onEvents = null;   // (events, reset) => void
    this.onProgress = null; // (part 0..1) => void, while a file is transcribed
    this.threads = 1;
    this._wait = {};
    this._binaries = null;
  }

  async _binariesOnce() {
    this._binaries ??= Promise.all([wasm("tinyasr"), THREADS > 1 ? wasm("tinyasr-mt").catch(() => null) : null]);
    return this._binaries;
  }

  /** Starts the recognizer (about 3 MB: engine, voice detection, paragraphs). */
  async init() {
    const [[bin, mt], vad, para] = await Promise.all([this._binariesOnce(), model("silero_vad.onnx"), model("tinypar.tpar")]);
    this.worker = new Worker("workers/asr.js");
    this.worker.onmessage = ev => this._message(ev.data);
    const ready = this._next("ready");
    this.worker.postMessage({ type: "init", wasm: bin, mt, threads: THREADS, vad, para });
    this.threads = (await ready).threads;
  }

  _next(type) { return new Promise((resolve, reject) => { this._wait[type] = { resolve, reject }; }); }

  _message(m) {
    if (m.type === "events") this.onEvents?.(m.ev, !!m.reset);
    else if (m.type === "progress") this.onProgress?.(m.done);
    else if (m.type === "error") {
      const err = new Error(m.text);
      const waiting = Object.values(this._wait);
      this._wait = {};
      if (waiting.length) waiting.forEach(w => w.reject(err)); else console.error(err);
    }
    const w = this._wait[m.type];
    if (w) { delete this._wait[m.type]; w.resolve(m); }
  }

  /** Downloads (once) and loads the pack for a language. onProgress(loaded, total) while downloading. */
  async ensure(code, onProgress) {
    const pack = packFor(code);
    if (!pack) throw new Error(`No speech model for "${code}"`);
    if (this.loaded.has(pack.file)) return pack;
    const buf = await model(pack.file, onProgress);
    const done = this._next("loaded");
    this.worker.postMessage({ type: "model", file: pack.file, buf }, [buf]);
    await done;
    this.loaded.add(pack.file);
    return pack;
  }

  /** Whether a language's pack is downloaded already (so starting is quick). */
  async cached(code) {
    try { return !!(await (await caches.open(CACHE)).match(MODEL_URL + packFor(code).file + ".gz")); } catch { return false; }
  }

  // live microphone session
  start(code) { this.worker.postMessage({ type: "start", file: packFor(code).file, lang: code }); }
  push(x) { this.worker.postMessage({ type: "audio", x }, [x.buffer]); }
  replay(code, chunks, finish = false) {
    const stopped = finish ? this._next("stopped") : null;
    this.worker.postMessage({ type: "replay", file: packFor(code).file, lang: code, chunks: chunks.map(c => c.slice()), finish });
    return stopped;
  }
  stop() { const s = this._next("stopped"); this.worker.postMessage({ type: "stop" }); return s; }

  /** A whole recording, 16 kHz mono. Resolves with {lang, rtf, cancelled}. */
  file(code, x) {
    const done = this._next("filedone");
    this.worker.postMessage({ type: "file", file: packFor(code).file, lang: code, x }, [x.buffer]);
    return done;
  }
  cancel() { this.worker?.postMessage({ type: "cancel" }); }

  /** Which language is spoken in x (16 kHz mono)? {code, p} among the languages with a model, or null. */
  async detect(x) {
    if (!this.lid) {
      this.lid = (async () => {
        const [[bin, mt], lidModel] = await Promise.all([this._binariesOnce(), model("tinylid.bin")]);
        const w = new Worker("workers/lid.js");
        const langs = await new Promise((resolve, reject) => {
          w.onmessage = ev => ev.data.type === "ready" ? resolve(ev.data.langs) : reject(new Error(ev.data.text));
          w.postMessage({ type: "init", wasm: bin, mt, threads: Math.min(2, THREADS), model: lidModel });
        });
        return { w, langs, seq: 0 };
      })();
    }
    const lid = await this.lid;
    const id = ++lid.seq;
    const probs = await new Promise((resolve, reject) => {
      lid.w.onmessage = ev => {
        if (ev.data.type === "probs" && ev.data.id === id) resolve(ev.data.probs);
        else if (ev.data.type === "error") reject(new Error(ev.data.text));
      };
      lid.w.postMessage({ type: "predict", id, x });
    });
    if (!probs) return null;
    let best = null;
    lid.langs.forEach((l, i) => {
      const code = modelCode(l);
      if (code && (!best || probs[i] > best.p)) best = { code, p: probs[i] };
    });
    return best;
  }
}

/** Only the louder parts of a recording (speech, roughly): tells how much someone has said. */
export function speechSeconds(chunks) {
  let frames = 0;
  for (const c of chunks) {
    for (let i = 0; i + 480 <= c.length; i += 480) {
      let e = 0;
      for (let j = i; j < i + 480; j++) e += c[j] * c[j];
      if (10 * Math.log10(e / 480 + 1e-12) > -45) frames++;
    }
  }
  return frames * 0.03;
}
