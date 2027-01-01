"""Builds the website pages in docs/ that share a header, from the templates below and android/languages.json.
Run: python scripts/build-docs.py   (after changing languages.json or the pages' text)"""
import html, json, pathlib

ROOT = pathlib.Path(__file__).resolve().parent.parent
DOCS = ROOT / "docs"
REPO = "https://github.com/SachinMeenaSipl/react-native-offline-speech-to-text"
PKG = "react-native-offline-speech-to-text"
catalog = json.loads((ROOT / "android" / "languages.json").read_text(encoding="utf-8"))

NAV = [("index.html", "Home"), ("guide.html", "Guide"), ("recipes.html", "Recipes"), ("api.html", "API"),
       ("languages.html", "Languages"), ("privacy.html", "Privacy")]
LIVE = "https://callmemo-ai-web.vercel.app/"
COPY_JS = """<script>
document.querySelectorAll('pre').forEach(function (pre) {
  var b = document.createElement('button'); b.className = 'copy'; b.type = 'button'; b.textContent = 'Copy';
  b.onclick = function () {
    navigator.clipboard.writeText(pre.querySelector('code').innerText).then(function () {
      b.textContent = 'Copied'; setTimeout(function () { b.textContent = 'Copy'; }, 1500);
    });
  };
  pre.classList.add('has-copy');
  pre.appendChild(b);
});
var wide = window.matchMedia('(min-width: 1000px)');
document.querySelectorAll('.toc details').forEach(function (d) { d.open = wide.matches; });
document.querySelectorAll('.toc a').forEach(function (a) {
  a.addEventListener('click', function () { var d = a.closest('details'); if (d) d.open = false; });
});
</script>"""


def slug(text):
    import re
    t = re.sub(r"<[^>]+>", "", text)
    t = re.sub(r"^\d+\.\s*", "", html.unescape(t)).lower()
    return re.sub(r"[^a-z0-9]+", "-", t).strip("-")


def page(name, title, desc, body, toc=True):
    """One page: sticky header, a table of contents from the page's h2 headings (sidebar on wide screens,
    a dropdown on phones), tables that scroll or stack, and a copy button on every code block."""
    import re
    heads = []

    def h2(m):
        attrs, inner = m.group(1), m.group(2)
        hid = re.search(r'id="([^"]+)"', attrs)
        hid = hid.group(1) if hid else slug(inner)
        heads.append((hid, re.sub(r"<[^>]+>", "", inner)))
        return f'<h2 id="{hid}"><a class="anchor" href="#{hid}">{inner}</a></h2>'
    body = re.sub(r"<h2([^>]*)>(.*?)</h2>", h2, body.strip(), flags=re.S)
    body = re.sub(r"<table( class=\"([^\"]*)\")?>", lambda m: f'<div class="tw"><table class="{m.group(2) or ""}">', body)
    body = body.replace("</table>", "</table></div>")
    nav = "".join(f'<a href="{h}"{" class=\"on\" aria-current=\"page\"" if h == name else ""}>{t}</a>' for h, t in NAV)
    links = "".join(f"<li><a href=\"#{i}\">{html.escape(t)}</a></li>" for i, t in heads)
    side = (f'<aside class="toc"><details><summary>On this page</summary><ul>{links}</ul></details></aside>'
            if toc and len(heads) > 2 else "")
    doc = f"""<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>{html.escape(title)}</title>
<meta name="description" content="{html.escape(desc)}">
<meta name="theme-color" content="#2A1537">
<link rel="icon" href="callmemo-ai/icon.png"><link rel="stylesheet" href="docs.css">
</head>
<body class="docs">
<a class="skip" href="#content">Skip to content</a>
<header class="site">
  <div class="bar">
    <a class="brand" href="./"><span class="logo">STT</span><span>offline-speech-to-text</span></a>
    <div class="ext"><a href="{LIVE}">Live demo</a><a href="{REPO}">GitHub</a><a href="https://www.npmjs.com/package/{PKG}">npm</a></div>
  </div>
  <nav class="tabs" aria-label="Docs">{nav}</nav>
</header>
<div class="shell{" has-toc" if side else ""}">
{side}
<main id="content" class="content">
{body}
<footer class="foot">© 2027 Sachin Meena · Apache-2.0 · <a href="{REPO}">Source on GitHub</a> · <a href="{REPO}/issues">Report an issue</a> · <a href="mailto:sachin.meena.personal@gmail.com">Contact</a></footer>
</main>
</div>
{COPY_JS}
</body>
</html>
"""
    (DOCS / name).write_text(doc, encoding="utf-8")


