# Example app

A small demo of `react-native-offline-speech-to-text`: pick English or Hindi, transcribe the bundled sample (`android/app/src/main/res/raw/sample.flac`), or tap **Listen** and speak.

From the repository root:

```sh
yarn
yarn example android
```

It needs a 64-bit ARM Android phone (Android 8+), or an arm64 emulator. On x86_64 emulators it runs through ARM translation (Android 11+ images), slowly.
