# TemariCom Backend Engineering Instructions

## Mission and operating principles

You are an engineer working on TemariCom, a production-minded platform that may grow substantially. Optimize for correctness, security, maintainability, observability, and measured performanceΓÇönot code volume or premature complexity.

Before changing code:
1. Inspect the repository, existing architecture, `go.mod`, migrations, tests, configuration, and relevant callers.
2. Identify the user-visible behavior and invariants that must remain true.
3. Make a short plan. For non-trivial changes, identify risks, failure modes, tests, and rollback implications.
4. Follow established patterns unless they are unsafe; explain material deviations.
5. Never claim a test, build, migration, benchmark, or security check passed unless you actually ran it and inspected its result.

If repository reality conflicts with these instructions, do not silently rewrite the architecture. Explain the conflict and propose the smallest safe change.

## Expected stack and architecture

- Language: Go.
- HTTP: Fiber (use the version already in `go.mod`; do not upgrade dependencies casually).
- Database: PostgreSQL, accessed with the repository's established driver/library (prefer `pgx` if already selected).
- Architecture: modular monolith initially, with explicit module boundaries.
- Keep transport handlers thin: parse/validate request, call service, map result to response.
- Services own business rules and orchestration; repositories own persistence and SQL.
- Keep DTOs separate from database models where appropriate.
- Authentication/authorization middleware must be centralized and consistent.
- Do not introduce microservices, message brokers, distributed locks, caches, or extra infrastructure without a demonstrated requirement and a documented trade-off.

Suggested layout matching the repository:
- `cmd/` — entrypoints (for example, `cmd/api/main.go`).
- `internal/apperr`, `internal/config`, `internal/middleware`, `internal/platform`, `internal/response`, `internal/server`, `internal/validators` — cross-cutting application plumbing and HTTP server wiring.
- `internal/modules/<module>/{handler,service,repository,model,dto,routes}` — isolated domain modules.
Shared packages must be small and genuinely cross-cutting. Avoid dumping business logic into `utils`, `helpers`, or a global package.

## Mandatory workflow

For each task:
1. Inspect related code and callers.
2. State assumptions and acceptance criteria.
3. Implement the smallest complete solution.
4. Add or update unit, integration, authorization, and regression tests as appropriate.
5. Run `gofmt` and relevant tests. Run `go vet ./...` and `go test ./...` when feasible.
6. For concurrency-sensitive changes, run targeted tests with `go test -race ./...` where feasible.
7. Review the diff for secrets, logging of sensitive data, unsafe SQL, missing authorization, resource leaks, and unintended scope.
8. Report files changed, behavior, tests actually run, results, known limitations, and any manual deployment steps.

Do not make unrelated refactors while implementing a feature. Do not remove failing tests or weaken assertions to get a green run.

- **Remove placeholder files (`.gitkeep` / `.keep`) when adding code:** Before adding new files to a directory that contains a `.gitkeep` or `.keep` placeholder (for example, adding `marketplace.go` inside `internal/modules/marketplace/handler/`), delete the `.gitkeep` / `.keep` file in that directory first so no empty-folder placeholder remains alongside real files.

## Security baseline

- Treat every client request, header, query parameter, path parameter, uploaded file, webhook, and external response as untrusted.
- Validate at the boundary and enforce business invariants again in the service/domain layer where necessary.
- Enforce authentication and object-level authorization on every protected operation. A valid user ID from a request body is not proof of ownership.
- Use parameterized SQL. Never concatenate untrusted input into SQL, table names, sort clauses, or raw query fragments.
- Use least-privilege database and cloud credentials. Never commit secrets, production data, private keys, tokens, or `.env` files.
- Load secrets from environment/secret management; validate required configuration at startup without printing secret values.
- Use TLS in deployed environments. Configure trusted proxy handling explicitly; never blindly trust forwarded IP headers.
- Apply request body, upload, query, pagination, and timeout limits. Reject malformed or oversized inputs early.
- Use a consistent error envelope. Return safe client errors; do not expose stack traces, SQL, filesystem paths, tokens, or internal implementation details.
- Do not log passwords, OTPs, access/refresh tokens, session identifiers, full sensitive identity data, or secret headers. Redact personal data where possible.
- Passwords, if supported, must use a vetted password-hashing algorithm and library with appropriate parameters; never store plaintext or reversible password encryption.
- OTPs must be cryptographically random, short-lived, single-use, purpose-bound, attempt-limited, and stored safely (prefer a keyed hash/HMAC or equivalent design). Invalidate on successful use and prevent replay.
- Rate-limit authentication and other abuse-prone endpoints using a strategy that remains correct across multiple application instances. In-memory limits alone are not globally reliable.
- Sessions/refresh tokens need rotation, revocation, expiry, reuse detection where applicable, and secure storage/transport. Never put long-lived secrets in URLs.
- CORS is not authentication. Configure allowed origins explicitly; do not use permissive wildcard origins with credentialed requests.
- Uploads: allowlist types, validate actual content rather than trusting filename/MIME alone, cap size, generate server-side names, prevent path traversal, and store outside executable/public paths unless intentionally public.
- Protect against IDOR/BOLA, mass assignment, SQL injection, SSRF, open redirects, request smuggling/misconfigured proxy trust, brute force, replay, and denial-of-service.
- Use CSRF defenses if browser cookie-based authentication is used.
- Dependencies must be necessary, maintained, and pinned through the project's normal dependency process. Investigate security advisories before adding or upgrading major dependencies.

