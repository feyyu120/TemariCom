# TEMARICOM

[![Go Version](https://img.shields.io/badge/Go-1.24%2B-00ADD8?style=flat&logo=go)](https://golang.org)
[![React Native](https://img.shields.io/badge/React%20Native-0.88-61DAFB?style=flat&logo=react)](https://reactnative.dev)
[![Expo](https://img.shields.io/badge/Expo-SDK%2058-000020?style=flat&logo=expo)](https://expo.dev)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-15%2B-4169E1?style=flat&logo=postgresql)](https://www.postgresql.org)
[![Gin](https://img.shields.io/badge/Gin-v1.12-00ADD8?style=flat&logo=https%3A%2F%2Fraw.githubusercontent.com%2Fgin-gonic%2Flogo%2Fmaster%2Fcolor.svg)](https://gin-gonic.com)

**TEMARICOM** is a mobile-first student and campus services platform designed to unify university services into a single, cohesive application. It reduces the fragmentation of campus-related services, educational resources, peer-to-peer assistance, student marketplaces, and academic opportunities.

The project is structured as a **modular monolith** with a high-performance **Go (Gin)** backend REST API, a **React Native (Expo SDK 58)** cross-platform mobile client, and a **PostgreSQL** database with Cloudflare R2 object storage.

---

## Table of Contents

1. [Features & Modules Overview](#features--modules-overview)
2. [Technology Stack](#technology-stack)
3. [Architecture Overview](#architecture-overview)
4. [How to Check & Run the Application](#how-to-check--run-the-application)
   - [Prerequisites](#prerequisites)
   - [1. Backend Setup & Startup](#1-backend-setup--startup)
   - [2. Database Migrations](#2-database-migrations)
   - [3. Mobile Setup & Startup (Native Android Build)](#3-mobile-setup--startup-native-android-build)
   - [Testing on Physical Device vs Simulator](#testing-on-physical-device-vs-simulator)
5. [Implementation Status](#implementation-status)
6. [API Endpoints Reference](#api-endpoints-reference)
7. [Environment Configuration Reference](#environment-configuration-reference)
8. [Project Structure](#project-structure)
9. [Verification & Automated Tests](#verification--automated-tests)

---

## Features & Modules Overview

### 1. Authentication & Profile
- **Google OIDC Sign-In**: Frictionless student sign-in and auto-provisioning via Google OpenID Connect (`POST /api/v1/auth/google`).
- **Opaque Session Authentication**: Secure random session tokens (SHA-256 hashed in PostgreSQL) verified via `Authorization: Bearer` headers.
- **Academic Profiles**: Tracks full name, university/institution, department, study level, bio, and avatar.
- **User Following Network**: Follow/unfollow other students with synchronized follower and following counts.
- **Avatar Uploads**: Direct-to-storage avatar uploads using Cloudflare R2 presigned URLs.

### 2. Posts & Academic Feed (Home Feed)
- **Interactive Student Feed**: Unified post stream for study notes, past exams, resources, and media uploads.
- **Media Upload Pipeline**: Support for PDFs, Word documents, images (JPEG, PNG, HEIC, WEBP), and video with Cloudflare R2 presigned URLs and streaming multipart fallbacks.
- **Discussion & Comments Modal**: Bottom-sheet style discussion modal with dynamic `KeyboardAvoidingView` to prevent keyboard overlap on mobile devices, comment replies, and like tracking.
- **Social Interactions**: Likes, bookmarks, and share tracking with optimistic UI updates.

### 3. Campus & Institution Services
- **Campus Directory**: Campus services, departments, and place listings.
- **Interactive Guide**: Quick access grid for library resources, registrar info, and student support.

### 4. Lost & Found
- **Item Reporting**: Report lost or found campus items with photo attachments.
- **Status Tracking**: Filter items by resolved, lost, or found status with contact links.

### 5. Chat & Messaging
- **1-on-1 Conversations**: Direct student messaging with conversation history.
- **Sync & Unread Tracking**: Local cache with optimistic updates and unread count badges.

### 6. Tutor & Academic Support
- **Tutor Directory**: Browse verified campus peer tutors by subject and department.
- **Booking Modal**: Request 1-on-1 tutoring sessions.
- **Tutor Application**: Submit peer-tutoring credentials.

### 7. Marketplace & Opportunities
- **Marketplace**: Student buying/selling interface (UI implemented, backend stubs ready).
- **Opportunities**: Internship, scholarship, and campus event cards.

---

## Technology Stack

| Layer | Technologies |
| :--- | :--- |
| **Mobile Frontend** | React Native 0.88, Expo SDK 58, Expo Router, TypeScript, NativeWind (Tailwind CSS v3), TanStack Query (React Query), Lucide React Native |
| **Backend REST API** | Go, Gin (`github.com/gin-gonic/gin`), Gorilla WebSocket (`github.com/gorilla/websocket`), `pgx/v5` connection pool, `go-playground/validator/v10` |
| **Database** | PostgreSQL 15+ (Neon Cloud / Local Postgres) with raw SQL migrations |
| **Object Storage** | Cloudflare R2 (S3-compatible API via AWS SDK for Go v2) |
| **Authentication** | Google OpenID Connect (OIDC) + PostgreSQL opaque sessions |
| **Architecture** | Modular Monolith with clean internal domain separation |

---

## Architecture Overview

```
                           +-----------------------------------+
                           |        Mobile Frontend            |
                           |   (React Native / Expo SDK 58)    |
                           +-----------------+-----------------+
                                             |
                                HTTP / REST  | (Bearer Token / JSON)
                                             v
                           +-----------------------------------+
                           |         Go (Gin) Backend          |
                           |        (Port 3000)                |
                           +--------+--------+--------+--------+
                                    |        |        |
         +--------------------------+        |        +--------------------------+
         |                                   |                                   |
         v                                   v                                   v
+-----------------+                 +-----------------+                 +-----------------+
|   PostgreSQL    |                 |  Cloudflare R2  |                 |  Google OAuth2  |
|  (Neon / Local) |                 | (S3-Compatible) |                 | (OIDC / Tokens) |
| Schema Migrations                 | Presigned Uploads                 | Identity Verify
+-----------------+                 +-----------------+                 +-----------------+
```

---

## How to Check & Run the Application

### Prerequisites

Ensure you have the following installed on your machine:
- **Go**: Version 1.23 or 1.24+ ([Download Go](https://go.dev/dl/))
- **Node.js**: Version 18.x or 20.x+ (Recommended: LTS)
- **Git**: For version control
- **Java Development Kit (JDK 17)** *(for Android Gradle builds)*
- **Android Studio & Android SDK** *(for native Android builds — Platform-Tools / `adb`, NDK, and CMake `4.1.2`)*:
  - A physical Android phone (`arm64-v8a`, recommended) with **USB Debugging** enabled, or an Android Emulator
  - *(iOS native builds require macOS and Xcode)*

---

### 1. Backend Setup & Startup

1. Open a terminal and navigate to the backend directory:
   ```bash
   cd backend
   ```

2. Create or verify your `.env` file in `backend/.env`:
   ```env
   PORT=3000
   DB_URL=postgresql://<user>:<password>@<host>/<dbname>?sslmode=require
   
   # Cloudflare R2 Storage (Media & Photos)
   R2_ACCOUNT_ID="your_account_id"
   R2_ACCESS_KEY="your_access_key"
   R2_SECRET_KEY="your_secret_key"
   R2_BUCKET_NAME="temaricom"
   R2_PUBLIC_DOMAIN="https://pub-your-id.r2.dev"

   # Google OIDC Authentication
   GOOGLE_CLIENT_ID="your_web_client_id.apps.googleusercontent.com"
   GOOGLE_CLIENT_SECRET="your_web_client_secret"
   ```

3. Download Go module dependencies:
   ```bash
   go mod download
   ```

4. Run the backend API server:
   ```bash
   # Standard Go run:
   go run cmd/api/main.go

   # Or using Air for live-reload (if installed):
   air
   ```
   The backend will start and output:
   ```
   TemariCom backend starting on port 3000...
   ```

5. Verify backend health:
   ```bash
   curl http://localhost:3000/api/v1/posts/health
   # Response: {"module":"post","status":"ok"}
   ```

---

### 2. Database Migrations

Database schema migrations are located in `backend/migrations/` as numbered SQL scripts (`001` through `009`).

If connecting to a fresh database, apply the migrations in order:
```bash
# Using psql:
psql "$DB_URL" -f migrations/001_auth_module.up.sql
psql "$DB_URL" -f migrations/002_profile_module.up.sql
psql "$DB_URL" -f migrations/003_chat_module.up.sql
psql "$DB_URL" -f migrations/004_lostfound_module.up.sql
psql "$DB_URL" -f migrations/005_institution_module.up.sql
psql "$DB_URL" -f migrations/006_post_module_tables.up.sql
psql "$DB_URL" -f migrations/007_tutor_module.up.sql
psql "$DB_URL" -f migrations/008_notification_module.up.sql
```

---

### 3. Mobile Setup & Startup (Native Android Build)

> **Why Native Android instead of Expo Go?**
> The mobile app uses native modules configured in `mobile/app.json` (`@react-native-google-signin/google-signin`, `react-native-keyboard-controller`, `expo-sqlite`, and `expo-secure-store`) that are not supported in Expo Go. Use a native Android build (`npx expo run:android`).
>
> For a dedicated step-by-step contributor walkthrough (including cloning [`feyyu120/TemariCom`](https://github.com/feyyu120/TemariCom) and Google Sign-In/release APK notes), see [mobile/setup.md](mobile/setup.md).

1. If you have not cloned the repository yet, clone it and enter the `mobile` folder:
   ```bash
   git clone -b home https://github.com/feyyu120/TemariCom.git
   cd TemariCom/mobile
   ```
   *(If you already cloned the repo locally, run `cd mobile` from the repository root.)*

2. Install JavaScript dependencies (`mobile/.npmrc` sets `legacy-peer-deps=true`):
   ```bash
   npm install
   ```

3. Create `mobile/.env` from `.env.example` and configure your API endpoint:
   ```bash
   cp .env.example .env
   ```
   ```env
   # Physical Android device over USB with `adb reverse tcp:3000 tcp:3000` (Recommended):
   EXPO_PUBLIC_API_URL=http://localhost:3000/api/v1

   # Android Emulator:
   EXPO_PUBLIC_API_URL=http://10.0.2.2:3000/api/v1

   # Physical Android device over Wi-Fi (computer's local LAN IP, e.g. 192.168.1.50):
   EXPO_PUBLIC_API_URL=http://<YOUR_LOCAL_IP>:3000/api/v1
   ```

4. Connect your Android phone via USB (with **USB Debugging** enabled) or start an Android emulator, then verify `adb` detects it:
   ```bash
   adb devices
   ```

5. Build and run the native Android app (this compiles the Android dev app and starts Metro):
   ```bash
   npx expo run:android
   ```
   *(Or `npm run android`. Once the native build is installed and native dependencies have not changed, subsequent JS-only runs only need `npm start`.)*

---

### Testing on Physical Device vs Simulator

- **Physical Android Device (`arm64-v8a`, Recommended)**:
  1. Enable **Developer Options** and **USB Debugging** on your Android phone and connect it via USB.
  2. Run `adb devices` to confirm your device is listed.
  3. If connecting to a local backend over USB, keep `EXPO_PUBLIC_API_URL=http://localhost:3000/api/v1` and forward the port:
     ```bash
     adb reverse tcp:3000 tcp:3000
     ```
     *(Alternatively, connect both devices to the same Wi-Fi network and set `EXPO_PUBLIC_API_URL=http://<YOUR_COMPUTER_LAN_IP>:3000/api/v1`.)*
  4. Run `npx expo run:android` from `mobile/`.
- **Android Emulator (`x86_64`)**:
  - `mobile/android/gradle.properties` sets `reactNativeArchitectures=arm64-v8a` for physical devices. When building for an `x86_64` emulator, override the architecture:
    ```bash
    ORG_GRADLE_PROJECT_reactNativeArchitectures=x86_64 npx expo run:android
    ```
  - Set `EXPO_PUBLIC_API_URL=http://10.0.2.2:3000/api/v1` in `mobile/.env`.
- **iOS Simulator (macOS only)**:
  - Native iOS builds require macOS and Xcode (`npx expo run:ios`; `mobile/ios/` is not currently tracked in the repository).

---

## Implementation Status

| Module / Feature | Status | Implementation Details |
| :--- | :---: | :--- |
| **Auth & Registration** | **Completed** | Google OIDC verification, auto-provisioning, SHA-256 hashed opaque session tokens. |
| **Student Profiles** | **Completed** | Full profile CRUD, institution/department linking, avatar upload via Cloudflare R2 presigned URLs. |
| **Followers System** | **Completed** | Bidirectional follow/unfollow with real PostgreSQL triggers and follower counts. |
| **Home Feed & Posts** | **Completed** | Infinite feed of posts, notes, PDFs, images, and videos uploaded to R2; like, bookmark, and share tracking. |
| **Comments & Discussion** | **Completed** | Nested replies, like counters, keyboard avoidance on physical devices. |
| **Lost & Found** | **Completed** | Report lost items with pictures, browse active items, claim items. |
| **Chat & Messaging** | **Completed** | 1-on-1 direct messaging, conversation sync, unread badge counters. |
| **Campus / Institution** | **Completed** | Department directory, campus maps, services catalog. |
| **Tutors** | **Completed** | Peer tutor directory, filter by department, booking modals, tutor application form. |
| **Marketplace** | **Partial** | Full mobile UI implemented; backend endpoints stubbed. |
| **Opportunities** | **Partial** | Opportunity cards with external links implemented in mobile client. |
| **Administration** | **Partial** | Basic moderation endpoints available in backend; admin portal planned. |

---

## API Endpoints Reference

All API routes are prefixed with `/api/v1`.

### Authentication & Profiles
- `POST /api/v1/auth/google` - Verify Google OIDC ID token (or PKCE code) and create opaque session
- `GET  /api/v1/auth/me` - Validate active opaque session and return current user
- `POST /api/v1/auth/logout` - Revoke current opaque session
- `GET  /api/v1/profile/me` - Get current authenticated user profile
- `PATCH /api/v1/profile/me` - Update profile bio, academic department, level
- `POST /api/v1/profile/avatar/presign` - Request presigned R2 upload URL for avatar
- `POST /api/v1/profile/users/:id/follow` - Toggle follow/unfollow a student

### Posts
- `GET  /api/v1/posts` - List & search posts (filters: `post_type`, `category`, `subject`, `query`)
- `GET  /api/v1/posts/:id` - Fetch single post detail
- `POST /api/v1/posts` - Create a new post
- `POST /api/v1/posts/upload-url` - Request presigned Cloudflare R2 upload URL
- `POST /api/v1/posts/upload` - Direct multipart fallback upload
- `POST /api/v1/posts/:id/like` - Toggle like on post
- `POST /api/v1/posts/:id/bookmark` - Toggle bookmark on post
- `GET  /api/v1/posts/:id/comments` - List comments for a post
- `POST /api/v1/posts/:id/comments` - Add comment or reply
- `POST /api/v1/posts/comments/:id/like` - Toggle like on comment

### Campus & Institution
- `GET  /api/v1/institutions` - List supported universities & colleges
- `GET  /api/v1/institutions/:id/places` - Campus facilities and map points

### Lost & Found
- `GET  /api/v1/lost-found/items` - List lost and found items
- `POST /api/v1/lost-found/items` - Post a new lost or found item
- `POST /api/v1/lost-found/upload-url` - Presigned upload for item photos

### Chat
- `GET  /api/v1/chat/conversations` - List active conversations
- `GET  /api/v1/chat/conversations/:id/messages` - Fetch messages in conversation
- `POST /api/v1/chat/conversations/:id/messages` - Send a direct message

---

## Environment Configuration Reference

### Backend (`backend/.env`)

| Variable | Required | Description | Default |
| :--- | :---: | :--- | :--- |
| `PORT` | No | Port on which the Gin HTTP server listens | `3000` |
| `DB_URL` | **Yes** | PostgreSQL connection string | - |
| `GOOGLE_CLIENT_ID` | **Yes** | Google OAuth Web Client ID for ID token `aud` verification | - |
| `GOOGLE_CLIENT_SECRET` | No | Google OAuth Web Client Secret (for PKCE code exchange) | - |
| `R2_ACCOUNT_ID` | **Yes** | Cloudflare account ID for R2 storage | - |
| `R2_ACCESS_KEY` | **Yes** | Cloudflare R2 S3 access key ID | - |
| `R2_SECRET_KEY` | **Yes** | Cloudflare R2 S3 secret access key | - |
| `R2_BUCKET_NAME` | **Yes** | Cloudflare R2 bucket name | `temaricom` |
| `R2_PUBLIC_DOMAIN` | **Yes** | Public CDN base URL for uploaded media | - |

### Mobile (`mobile/.env`)

| Variable | Required | Description | Default |
| :--- | :---: | :--- | :--- |
| `EXPO_PUBLIC_API_URL` | **Yes** | Base REST endpoint for the mobile app | `http://localhost:3000/api/v1` |
| `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` | **Yes** | Google OAuth Web Client ID for native Google Sign-In | - |

---

## Project Structure

```
TemariCom/
├── backend/
│   ├── cmd/
│   │   └── api/
│   │       └── main.go                  # Slim runtime entrypoint (config, pgx, R2, server)
│   ├── internal/
│   │   ├── apperr/                      # Typed application errors and HTTP status mappings
│   │   ├── config/                      # Environment loading & startup validation
│   │   ├── middleware/                  # Rate limiters, request timeouts, central error handler
│   │   ├── modules/                     # Isolated domain modules
│   │   │   ├── auth/                    # Google OIDC authentication and opaque sessions
│   │   │   ├── chat/                    # Messaging, conversations, sync
│   │   │   ├── institution/             # Universities, campus services, departments
│   │   │   ├── lostfound/               # Lost & found item listings and photos
│   │   │   ├── notification/            # Notifications REST API and WebSocket hub
│   │   │   ├── post/                    # Posts, comments, likes, bookmarks, upload
│   │   │   ├── profile/                 # Student academic profile & connections
│   │   │   └── tutor/                   # Peer tutor listings and bookings
│   │   ├── platform/                    # Shared infrastructure drivers & helpers
│   │   │   ├── database/                # pgx connection pool
│   │   │   ├── storage/                 # Cloudflare R2 S3 client & presigning
│   │   │   └── utils/                   # IP, session token, and User-Agent helpers
│   │   ├── response/                    # Standardized JSON success and error envelopes
│   │   ├── server/                      # Gin engine setup, http.Server lifecycle, proxy trust & route wiring
│   │   └── validators/                  # Strict JSON decoding and struct field validation
│   ├── migrations/                      # Versioned PostgreSQL up/down migrations
│   └── scripts/                         # Backend utility and operational scripts
├── mobile/
│   ├── src/
│   │   ├── app/                         # Expo Router screens
│   │   │   ├── (tabs)/                  # Main bottom tabs: Feed, Posts, Create, Campus, Chat
│   │   │   └── _layout.tsx              # Root navigation stack & providers
│   │   ├── components/                  # Shared UI components (TopBar, SideBar, Modals)
│   │   ├── features/                    # Domain-driven feature packages
│   │   │   ├── auth/                    # Google Sign-In screen, auth modal, and FAQ help modal
│   │   │   ├── home/                    # Home feed helpers, search modal & comments modal
│   │   │   ├── lostfound/               # Lost item cards & reporting forms
│   │   │   ├── post/                    # Post feed, category filters, details & video player
│   │   │   ├── profiles/                # Student profile screen & edit modals
│   │   │   └── tutor/                   # Tutor cards & booking modals
│   │   ├── services/                    # ApiClient, TokenStorage, Storage upload
│   │   ├── store/                       # React context & Zustand state stores
│   │   └── theme/                       # Colors, typography, dark/light theme provider
│   ├── app.json                         # Expo app configuration
│   ├── package.json                     # Mobile npm dependencies
│   └── setup.md                         # Native Android mobile setup guide
└── README.md                            # Main project documentation
```

---

## Verification & Automated Tests

### Backend Unit & Integration Tests
Run all Go backend tests:
```bash
cd backend
go test -v ./...
```
To run tests for a specific module:
```bash
cd backend
go test -v ./internal/modules/post/...
go test -v ./internal/modules/chat/...
```

### Mobile Type Check & Linting
Validate TypeScript types and JSX across the entire mobile codebase:
```bash
cd mobile
npx tsc --noEmit
npm run lint
```