def code(s):
    return f"<pre><code>{html.escape(s.strip())}</code></pre>"


# ---------------------------------------------------------------- Home
page("index.html", "react-native-offline-speech-to-text: speech to text on the phone, no internet",
     "Offline speech-to-text for React Native on Android. 75 languages with auto-detection, files or the microphone, fully on-device: no internet, no API key, no cloud.", f"""
<h1>Speech to text for React Native, fully on the phone</h1>
<p class="lead">Turn recordings and live speech into text with timestamps, in 75 languages. No internet, no API key, no per-minute cost, and the audio never leaves the device.</p>
<p><span class="badge">Android</span> <span class="badge">75 languages</span> <span class="badge">Auto-detect</span> <span class="badge">Apache-2.0</span></p>
<div class="cta"><a class="btn" href="guide.html">Get started</a><a class="btn alt" href="{LIVE}">Try it in your browser</a><a class="btn alt" href="{REPO}/releases/latest">Demo APKs</a></div>

<div class="features">
<div><b>Private by design</b><span>The model runs inside your app. Nothing is uploaded, so there's nothing to declare as collected on Google Play.</span></div>
<div><b>Live and files</b><span>Lines appear while someone talks, or from any audio or video file, with timestamps.</span></div>
<div><b>75 languages</b><span>Hindi with Hinglish, Bengali, Tamil, Telugu, Marathi, Urdu, Arabic dialects, Chinese, Spanish and more. Auto-detect included.</span></div>
<div><b>Small where it matters</b><span>Bundle only the languages you need: 30 to 39 MB each, chosen at build time.</span></div>
</div>

<h2>Quick start</h2>
<ol class="steps">
<li><b>Install</b>{code(f"npm install {PKG}")}</li>
<li><b>Pick languages</b> in <code>android/gradle.properties</code>, then rebuild the app{code("speechToTextLanguages=en,hi")}</li>
<li><b>Transcribe</b>{code("""import SpeechToText from 'react-native-offline-speech-to-text';

if (SpeechToText.isSupported()) {
  const result = await SpeechToText.transcribeFile(uri, { language: 'auto' });
  console.log(result.language, result.text);
}""")}</li>
</ol>
<p>Live microphone, language detection and everything else: read the <a href="guide.html">guide</a>, copy from the <a href="recipes.html">recipes</a>, or look up the <a href="api.html">API</a>.</p>

<h2>What's inside</h2>
<table class="stack">
<tr><td>Speech model</td><td>TinyASR Zipformer, INT4 (Apache-2.0)</td></tr>
<tr><td>Speech detection</td><td>Silero VAD (MIT)</td></tr>
<tr><td>Language detection</td><td>tinylid, 78 languages</td></tr>
<tr><td>Devices</td><td>Android 8+ on 64-bit ARM (nearly every phone sold since 2017). iOS: not yet</td></tr>
<tr><td>React Native</td><td>0.76+ with the New Architecture (TurboModule)</td></tr>
</table>

<h2>Used in</h2>
<div class="card">
<p><b><a href="callmemo-ai/">CallMemo AI</a></b>: an Android app that writes what's said in your recordings, fully offline. <a href="{REPO}/releases/latest">Download the APK</a> · <a href="callmemo-ai/privacy.html">Privacy policy</a></p>
<p><b><a href="{LIVE}">CallMemo AI Web</a></b>: the same models in the browser, for trying them before you build.</p>
</div>
<p class="soft">Built something with it? Open a pull request to add it here.</p>
""", toc=False)