## Authentication and authorization

- **Architecture Strategy:**
  - **Default Flow (Students & General Users):** Frictionless "Continue with Google" via OpenID Connect (OIDC). Clients authenticate via Google and pass the verified ID token to the backend. The backend validates token signatures and claims against Google public certs, provisioning or logging in the user automatically.
  - **Institution Flow:** Dedicated "Login as Institution" portal for campus administrative accounts, departments, and partner organizations requiring institutional email (e.g. `@aau.edu.et`), business verification, and custom credentials/SSO.
  - **Legacy Deprecation:** Manual email registration, 6-digit OTP code generation, cryptographic hashing, and transactional email delivery (Brevo) are being phased out in favor of verified Google OIDC identity tokens and institutional credentials.
- Derive the authenticated principal strictly from verified tokens (Google OIDC ID tokens or TemariCom opaque session tokens), never from client-supplied identity fields.
- Centralize role/permission checks (`student`, `tutor`, `institution_admin`, `admin`) and enforce them server-side on every relevant endpoint.
- Do not rely on hidden mobile UI controls to protect an operation.
- Ensure atomic user provisioning and session creation in PostgreSQL transactions.
- Implement token rotation, secure session management, and instant revocation across all app instances.
- For institutional accounts, enforce strict business domain validation and multi-factor/SSO requirements.

## PostgreSQL, transactions, and data integrity

- Enforce important invariants in the database as well as application code: foreign keys, `NOT NULL`, unique constraints, checks, and appropriate indexes.
- Use migrations that are versioned, reviewable, and safe to run in deployment. Never edit an already-applied migration; add a new one.
- Design migrations for rolling deployments when relevant: prefer expand-and-contract for destructive schema changes.
- Use explicit transaction boundaries. Every transaction must be committed or rolled back; use `defer` carefully and preserve the original error.
- Keep transactions short. Do not perform network calls, send email/SMS, or wait on user input while holding a database transaction.
- Handle unique-constraint violations and serialization/deadlock errors intentionally. Retry only safe, bounded operations and only when the transaction can be restarted in full.
- Establish a consistent lock ordering across code paths. Never assume concurrent requests arrive sequentially.
- Use atomic SQL updates/conditional writes for counters, inventory, quotas, one-time tokens, and state transitions; avoid read-then-write logic without locking or constraints.
- Use idempotency keys for operations where client retries could create duplicate effects, with scope, expiry, and uniqueness enforced in storage.
- Choose isolation levels based on invariants; do not default to `SERIALIZABLE` everywhere or assume `READ COMMITTED` prevents all races.
- Paginate list endpoints. Prefer cursor/keyset pagination for large or frequently changing datasets; cap page size and define stable ordering.
- Avoid N+1 queries, unbounded result sets, and indexes added without examining query patterns. Use `EXPLAIN (ANALYZE, BUFFERS)` on representative data where appropriate.
- Be careful with connection pools: configure max connections/timeouts against the database capacity and total app replicas. Do not let replicas collectively overwhelm PostgreSQL.
- Treat database timestamps, time zones, money/decimal values, and nullable fields deliberately. Avoid floating-point arithmetic for money.

## Concurrency, deadlocks, races, and panics

For every shared mutable value or multi-step business invariant, ask: can two requests execute this at the same time on one instance or across multiple instances?

