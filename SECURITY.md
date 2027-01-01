# Security policy

## Supported versions

Security fixes go into the latest release on npm.

| Version | Supported |
| --- | --- |
| 0.1.x | Yes |

## Reporting a vulnerability

Please **don't open a public issue** for security problems. Instead:

- use GitHub's private report: the repository's **Security** tab › **Report a vulnerability**, or
- email **sachin.meena.personal@gmail.com** with "security" in the subject.

Include what's affected, how to reproduce it, and the impact you expect. You'll get a reply within 7 days. Once it's fixed, we'll release an update and credit you if you'd like.

## What this library does with data

It runs only on the device. It has no network code, and it keeps no audio: it stores only the unpacked speech model in the app's private folder. Model files are checked when the app is built (SHA-1 against the pinned TinyASR commit) and when they're unpacked (gzip CRC-32).