# ---------------------------------------------------------------- Guide
page("guide.html", "Guide · react-native-offline-speech-to-text",
     "How to install, choose languages, transcribe files and the microphone, detect the language and ship to Google Play.", f"""
<h1>Guide</h1>
<p class="lead">From install to Google Play. Short on time? Start with the <a href="index.html#quick-start">quick start</a> or copy a <a href="recipes.html">recipe</a>.</p>

<h2 id="requirements">1. Requirements</h2>
<ul>
<li>React Native 0.76 or newer, New Architecture on (the default).</li>
<li>Android 8.0+ (API 26) on a 64-bit ARM phone. On other devices <code>isSupported()</code> is <code>false</code>, so hide the feature there.</li>
<li>Internet on the build machine for the first build (to fetch the language packs once).</li>
<li>iOS isn't supported yet: the module is absent there and <code>isSupported()</code> returns <code>false</code>.</li>
</ul>

<h2 id="install">2. Install</h2>
{code(f'''npm install {PKG}
# or
yarn add {PKG}''')}
<p>Autolinking adds the native module. Rebuild the app: <code>npx react-native run-android</code>.</p>
<p>Expo: it needs a development build (<code>npx expo prebuild</code>, then <code>npx expo run:android</code>); Expo Go can't load custom native code. Set <code>speechToTextLanguages</code> in the generated <code>android/gradle.properties</code> (a config plugin isn't included yet, so set it again after a clean prebuild).</p>

<h2 id="languages">3. Choose languages</h2>
<p>In <code>android/gradle.properties</code> of your app:</p>
{code('''# one or more codes, comma separated (default: en)
speechToTextLanguages=en,hi,ta''')}
<p>Every language lives in a <em>pack</em> of 30 to 39 MB, and one pack often holds several languages: <code>hi</code> also brings Marathi and Urdu, and <code>en</code> brings Spanish, Italian and Portuguese. See <a href="languages.html">all languages and packs</a>.</p>
<p>On the first build, Gradle downloads each pack from the pinned TinyASR commit, checks its SHA-1, and keeps it in <code>~/.gradle/caches/offline-speech-to-text</code>. Later builds use the cache.</p>
<table class="stack">
<tr><td><code>speechToTextLanguages=all</code></td><td>Every pack (about 1.3 GB). For testing only</td></tr>
<tr><td><code>speechToTextModelsDir=/path</code></td><td>Use local <code>*.tzf.gz</code> files instead of downloading: offline builds, CI with a cache</td></tr>
</table>
<p>At run time, <code>getLanguages()</code> lists the codes in your build.</p>

<h2 id="file">4. Transcribe a file</h2>
{code('''import SpeechToText from 'react-native-offline-speech-to-text';

const result = await SpeechToText.transcribeFile(uri, {
  language: 'hi',
  onLine: (line) => setLines((all) => [...all, line]), // as soon as each line is ready
  onProgress: (part) => setProgress(part),             // 0..1
});

result.lines;   // [{ text, start, end }], times in seconds
result.text;    // all lines joined with new lines''')}
<p><code>uri</code> can be <code>file://</code>, <code>content://</code> (from a document picker), <code>android.resource://</code> or a plain path. Any format Android can play works: m4a, mp3, wav, ogg, opus, flac, aac, amr, 3gp, and the sound of video files.</p>
<p>Only one job runs at a time. Starting another rejects with <code>E_BUSY</code>; call <code>cancel()</code> first if you need to.</p>

<h2 id="mic">5. Microphone</h2>
<p>Add the permission to <code>android/app/src/main/AndroidManifest.xml</code>. The library doesn't add it, so apps that only use files never ask for the microphone.</p>
{code('<uses-permission android:name="android.permission.RECORD_AUDIO" />')}
{code('''import { PermissionsAndroid } from 'react-native';

const ok = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.RECORD_AUDIO);
if (ok === PermissionsAndroid.RESULTS.GRANTED) {
  await SpeechToText.startListening({
    language: 'en',
    onLine: (line) => setLines((all) => [...all, line]),
    onLevel: (level) => setMeter(level),  // 0..1, about 10 times a second
    onEnd: (error) => {},                 // only if it stopped by itself (a call took the mic, cancel())
  });
}

// when the user taps Stop:
const result = await SpeechToText.stopListening();''')}
<p class="note">The microphone needs a language: <code>'auto'</code> works for files only.</p>

<h2 id="auto">6. Detect the language</h2>
{code('''const { language, confidence } = await SpeechToText.detectLanguage(uri);
// { language: 'ta', confidence: 0.91 }: one of the languages in your build

await SpeechToText.detectLanguage(uri, ['hi', 'en']);      // choose among these only
await SpeechToText.transcribeFile(uri, { language: 'auto' }); // detect, then transcribe''')}
<p>Detection listens to the first minute. With no speech, <code>language</code> is <code>null</code>, and <code>'auto'</code> rejects with <code>E_NO_SPEECH</code>.</p>

<h2 id="ui">7. Showing results</h2>
<p>Each line has <code>start</code> and <code>end</code> in seconds, so you can seek a player to <code>line.start</code> when the user taps it. <code>getLanguageName('ta')</code> gives "Tamil" for pickers.</p>
{code('''const choices = SpeechToText.getLanguages().map((code) => ({
  code,
  label: SpeechToText.getLanguageName(code),
}));''')}

<h2 id="faster">8. Start faster, use less memory</h2>
<ul>
<li>The first use unpacks a pack (a few seconds, once per install) and loads it (about a second). Call <code>prepare('hi')</code> early, for example when the screen opens.</li>
<li>One loaded pack uses about 80 to 145 MB of memory. Call <code>release()</code> when the feature closes.</li>
<li>Switching to a language in another pack unloads the old one first, so only one is in memory.</li>
</ul>

<h2 id="play">9. Google Play</h2>
<ul>
<li>Upload an AAB: each phone gets only the 64-bit ARM files.</li>
<li>Data safety: processing only on the device isn't "collection". Declare only what your own app does.</li>
<li>Show the open-source licenses: keep the library's <a href="{REPO}/blob/main/NOTICE">NOTICE</a> in your app's licenses screen (TinyASR Apache-2.0, Silero VAD MIT, YODAS CC BY 3.0).</li>
</ul>

<h2 id="trouble">10. Troubleshooting</h2>
<table class="stack">
<tr><td><code>isSupported()</code> is false</td><td>Not a 64-bit ARM Android 8+ device. On an emulator, use an arm64 image, or an x86_64 image of Android 11+ with native libraries extracted (<code>packaging.jniLibs.useLegacyPackaging = true</code>), as the example app does</td></tr>
<tr><td><code>E_LANGUAGE</code></td><td>That language isn't in your build. Add it to <code>speechToTextLanguages</code> and rebuild</td></tr>
<tr><td>Build can't download a pack</td><td>The first build needs internet. Or download the <code>.tzf.gz</code> files and set <code>speechToTextModelsDir</code></td></tr>
<tr><td>Windows: <code>ninja: error: mkdir</code></td><td>The path is too long for Windows. Move the project to a short folder like <code>C:\\dev\\app</code></td></tr>
<tr><td>Words are wrong</td><td>Check the language code. Speech recorded far from the mic, music and several people talking at once lower accuracy. Per-language error rates: <a href="https://dkaraush.github.io/tinyasr/benchmark.html">TinyASR benchmark</a></td></tr>
</table>
<p>Still stuck? <a href="{REPO}/issues/new/choose">Open an issue</a>.</p>
""")

