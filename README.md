# PaySplit

PaySplit is an Android client for planning where a salary goes. A wallet keeps funds inside the account. A beneficiary receives a transfer. Set a fixed amount or a percentage for each destination, then compare the plan with the actual split in History.

[![Expo SDK 58](https://img.shields.io/badge/Expo-58-000020?logo=expo)](https://docs.expo.dev/versions/v58.0.0/) [![React Native 0.88](https://img.shields.io/badge/React_Native-0.88-20232a?logo=react)](https://reactnative.dev/) [![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178c6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)

[Website](https://paysplit.devs.surf) ([GitHub Pages fallback](https://s-adnan-11.github.io/paysplit/)) · [Download paysplit.apk](https://github.com/S-Adnan-11/paysplit/releases/latest/download/paysplit.apk) · [Release v1.1.0](https://github.com/S-Adnan-11/paysplit/releases/tag/v1.1.0) · [Tool choices](docs/tool-choices.md) · [API behaviour and limits](docs/implementation-constraints.md) · [Sandbox API](https://paysplit-be-dev-14573850302.europe-west1.run.app/docs)

**Use dedicated sandbox accounts and approved synthetic data only.** Never enter real identity or banking details, upload a personal selfie or send real money.

Release `v1.1.0` (`versionCode` 2) builds on the `0f203f2` Android 14 emulator-verified candidate (in-place update, signed-out navigation, blank-form validation, hardware Back clearing recovery errors, airplane-mode offline/reconnect handling and cold restart). Physical-phone OTP verification and live authenticated flows remain under active testing against the sandbox.

## Run on Android

Use Node 22.13.1 or a later 22.x LTS patch, npm (tested with 11.19.1), JDK 17 and the [Android SDK](https://developer.android.com/studio). The generated Gradle wrapper uses 9.4.1. Set `JAVA_HOME` and `ANDROID_HOME` and add platform-tools to `PATH`. Install the following components in the same SDK.

| Component | Version |
| --- | --- |
| SDK Platform | Android 37 |
| SDK Build Tools | 37.0.0 and 36.0.0 side by side. Gesture Handler also requests 36.0.0. |
| Platform Tools | Current stable |
| NDK | 27.1.12297006 |
| CMake | 3.30.5 and 3.22.1 side by side. Worklets requests 3.22.1. |

Start an Android emulator or connect a USB debugging device you control and authorise the computer.

On Windows, keep the checkout short and use an SDK path without spaces. A drive alias can cause React Native code generation to see two roots for the same checkout. If CMake invokes `CLANG_~1.EXE` instead of `clang++.exe`, linking can fail with missing C++ symbols.

If Ninja reports a filename longer than 260 characters, set `expo.android.cmakeObjectPathMax=248` in your local Gradle user properties for the build. This tells CMake to shorten generated object names. For a single Gradle invocation, pass `'-Pexpo.android.cmakeObjectPathMax=248'` in PowerShell.

Use the same commands in PowerShell or Git Bash. If you already cloned the repository, run `git fetch origin` from its root and start at the `git switch` step below.

```sh
git clone https://github.com/S-Adnan-11/paysplit.git
cd paysplit/mobile
npm ci
npm run android
```

Expo generates the native project and installs a development build. The first build downloads Android dependencies. Keep Metro running while using the development client. Stop it with Ctrl+C and restart with `npm start -- --dev-client`. Regenerate native files after config plugin changes in a fresh checkout. Changes made directly in generated directories are local.

The API is fixed to `https://paysplit-be-dev-14573850302.europe-west1.run.app/api/v1`. No server or API key is needed. Start with a sandbox login, or register with a dedicated test mailbox, verify the emailed code and create a password. The server controls identity verification, account provisioning and funds. Check the profile for income setup and the bell for notifications. Without approved verification data, stop before identity submission. You can exercise validation and the test suite without a funded account.

## How the app fits together

| Location | Responsibility |
| --- | --- |
| mobile/app/ | Expo Router screens and authenticated navigation |
| mobile/src/api.ts, mobile/src/session.tsx | HTTPS requests, access expiry, storage and the query cache |
| mobile/src/auth.tsx, mobile/src/kyc.tsx, mobile/src/media.tsx | Email verification, password changes and temporary captures |
| mobile/src/dashboard.tsx, mobile/src/cashFlow.ts, mobile/src/salary.tsx | Account summary, cash flow by period, income and expected payday |
| mobile/src/destinations.tsx, mobile/src/rules.tsx | Wallets, bank resolution, rule editing and local drafts |
| mobile/src/payments.tsx, mobile/src/guard.ts | Confirmed actions and recovery after a lost response |
| mobile/src/activity.tsx, mobile/src/statement.ts, mobile/src/files.ts | History, statement checks, local PDF formatting and sharing |
| mobile/tests/ | Isolated contract, component and arithmetic tests |
| landing/ | Static GitHub Pages landing site and download page |

Screen state holds unsent inputs. TanStack Query keeps server reads in memory. Remembered sessions with known expiry, a small dated balance summary, the selected tab, a rule draft and unresolved action markers use SecureStore. Signing out clears personal state, even if remote revocation fails. A pending transfer marker stays scoped to the account to prevent blind retries.

Losing connectivity masks the last available balance. A saved draft stays local until reviewed. Reconnecting refreshes reads. There is no background transfer queue. If a submission times out, check activity before contacting support. A balance change alone cannot prove settlement.

## Verify a change

Run these from `mobile/`.

```sh
npm run format
npm run lint
npm run typecheck
npm test -- --ci
npx expo install --check
npx expo-doctor
npx expo export --platform android --max-workers 2
```

The export creates the JavaScript bundle and assets in `dist/`. To test standalone behaviour locally, use `npx expo run:android --variant release` on an authorised device. The generated local signing configuration is for development only. Use a separate signing identity for distribution. Keep keys and APKs out of source control.

If installation fails, check `adb devices`, the SDK path and accepted SDK licences. For Gradle download errors check connectivity to Google Maven, Maven Central and the Gradle plugin portal. Check API reachability separately from Gradle.

If login stays disabled on Wi-Fi, check whether Android reports internet access. An unvalidated connection keeps submissions disabled. Reconnect or switch networks, then check that the offline banner disappears before retrying.

Report reproducible problems in [Issues](https://github.com/S-Adnan-11/paysplit/issues) with Android version, steps and expected behaviour. Omit account details, codes, screenshots of financial records and raw service logs. Include focused tests with changes. This repository has no project licence file. Dependencies retain their own terms.
