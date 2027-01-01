# Changelog

All notable changes to this project are listed here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and the project uses [Semantic Versioning](https://semver.org/).

## [Unreleased]

## [0.1.0] - 2027-01-01

First release.

### Added
- Offline speech to text on Android (64-bit ARM, Android 8+), as a React Native TurboModule.
- `transcribeFile()` for any audio format Android can play, with lines, timestamps and progress as they're ready.
- `startListening()` / `stopListening()` for live microphone text, with a loudness level.
- All languages of the TinyASR Zipformer INT4 models: 75 languages, 94 codes with dialects and scripts.
- `speechToTextLanguages` Gradle property: the build downloads the chosen language packs once, checks their SHA-1 and bundles them. `speechToTextModelsDir` for offline builds.
- Language detection (tinylid): `detectLanguage()` and `language: 'auto'`.
- `getLanguages()`, `getLanguageName()`, `LANGUAGES`, `prepare()`, `cancel()`, `release()`.
- Example app, privacy note.
- Documentation website with a guide, recipes, API reference and language list, for phones and desktop: https://callmemo-ai-web.vercel.app/library/

[Unreleased]: https://github.com/SachinMeenaSipl/react-native-offline-speech-to-text/compare/v0.1.0...HEAD
[0.1.0]: https://github.com/SachinMeenaSipl/react-native-offline-speech-to-text/releases/tag/v0.1.0