# ---------------------------------------------------------------- Recipes
page("recipes.html", "Recipes · react-native-offline-speech-to-text",
     "Copy-paste code for common tasks: pick and transcribe a file, live captions hook, language picker, subtitles, errors.", f"""
<h1>Recipes</h1>
<p class="lead">Working code for the common jobs. Each one is a complete piece you can paste into your app.</p>

<h2>Pick a file and transcribe it</h2>
<p>With any document picker that gives a <code>content://</code> or <code>file://</code> URI, for example <code>@react-native-documents/picker</code>:</p>
{code("""import { pick, types } from '@react-native-documents/picker';
import SpeechToText, { type Line } from 'react-native-offline-speech-to-text';

export async function pickAndTranscribe(onLine: (line: Line) => void) {
  const [file] = await pick({ type: [types.audio, types.video] });
  return SpeechToText.transcribeFile(file.uri, {
    language: 'auto', // or a code from your build
    onLine,           // lines arrive while it works
  });
}""")}

<h2>Live captions hook</h2>
{code("""import { useCallback, useEffect, useState } from 'react';
import { PermissionsAndroid } from 'react-native';
import SpeechToText, { type Line } from 'react-native-offline-speech-to-text';

export function useLiveTranscript(language: string) {
  const [lines, setLines] = useState<Line[]>([]);
  const [listening, setListening] = useState(false);
  const [level, setLevel] = useState(0);

  const start = useCallback(async () => {
    const ok = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.RECORD_AUDIO);
    if (ok !== PermissionsAndroid.RESULTS.GRANTED) throw new Error('Microphone permission denied');
    setLines([]);
    await SpeechToText.startListening({
      language,
      onLine: (line) => setLines((all) => [...all, line]),
      onLevel: setLevel,
      onEnd: () => setListening(false), // the mic was taken away, or cancel()
    });
    setListening(true);
  }, [language]);

  const stop = useCallback(async () => {
    const result = await SpeechToText.stopListening();
    setListening(false);
    setLines(result.lines);
    return result;
  }, []);

  useEffect(() => () => SpeechToText.cancel(), []); // leaving the screen stops the mic

  return { lines, listening, level, start, stop };
}""")}
<p>In a screen:</p>
{code("""const { lines, listening, start, stop } = useLiveTranscript('hi');

