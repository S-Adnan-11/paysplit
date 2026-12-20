<p align="center"><img src="landing/assets/logo.png" width="68" alt=""></p>
<h1 align="center">PaySplit</h1>
<p align="center">Plan a salary in naira, set wallet targets and review allocation rules on Android.</p>
<p align="center">
  <a href="https://paysplit.devs.surf/">Website</a> ·
  <a href="https://github.com/S-Adnan-11/paysplit/releases/latest/download/paysplit.apk">Download APK</a> ·
  <a href="https://github.com/S-Adnan-11/paysplit/releases/latest">Release &amp; checksum</a> ·
  <a href="https://github.com/S-Adnan-11/paysplit/raw/refs/heads/main/landing/assets/paysplit-demo.mp4">Demo MP4</a> &middot;
  <a href="docs/android.md">Developer guide</a>
</p>
<p align="center">
  <img src="https://img.shields.io/badge/Expo-58-000020?logo=expo" alt="Expo 58">
  <img src="https://img.shields.io/badge/React_Native-0.88-20232a?logo=react" alt="React Native 0.88">
  <img src="https://img.shields.io/badge/TypeScript-strict-3178c6?logo=typescript&logoColor=white" alt="Strict TypeScript">
  <a href="https://github.com/S-Adnan-11/paysplit/actions/workflows/checks.yml"><img src="https://github.com/S-Adnan-11/paysplit/actions/workflows/checks.yml/badge.svg?branch=main" alt="Mobile checks"></a>
</p>

**Sandbox only.** Use a dedicated test mailbox and synthetic details. Keep real identity documents, selfies, banking information and funds out of the app.

<p align="center">
  <img src="landing/assets/android-home.png" width="30%" alt="Android dashboard with salary account status and setup progress">
  &nbsp;&nbsp;
  <img src="landing/assets/android-wallet.png" width="30%" alt="Travel Fund wallet with a grouped naira target and purple accent">
</p>

## Try the Android app

Download **paysplit.apk** on Android 7 or later (arm64 or x86_64). Compare its SHA-256 with the [release checksum](https://github.com/S-Adnan-11/paysplit/releases/latest/download/SHA256SUMS.txt), open it and follow Android’s installation prompts.

1. Register, verify your email and create a password. Select **Remember me** at login to keep a session across restarts until it expires.
2. Set your income and payday. The dashboard keeps expected salary separate from confirmed credits.
3. Open **Destination**, create a wallet and choose **Save & Create Rule** to carry it into the rule editor.
4. Review a fixed amount or percentage. Save a local draft to resume it from **Split Rules**.

The sandbox requires identity verification for bank lookup and saving rules, including paused rules. A draft cannot move funds. Execution depends on an eligible salary account and confirmed funds.

## Android walkthrough

[![Download the PaySplit walkthrough](landing/assets/walkthrough.jpg)](https://github.com/S-Adnan-11/paysplit/raw/refs/heads/main/landing/assets/paysplit-demo.mp4)

[Download the captioned MP4](https://github.com/S-Adnan-11/paysplit/raw/refs/heads/main/landing/assets/paysplit-demo.mp4) · [View captions](landing/assets/walkthrough.vtt) · [Website player](https://paysplit.devs.surf/#demo)

The 3 minute 8 second walkthrough shows wallet creation, the verification check, local draft recovery, a PDF statement with no transactions and an offline edit. The account has no salary credits or executed splits.

## Develop locally

Use Node 22.13.1 or later in the 22.x series, npm, JDK 17 and the [Android SDK components](docs/android.md). Start an emulator or connect an authorised device.

~~~sh
git clone https://github.com/S-Adnan-11/paysplit.git
cd paysplit/mobile
npm ci
npm run android
~~~

Keep Metro running for development. Stop it with Ctrl+C and restart with `npm start -- --dev-client`.

~~~sh
npm run format
npm run lint
npm run typecheck
npm test -- --ci
npx expo run:android --variant release
~~~

The local release command installs a standalone development build. Distribution requires a separate signing key.

## How it works

Expo Router handles navigation. TanStack Query scopes reads to the signed-in user. The HTTPS client in [api.ts](mobile/src/api.ts) targets the [PaySplit sandbox](https://paysplit-be-dev-14573850302.europe-west1.run.app/docs). No local backend or API key is required.

Amounts convert to integer kobo before submission. SecureStore holds remembered sessions and local drafts. Losing connectivity masks balances. Reconnecting refreshes server data. Transfers never queue for automatic retry. Check history after an interrupted confirmation.

[Android build and architecture](docs/android.md) · [Tool choices](docs/tool-choices.md) · [API behaviour and limits](docs/implementation-constraints.md)
