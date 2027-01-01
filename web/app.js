import { Engine, LANGUAGES, languageName, packFor, speechSeconds, supported } from "./engine.js";

const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const engine = new Engine();

// ------------------------------------------------------------------ state
let ready = false, mode = "idle";   // idle | loading | recording | file
let paras = [[]];                    // finished words, by paragraph: {text, start, end, join}
let open = [], tail = [];            // live words not final yet
let rec = null;                      // the microphone while recording
let recAudio = [];                   // the last recording, 16 kHz chunks (for the player and "Save recording")
let lastUrl = null;

const POPULAR = ["en", "hi", "bn", "ta", "te", "mr", "ur", "gu", "kn", "ml", "pa", "es", "fr", "de", "pt", "it", "ar", "ru", "zh-Hans", "ja", "ko", "id", "tr", "vi"];

// ------------------------------------------------------------------ language picker
function fillLanguages() {
  const sel = $("lang");
  const opt = l => `<option value="${esc(l.code)}">${esc(languageName(l.code))} · ${esc(l.code)}</option>`;
  const popular = POPULAR.map(c => LANGUAGES.find(l => l.code === c)).filter(Boolean);
  sel.innerHTML = `<option value="auto">Auto-detect the language</option>` +
    `<optgroup label="Popular">${popular.map(opt).join("")}</optgroup>` +
    `<optgroup label="All ${LANGUAGES.length} languages and variants">${LANGUAGES.map(opt).join("")}</optgroup>`;
  sel.value = localStorage.getItem("lang") || "auto";
  if (!sel.value) sel.value = "auto";
  sel.onchange = () => { localStorage.setItem("lang", sel.value); describeChoice(); };
}
const chosen = () => $("lang").value;
/** For auto-detect before anything was heard: the last language heard here, else the browser's (Hindi or English). */
const remembered = () => localStorage.getItem("heard") || ((navigator.language || "en").toLowerCase().startsWith("hi") ? "hi" : "en");

async function describeChoice() {
  if (!ready || mode !== "idle") return;
  const c = chosen();
  if (c === "auto") return status("Ready. The language is detected from what you say.");
  const pack = packFor(c);
  status(await engine.cached(c)
    ? `Ready: ${esc(languageName(c))}.`
    : `Ready. ${esc(languageName(c))} downloads once when you start (${pack.mb} MB), then it's saved in this browser.`);
}

// ------------------------------------------------------------------ status and progress
function status(html) { $("status").innerHTML = html; }
function progress(part) {
  const bar = $("bar");
  if (part == null) { bar.hidden = true; return; }
  bar.hidden = false;
  bar.firstElementChild.style.width = `${Math.max(2, Math.min(100, part * 100))}%`;
}
const mb = n => (n / 1048576).toFixed(1);

/** Downloads and loads a language, telling the user what's going on. */
async function prepare(code) {
  const pack = packFor(code);
  if (!engine.loaded.has(pack.file)) {
    const cached = await engine.cached(code);
    status(cached ? `Loading ${esc(languageName(code))}…` : `Downloading the ${esc(languageName(code))} model (${pack.mb} MB, only this once)…`);
    await engine.ensure(code, (got, total) => {
      progress(total ? got / total : null);
      status(`Downloading the ${esc(languageName(code))} model: ${mb(got)} of ${total ? mb(total) : pack.mb} MB (only this once)…`);
    });
    progress(null);
  }
}

function setMode(m) {
  mode = m;
  const busy = m !== "idle";
  $("lang").disabled = busy;
  $("file").disabled = busy || !ready;
  $("pick").classList.toggle("disabled", busy || !ready);
  $("mic").disabled = !ready || m === "loading" || m === "file";
  $("mic").classList.toggle("on", m === "recording");
  $("mic").querySelector(".label").textContent = m === "recording" ? "Stop" : m === "file" ? "Record" : "Record";
  if (m === "file") { $("mic").disabled = false; $("mic").querySelector(".label").textContent = "Cancel"; }
  updateTools();
}

// ------------------------------------------------------------------ transcript
const allWords = () => paras.flat();
function words(ws, clickable) {
  return ws.map((w, i) => {
    if (w.text === "\n" || w.text === "\n\n") return "";
    const sp = i && !w.join ? " " : "";
    return sp + (clickable ? `<span class="w" data-t="${w.start.toFixed(2)}">${esc(w.text)}</span>` : esc(w.text));
  }).join("");
}
/** Words split into paragraphs at the engine's paragraph marks. */
function paragraphs(ws) {
  const out = [[]];
  for (const w of ws) {
    if (w.text === "\n\n" || w.text === "\n") { if (out[out.length - 1].length) out.push([]); continue; }
    out[out.length - 1].push(w);
  }
  return out.filter(p => p.length);
}
const clock = s => { s = Math.max(0, s); const m = Math.floor(s / 60), r = Math.floor(s % 60); return `${m}:${r < 10 ? "0" : ""}${r}`; };