<Button title={listening ? 'Stop' : 'Start'} onPress={listening ? stop : start} />
{lines.map((l, i) => <Text key={i}>{l.text}</Text>)}""")}
<p class="note">Add <code>&lt;uses-permission android:name="android.permission.RECORD_AUDIO" /&gt;</code> to <code>AndroidManifest.xml</code> first.</p>

<h2>Language picker</h2>
{code("""import SpeechToText from 'react-native-offline-speech-to-text';

// only the languages bundled in this build, with readable names
const options = [
  { code: 'auto', label: 'Detect automatically' },
  ...SpeechToText.getLanguages().map((code) => ({
    code,
    label: SpeechToText.getLanguageName(code), // 'ta' -> 'Tamil'
  })),
];""")}

<h2>Hide the feature where it can't run</h2>
{code("""import SpeechToText from 'react-native-offline-speech-to-text';

export const canTranscribe = SpeechToText.isSupported(); // false on iOS, 32-bit phones, Android < 8

// load the model early, so the first job starts at once
if (canTranscribe) SpeechToText.prepare('en').catch(() => {});""")}

<h2>Save subtitles (.srt)</h2>
{code("""import type { Line } from 'react-native-offline-speech-to-text';

const time = (s: number) => new Date(s * 1000).toISOString().slice(11, 23).replace('.', ',');

