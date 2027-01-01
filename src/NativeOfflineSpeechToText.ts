import { TurboModuleRegistry, type TurboModule } from 'react-native';

export interface Spec extends TurboModule {
  isSupported(): boolean;
  languages(): string[];
  prepare(language: string): Promise<void>;
  detectLanguage(uri: string, candidates: string[]): Promise<Object>;
  transcribeFile(uri: string, language: string): Promise<Object>;
  startListening(language: string): Promise<void>;
  stopListening(): Promise<Object>;
  cancel(): void;
  release(): Promise<void>;
  addListener(eventName: string): void;
  removeListeners(count: number): void;
}

// null on iOS and where autolinking didn't include the module
export default TurboModuleRegistry.get<Spec>('OfflineSpeechToText');
