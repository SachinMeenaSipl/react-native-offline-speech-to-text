import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { DeviceEventEmitter } from 'react-native';

const mockNative = {
  isSupported: jest.fn(() => true),
  languages: jest.fn(() => ['en', 'hi']),
  prepare: jest.fn(async () => undefined),
  detectLanguage: jest.fn(async () => ({ language: 'hi', confidence: 0.93 })),
  transcribeFile: jest.fn(async () => ({})),
  startListening: jest.fn(async () => undefined),
  stopListening: jest.fn(async () => ({})),
  cancel: jest.fn(),
  release: jest.fn(async () => undefined),
};

jest.mock('../NativeOfflineSpeechToText', () => ({ __esModule: true, default: mockNative }));

const line = { text: 'Ask not what your country can do for you.', start: 2.1, end: 5.4 };
const result = { lines: [line], language: 'en', text: line.text, audioSeconds: 11, processingSeconds: 3, loadingSeconds: 1, threads: 4 };
const count = (name: string) => DeviceEventEmitter.listenerCount(`OfflineSpeechToText.${name}`);

describe('react-native-offline-speech-to-text', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('reports support and languages from the native side', () => {
    const stt = require('../index');
    expect(stt.isSupported()).toBe(true);
    expect(stt.getLanguages()).toEqual(['en', 'hi']);
  });

  it('names languages and detects them', async () => {
    const stt = require('../index');
    expect(stt.getLanguageName('ta')).toBe('Tamil');
    expect(stt.getLanguageName('zh-Hant')).toBe('Chinese (Traditional)');
    expect(stt.getLanguageName('xx')).toBe('xx');
    expect(Object.keys(stt.LANGUAGES).length).toBeGreaterThan(90);
    expect(await stt.detectLanguage('file:///a.m4a')).toEqual({ language: 'hi', confidence: 0.93 });
    expect(mockNative.detectLanguage).toHaveBeenCalledWith('file:///a.m4a', []);
    await stt.detectLanguage('file:///a.m4a', ['en', 'ta']);
    expect(mockNative.detectLanguage).toHaveBeenLastCalledWith('file:///a.m4a', ['en', 'ta']);
  });

  it('passes auto and any language code through', async () => {
    const stt = require('../index');
    mockNative.transcribeFile.mockImplementation(async () => result);
    await stt.transcribeFile('/a.wav', { language: 'auto' });
    expect(mockNative.transcribeFile).toHaveBeenLastCalledWith('/a.wav', 'auto');
    await stt.transcribeFile('/a.wav', { language: 'zh-Hant' });
    expect(mockNative.transcribeFile).toHaveBeenLastCalledWith('/a.wav', 'zh-Hant');
  });

  it('transcribes a file in English by default and streams lines while it works', async () => {
    const stt = require('../index');
    const lines: unknown[] = [];
    const parts: number[] = [];
    mockNative.transcribeFile.mockImplementationOnce(async () => {
      DeviceEventEmitter.emit('OfflineSpeechToText.line', line);
      DeviceEventEmitter.emit('OfflineSpeechToText.progress', { value: 0.5 });
      return result;
    });
    const r = await stt.transcribeFile('file:///a.m4a', { onLine: (l: unknown) => lines.push(l), onProgress: (p: number) => parts.push(p) });
    expect(mockNative.transcribeFile).toHaveBeenCalledWith('file:///a.m4a', 'en');
    expect(r).toBe(result);
    expect(lines).toEqual([line]);
    expect(parts).toEqual([0.5]);
    expect(count('line')).toBe(0); // listeners removed afterwards
  });

  it('removes listeners when a transcription fails', async () => {
    const stt = require('../index');
    mockNative.transcribeFile.mockImplementationOnce(async () => {
      throw Object.assign(new Error("This audio can't be read"), { code: 'E_AUDIO' });
    });
    await expect(stt.transcribeFile('/x.txt', { language: 'hi', onLine: () => {} })).rejects.toMatchObject({ code: 'E_AUDIO' });
    expect(mockNative.transcribeFile).toHaveBeenCalledWith('/x.txt', 'hi');
    expect(count('line')).toBe(0);
  });

  it('listens to the microphone and returns everything on stop', async () => {
    const stt = require('../index');
    const levels: number[] = [];
    mockNative.stopListening.mockImplementationOnce(async () => result);
    await stt.startListening({ language: 'hi', onLevel: (v: number) => levels.push(v) });
    expect(mockNative.startListening).toHaveBeenCalledWith('hi');
    DeviceEventEmitter.emit('OfflineSpeechToText.level', { value: 0.25 });
    expect(levels).toEqual([0.25]);
    expect(await stt.stopListening()).toBe(result);
    expect(count('level')).toBe(0);
  });

  it('tells the app when listening ends by itself', async () => {
    const stt = require('../index');
    const ends: unknown[] = [];
    await stt.startListening({ onEnd: (e: unknown) => ends.push(e) });
    DeviceEventEmitter.emit('OfflineSpeechToText.end', { code: 'E_CANCELLED', message: 'Cancelled' });
    expect(ends).toEqual([{ code: 'E_CANCELLED', message: 'Cancelled' }]);
    expect(count('end')).toBe(0);
  });

  it('cleans up when the microphone cannot start', async () => {
    const stt = require('../index');
    mockNative.startListening.mockImplementationOnce(async () => {
      throw Object.assign(new Error('no permission'), { code: 'E_PERMISSION' });
    });
    await expect(stt.startListening({ onLine: () => {} })).rejects.toMatchObject({ code: 'E_PERMISSION' });
    expect(count('line')).toBe(0);
  });
});

describe('without the native module (iOS)', () => {
  it('is unsupported and rejects clearly', async () => {
    jest.resetModules();
    jest.doMock('../NativeOfflineSpeechToText', () => ({ __esModule: true, default: null }));
    const stt = require('../index');
    expect(stt.isSupported()).toBe(false);
    expect(stt.getLanguages()).toEqual([]);
    await expect(stt.transcribeFile('file:///a.m4a')).rejects.toMatchObject({ code: 'E_UNSUPPORTED' });
    stt.cancel(); // no throw
    await stt.release();
  });
});