export const toSrt = (lines: Line[]) =>
  lines.map((l, i) => `${i + 1}\\n${time(l.start)} --> ${time(l.end)}\\n${l.text}\\n`).join('\\n');""")}
<p>Write the string with your file library (for example <code>react-native-fs</code>), or share it.</p>

<h2>Tap a line to hear it</h2>
<p>Every line has <code>start</code> in seconds. Seek your audio player there:</p>
{code("""<Pressable onPress={() => player.seekTo(line.start)}>
  <Text>{line.text}</Text>
</Pressable>""")}

<h2>Handle errors</h2>
{code("""try {
  const result = await SpeechToText.transcribeFile(uri, { language: 'ta' });
} catch (e: any) {
  switch (e.code) {
    case 'E_LANGUAGE': return show('Tamil is not in this app. Add it to speechToTextLanguages.');
    case 'E_AUDIO': return show("That file can't be read as audio.");
    case 'E_BUSY': return show('Another transcription is running.');
    case 'E_CANCELLED': return;
    default: return show(e.message);
  }
}""")}
<p>All codes: <a href="api.html#errors">API › Errors</a>.</p>

<h2>Expo</h2>
<p>Use a development build (Expo Go can't load native code):</p>
{code("""npx expo install react-native-offline-speech-to-text
npx expo prebuild
echo "speechToTextLanguages=en,hi" >> android/gradle.properties
npx expo run:android""")}
<p class="soft">A clean prebuild rewrites <code>android/</code>, so add the languages line again after one.</p>
""")