function render() {
  const out = $("out");
  const done = paragraphs(allWords());
  const playable = !$("player").hidden;
  let html = done.map(p => `<p><button class="t" data-t="${p[0].start.toFixed(2)}" ${playable ? "" : "disabled"}>${clock(p[0].start)}</button><span>${words(p, playable)}</span></p>`).join("");
  if (open.length || tail.length) html += `<p class="live"><span class="t">···</span><span>${words(open, false)}${tail.length ? " " : ""}<i>${words(tail, false)}</i></span></p>`;
  out.innerHTML = html || `<p class="empty">${mode === "recording" ? "Listening… start speaking." : "Your words appear here. Pick a language, then press <b>Record</b> or upload a file."}</p>`;
  if (mode === "recording" || mode === "file") out.scrollTop = out.scrollHeight;
  updateTools();
}
function updateTools() {
  const has = allWords().some(w => w.text.trim());
  ["copy", "txt", "srt", "clear"].forEach(id => $(id).disabled = !has || mode !== "idle");
  $("wav").hidden = !(recAudio.length && mode === "idle");
}

engine.onEvents = (ev, reset) => {
  if (reset) { paras[paras.length - 1] = []; open = []; tail = []; }
  for (const e of ev) {
    if (e.type === "commit") { paras[paras.length - 1].push(...e.words); open = []; tail = []; }
    else if (e.type === "replace") { paras[paras.length - 1] = [...e.words]; open = []; tail = []; }
    else if (e.type === "partial") { open = e.open || []; tail = e.tail || []; }
  }
  render();
};
engine.onProgress = part => { progress(part); status(`Transcribing… ${Math.round(part * 100)}%`); };

function clearAll() {
  paras = [[]]; open = []; tail = [];
  recAudio = [];
  const p = $("player"); p.pause(); p.hidden = true; p.removeAttribute("src");
  if (lastUrl) { URL.revokeObjectURL(lastUrl); lastUrl = null; }
  render();
}

$("out").addEventListener("click", ev => {
  const t = ev.target.closest("[data-t]");
  if (!t || $("player").hidden) return;
  const p = $("player");
  p.currentTime = Math.max(0, +t.dataset.t - 0.15);
  p.play().catch(() => {});
});

// ------------------------------------------------------------------ microphone
// At the device's own rate, resampled to 16 kHz in an audio worklet, in 40 ms pieces (from TinyASR's web demo).
const WORKLET = `class P extends AudioWorkletProcessor{constructor(){super();this.r=sampleRate/16000;this.t=0;this.p=0;this.q=0;this.o=[]}
process(i){const c=i[0][0];if(!c)return true;const r=this.r,n=c.length,x=new Float32Array(n);
for(let j=0;j<n;j++){const a=j>0?c[j-1]:this.p,b=c[j],d=j+1<n?c[j+1]:c[j];x[j]=r>=2?(a+b+d)/3:b}
let t=this.t;while(t<n-1){const k=Math.floor(t),f=t-k,a=k<0?this.q:x[k];this.o.push(a+(x[k+1]-a)*f);t+=r}
this.t=t-n;this.p=c[n-1];this.q=x[n-1];
if(this.o.length>=640){const o=Float32Array.from(this.o);this.o=[];this.port.postMessage(o,[o.buffer])}return true}}
registerProcessor("p",P)`;

async function openMic(onChunk) {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: true } });
  const ctx = new AudioContext();
  await ctx.audioWorklet.addModule(URL.createObjectURL(new Blob([WORKLET], { type: "text/javascript" })));
  const src = ctx.createMediaStreamSource(stream), node = new AudioWorkletNode(ctx, "p");
  node.port.onmessage = ev => onChunk(ev.data);
  src.connect(node);
  if (ctx.state === "suspended") await ctx.resume();
  return { stream, ctx };
}

// auto-detect while recording: check after this much speech, and accept when this sure
const LID_AT = [[2, 0.8], [5, 0.65], [10, 0.6], [20, 0.55]];

