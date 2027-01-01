import { DeviceEventEmitter, type EmitterSubscription } from 'react-native';
import Native from './NativeOfflineSpeechToText';
import { LANGUAGES, type LanguageCode } from './languages';

export { LANGUAGES, type LanguageCode };

/**
 * A language code: `en`, `hi`, `ta`, `zh-Hant`, ... (see LANGUAGES). A plain code also picks the first variant
 * (`zh` = `zh-Hans`, `uz` = `uz-Latn`). Your app has the languages listed in `speechToTextLanguages`.
 */
export type Language = LanguageCode | (string & {});

/** One line of text. Times are seconds from the start of the audio, as the engine gives them. */
export interface Line {
  text: string;
  start: number;
  end: number;
}

export interface Transcript {
  lines: Line[];
  /** The language used: the one you passed, or the one found with `'auto'`. */
  language: string;
  /** All lines, one per row. */
  text: string;
  /** Length of the audio that was heard. */
  audioSeconds: number;
  /** Time spent writing the text, without loading. */
  processingSeconds: number;
  /** Time spent unpacking and loading the language (0 when it was loaded already). */
  loadingSeconds: number;
  /** CPU cores the engine used. */
  threads: number;
}

export type ErrorCode =
  | 'E_UNSUPPORTED' // not a 64-bit ARM Android 8+ phone, or iOS
  | 'E_LANGUAGE' // no model for this language in the app (add it to speechToTextLanguages)
  | 'E_NO_SPEECH' // 'auto' found no speech to tell the language from
  | 'E_BUSY' // another job is running
  | 'E_CANCELLED'
  | 'E_PERMISSION' // no microphone permission
  | 'E_AUDIO' // the file can't be read as audio
  | 'E_MEMORY'
  | 'E_FAILED';

export interface TranscribeOptions {
  /** Default `en`. `'auto'` tells the language from the first minute, among the languages in your app. */
  language?: Language | 'auto';
  /** Each line as soon as it is ready, before the promise resolves. */
  onLine?: (line: Line) => void;
  /** 0..1 through the file; negative when its length isn't known. */
  onProgress?: (part: number) => void;
}

export interface ListenOptions {
  /** Default `en`. */
  language?: Language;
  /** Each line while the person is still speaking. */
  onLine?: (line: Line) => void;
  /** Microphone loudness 0..1, about ten times a second: good for a level meter. */
  onLevel?: (level: number) => void;
  /**
   * Listening ended without stopListening(): the microphone was taken by another app, or cancel() was called.
   * The lines so far are still returned by the next stopListening().
   */
  onEnd?: (error: { code: ErrorCode; message: string } | null) => void;
}

function native() {
  if (!Native) {
    const e = new Error(
      'react-native-offline-speech-to-text works on Android only. Check isSupported() first.'
    ) as Error & { code: ErrorCode };
    e.code = 'E_UNSUPPORTED';
    throw e;
  }
  return Native;
}

let subscriptions: EmitterSubscription[] = [];

function listen(handlers: Record<string, ((v: any) => void) | undefined>) {
  unlisten();
  for (const [name, f] of Object.entries(handlers)) {
    if (f) subscriptions.push(DeviceEventEmitter.addListener(`OfflineSpeechToText.${name}`, f));
  }
}

function unlisten() {
  subscriptions.forEach((s) => s.remove());
  subscriptions = [];
}

/** True when this device can run the engine: Android 8+ on a 64-bit ARM processor. */
export function isSupported(): boolean {
  return Native?.isSupported() ?? false;
}

/** Language codes this app can transcribe: the packs chosen with `speechToTextLanguages`. */
export function getLanguages(): Language[] {
  return (Native?.languages() ?? []) as Language[];
}

/** English name of a language code, for example `ta` → `Tamil`. Unknown codes come back as they are. */
export function getLanguageName(code: string): string {
  const known = (LANGUAGES as Record<string, readonly [string, string]>)[code];
  return known ? known[0] : code;
}

export interface Detection {
  /** The language heard, or null when there was no speech. */
  language: Language | null;
  /** 0..1 */
  confidence: number;
}

/**
 * Tells which language is spoken in the first minute of an audio file (78 languages known).
 * `candidates` limits the choice; by default it's every language in your app.
 */
export function detectLanguage(uri: string, candidates: Language[] = []): Promise<Detection> {
  return native().detectLanguage(uri, candidates) as Promise<Detection>;
}

/**
 * Optional: unpacks the built-in model (first launch only, no download) and loads it, so the first
 * transcription starts at once. Call it while the user is on another screen.
 */
export function prepare(language: Language = 'en'): Promise<void> {
  return native().prepare(language);
}

/**
 * Writes the words of an audio file: any format the phone can play (m4a, mp3, wav, ogg, flac, ...).
 * `uri` may be `file://`, `content://` (from a document picker) or a plain path.
 */
export async function transcribeFile(
  uri: string,
  options: TranscribeOptions = {}
): Promise<Transcript> {
  const n = native();
  listen({
    line: options.onLine,
    progress: options.onProgress && ((e: { value: number }) => options.onProgress!(e.value)),
  });
  try {
    return (await n.transcribeFile(uri, options.language ?? 'en')) as Transcript;
  } finally {
    unlisten();
  }
}

/**
 * Starts writing what the microphone hears. Resolves once the microphone is on.
 * Your app must declare and be granted `android.permission.RECORD_AUDIO`.
 */
export async function startListening(options: ListenOptions = {}): Promise<void> {
  const n = native();
  listen({
    line: options.onLine,
    level: options.onLevel && ((e: { value: number }) => options.onLevel!(e.value)),
    end: (e: { code: ErrorCode | null; message: string | null }) => {
      unlisten();
      options.onEnd?.(e.code ? { code: e.code, message: e.message ?? '' } : null);
    },
  });
  try {
    await n.startListening(options.language ?? 'en');
  } catch (e) {
    unlisten();
    throw e;
  }
}

/** Stops the microphone, finishes the last words and returns everything that was said. */
export async function stopListening(): Promise<Transcript> {
  try {
    return (await native().stopListening()) as Transcript;
  } finally {
    unlisten();
  }
}

/** Stops the running file or microphone job. Its promise rejects with `E_CANCELLED`. */
export function cancel(): void {
  Native?.cancel();
}

/** Frees the loaded language (about 100 MB of memory). It loads again on the next call. */
export function release(): Promise<void> {
  return Native ? Native.release() : Promise.resolve();
}

export default {
  isSupported,
  getLanguages,
  getLanguageName,
  detectLanguage,
  prepare,
  transcribeFile,
  startListening,
  stopListening,
  cancel,
  release,
};