# ---------------------------------------------------------------- API
page("api.html", "API · react-native-offline-speech-to-text", "API reference for react-native-offline-speech-to-text.", f"""
<h1>API</h1>
{code(f'''import SpeechToText from '{PKG}';
// or: import {{ transcribeFile, startListening, ... }} from '{PKG}';''')}
<table class="stack">
<tr><th>Function</th><th>Returns</th><th></th></tr>
<tr><td><code>isSupported()</code></td><td><code>boolean</code></td><td>Can this device run the engine?</td></tr>
<tr><td><code>getLanguages()</code></td><td><code>Language[]</code></td><td>Codes in this app's build</td></tr>
<tr><td><code>getLanguageName(code)</code></td><td><code>string</code></td><td>English name: <code>ta</code> → Tamil</td></tr>
<tr><td><code>detectLanguage(uri, candidates?)</code></td><td><code>Promise&lt;Detection&gt;</code></td><td>Language spoken in a file</td></tr>
<tr><td><code>prepare(language?)</code></td><td><code>Promise&lt;void&gt;</code></td><td>Unpack and load ahead of time</td></tr>
<tr><td><code>transcribeFile(uri, options?)</code></td><td><code>Promise&lt;Transcript&gt;</code></td><td>Text of an audio file</td></tr>
<tr><td><code>startListening(options?)</code></td><td><code>Promise&lt;void&gt;</code></td><td>Turn the microphone on; resolves when it's on</td></tr>
<tr><td><code>stopListening()</code></td><td><code>Promise&lt;Transcript&gt;</code></td><td>Stop and get everything that was said</td></tr>
<tr><td><code>cancel()</code></td><td><code>void</code></td><td>Stop the running job (it rejects with <code>E_CANCELLED</code>)</td></tr>
<tr><td><code>release()</code></td><td><code>Promise&lt;void&gt;</code></td><td>Free the loaded model's memory</td></tr>
<tr><td><code>LANGUAGES</code></td><td>object</td><td>Every code the models know: <code>{{ ta: ['Tamil', 'ta-te-kn-ml.tzf'], ... }}</code></td></tr>
</table>

<h2>Options</h2>
<h3>transcribeFile(uri, options)</h3>
<table class="stack">
<tr><td><code>language</code></td><td>A code from your build, or <code>'auto'</code>. Default <code>'en'</code></td></tr>
<tr><td><code>onLine(line)</code></td><td>Each line as soon as it's ready</td></tr>
<tr><td><code>onProgress(part)</code></td><td>0..1 through the file; negative when the length is unknown</td></tr>
</table>
<h3>startListening(options)</h3>
<table class="stack">
<tr><td><code>language</code></td><td>A code from your build. Default <code>'en'</code></td></tr>
<tr><td><code>onLine(line)</code></td><td>Each line while the person speaks</td></tr>
<tr><td><code>onLevel(level)</code></td><td>Microphone loudness 0..1</td></tr>
<tr><td><code>onEnd(error)</code></td><td>Listening ended without <code>stopListening()</code>: <code>{{ code, message }}</code> or <code>null</code></td></tr>
</table>

<h2>Types</h2>
{code('''type Language = 'en' | 'hi' | 'ta' | 'zh-Hant' | ... ; // see LANGUAGES

interface Line { text: string; start: number; end: number } // seconds

interface Transcript {
  lines: Line[];
  text: string;              // lines joined with \\n
  language: Language;        // used, or found with 'auto'
  audioSeconds: number;
  processingSeconds: number; // writing the text
  loadingSeconds: number;    // unpacking + loading (0 when already loaded)
  threads: number;           // CPU cores used
}

interface Detection { language: Language | null; confidence: number } // 0..1''')}

<h2>Errors</h2>
<p>Rejected promises are <code>Error</code>s with a <code>code</code>:</p>
<table class="stack">
<tr><td><code>E_UNSUPPORTED</code></td><td>Not a 64-bit ARM Android 8+ device, or iOS</td></tr>
<tr><td><code>E_LANGUAGE</code></td><td>No model for this language in the app (add it to <code>speechToTextLanguages</code>), or <code>'auto'</code> for the microphone</td></tr>
<tr><td><code>E_NO_SPEECH</code></td><td><code>'auto'</code> found no speech to tell the language from</td></tr>
<tr><td><code>E_BUSY</code></td><td>Another job is running</td></tr>
<tr><td><code>E_CANCELLED</code></td><td><code>cancel()</code> was called</td></tr>
<tr><td><code>E_PERMISSION</code></td><td>No microphone permission</td></tr>
<tr><td><code>E_AUDIO</code></td><td>The file can't be read as audio</td></tr>
<tr><td><code>E_MEMORY</code></td><td>The phone ran out of memory</td></tr>
<tr><td><code>E_FAILED</code></td><td>Anything else; see <code>message</code></td></tr>
</table>
{code('''try {
  await SpeechToText.transcribeFile(uri, { language: 'ta' });
} catch (e: any) {
  if (e.code === 'E_LANGUAGE') showMessage('Tamil is not in this app yet');
}''')}

<h2>Gradle properties</h2>
<table class="stack">
<tr><td><code>speechToTextLanguages</code></td><td>Codes to bundle, comma separated, or <code>all</code>. Default <code>en</code></td></tr>
<tr><td><code>speechToTextModelsDir</code></td><td>Folder with <code>*.tzf.gz</code> files to use instead of downloading</td></tr>
</table>
""")

# ---------------------------------------------------------------- Languages
names = catalog["names"]
rows = []
for p in sorted(catalog["packs"], key=lambda p: names[p["languages"][0]].lower() if not (p["languages"][0] == "en" and p["file"] != "en-es-it-pt.tzf") else "zz" + p["file"]):
    langs = "<br>".join(f"{html.escape(names[c])} <code>{html.escape(c)}</code>" for c in p["languages"])
    rows.append(f"<tr><td>{langs}</td><td><code>{p['file']}</code></td><td>{p['size'] / 1048576:.0f} MB</td></tr>")
