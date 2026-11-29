# TemariCom Workspace Instructions

## Interaction & File Modification Rules (MANDATORY)

- **Questions are read-only:** When the user asks *why*, *how*, *what*, or requests an explanation, analysis, debugging check, or review, **do NOT modify, create, or delete any files**. Only inspect and answer.
- **Edit only on explicit instruction:** Only modify files when the user explicitly tells you to act (for example: *implement*, *fix*, *add*, *update*, *change*, *refactor*, *create*, *remove*, or *move*).
- If it is unclear whether the user wants an explanation or a code change, answer first and ask before editing.

## Monorepo Layout & Scoped Instructions

- `backend/` — Go + Fiber + PostgreSQL (`pgx`) API server.
  - Before reading or editing backend code, read and follow `backend/AGENTS.md`.
- `mobile/` — React Native + Expo + TypeScript + NativeWind mobile app.
  - Before reading or editing mobile code, read and follow `mobile/AGENTS.md`.
- `docs/` — Architecture and feature specs (for example, `docs/authentication-flow/README.md`).

## Shared Cross-Stack Baseline

- don't read .env files, secrets, tokens, keys, or personal data.
- Don't read or edit files outside of your assigned stack (`backend/` or `mobile/`) unless explicitly instructed.
- Never commit `.env` files, secrets, tokens, keys, or personal data.
- Keep API contracts, request/response DTOs, and auth semantics aligned between `backend/` and `mobile/`. Do not silently break shared endpoints or schemas without stating the impact.
- Never run destructive commands, reset databases, drop data, or run unrequested production changes without explicit authorization.
