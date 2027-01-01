# Contributing

Contributions are always welcome, no matter how large or small!

We want this community to be friendly and respectful to each other. Please follow it in all your interactions with the project. Before contributing, please read the [code of conduct](./CODE_OF_CONDUCT.md).

## Development workflow

This project is a monorepo managed using [Yarn workspaces](https://yarnpkg.com/features/workspaces). It contains the following packages:

- The library package in the root directory.
- An example app in the `example/` directory.

To get started with the project, make sure you have the correct version of [Node.js](https://nodejs.org/) installed. See the [`.nvmrc`](./.nvmrc) file for the version used in this project.

Run `yarn` in the root directory to install the required dependencies for each package:

```sh
yarn
```

> Since the project relies on Yarn workspaces, you cannot use [`npm`](https://github.com/npm/cli) for development without manually migrating.

The [example app](/example/) demonstrates usage of the library. You need to run it to test any changes you make.

It is configured to use the local version of the library, so any changes you make to the library's source code will be reflected in the example app. Changes to the library's JavaScript code will be reflected in the example app without a rebuild, but native code changes will require a rebuild of the example app.

The library is Android-only for now (the engine is built for arm64-v8a).

To edit the Java or Kotlin files, open `example/android` in Android studio and find the source files at `react-native-offline-speech-to-text` under `Android`.

You can use various commands from the root directory to work with the project.

To start the packager:

```sh
yarn example start
```

To run the example app on Android:

```sh
yarn example android
```

Make sure your code passes TypeScript:

```sh
yarn typecheck
```

Remember to add tests for your change if possible. Run the unit tests by:

```sh
yarn test
```



### Scripts

The `package.json` file contains various scripts for common tasks:

- `yarn`: setup project by installing dependencies.
- `yarn typecheck`: type-check files with TypeScript.
- `yarn test`: run unit tests with [Jest](https://jestjs.io/).
- `yarn example start`: start the Metro server for the example app.
- `yarn example android`: run the example app on Android.
- `python scripts/build-docs.py`: rebuild the website pages in `docs/` and `src/languages.ts` after changing their text or `android/languages.json`.

### Sending a pull request

> **Working on your first pull request?** You can learn how from this _free_ series: [How to Contribute to an Open Source Project on GitHub](https://app.egghead.io/playlists/how-to-contribute-to-an-open-source-project-on-github).

When you're sending a pull request:

- Prefer small pull requests focused on one change.
- Verify that `yarn typecheck` and `yarn test` pass.
- Review the documentation to make sure it looks good.
- Follow the pull request template when opening a pull request.
- For pull requests that change the API or implementation, discuss with maintainers first by opening an issue.

### The speech engine

`android/src/main/jniLibs/arm64-v8a/libcallmemo_asr.so` is a prebuilt Rust library (TinyASR with a small JNI layer). Its JNI entry points are bound to the internal class `com.callmemo.asr.NativeAsr`, so keep that class name and package as they are. The shared models (Silero VAD, tinypar, tinylid) are gzip files in `android/src/main/assets/offline-speech-to-text/`. Language packs aren't in the repository: `android/build.gradle` downloads the ones in `speechToTextLanguages` from the TinyASR commit pinned in `android/languages.json` and checks their git blob SHA-1. To move to a newer TinyASR, update that file (commit, sizes, SHA-1s, language codes), and rebuild the `.so` from the same commit, because the engine and the model format must match.

### Project layout

| Path | What |
| --- | --- |
| `src/` | JavaScript API (`index.tsx`), TurboModule spec, generated language list |
| `android/src/main/java/com/offlinespeechtotext/` | Kotlin: `Speech` (the work), `Models` (packs), `AudioDecoder`, `Resampler`, the React Native module |
| `android/build.gradle` | Picks, downloads and checks the language packs for `speechToTextLanguages` |
| `android/languages.json` | Every TinyASR pack: file, size, SHA-1, language codes |
| `example/` | Demo app |
| `docs/` | Website (GitHub Pages), built by `scripts/build-docs.py` |

Releases, npm publishing and the website setup are in [MAINTAINING.md](MAINTAINING.md).
