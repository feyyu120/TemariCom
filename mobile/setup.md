# TemariCom Mobile Setup Guide (Native Android)

This guide explains how to clone the repository and run the TemariCom mobile app natively on an Android device or emulator.

> **Why Native Android instead of Expo Go?**
> TemariCom uses native modules configured in [`app.json`](./app.json) that are **not included in Expo Go**, including:
> - `@react-native-google-signin/google-signin` (native Google Sign-In)
> - `react-native-keyboard-controller` (native keyboard handling)
> - `expo-sqlite` & `expo-secure-store`
>
> You must build and run the app using a native Android build (`npx expo run:android` / `npm run android`).

---

## 1. Prerequisites

Install the following tools before setting up the project:

- **Git**
- **Node.js** (LTS — 18.x or 20.x+) and **npm**
- **Java Development Kit (JDK 17)** (for Android Gradle builds)
- **Android Studio & Android SDK**:
  - Android SDK Platform-Tools (`adb`)
  - Android NDK & CMake (`4.1.2`, as configured in [`android/app/build.gradle`](./android/app/build.gradle))
- **An Android test target**:
  - **Physical Android phone (`arm64-v8a`, recommended)** with **Developer Options** and **USB Debugging** enabled, or
  - **Android Emulator** configured in Android Studio

---

## 2. Clone the Repository

Clone from GitHub (`feyyu120/TemariCom`):

```bash
git clone -b home https://github.com/feyyu120/TemariCom.git
cd TemariCom/mobile
```

> **Branch note:** The latest Expo SDK 58 mobile dependency fixes are currently on the `home` branch. If they have already been merged into `main`, you can clone `main` directly (`git clone https://github.com/feyyu120/TemariCom.git`).

---

## 3. Install Dependencies

Inside `mobile/`:

```bash
npm install
```

> [`mobile/.npmrc`](./.npmrc) already sets `legacy-peer-deps=true`, so plain `npm install` is sufficient.

---

## 4. Configure Environment Variables

Create `mobile/.env` from [`.env.example`](./.env.example):

```bash
cp .env.example .env
```

Default keys in `.env.example`:

```env
EXPO_PUBLIC_API_URL=http://localhost:3000/api/v1
EXPO_PUBLIC_GOOGLE_CLIENT_ID=
EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID=
EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID=
EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID=
```

Set `EXPO_PUBLIC_API_URL` based on how you are testing:

- **Physical Android phone over USB (`adb reverse`, recommended):**
  Keep `EXPO_PUBLIC_API_URL=http://localhost:3000/api/v1` and run:
  ```bash
  adb reverse tcp:3000 tcp:3000
  ```
- **Physical Android phone over Wi-Fi:**
  Connect your phone and computer to the same Wi-Fi network and use your computer's LAN IP:
  ```env
  EXPO_PUBLIC_API_URL=http://<YOUR_COMPUTER_LAN_IP>:3000/api/v1
  ```
- **Android Emulator:**
  ```env
  EXPO_PUBLIC_API_URL=http://10.0.2.2:3000/api/v1
  ```

### Notes on Backend & Google Sign-In in Development

- **Previewing the UI without a backend:** In development builds (`__DEV__`), missing `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` logs a warning instead of crashing at startup, and screens with local mock data (such as the home feed) can still be explored without a running backend. Full authentication and live API features require the backend server.
- **Google Sign-In setup:** `GoogleLoginScreen` uses `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` (falling back to `EXPO_PUBLIC_GOOGLE_CLIENT_ID`). For Google Sign-In to succeed in debug builds on Android, your Google Cloud Console project must also have an Android OAuth client configured with the SHA-1 fingerprint of `mobile/android/app/debug.keystore`.

---

## 5. Build and Run Native Android

### Option A: Physical Android Phone (Default `arm64-v8a`)

1. Connect your Android phone via USB with **USB Debugging** enabled.
2. Confirm `adb` recognizes your device:
   ```bash
   adb devices
   ```
3. Build, install, and launch the native Android app (this also starts Metro):
   ```bash
   npx expo run:android
   ```
   *(Or `npm run android`.)*
4. If connecting to a backend running on your computer's `localhost:3000` over USB, run:
   ```bash
   adb reverse tcp:3000 tcp:3000
   ```

### Option B: Android Emulator (`x86_64`)

[`mobile/android/gradle.properties`](./android/gradle.properties) defaults `reactNativeArchitectures=arm64-v8a` for faster physical-device builds. If you are using an `x86_64` Android emulator, pass the architecture override when building:

```bash
ORG_GRADLE_PROJECT_reactNativeArchitectures=x86_64 npx expo run:android
```

### Subsequent Runs (JS-Only Changes)

Once the native Android app is already installed on your device/emulator and no native dependencies (`package.json`, `app.json`, or `android/`) have changed, you only need to start Metro:

```bash
npm start
```

If you need to clear the bundler cache:

```bash
npx expo start --clear
```

*(Note: Currently only `mobile/android/` is tracked in this repository; iOS native builds require macOS and Xcode via `npx expo run:ios`.)*

---

## 6. Optional: Building a Shareable Debug-Signed Release APK

If you want to send someone an APK that runs without Metro (bundling JS inside the APK):

1. Set a production HTTPS API URL and Google Web Client ID in `mobile/.env` — release builds (`!__DEV__` in [`src/config/env.ts`](./src/config/env.ts) and [`GoogleLoginScreen.tsx`](./src/features/auth/screens/GoogleLoginScreen.tsx)) enforce `https://` for `EXPO_PUBLIC_API_URL` and require `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID`.
2. Build the release APK with Gradle (`android/app/build.gradle` currently uses `signingConfigs.debug` for release builds):
   ```bash
   cd android
   ./gradlew assembleRelease
   ```

---

## 7. Verification Checks

Run these checks inside `mobile/` after making changes:

```bash
npx tsc --noEmit
npm run lint
npx expo export --platform android
```
