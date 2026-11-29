# TemariCom Authentication Flow Specification

## 1. Overview & Strategy Shift

TemariCom's authentication architecture is migrating to a **mobile-first, friction-free identity system**:

- **Default Student / Regular User Flow:** Direct **"Continue with Google"** via Google OpenID Connect (OIDC).
- **Institution / Enterprise Flow:** Dedicated **"Login as Institution"** portal for campus administrators, departments, or verified organizations.
- **Legacy Phase-Out:** Manual email entry, 6-digit OTP code generation, cryptographic hashing, and transactional email verification (e.g., Brevo) are being deprecated and removed in favor of verified Google OAuth2 / OIDC identity tokens and institutional credentials.

---

## 2. Default Flow: Continue with Google (Students & General Users)

### UX Flow

1. User opens the login/register screen or authentication modal.
2. The primary call-to-action presented is a prominent **"Continue with Google"** button.
3. User taps the button, prompting the native Google Account Chooser.
4. User selects their Google account (e.g. `@gmail.com` or university Google Workspace email).
5. Google issues an OpenID Connect (OIDC) ID token containing verified identity claims (`sub`, `email`, `email_verified`, `name`, `picture`).
6. The mobile app passes the Google ID token to the TemariCom backend API (`POST /api/v1/auth/google`).
7. The backend validates the ID token signature against Google's public certs (`https://www.googleapis.com/oauth2/v3/certs` / Google token info endpoint).
8. **User Provisioning / Login:**
   - If user exists by Google Subject ID or verified email: backend issues an opaque session token (`session_token`, stored as a SHA-256 hash in PostgreSQL) and signs the user in immediately.
   - If user does not exist: backend provisions a new user record with `account_status: 'active'`, role `student`, verified email, avatar, and full name from Google claims.
9. Mobile client stores the session token securely (`expo-secure-store`), transitions to authenticated state, and directs the student to Home / Profile Setup.

### Advantages

- Zero friction: no typing errors, no waiting for verification emails, no spam folder issues.
- Instant authentication with cryptographically verified identity.
- No storage or management of passwords or OTP codes.

---

## 3. Secondary Flow: Login as Institution

### Purpose

Institutions (universities, colleges, faculties, student unions, and campus business partners) have distinct operational needs that require higher verification standards than standard students.

### UX & Interface Rules

- Located beneath the primary Google button as a subtle secondary link: _"Login as Institution"_ or _"Are you an institution or partner? Sign in here"_.
- Clicking this opens the **Institution Portal**:
  - Requires explicit institutional credentials (institutional/business email e.g. `admin@aau.edu.et`, official organization name, domain, password/SSO credentials).
  - Subject to admin approval, domain matching, or institutional verification tiers.
- Does not pollute or add friction to the primary consumer/student onboarding experience.

---

## 4. Architecture & Verification Contract

```
+---------------------------------------------------------------------------------------+
|                                    MOBILE CLIENT                                      |
|                                                                                       |
|  [ Screen: AuthModal / Login ]                                                        |
|  +---------------------------------------------------------------------------------+  |
|  |                                                                                 |  |
|  |     [ G ]  Continue with Google  (Primary CTA)                                  |  |
|  |                                                                                 |  |
|  |     --------------------------- OR ---------------------------                  |  |
|  |                                                                                 |  |
|  |     [  Login as Institution ->  ]  (Secondary Link)                             |  |
|  +---------------------------------------------------------------------------------+  |
+-------------------------------------------+-------------------------------------------+
                                            |
                         (1) Google OIDC    | (2) Institutional Credentials
                             ID Token       |     (Business Email / Enterprise SSO)
                                            v
+---------------------------------------------------------------------------------------+
|                                  BACKEND API (Go)                                     |
|                                                                                       |
|  Endpoints:                                                                           |
|  - POST /api/v1/auth/google           -> Verifies Google OIDC token, issues session   |
|  - POST /api/v1/auth/institution/login-> Validates institutional accounts & roles     |
|                                                                                       |
|  Internal Services:                                                                   |
|  - GoogleAuthService: verifies aud, iss, exp, email_verified against Google certs     |
|  - User/Profile Repo: maps Google sub / email to User record                          |
|  - SessionRepo: creates & revokes opaque SHA-256 hashed session tokens in PostgreSQL  |
+---------------------------------------------------------------------------------------+
```

---

## 5. Migration & Deprecation Roadmap

1. **Phase 1 (Documentation & Spec):** Update `AGENTS.md` (root, backend, mobile) and establish architecture documents.
2. **Phase 2 (Backend Google OIDC Endpoint):** Implement `POST /api/v1/auth/google` to accept and verify Google ID tokens via Google API client.
3. **Phase 3 (Mobile Google Sign-In Integration):** Configure Expo Google Sign-In (`@react-native-google-signin/google-signin` or `expo-auth-session/providers/google`).
4. **Phase 4 (Institution Flow):** Define schemas, role permissions (`institution_admin`, `faculty`), and institution login endpoints.
5. **Phase 5 (Legacy Cleanup):** Deprecate and remove legacy OTP verification tables, routes, Brevo transactional email dependencies, and manual registration fields.