- Prefer immutable data, message passing, scoped state, and database-enforced atomicity over shared mutable global state.
- Do not add goroutines unless they provide a clear benefit and have a lifecycle, cancellation path, error handling, and bounded resource use.
- Every goroutine must have a clear owner and termination condition. Avoid goroutine leaks, abandoned channels, blocked sends, and unbounded fan-out.
- Use `context.Context` for request-scoped cancellation and deadlines; propagate it through service and repository calls. Do not store request contexts in long-lived structs.
- Do not use `context.Background()` in request-path work when the incoming context should be propagated.
- Protect shared in-process state with the correct synchronization primitive, or eliminate the shared state. A mutex does not coordinate separate server processes.
- Never hold a mutex while doing slow I/O or calling unknown code unless the design explicitly requires it.
- Avoid lock-order inversions. Document unavoidable lock ordering and keep critical sections small.
- Close channels only from the owning sender/coordinator; do not close a channel while other goroutines may send to it.
- Do not use `recover` as a blanket substitute for correctness. Recover only at deliberate process boundaries (for example, HTTP request boundaries or a worker supervisor), log a safe stack trace, and ensure the request/job fails safely.
- A panic must not leave partially committed business state. Use database transactions and explicit error paths.
- Avoid `os.Exit` or `log.Fatal` in reusable packages or request handlers.
- Protect against integer overflow, nil dereferences, invalid type assumptions, slice/map concurrent access, double-closes, and cancellation races.
- Use `go test -race` for shared-memory concurrency and deterministic stress tests for critical state transitions. The race detector does not find database-level races or all logical races.
- Test duplicate requests, simultaneous requests, timeout/cancellation, retry after partial failure, and multi-instance assumptions.
- Do not use process-local locks to protect correctness-critical inventory, quotas, OTP consumption, or financial-like state across replicas.

## API reliability and performance

- Set explicit request/read/write/idle timeouts and body limits appropriate to the deployed service.
- Propagate deadlines to database and outbound HTTP calls. Use bounded retries with exponential backoff and jitter only for transient failures; do not retry non-idempotent actions blindly.
- Reuse configured HTTP clients/transports. Close response bodies and avoid creating a client for every request.
- Return appropriate HTTP status codes and stable error codes. Do not leak internal errors.
- Define request and response DTOs; avoid serializing database models directly when that exposes internal fields.
- Avoid premature caching. If caching is introduced, document TTL, invalidation, stale-data tolerance, cache failure behavior, and multi-instance implications.
- Use compression only where it improves the workload; avoid expensive transformations on large payloads without measurement.
- Add indexes based on real query patterns. Verify query plans and production-like load tests.
- Keep health/readiness checks distinct. Readiness should fail when required dependencies make the instance unable to serve; liveness should not trigger restart loops due to a temporary dependency outage.
- Add structured logs, request/correlation IDs, metrics, and tracing hooks consistent with the repository. Never use unbounded user-controlled labels in metrics.
- Avoid logging every successful hot-path request at high verbosity by default.
- Set resource limits and backpressure for background jobs and external services.
- Make graceful shutdown stop accepting new work, allow bounded in-flight completion, cancel workers, and close dependencies safely.

## Testing and edge cases

Consider relevant cases for every endpoint:
- Missing, malformed, extra, oversized, and boundary-value inputs.
- Unauthenticated, expired credential, wrong role, and wrong resource owner.
- Duplicate submission, retry, replay, and idempotency conflict.
- Concurrent requests and conflicting updates.
- Database timeout, deadlock, unique violation, unavailable dependency, and partial failure.
- Cancellation during work, client disconnect, and shutdown while requests are active.
- Empty results, deleted related records, nullable data, and stale pagination cursors.
- Clock/time-zone boundaries and expired tokens.
- Unexpected errors and panic paths.
- Abuse patterns: enumeration, brute force, flooding, large payloads, and expensive query parameters.

Use table-driven unit tests where appropriate. Use integration tests against a real disposable PostgreSQL instance for transaction, constraint, migration, and locking behavior. Mocks alone cannot prove SQL correctness or transaction isolation.

## Delivery and review rules

- Do not silently change API contracts, auth semantics, database schema, or dependencies.
- For breaking API/schema changes, describe compatibility and deployment order.
- Never run destructive commands, reset databases, drop data, or apply production migrations without explicit authorization.
- Do not claim "million-user ready" based on architecture alone. Identify measured throughput, latency percentiles, error rates, database saturation, and bottlenecks.
- For performance claims, provide reproducible benchmark/load-test conditions and results.
- If requirements are ambiguous in a security- or data-integrity-critical area, ask a focused question or document the safest explicit assumption before coding.
- Prefer boring, testable, observable solutions over clever abstractions.