async function startRecording() {
  if (!navigator.mediaDevices?.getUserMedia) return status("This browser can't use the microphone here. Open the page over https in a recent browser.");
  const auto = chosen() === "auto";
  let lang = auto ? remembered() : chosen();
  setMode("loading");
  try {
    await prepare(lang);
  } catch (e) { setMode("idle"); return status(`Couldn't load the model: ${esc(e.message)}`); }
  clearAll();
  recAudio = [];
  let checks = 0, switching = false, peak = 0;
  try {
    rec = await openMic(x => {
      recAudio.push(x.slice());
      for (const v of x) peak = Math.max(peak, Math.abs(v));
      engine.push(x);
      if (auto && !switching && checks < LID_AT.length && speechSeconds(recAudio) >= LID_AT[checks][0]) {
        const [, need] = LID_AT[checks++];
        switching = true;
        const all = concat(recAudio);
        engine.detect(all).then(async r => {
          if (r && r.p >= need && r.code !== lang && mode === "recording") {
            status(`Heard ${esc(languageName(r.code))}. Switching…`);
            await prepare(r.code);
            lang = r.code; localStorage.setItem("heard", lang);
            engine.replay(lang, recAudio);
          } else if (r && r.p >= need) localStorage.setItem("heard", r.code);
          if (mode === "recording") status(`Listening in ${esc(languageName(lang))}…${auto ? " (auto-detect)" : ""}`);
        }).catch(() => {}).finally(() => { switching = false; });
      }
    });
  } catch (e) {
    setMode("idle");
    return status(e.name === "NotAllowedError" ? "Microphone permission was blocked. Allow it in the address bar, then try again." : `Microphone error: ${esc(e.message)}`);
  }
  engine.start(lang);
  rec.lang = () => lang;
  setMode("recording");
  render();
  status(`Listening in ${esc(languageName(lang))}…${auto ? " (auto-detect)" : ""}`);
  const started = performance.now();
  rec.timer = setInterval(() => {
    const s = (performance.now() - started) / 1000;
    $("mic").querySelector(".label").textContent = `Stop · ${clock(s)}`;
    $("mic").style.setProperty("--level", Math.min(1, peak * 3).toFixed(2));
    peak = 0;
  }, 100);
}

async function stopRecording() {
  const r = rec; rec = null;
  clearInterval(r.timer);
  r.stream.getTracks().forEach(t => t.stop());
  r.ctx.close();
  $("mic").style.removeProperty("--level");
  setMode("loading");
  status("Finishing…");
  await engine.stop();
  if (recAudio.length) showPlayer(wav(recAudio));
  setMode("idle");
  render();
  const secs = recAudio.reduce((a, c) => a + c.length, 0) / 16000;
  status(allWords().some(w => w.text.trim())
    ? `Done: ${clock(secs)} in ${esc(languageName(r.lang()))}. Tap a word to hear it.`
    : `No words heard in ${clock(secs)}. Check the microphone, or pick the language by hand.`);
}

$("mic").onclick = () => {
  if (mode === "recording") stopRecording();
  else if (mode === "file") { engine.cancel(); status("Cancelling…"); }
  else startRecording();
};

// ------------------------------------------------------------------ files
async function transcribeFile(f) {
  if (!ready || mode !== "idle") return;
  setMode("loading");
  clearAll();
  status(`Reading ${esc(f.name)}…`);
  let x;
  try {
    const tmp = new AudioContext();
    const dec = await tmp.decodeAudioData(await f.arrayBuffer());
    tmp.close();
    const off = new OfflineAudioContext(1, Math.max(1, Math.ceil(dec.duration * 16000)), 16000);
    const s = off.createBufferSource(); s.buffer = dec; s.connect(off.destination); s.start();
    x = (await off.startRendering()).getChannelData(0).slice();
  } catch {
    setMode("idle");
    return status(`This browser can't read ${esc(f.name)} as audio. Try mp3, m4a, wav or ogg.`);
  }
  showPlayer(f);
  let lang = chosen();
  try {
    if (lang === "auto") {
      status("Finding the language…");
      const r = await engine.detect(x.subarray(0, 16000 * 30));
      lang = r && r.p > 0.3 ? r.code : remembered();
      if (r) localStorage.setItem("heard", lang);
    }
    await prepare(lang);
    setMode("file");
    status(`Transcribing in ${esc(languageName(lang))}…`);
    progress(0);
    const res = await engine.file(lang, x);
    progress(null);
    setMode("idle");
    render();
    status(res.cancelled ? "Cancelled." : `Done (${esc(languageName(lang))}): ${(1 / res.rtf).toFixed(1)}× faster than real time on this device. Tap a word to hear it.`);
  } catch (e) {
    progress(null); setMode("idle");
    status(`Something went wrong: ${esc(e.message)}`);
  }
}
$("file").onchange = () => { const f = $("file").files[0]; $("file").value = ""; if (f) transcribeFile(f); };

