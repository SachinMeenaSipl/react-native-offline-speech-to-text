# Maintaining

How to publish this library, its website and its demo apps. For code changes, see [CONTRIBUTING.md](CONTRIBUTING.md).

- [0. Live website on Vercel (web app, privacy pages, docs)](#0-live-website-on-vercel)
- [1. Website on GitHub Pages](#1-website-on-github-pages)
- [2. Publish to npm](#2-publish-to-npm)
- [3. GitHub release with the demo APKs](#3-github-release-with-the-demo-apks)
- [4. Release checklist](#4-release-checklist)
- [5. Update the speech models](#5-update-the-speech-models)

## 0. Live website on Vercel

**https://callmemo-ai-web.vercel.app** is the [`web/`](web) folder: speech to text in the browser (live and uploaded files, with the same TinyASR models), plus these pages:

| URL | What |
| --- | --- |
| `/` | The web app |
| `/privacy.html` | The web app's privacy policy |
| `/callmemo-ai/privacy.html` | **CallMemo AI app privacy policy**: the URL for Play Console |
| `/library/` | Library docs (a copy of `docs/`) |

It's plain static files, with no build step. `web/vercel.json` sets the cross-origin isolation headers that multi-threaded WebAssembly needs. The speech models are fetched by the visitor's browser from the pinned TinyASR commit on GitHub, so the site hosts only about 4 MB.

**Update it:**

```sh
python scripts/build-docs.py    # if the docs or languages changed
python scripts/build-web.py     # copies docs/ and the language list into web/
cd web
npx vercel deploy --prod        # Vercel project "callmemo-ai-web"; sign in once with: npx vercel login
```

Test locally first: `web/` must be served with the headers from `vercel.json` (`npx vercel dev` in `web/` does that).

## 1. Website on GitHub Pages

An alternative host for the docs alone. The website is plain HTML in [`docs/`](docs) and needs no build step on GitHub.

| Page | Made from |
| --- | --- |
| `docs/index.html`, `guide.html`, `api.html`, `languages.html`, `privacy.html` | `scripts/build-docs.py` (the languages page reads `android/languages.json`) |
| `docs/callmemo-ai/` | Hand-written pages for the CallMemo AI app, including its privacy policy |
| `docs/style.css` | Shared style |

**Turn it on (once):**

1. On GitHub, open the repository › **Settings** › **Pages**.
2. **Source:** *Deploy from a branch*. **Branch:** `main`, folder **`/docs`**. Save.
3. After a minute or two the site is at https://callmemo-ai-web.vercel.app/library/
4. Check these open:
   - https://callmemo-ai-web.vercel.app/library/guide.html
   - https://callmemo-ai-web.vercel.app/callmemo-ai/privacy.html (the URL for CallMemo AI's Play Console listing)
5. Optional: on the repository's main page › ⚙ next to **About**, tick "Use your GitHub Pages website" so it shows beside the code.

GitHub runs the Pages deploy as an Actions workflow ("pages build and deployment"). If the **Actions** tab shows "account is locked due to a billing issue", fix the billing in your GitHub account settings first. Public repositories don't cost anything, but a locked account can't run any job.

**Change the website:** edit the text in `scripts/build-docs.py` (or the files in `docs/callmemo-ai/`), then:

```sh
python scripts/build-docs.py
git add docs scripts && git commit -m "docs: ..." && git push
```

Pages updates itself within a few minutes of the push.

## 2. Publish to npm

Once, on your computer:

```sh
npm login            # your npmjs.com account
```

Each release:

```sh
yarn                 # install
yarn typecheck && yarn test
npm version patch    # or minor / major: bumps package.json and makes a git tag
npm publish          # runs "prepare" (builds lib/) and uploads
git push --follow-tags
```

- The name `react-native-offline-speech-to-text` becomes yours on the first `npm publish`.
- Check what goes in first with `npm pack --dry-run`. It should be about 7 MB and 40 files: `lib/`, `src/`, `android/` (no language packs), README, LICENSE, NOTICE.
- Publishing from a machine with two-factor authentication asks for a one-time code.
- The npm page shows `README.md`; npm points its relative links (LICENSE, CONTRIBUTING.md, ...) at the GitHub repository.

## 3. GitHub release with the demo APKs

Demo APKs go on a release, never into git (large binaries make every clone slow; `*.apk` is in `.gitignore`).

1. Build the example app: `yarn example android --mode release`, or `cd example/android && ./gradlew assembleRelease`. The APK is in `example/android/app/build/outputs/apk/release/`.
2. GitHub › **Releases** › **Draft a new release** › tag `v0.1.0` (the tag `npm version` made).
3. Title `v0.1.0`, paste that version's section from `CHANGELOG.md`, and attach the APKs (the example app and, if you like, CallMemo AI).
4. Publish. The README's and website's "download the demo APKs" links point to `/releases/latest`.

With the GitHub CLI: `gh release create v0.1.0 *.apk --title v0.1.0 --notes-file notes.md`.

## 4. Release checklist

- [ ] `CHANGELOG.md`: move "Unreleased" items under the new version and date
- [ ] `yarn typecheck`, `yarn test` pass; the example app runs on a phone
- [ ] Website rebuilt if the API changed (`python scripts/build-docs.py`)
- [ ] `npm version <patch|minor|major>` → `npm publish` → `git push --follow-tags`
- [ ] GitHub release with notes and the demo APK

## 5. Update the speech models

The engine (`android/src/main/jniLibs/arm64-v8a/libcallmemo_asr.so`) and the model files must come from the **same** TinyASR commit, because the model format changes between versions.

1. Rebuild the engine from the new TinyASR commit. It's a Rust library with a small JNI layer; its functions are bound to the class `com.callmemo.asr.NativeAsr`, so keep that name. Build with `cargo ndk -t arm64-v8a --platform 26 build --release`, with `RUSTFLAGS="-C link-arg=-Wl,-z,max-page-size=16384"` for 16 KB page support.
2. Update `android/languages.json`: `commit`, `url`, and for each pack its `file`, `size`, `sha1` (the git blob hash, as the GitHub contents API reports it) and `languages` (the `lang.K` codes in the file's header).
3. Replace the shared models in `android/src/main/assets/offline-speech-to-text/` (silero VAD, tinypar, tinylid) with the new commit's `.gz` files, renamed to `.pack`.
4. Run `python scripts/build-docs.py` (it also rewrites `src/languages.ts`), then test several languages in the example app.