codes = len({c for p in catalog["packs"] for c in p["languages"]})
page("languages.html", "Languages · react-native-offline-speech-to-text",
     "Every language and code the offline speech-to-text library supports, with pack sizes.", f"""
<h1>Languages</h1>
<p class="lead">{len(catalog['packs'])} packs, {codes} codes, 75 languages.</p>
<p>Put the codes you want in <code>speechToTextLanguages</code>. Asking for one language of a pack bundles the whole pack, with all its languages. A plain code picks the first variant (<code>zh</code> = <code>zh-Hans</code>, <code>uz</code> = <code>uz-Latn</code>). Kurdish needs the exact code.</p>
<p class="note"><b>Hindi and Marathi:</b> <code>hi</code> / <code>mr</code> write English words in English letters (good for Hinglish); <code>hi-Deva</code> / <code>mr-Deva</code> write everything in Devanagari.</p>
<table class="stack">
<tr><th>Languages (code)</th><th>Pack</th><th>Adds</th></tr>
{chr(10).join(rows)}
</table>
<p>English is also in the Persian, Khmer, Russian and Uzbek packs. <code>en,ru</code> gives you the one English + Russian + Ukrainian pack. Accuracy for each language: <a href="https://dkaraush.github.io/tinyasr/benchmark.html">TinyASR benchmark</a>. Models: TinyASR commit <code>{catalog['commit'][:7]}</code>.</p>
""")

# ---------------------------------------------------------------- Privacy
page("privacy.html", "Privacy · react-native-offline-speech-to-text", "Privacy note for the library: it collects nothing and has no network code.", """
<h1>Privacy note for the library</h1>
<p class="soft">Effective 1 January 2027</p>
<div class="card"><p class="lead" style="margin:0"><b>In short:</b> the library collects nothing and sends nothing. It has no network code.</p></div>
<h2>What the library does</h2>
<ul>
<li>Speech is turned into text on the device, with a model that is part of the app.</li>
<li>The library does not ask for the internet permission and never opens a network connection.</li>
<li>It does not add the microphone permission: the app using it decides whether to ask for it.</li>
<li>It keeps no audio. It stores only the unpacked speech model in the app's private, not-backed-up folder.</li>
<li>No analytics, tracking, accounts or third-party services.</li>
</ul>
<p>Each app that uses this library has its own privacy policy for what the app does with audio and text. For example: <a href="callmemo-ai/privacy.html">CallMemo AI privacy policy</a>.</p>
<h2>For your Play Store Data safety form</h2>
<p>Processing that happens only on the device, with nothing sent off it, isn't "collection" for Google Play. Declare only what your own app does.</p>
<h2>Contact</h2>
<p><a href="mailto:sachin.meena.personal@gmail.com">sachin.meena.personal@gmail.com</a></p>
""")

# ---------------------------------------------------------------- src/languages.ts (the JS list of codes)
preferred = catalog.get("preferred", {})
pack_of = {}
for p in catalog["packs"]:
    for c in p["languages"]:
        if c not in pack_of or preferred.get(c.lower()) == p["file"]:
            pack_of[c] = p["file"]
ts = [f"// Generated by scripts/build-docs.py from android/languages.json (TinyASR commit {catalog['commit'][:7]}). Don't edit.",
      "// Each entry: code -> [English name, speech-model pack that has it].",
      "export const LANGUAGES = {"]
seen = set()
for p in catalog["packs"]:
    for c in p["languages"]:
        if c in seen:
            continue
        seen.add(c)
        key = c if c.isidentifier() else json.dumps(c, ensure_ascii=False)
        ts.append(f"  {key}: [{json.dumps(names[c], ensure_ascii=False)}, {json.dumps(pack_of[c])}],")
ts += ["} as const;", "", "/** A language code the models know, for example `en`, `hi`, `ta`, `zh-Hant`. */",
       "export type LanguageCode = keyof typeof LANGUAGES;", ""]
(ROOT / "src" / "languages.ts").write_text("\n".join(ts), encoding="utf-8")
print("src/languages.ts built")