let dragDepth = 0;
addEventListener("dragenter", e => { if (e.dataTransfer?.types.includes("Files")) { dragDepth++; $("drop").hidden = false; } });
addEventListener("dragleave", () => { if (--dragDepth <= 0) { dragDepth = 0; $("drop").hidden = true; } });
addEventListener("dragover", e => e.preventDefault());
addEventListener("drop", e => {
  e.preventDefault(); dragDepth = 0; $("drop").hidden = true;
  const f = e.dataTransfer?.files[0];
  if (f) transcribeFile(f);
});

// ------------------------------------------------------------------ player and exports
function showPlayer(blob) {
  if (lastUrl) URL.revokeObjectURL(lastUrl);
  lastUrl = URL.createObjectURL(blob);
  const p = $("player"); p.src = lastUrl; p.hidden = false;
}
function concat(chunks) {
  const out = new Float32Array(chunks.reduce((a, c) => a + c.length, 0));
  let o = 0; for (const c of chunks) { out.set(c, o); o += c.length; }
  return out;
}
function wav(chunks) {
  const x = concat(chunks), b = new DataView(new ArrayBuffer(44 + 2 * x.length));
  const put = (o, t) => [...t].forEach((ch, i) => b.setUint8(o + i, ch.charCodeAt(0)));
  put(0, "RIFF"); b.setUint32(4, 36 + 2 * x.length, true); put(8, "WAVEfmt "); b.setUint32(16, 16, true);
  b.setUint16(20, 1, true); b.setUint16(22, 1, true); b.setUint32(24, 16000, true); b.setUint32(28, 32000, true);
  b.setUint16(32, 2, true); b.setUint16(34, 16, true); put(36, "data"); b.setUint32(40, 2 * x.length, true);
  for (let i = 0; i < x.length; i++) b.setInt16(44 + 2 * i, Math.max(-1, Math.min(1, x[i])) * 32767, true);
  return new Blob([b], { type: "audio/wav" });
}
const plainText = () => paragraphs(allWords()).map(p => words(p, false)).join("\n\n");
function srt() {
  const t = s => { const ms = Math.round(s * 1000), h = Math.floor(ms / 3600000), m = Math.floor(ms / 60000) % 60, sec = Math.floor(ms / 1000) % 60; return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(sec).padStart(2, "0")},${String(ms % 1000).padStart(3, "0")}`; };
  const cues = [];
  for (const p of paragraphs(allWords())) {
    let cur = [];
    const flush = () => { if (cur.length) cues.push(cur); cur = []; };
    for (const w of p) {
      if (cur.length && (w.end - cur[0].start > 6 || w.start - cur[cur.length - 1].end > 1)) flush();
      cur.push(w);
      if (/[.?!।。？！]$/.test(w.text) && w.end - cur[0].start > 1.5) flush();
    }
    flush();
  }
  return cues.map((c, i) => `${i + 1}\n${t(c[0].start)} --> ${t(c[c.length - 1].end)}\n${words(c, false)}\n`).join("\n");
}
function download(name, text, type) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
const stamp = () => new Date().toISOString().slice(0, 16).replace(/[T:]/g, "-");
$("copy").onclick = async () => {
  try { await navigator.clipboard.writeText(plainText()); status("Copied the text."); }
  catch { status("Couldn't copy here. Select the text and copy it instead."); }
};
$("txt").onclick = () => download(`transcript-${stamp()}.txt`, plainText(), "text/plain;charset=utf-8");
$("srt").onclick = () => download(`transcript-${stamp()}.srt`, srt(), "application/x-subrip;charset=utf-8");
$("wav").onclick = () => { const a = document.createElement("a"); a.href = URL.createObjectURL(wav(recAudio)); a.download = `recording-${stamp()}.wav`; a.click(); };
$("clear").onclick = () => { clearAll(); describeChoice(); };

// ------------------------------------------------------------------ start
fillLanguages();
render();
if (!supported()) {
  status("This browser is too old for the speech engine. Please use a recent Chrome, Edge, Firefox or Safari.");
} else {
  engine.init().then(() => {
    ready = true;
    setMode("idle");
    describeChoice();
    if (engine.threads > 1) console.info(`Speech engine: ${engine.threads} threads`);
  }).catch(e => {
    console.error(e);
    status(`The speech engine couldn't start in this browser (${esc(e.message)}). Please try a recent Chrome, Edge, Firefox or Safari.`);
  });
}
