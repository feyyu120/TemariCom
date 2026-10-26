# TeMARICOM Mobile Client

[![React Native](https://img.shields.io/badge/React%20Native-0.88-61DAFB?style=flat&logo=react)](https://reactnative.dev)
[![Expo](https://img.shields.io/badge/Expo-SDK%2058-000020?style=flat&logo=expo)](https://expo.dev)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.x-3178C6?style=flat&logo=typescript)](https://www.typescriptlang.org)
[![NativeWind](https://img.shields.io/badge/Tailwind-NativeWind%20v4-38B2AC?style=flat&logo=tailwindcss)](https://www.nativewind.dev)

The mobile frontend for **TeMARICOM** is built with **React Native (Expo SDK 58)** using TypeScript, file-based routing via **Expo Router**, utility-first styling with **NativeWind (Tailwind CSS)**, and server state management powered by **TanStack Query (React Query)**.

---

## Architecture & Directory Structure

The mobile project follows a feature-driven modular structure:

```
mobile/src/
├── app/                              # Expo Router file-based routes
│   ├── (tabs)/                       # Bottom Tab Navigation
│   │   ├── index.tsx                 # Home Feed (Posts, resources, announcements)
│   │   ├── learn.tsx                 # Learning Materials directory & search
│   │   ├── create.tsx                # Post Creation & Media Upload
│   │   ├── campus.tsx                # Campus Directory, services & places
│   │   ├── chat.tsx                  # Student Direct Messaging
│   │   ├── lostfound.tsx             # Lost & Found items screen
│   │   ├── marketplace.tsx           # Student marketplace screen
│   │   └── _layout.tsx               # Bottom tab bar styling and icons
│   ├── tutor.tsx                     # Tutor search & detail modal screen
│   └── _layout.tsx                   # Root stack navigation, auth & query providers
├── components/                       # Shared reusable UI elements
│   ├── common/                       # UserAvatar, Skeletons, VerificationBadge
│   └── navigation/                   # TopBar header and SideBar drawer
├── features/                         # Feature domain modules
│   ├── auth/                         # Login, Register, OTP screens & services
│   ├── home/                         # FeedPostCard, TikTokCommentsModal, carousels
│   ├── learning/                     # Category pills, MaterialCard, upload modals
│   ├── lostfound/                    # ItemDetailModal, PostItemModal, card
│   ├── profiles/                     # ProfileHeader, EditProfileModal, follow hooks
│   └── tutor/                        # TutorCard, BookTutorModal, ApplyTutorModal
├── services/
│   ├── api/                          # ApiClient (Fetch wrapper), Endpoints, TokenStorage
│   └── storage/                      # ImageUploadService (presigned PUT & XHR streaming)
├── store/                            # Global auth & theme contexts
└── theme/                            # Color tokens, typography, dark/light theme
```

---

## Getting Started

### 1. Prerequisites
- **Node.js**: Version 18.x or 20.x+
- **Expo Go App**: Installed on your physical Android or iOS device from Google Play or Apple App Store.

### 2. Installation
```bash
cd mobile
npm install
```

### 3. Environment Configuration
Create or edit `.env` in the `mobile/` directory:

```env
# Physical device on the same local Wi-Fi:
EXPO_PUBLIC_API_URL=http://<YOUR_COMPUTER_LOCAL_IP>:3000/api/v1

# Android Emulator:
# EXPO_PUBLIC_API_URL=http://10.0.2.2:3000/api/v1

# iOS Simulator:
# EXPO_PUBLIC_API_URL=http://localhost:3000/api/v1
```

> **Important**: When running on a physical phone using Expo Go, your computer and phone must be on the same local Wi-Fi network. Find your computer's local IP address (e.g. `ipconfig` on Windows or `ifconfig` on macOS/Linux) and use it in `EXPO_PUBLIC_API_URL`.

### 4. Running the App
```bash
# Start Expo development server:
npx expo start

# Clear cache if experiencing stale bundles:
npx expo start -c
```

Scan the terminal's QR code using:
- **Android**: Scan inside the Expo Go app.
- **iOS**: Scan using the default Camera app (opens in Expo Go).

---

## Screen Highlights & Feature Flows

### Home Feed (`(tabs)/index.tsx`)
- Displays real student posts, academic notes, summaries, and lecture slides.
- **Comments Modal**: Smooth bottom-sheet discussion modal powered by `KeyboardAvoidingView` so mobile keyboards on physical devices never overlap the input field.
- **Instant Actions**: Like counter updates, bookmarking, and 1-click user following.

### Post Creation (`(tabs)/create.tsx`)
- Toggle between **Posts** (with files, photos, or videos) and **Notes** (quick text posts).
- Supports document selection (`DocumentPicker`) and gallery media selection (`ImagePicker`).
- Uploads directly to Cloudflare R2 using presigned URLs with automatic direct streaming fallback.

### Learning Center (`(tabs)/learn.tsx`)
- Search by subject keyword or query string.
- Filter by study level (Freshman, Sophomore, Junior, Senior) and category (Lecture Notes, Past Exams, Textbooks, Summaries).
- Read or preview materials directly.

### Campus Guide (`(tabs)/campus.tsx`)
- Browse campus facilities, department directories, and library services.

### Direct Messaging (`(tabs)/chat.tsx`)
- 1-on-1 conversations with unread badge indicators and direct message modals.

---

## Code Quality & Verification

Check TypeScript types across all screens and components:
```bash
npx tsc --noEmit
```

Run ESLint:
```bash
npm run lint
```
