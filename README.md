# react-native-offline-speech-to-text

[![npm version](https://img.shields.io/npm/v/react-native-offline-speech-to-text.svg)](https://www.npmjs.com/package/react-native-offline-speech-to-text)
[![License: Apache-2.0](https://img.shields.io/badge/license-Apache--2.0-blue.svg)](LICENSE)
![Platform: Android](https://img.shields.io/badge/platform-Android-3DDC84.svg)
![Languages: 75](https://img.shields.io/badge/languages-75-FFDF4F.svg)
![Offline](https://img.shields.io/badge/works-offline-2A1537.svg)

📖 **[Documentation](https://callmemo-ai-web.vercel.app/library/)** · **[Guide](https://callmemo-ai-web.vercel.app/library/guide.html)** · **[Recipes](https://callmemo-ai-web.vercel.app/library/recipes.html)** · **[API](https://callmemo-ai-web.vercel.app/library/api.html)** · **[Languages](https://callmemo-ai-web.vercel.app/library/languages.html)** · **[Try it in your browser](https://callmemo-ai-web.vercel.app/)**

Speech to text for React Native that runs **fully on the phone**. It transcribes audio files or live microphone speech into lines of text with timestamps.

- **Offline.** No internet, no API key, no per-minute cost. The audio never leaves the device.
- **75 languages** (94 codes, counting dialects and scripts): all the languages of the [TinyASR](https://github.com/dkaraush/tinyasr) models, including English, Hindi (and Hinglish), Tamil, Telugu, Bengali, Marathi, Urdu, Arabic dialects, Chinese, Japanese, Korean, Spanish, French, German, Russian and more ([full list](#languages)).
- **Auto-detect** which language is spoken (`language: 'auto'`, or `detectLanguage()`).
- **Models in your app.** You choose the languages at build time. They're bundled into the app and unpacked once on the phone, and the app never downloads anything.
- **Timestamps** on every line, so you can jump to that moment in the audio.
- **Streaming.** Lines arrive while a file is processed or while the person is still speaking.

Model: TinyASR Zipformer INT4 (30 to 39 MB per pack), with Silero VAD for speech detection and tinylid for language detection.

> Platform: **Android 8+ on 64-bit ARM** (arm64-v8a, nearly every phone since 2017). iOS isn't supported yet: there `isSupported()` returns `false`.

**Try it:** [in your browser](https://callmemo-ai-web.vercel.app/) (same models, nothing uploaded), or [download the demo APKs](https://github.com/SachinMeenaSipl/react-native-offline-speech-to-text/releases/latest) for an Android phone.

## Quick start

```sh
npm install react-native-offline-speech-to-text
```

```properties
# android/gradle.properties: the languages to bundle (default: en)
speechToTextLanguages=en,hi
```

```ts
import SpeechToText from 'react-native-offline-speech-to-text';

if (SpeechToText.isSupported()) {
  const result = await SpeechToText.transcribeFile(uri, { language: 'auto' });
  console.log(result.language, result.text);
}
```

Rebuild the Android app, and that's it. The **[guide](https://callmemo-ai-web.vercel.app/library/guide.html)** covers everything step by step, and the **[recipes](https://callmemo-ai-web.vercel.app/library/recipes.html)** have copy-paste code: a file picker, a live-captions hook, a language picker, subtitles, error handling and Expo.

## Contents

- [Quick start](#quick-start) · [Install](#install)
- [Use](#use): [file](#transcribe-a-file), [microphone](#live-from-the-microphone), [which language is it?](#which-language-is-it), [start faster](#start-faster)
- [API](#api) and [errors](#errors)
- [Performance](#performance) · [Troubleshooting](#troubleshooting) · [Privacy](#privacy)
- [Example app](#example-app) · [Languages](#languages)
- [Contributing](#contributing) · [License](#license)

## Install

```sh
npm install react-native-offline-speech-to-text
# or
yarn add react-native-offline-speech-to-text
```

Choose your languages in `android/gradle.properties` (default: `en`):

```properties
speechToTextLanguages=en,hi,ta
```

Then rebuild the Android app (`npx react-native run-android`). Autolinking does the rest. It needs React Native 0.76+ with the New Architecture (the default).

For microphone input, add the permission to `android/app/src/main/AndroidManifest.xml`. The library doesn't add it for you, so apps that only transcribe files don't ask for the mic:

```xml
<uses-permission android:name="android.permission.RECORD_AUDIO" />
```

### How the languages get into your app

A language comes in a *pack*, and one pack often covers several languages: `en` brings Spanish, Italian and Portuguese along, and `hi` brings Marathi and Urdu. Each pack adds 30 to 39 MB to the app ([list](#languages)).

On the first build, Gradle downloads the packs you chose from the pinned TinyASR commit and checks each one against its SHA-1 (recorded in `android/languages.json`). It keeps them in `~/.gradle/caches/offline-speech-to-text`, so later builds don't download again, and bundles them into the app.

- `speechToTextLanguages=all` bundles every pack (about 1.3 GB; only for testing).
- `speechToTextModelsDir=/path/to/models` uses local `*.tzf.gz` files instead of downloading, for offline or CI builds. Get them from the TinyASR repository's `models/` folder.
- A code the models don't know stops the build with a clear message.

For the Play Store, upload an AAB. If your app also builds for other ABIs, the engine is absent there, and `isSupported()` tells you.

## Use

### Transcribe a file

```ts
import SpeechToText from 'react-native-offline-speech-to-text';

if (SpeechToText.isSupported()) {
  const result = await SpeechToText.transcribeFile(uri, {
    language: 'en', // any code from your speechToTextLanguages, or 'auto'
    onLine: (line) => console.log(`${line.start}s: ${line.text}`), // while it works
    onProgress: (part) => setProgress(part), // 0..1
  });

  console.log(result.language); // 'en', or the language 'auto' found
  console.log(result.text); // all lines
  console.log(result.lines); // [{ text, start, end }, ...]
}
```

`uri` can be `file:///...`, `content://...` (from a document picker), `android.resource://...` or a plain path. Any format the phone can play works: m4a, mp3, wav, ogg, opus, flac, aac, amr, 3gp, video files with sound, and more.

### Live from the microphone

```ts
import { PermissionsAndroid } from 'react-native';
import SpeechToText from 'react-native-offline-speech-to-text';

await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.RECORD_AUDIO);

await SpeechToText.startListening({
  language: 'hi',
  onLine: (line) => setLines((all) => [...all, line]),
  onLevel: (level) => setMeter(level), // 0..1, ~10 times a second
  onEnd: (error) => {}, // only if it stopped by itself (mic taken by a call, cancel())
});

// later
const result = await SpeechToText.stopListening(); // finishes the last words
```

### Which language is it?

```ts
const { language, confidence } = await SpeechToText.detectLanguage(uri);
// { language: 'hi', confidence: 0.93 }, chosen among the languages in your app

// or just let transcribeFile decide:
await SpeechToText.transcribeFile(uri, { language: 'auto' });
```

Detection listens to the first minute (tinylid, 78 languages). Pass `candidates` to narrow it: `detectLanguage(uri, ['hi', 'en'])`. For the microphone, pass the language: `'auto'` works for files only.

### Start faster

The first transcription unpacks the model (a few seconds, first launch only) and loads it (about 1 s). To have that done before the user taps anything:

```ts
useEffect(() => {
  SpeechToText.prepare('en').catch(() => {});
}, []);
```

## API

| Function | Returns | |
| --- | --- | --- |
| `isSupported()` | `boolean` | Can this device run the engine? Check it before showing the feature |
| `getLanguages()` | `Language[]` | Language codes in this app (from `speechToTextLanguages`) |
| `getLanguageName(code)` | `string` | English name: `ta` → `Tamil` |
| `detectLanguage(uri, candidates?)` | `Promise<Detection>` | Which language a file is in |
| `prepare(language?)` | `Promise<void>` | Unpack and load ahead of time (optional) |
| `transcribeFile(uri, options?)` | `Promise<Transcript>` | Text of an audio file |
| `startListening(options?)` | `Promise<void>` | Start the microphone; resolves when it's on |
| `stopListening()` | `Promise<Transcript>` | Stop and get everything that was said |
| `cancel()` | `void` | Stop the running job; its promise rejects with `E_CANCELLED` |
| `release()` | `Promise<void>` | Free the loaded model (~100 MB RAM); loads again when needed |

```ts
type Language = 'en' | 'hi' | 'ta' | 'zh-Hant' | ...; // see LANGUAGES

interface Line { text: string; start: number; end: number } // seconds

interface Detection { language: Language | null; confidence: number }

interface Transcript {
  lines: Line[];
  language: Language; // used, or found with 'auto'
  text: string; // lines joined with \n
  audioSeconds: number;
  processingSeconds: number;
  loadingSeconds: number;
  threads: number;
}
```

Only one job runs at a time; starting another gives `E_BUSY`. Calling the functions as named exports works too: `import { transcribeFile } from 'react-native-offline-speech-to-text'`.

### Errors

Rejected promises carry `error.code`:

| Code | Meaning |
| --- | --- |
| `E_UNSUPPORTED` | Not a 64-bit ARM Android 8+ device, or iOS |
| `E_LANGUAGE` | No model for this language in the app: add it to `speechToTextLanguages` |
| `E_NO_SPEECH` | `'auto'` found no speech to tell the language from |
| `E_BUSY` | Another transcription is running |
| `E_CANCELLED` | `cancel()` was called |
| `E_PERMISSION` | No microphone permission |
| `E_AUDIO` | The file can't be read as audio |
| `E_MEMORY` | The phone ran out of memory |
| `E_FAILED` | Anything else (see `error.message`) |

## Performance

Measured on a 2-core cloud computer: **34 to 56 times faster than real time**, so a 1-minute recording takes about 1 to 2 seconds there. Phones are slower; real-phone numbers are still to be measured. One loaded pack uses 79 to 145 MB of RAM (only one is loaded at a time). Call `release()` when the feature is closed if memory matters. After unpacking, a pack takes about 40 to 46 MB of private storage, used only for the languages actually used.

## Troubleshooting

- **`isSupported()` is false on an emulator.** Use an arm64 emulator image, or an x86_64 image of Android 11+ (it translates ARM, slowly). A real phone is best.
- **Windows: `ninja: error: mkdir(...): No such file or directory`.** The path is longer than Windows allows (260 characters). Move the project to a short folder such as `C:\dev\myapp`, or turn on long paths in Windows.
- **`E_LANGUAGE` for a language you use.** Check `speechToTextLanguages` in `android/gradle.properties`, then rebuild.
- **Build fails downloading a pack.** The first build needs internet to fetch the packs once. Behind a firewall, download the `.tzf.gz` files yourself and set `speechToTextModelsDir`.

## Privacy

The library has no network code, adds no permissions except what you declare, and keeps no audio. It stores only the unpacked model in the app's private no-backup folder. For Google Play's Data safety form, processing on the device alone isn't "collection". [Privacy note](https://callmemo-ai-web.vercel.app/library/privacy.html)

## Example app

`example/` is a small demo: a language picker with auto-detect, a button to transcribe a bundled sample, and a Listen button. It bundles `en,hi` (see `example/android/gradle.properties`).

```sh
yarn
yarn example android
```

### Used in

Both apps are on the [Releases page](https://github.com/SachinMeenaSipl/react-native-offline-speech-to-text/releases/latest) as APKs you can install on an Android phone.

- **[CallMemo AI](https://callmemo-ai-web.vercel.app/callmemo-ai/)**: an Android app that writes what's said in your recordings, fully offline, with the same engine. [Privacy policy](https://callmemo-ai-web.vercel.app/callmemo-ai/privacy.html)

## Languages

Pick the codes for `speechToTextLanguages`. Asking for any language of a pack bundles the whole pack, with all its languages. A plain code also picks the first variant: `zh` = `zh-Hans`, `uz` = `uz-Latn`. Kurdish needs the exact code (`ku-Kurmanji`, `ku-Sorani`).

| Languages in one pack (code) | Adds |
| --- | --- |
| Amharic `am` | 35 MB |
| Arabic (Modern Standard) `ar`, Arabic (Egyptian) `ar-EG`, Arabic (Levantine) `ar-Levantine`, Arabic (Gulf) `ar-Gulf`, Arabic (Iraqi) `ar-IQ`, Arabic (Moroccan) `ar-MA`, Arabic (Algerian) `ar-DZ`, Arabic (Tunisian) `ar-TN`, Arabic (Libyan) `ar-LY`, Arabic (Sudanese) `ar-SD`, Arabic (Yemeni) `ar-YE`, Arabic (Mauritanian) `ar-MR` | 30 MB |
| Belarusian `be` | 35 MB |
| Bengali `bn` | 34 MB |
| Bulgarian `bg`, Serbian (Cyrillic) `sr`, Serbian (Latin) `sr_latn`, Croatian `hr`, Bosnian `bs`, Slovenian `sl`, Macedonian `mk` | 35 MB |
| Burmese `my` | 34 MB |
| Cantonese `yue` | 38 MB |
| Chinese (Simplified) `zh-Hans`, Chinese (Traditional) `zh-Hant` | 36 MB |
| Dutch `nl`, Swedish `sv`, Norwegian (Bokmål) `no-Bokmål`, Norwegian (Nynorsk) `no-Nynorsk`, Danish `da`, Icelandic `is`, Afrikaans `af` | 37 MB |
| English `en`, Spanish `es`, Italian `it`, Portuguese `pt` | 31 MB |
| French `fr`, German `de` | 31 MB |
| Georgian `ka`, Armenian `hy` | 35 MB |
| Greek `el` | 34 MB |
| Gujarati `gu`, Bengali `bn`, Punjabi `pa`, Sinhala `si`, Odia `or`, Assamese `as` | 37 MB |
| Hebrew `he` | 36 MB |
| Hindi (with English words in Latin letters) `hi`, Hindi (all in Devanagari) `hi-Deva`, Marathi (with English words in Latin letters) `mr`, Marathi (all in Devanagari) `mr-Deva`, Urdu `ur` | 30 MB |
| Hungarian `hu`, Finnish `fi`, Estonian `et` | 36 MB |
| Indonesian `id`, Malay `ms` | 30 MB |
| Japanese (Kanji + Kana) `ja`, Japanese (Hiragana) `ja-Hira`, Japanese (Katakana) `ja-Kana` | 37 MB |
| Kazakh `kk`, Kyrgyz `ky` | 36 MB |
| Korean `ko` | 36 MB |
| Kurdish (Kurmanji) `ku-Kurmanji`, Kurdish (Sorani) `ku-Sorani` | 35 MB |
| Lithuanian `lt`, Latvian `lv` | 35 MB |
| Mongolian `mn` | 35 MB |
| Persian `fa` | 34 MB |
| Polish `pl`, Czech `cs`, Slovak `sk` | 30 MB |
| Romanian `ro`, Albanian `sq` | 35 MB |
| Tajik `tg` | 35 MB |
| Tamil `ta`, Telugu `te`, Kannada `kn`, Malayalam `ml` | 37 MB |
| Tatar `tt`, Bashkir `ba` | 36 MB |
| Thai `th`, Lao `lo` | 35 MB |
| Turkish `tr`, Azerbaijani `az` | 30 MB |
| Turkmen `tk` | 35 MB |
| Vietnamese `vi` | 35 MB |
| English `en`, Persian `fa` | 29 MB |
| English `en`, Khmer `km` | 29 MB |
| English `en`, Russian `ru`, Ukrainian `uk` | 32 MB |
| English `en`, Uzbek (Latin) `uz-Latn`, Uzbek (Latin, with Russian words) `uz-Latin-Russian`, Uzbek (Cyrillic) `uz-Cyrl` | 33 MB |

English is also in the Persian, Khmer, Russian and Uzbek packs (`en-fa`, `en-km`, `en-ru-uk`, `uz`). Ask for `en,ru` and you get the one English + Russian + Ukrainian pack. Word error rates for each language are in [TinyASR's benchmark](https://dkaraush.github.io/tinyasr/benchmark.html).

## Contributing

Bug reports, ideas and pull requests are welcome.

- [CONTRIBUTING.md](CONTRIBUTING.md): set up the project, run the example app, the checks a pull request needs
- [MAINTAINING.md](MAINTAINING.md): publish to npm, the GitHub Pages website, releases, updating the models
- [CHANGELOG.md](CHANGELOG.md) · [SECURITY.md](SECURITY.md) (report vulnerabilities privately) · [Code of Conduct](CODE_OF_CONDUCT.md)

## Author

**Sachin Meena**: [GitHub](https://github.com/SachinMeenaSipl) · sachin.meena.personal@gmail.com

Speech models by the [TinyASR](https://github.com/dkaraush/tinyasr) project and [Silero](https://github.com/snakers4/silero-vad). Thank you!

## License

Apache-2.0. The speech models are TinyASR (Apache-2.0, trained on YODAS, CC BY 3.0), Silero VAD (MIT) and tinylid (part of TinyASR, Apache-2.0); see [NOTICE](NOTICE). If you ship this library, keep NOTICE with your app's open-source licenses screen.
