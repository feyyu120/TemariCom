# TeMARICOM Backend API

[![Go](https://img.shields.io/badge/Go-1.24%2B-00ADD8?style=flat&logo=go)](https://golang.org)
[![Fiber](https://img.shields.io/badge/Fiber-v3-00ACD7?style=flat)](https://gofiber.io)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-15%2B-4169E1?style=flat&logo=postgresql)](https://www.postgresql.org)
[![Cloudflare R2](https://img.shields.io/badge/Storage-Cloudflare%20R2-F38020?style=flat&logo=cloudflare)](https://developers.cloudflare.com/r2/)

The backend for **TeMARICOM** is built as a high-performance **modular monolith** in **Go** using the **Fiber v3** web framework, `pgx/v5` connection pool for PostgreSQL, and Cloudflare R2 for S3-compatible cloud object storage.

---

## Architecture & Design Patterns

The backend follows clean layered architecture within each feature domain:
```
backend/internal/<module>/
├── dto/            # Request payloads & response transfer objects with struct validation tags
├── handler/        # Fiber HTTP route handlers (HTTP binding, validation, status codes)
├── model/          # Database domain entities matching PostgreSQL schemas
├── repository/     # Data access layer using pgxpool with raw, optimized SQL queries
├── service/        # Business logic, authorization rules, and external integrations
└── routes.go       # Route mounting under /api/v1/<module>
```

### Key Principles
1. **No Circular Dependencies**: Internal packages communicate through typed interfaces.
2. **Explicit SQL Migrations**: Database schemas are controlled via versioned up/down SQL files in `migrations/`.
3. **Secure File Storage**: Files are not stored on the application server. The backend creates signed presigned PUT URLs for direct client-to-R2 streaming with a multipart streaming fallback.
4. **Validation Pipeline**: Incoming request bodies are validated using `go-playground/validator/v10` before reaching business logic.

---

## Environment Configuration

Create a `.env` file in `backend/` with the following variables:

```env
# Server Port (default: 3000)
PORT=3000

# PostgreSQL Connection String (Neon or Local Postgres)
DB_URL=postgresql://username:password@localhost:5432/temaricom?sslmode=disable

# Email Verification (Brevo / Sendinblue REST API)
BREVO_API_KEY=xkeysib-...
BREVO_SENDER_EMAIL=contact@temaricom.com
BREVO_SENDER_NAME=TemariCom

# Cloudflare R2 Object Storage
R2_ACCOUNT_ID=0ef35f1bfe659a11c41d5c0efe4cbaef
R2_ACCESS_KEY=1e98e9f160def1bf090e98382a3a20e4
R2_SECRET_KEY=07a0f40fb0a17aa7b9a5cbe277959eac15644a58dc959bc73608bbfdfdee2fd6
R2_BUCKET_NAME=temaricom
R2_PUBLIC_DOMAIN=https://pub-58c15ad5adaf4bdb8b12de6db6249645.r2.dev
```

> **Developer Tip**: If `BREVO_API_KEY` is empty, registration continues normally and the 6-digit verification code is logged to the terminal console.

---

## Database Migrations

Database tables are created using SQL migration scripts in `backend/migrations/`:

| Migration | Purpose | Key Tables |
| :--- | :--- | :--- |
| `001_auth_module` | User accounts, credentials, sessions, OTP codes | `users`, `user_sessions`, `verification_codes` |
| `002_profile_module` | Student academic profile | `student_profiles` |
| `003_chat_module` | Conversations & 1-on-1 messages | `conversations`, `conversation_participants`, `messages` |
| `004_lostfound_module` | Campus lost & found item reports | `lost_found_items` |
| `005_chat_concurrency` | Concurrency indexes & message ordering | Performance tuning on `messages` |
| `006_institution_module`| Universities, campus locations & departments | `institutions`, `departments`, `campus_places` |
| `007_learning_module` | Educational resources, documents, media | `learning_materials`, `material_likes`, `material_bookmarks` |
| `008_tutor_module` | Peer tutor profiles and bookings | `tutor_profiles`, `tutor_bookings` |
| `009_learning_comments`| Discussion comments & reply hierarchy | `learning_comments`, `learning_comment_likes`, triggers |
| `010_student_profiles` | Academic department & university linking | Foreign key enhancements |
| `011_user_follows` | Peer follower network | `user_follows`, triggers for follower counts |

To apply migrations manually:
```bash
psql "$DB_URL" -f migrations/001_auth_module.up.sql
psql "$DB_URL" -f migrations/002_profile_module.up.sql
# ... continue through 011
```

---

## Running the Server

### Development Mode with Air (Recommended)
```bash
# Install Air if not already installed:
go install github.com/air-verse/air@latest

# Start with automatic rebuild on file change:
air
```

### Standard Go Run
```bash
go run cmd/api/main.go
```

The server listens on `http://localhost:3000`.

---

## API Routes & Endpoints

All endpoints are grouped under `/api/v1`.

### 1. Health Checks
- `GET /api/v1/learning/health` - Module health status
- `GET /api/v1/lost-found/health` - Lost & found module health

### 2. Authentication (`/api/v1/auth`)
- `POST /register` - Register new student (sends 6-digit email code)
- `POST /verify-code` - Verify email OTP and activate account
- `POST /login` - Password authentication (returns session token)
- `POST /logout` - Revoke current session token
- `POST /resend-code` - Resend verification code

### 3. Student Profile (`/api/v1/profile`)
- `GET /me` - Get caller's full academic profile
- `PATCH /me` - Update profile (bio, department, study level)
- `GET /users/:id` - View public profile of a student
- `POST /avatar/presign` - Generate presigned R2 upload URL for avatar photo
- `POST /avatar/upload` - Direct multipart avatar upload
- `POST /users/:id/follow` - Follow or unfollow a student

### 4. Learning Materials & Posts (`/api/v1/learning`)
- `GET /materials` - List & filter materials (`post_type`, `material_category`, `subject`, `query`, `page`, `limit`)
- `GET /materials/:id` - Get detail of a specific post
- `POST /materials` - Create a post or learning material
- `PATCH /materials/:id` - Update material (author only)
- `DELETE /materials/:id` - Delete material (author only)
- `POST /upload-url` - Generate presigned R2 PUT URL for files (PDF, image, video)
- `POST /upload` - Direct multipart streaming upload to R2
- `POST /materials/:id/like` - Toggle like on post
- `POST /materials/:id/bookmark` - Toggle bookmark on post
- `GET /materials/:id/comments` - List comments & replies
- `POST /materials/:id/comments` - Post comment or reply
- `POST /comments/:id/like` - Toggle like on comment
- `GET /subjects` - List popular subjects

### 5. Campus & Institution (`/api/v1/institutions`)
- `GET /` - List universities & colleges
- `GET /:id` - Get university details & departments
- `GET /:id/places` - Campus facilities, libraries, offices

### 6. Lost & Found (`/api/v1/lost-found`)
- `GET /items` - List active lost & found items
- `GET /items/:id` - Item detail
- `POST /items` - Report a lost or found item
- `POST /upload-url` - Presigned upload URL for item photos

### 7. Chat (`/api/v1/chat`)
- `GET /conversations` - List conversations for caller
- `GET /conversations/:id/messages` - Get conversation history
- `POST /conversations/:id/messages` - Send a message

### 8. Tutors (`/api/v1/tutors`)
- `GET /` - Browse tutors by department or subject
- `GET /:id` - Get tutor profile
- `POST /bookings` - Submit tutoring session request
- `POST /apply` - Submit peer tutor application

---

## Running Automated Tests

Run all unit and integration tests across the backend:
```bash
go test -v ./...
```

Run tests for specific packages:
```bash
go test -v ./internal/learning/service
go test -v ./internal/chat/service
```

