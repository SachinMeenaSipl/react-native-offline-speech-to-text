import { useEffect, useRef, useState } from 'react';
import {
  PermissionsAndroid,
  Pressable,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  View,
  type ScrollViewInstance,
} from 'react-native';
import Asr, { type Language, type Line } from 'react-native-offline-speech-to-text';

type Choice = Language | 'auto';

// A short public-domain speech inside the example app (res/raw/sample.flac)
const SAMPLE = 'android.resource://offlinespeechtotext.example/raw/sample';

type Mode = 'idle' | 'file' | 'mic';

export default function App() {
  const supported = Asr.isSupported();
  const [languages] = useState<Choice[]>(() => ['auto', ...Asr.getLanguages()]);
  const [language, setLanguage] = useState<Choice>('auto');
  const [mode, setMode] = useState<Mode>('idle');
  const [lines, setLines] = useState<Line[]>([]);
  const [status, setStatus] = useState(supported ? 'Ready' : 'Not supported on this device');
  const [level, setLevel] = useState(0);
  const scroll = useRef<ScrollViewInstance>(null);

  useEffect(() => {
    if (supported) Asr.prepare('en').catch(() => {});
  }, [supported]);

  const add = (l: Line) => setLines((all) => [...all, l]);

  async function runFile() {
    setLines([]);
    setMode('file');
    setStatus('Writing the sample…');
    try {
      const r = await Asr.transcribeFile(SAMPLE, {
        language,
        onLine: add,
        onProgress: (p) => p >= 0 && setStatus(`Writing the sample… ${Math.round(p * 100)}%`),
      });
      setLines(r.lines);
      setStatus(
        `${Asr.getLanguageName(r.language)}: ${r.audioSeconds.toFixed(1)} s of sound in ${r.processingSeconds.toFixed(1)} s` +
          ` (loading ${r.loadingSeconds.toFixed(1)} s, ${r.threads} cores)`
      );
    } catch (e: any) {
      setStatus(`${e.code ?? 'Error'}: ${e.message}`);
    }
    setMode('idle');
  }

  async function toggleMic() {
    if (mode === 'mic') {
      setStatus('Finishing…');
      try {
        const r = await Asr.stopListening();
        setLines(r.lines);
        setStatus(`Heard ${r.audioSeconds.toFixed(1)} s · ${r.lines.length} lines`);
      } catch (e: any) {
        setStatus(`${e.code ?? 'Error'}: ${e.message}`);
      }
      setLevel(0);
      setMode('idle');
      return;
    }
    const granted = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.RECORD_AUDIO!);
    if (granted !== PermissionsAndroid.RESULTS.GRANTED) {
      setStatus('Microphone permission was not given');
      return;
    }
    setLines([]);
    try {
      await Asr.startListening({
        language: language === 'auto' ? 'en' : language,
        onLine: add,
        onLevel: setLevel,
        onEnd: (e) => {
          setMode('idle');
          setLevel(0);
          setStatus(e ? `${e.code}: ${e.message}` : 'Stopped');
        },
      });
      setMode('mic');
      setStatus('Listening… speak now');
    } catch (e: any) {
      setStatus(`${e.code ?? 'Error'}: ${e.message}`);
    }
  }

  return (
    <View style={styles.root}>
      <StatusBar barStyle="light-content" />
      <View style={styles.header}>
        <Text style={styles.title}>Offline Speech to Text</Text>
        <Text style={styles.subtitle}>On-device · TinyASR Zipformer INT4 · no internet</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
          {languages.map((l) => (
            <Pressable
              key={l}
              disabled={mode !== 'idle'}
              onPress={() => setLanguage(l)}
              style={[styles.chip, language === l && styles.chipOn]}
            >
              <Text style={[styles.chipText, language === l && styles.chipTextOn]}>
                {l === 'auto' ? 'Auto-detect' : `${Asr.getLanguageName(l).replace(/ \(.*\)/, '')} · ${l}`}
              </Text>
            </Pressable>
          ))}
        </ScrollView>
      </View>

      <Text style={styles.status} testID="status">
        {status}
      </Text>

      <ScrollView
        ref={scroll}
        style={styles.list}
        contentContainerStyle={styles.listContent}
        onContentSizeChange={() => scroll.current?.scrollToEnd()}
      >
        {lines.length === 0 ? (
          <Text style={styles.empty}>Tap a button below. Nothing leaves the phone.</Text>
        ) : (
          lines.map((l, i) => (
            <View key={i} style={styles.line}>
              <Text style={styles.time}>{clock(l.start)}</Text>
              <Text style={styles.lineText}>{l.text}</Text>
            </View>
          ))
        )}
      </ScrollView>

      <View style={styles.bar}>
        <Pressable
          disabled={!supported || mode !== 'idle'}
          onPress={runFile}
          style={[styles.button, styles.secondary, (!supported || mode !== 'idle') && styles.off]}
        >
          <Text style={styles.secondaryText}>Transcribe sample</Text>
        </Pressable>
        <Pressable
          disabled={!supported || mode === 'file'}
          onPress={toggleMic}
          style={[styles.button, styles.record, (!supported || mode === 'file') && styles.off]}
        >
          <View style={[styles.meter, { transform: [{ scale: 1 + Math.min(level * 3, 1) * 0.6 }] }]} />
          <Text style={styles.recordText}>{mode === 'mic' ? 'Stop' : 'Listen'}</Text>
        </Pressable>
      </View>
    </View>
  );
}

function clock(s: number) {
  const m = Math.floor(s / 60);
  const r = Math.floor(s % 60);
  return `${m}:${r < 10 ? '0' : ''}${r}`;
}

const PLUM = '#2A1537';
const YELLOW = '#FFDF4F';
const RED = '#C9301C';

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#FFFFFF' },
  header: { backgroundColor: PLUM, paddingTop: 48, paddingHorizontal: 20, paddingBottom: 18 },
  title: { color: '#FFFFFF', fontSize: 24, fontWeight: '700' },
  subtitle: { color: '#CDBFD6', fontSize: 13, marginTop: 2 },
  chips: { gap: 8, marginTop: 16, paddingRight: 20 },
  chip: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 18, backgroundColor: 'rgba(255,255,255,0.12)' },
  chipOn: { backgroundColor: YELLOW },
  chipText: { color: '#CDBFD6', fontWeight: '600' },
  chipTextOn: { color: '#1B0D22' },
  status: { color: '#65566E', paddingHorizontal: 20, paddingVertical: 12, fontSize: 13 },
  list: { flex: 1 },
  listContent: { paddingHorizontal: 20, paddingBottom: 20 },
  empty: { color: '#65566E', textAlign: 'center', marginTop: 40 },
  line: { flexDirection: 'row', paddingVertical: 8, gap: 12 },
  time: { color: '#65566E', fontVariant: ['tabular-nums'], width: 36, marginTop: 2 },
  lineText: { flex: 1, color: '#24122E', fontSize: 17, lineHeight: 24 },
  bar: { flexDirection: 'row', gap: 12, padding: 16, paddingBottom: 32, borderTopWidth: 1, borderTopColor: '#F3EEF6' },
  button: { flex: 1, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center', flexDirection: 'row' },
  secondary: { backgroundColor: '#F3EEF6' },
  secondaryText: { color: PLUM, fontWeight: '700', fontSize: 16 },
  record: { backgroundColor: RED },
  recordText: { color: '#FFFFFF', fontWeight: '700', fontSize: 16 },
  meter: { width: 10, height: 10, borderRadius: 5, backgroundColor: '#FFFFFF', marginRight: 10 },
  off: { opacity: 0.4 },
});
