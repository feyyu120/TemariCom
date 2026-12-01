# TemariCom Mobile Engineering Instructions

## Mission

Build TemariCom as a reliable, secure, accessible React Native mobile app using Expo and TypeScript. The app may eventually serve a large user base, including users on low-cost Android devices and unreliable mobile networks. Optimize for correctness, responsiveness, low memory/network use, accessibility, and maintainable feature boundaries.

Do not equate scale with adding complexity. Measure before optimizing and keep the app usable on modest devices and poor connections.

## Before changing code

1. Inspect the current project structure, `package.json`, lockfile, Expo SDK, navigation, API client, state management, tests, and existing design tokens.
2. Follow the libraries and patterns already installed. Do not replace navigation, state, styling, or networking libraries without a concrete reason and an explicit explanation.
3. Identify loading, success, empty, offline, error, retry, and permission-denied states before implementing a screen or flow.
4. Keep the change focused; do not refactor unrelated screens.
5. Run the available typecheck, lint, tests, and Expo/build checks where feasible. Report exactly what ran and what did not.

## Core Rules for AI Agents (MANDATORY)

Every AI agent working on the mobile codebase MUST adhere to these three rules without exception:

1. **Don't use classes (Functional Components Only)**
   - Never use class-based components or OOP classes for UI or component state.
   - Write standard React functional components with hooks (`useState`, `useEffect`, `useCallback`, `useMemo`, `useRef`, custom hooks) exclusively.

2. **Use global imports (Path Aliases)**
   - Always use the `@/*` and `@assets/*` path aliases configured in `tsconfig.json`.
   - Import from `@/components/...`, `@/features/...`, `@/services/...`, `@/theme/...`, `@/context/...`, `@/config/...`.
   - Do NOT use fragile relative paths like `../../components` or `../../../utils`.

3. **Use Tailwind for styling (NativeWind)**
   - Use Tailwind utility classes via NativeWind's `className` attribute for all component styling.
   - Do NOT use `StyleSheet.create` or heavy inline styles unless dynamically calculated at runtime (e.g., dynamic animated values or measurements that Tailwind cannot represent).

## Architecture and TypeScript

- Use the existing Expo Router setup if present. Keep route files focused on navigation and composition.
- Organize domain behavior by feature, for example `features/auth`, `features/learning`, and `features/marketplace`, while following the repository's existing structure.
- Keep API access in a shared typed client/service layer, not scattered `fetch` calls inside components.
- Separate UI components, feature logic, API DTOs, and domain types where useful. Avoid building abstractions for one trivial use.
- Use strict TypeScript. Do not introduce `any`, broad unsafe casts, or non-null assertions to silence errors without a documented reason.
- Parse and validate untrusted API responses at important boundaries when runtime validation is available in the project.
- Do not duplicate backend business rules as authoritative client rules. Client validation improves UX; the backend remains the security and consistency authority.
- Keep components small and focused. Extract reusable components only when reuse or clarity justifies it.
- Do not put secrets, business-critical authorization logic, or private service credentials in the mobile bundle. Anything shipped to the client can be extracted.
- Avoid circular imports and feature-to-feature coupling. Shared code belongs in a deliberately small shared layer.
- **Remove placeholder files (`.gitkeep` / `.keep`) when adding code:** Before adding new files to a directory that contains a `.gitkeep` or `.keep` placeholder (for example, adding a screen, hook, component, or service inside a feature folder), delete the `.gitkeep` / `.keep` file in that directory first so no empty-folder placeholder remains alongside real files.

## Authentication, Identity, and Security

- **Mobile Auth Workflow & UI Rules:**
  - **Default Student Login:** The primary, default authentication method on all login/register screens and modals is **"Continue with Google"** via Google OpenID Connect (OIDC). Tapping this opens the native Google account selector, authenticates the student instantly without manual typing or verification emails, and sends the verified Google ID token to the backend.
  - **Login as Institution:** Provide a secondary, distinguished entry point on the UI for campus administrators, departments, and partner organizations (*"Login as Institution"*). This flow allows entering business/institutional credentials and campus domain validation, separated from the student Google flow.
  - **Deprecation of Manual OTP Flow:** Do not build new screens or features relying on manual email input, OTP countdown timers, or email verification codes. Transition existing auth screens toward Google OIDC single-tap sign-in.
- Treat all data from deep links, notifications, local storage, QR codes, user input, and API responses as untrusted.
- Store sensitive tokens (opaque session tokens) exclusively in secure storage supported by Expo (`expo-secure-store`). Never store tokens or private claims in AsyncStorage, plain files, logs, analytics, or URL parameters.
- Clear sensitive form state when appropriate and avoid retaining tokens in navigation parameters.
- Never hardcode API secrets, signing keys, private credentials, production tokens, or real personal data.
- Use HTTPS in production. Do not disable TLS validation or add insecure certificate bypasses.
- Do not trust client-side role checks for authorization. Hide unavailable actions for UX, but the backend must enforce permissions.
- Handle token expiry and refresh in one shared API layer. Prevent refresh storms when several requests fail together: coordinate refresh, queue/retry safely, and avoid infinite retry loops.
- Do not automatically retry non-idempotent mutations unless the API supports idempotency.
- Redact authorization headers, tokens, OTPs, and sensitive personal data from logs and crash reports.
- Treat deep links and notification payloads as untrusted. Validate destinations and IDs; do not permit arbitrary URL navigation or access to unauthorized records.
- Request device permissions only when the user invokes a feature that needs them. Explain the purpose and handle denial or later revocation gracefully.
- Minimize personal data retained locally. Define logout cleanup for tokens, cached private data, persisted state, and account-specific files.
- Avoid screenshots of sensitive screens only if the product requirement and platform capabilities support it; do not pretend this prevents all data capture.
- Do not assume obfuscation protects secrets or sensitive logic.

## Networking and API behavior

- Use a shared API client with typed request/response contracts, consistent error mapping, cancellation support, and timeouts where supported.
- Keep base URLs environment-specific. Fail safely when required configuration is missing; never silently point a production build at a development API.
- Distinguish network errors, timeouts, authentication expiry, validation errors, rate limits, server errors, and offline states.
- Handle HTTP 401/403/404/409/413/422/429/5xx appropriately according to the backend contract.
- Prevent duplicate taps/submissions for sensitive actions while still treating backend idempotency as essential.
- Cancel stale requests when a screen unmounts or query inputs change, when supported by the networking/query library.
- Do not fetch the same data redundantly from multiple components. Reuse the existing query/cache layer if one exists.
- Use bounded retries with backoff only for safe transient failures. Avoid retrying validation, permission, or authentication errors endlessly.
- Handle slow networks and app background/foreground transitions without corrupting UI state.
- Never show success until the server confirms a server-owned mutation.
- Do not assume a request timed out means the server did not process it. For mutations, reconcile state or use backend idempotency.
- Paginate large feeds and lists. Prefer incremental loading and stable keys; avoid loading an entire dataset into memory.
- Upload files with size/type validation and clear progress, cancellation, and retry behavior where appropriate.

## Performance and memory

- Profile before making speculative optimizations. Measure slow startup, slow screens, long JS work, memory growth, excessive renders, and network waterfalls.
- Use stable list keys. For large lists, use the project's established performant list component and tune virtualization based on real item size and behavior.
- Avoid rendering huge arrays in a `ScrollView`; avoid nested virtualized lists with same-direction scrolling unless the design and implementation explicitly support it.
- Keep list rows lightweight. Memoize expensive calculations or components when profiling or stable props make it useful; do not blanket-wrap everything in `memo`, `useMemo`, or `useCallback`.
- Avoid expensive work, large JSON transformations, synchronous storage, and heavy loops on the JS thread during interactions.
- Resize/compress images appropriately, request thumbnail sizes for feeds, and avoid loading full-resolution images into small cells.
- Provide image placeholders and error fallbacks; avoid layout shifts when images load.
- Clean up event listeners, subscriptions, timers, animation loops, and app-state listeners. Avoid stale closures and state updates from obsolete requests.
- Use pagination, cache limits, and cache expiry so local memory/storage does not grow without bounds.
- Keep bundle/dependency growth intentional. Do not add large libraries for trivial functionality.
- Respect reduced-motion/accessibility settings where possible and avoid animations that block interaction.
- Test on a modest Android device or representative emulator, not only a high-performance development machine.

## State, offline behavior, and consistency

- Keep server state in the project's server-state/query layer where available; use local UI state for ephemeral screen state. Do not create multiple competing sources of truth.
- Define cache freshness and invalidation for mutations. Do not display stale private data as if it were freshly confirmed.
- If optimistic updates are used, implement rollback on failure and reconcile with the server response.
- Offline support must be intentional. Clearly distinguish cached/read-only information from pending changes and server-confirmed state.
- Do not invent a generic offline mutation queue for sensitive operations unless conflict resolution, ordering, expiry, duplicate prevention, and reconciliation are designed.
- For queued mutations, use unique operation IDs and safe retry semantics supported by the backend.
- Handle account switching and logout so one user's cached data is never displayed to another user.
- Consider duplicate requests, out-of-order responses, app backgrounding, process termination, and stale cache data.
- Do not treat local device time or client-calculated prices/permissions as authoritative.

## UX, accessibility, and design consistency

- Preserve TemariCom's established visual system and existing design tokens. Do not introduce new colors or redesign unrelated screens without being asked.
- Use near-black/near-white dark-mode surfaces, consistent `#1D2B53` active/selected states, red only for unread indicators, and the existing light-mode reversal where implemented.
- Use platform system fonts unless the project already has an intentional typography system.
- Support small screens, larger text, safe areas, keyboard behavior, and different Android densities.
- Provide accessible labels, meaningful touch targets, sufficient contrast, and screen-reader-friendly status/error messages.
- Do not communicate status through color alone.
- Forms need clear field-level validation, disabled/submitting states, duplicate-submit protection, and server-error handling.
- Empty states should explain what the user can do next. Error states should provide a safe retry path when retry is appropriate.
- Preserve user-entered form data after recoverable errors where safe; clear secrets when needed.
- Avoid blocking alerts for routine failures; use the project's established feedback pattern.

## React lifecycle, race conditions, and failure handling

- Every async effect/request must handle cancellation or ignore stale results where appropriate.
- Do not suppress dependency warnings mechanically. Fix stale closures and effect dependencies intentionally.
- Guard against duplicate effects, repeated navigation, multiple taps, and multiple concurrent refresh attempts.
- Handle navigation away while a request is pending, app backgrounding, expired sessions, and unmounted screens.
- Avoid state updates based on an outdated request if a newer query has already completed.
- Clean up subscriptions and listeners in effect cleanup.
- Handle malformed/partial API payloads without crashing the entire app. Show a recoverable error or safe fallback.
- Do not swallow errors silently. Surface actionable UI feedback and report sanitized diagnostic context.
- Avoid unhandled promise rejections and unsafe assumptions about optional fields.
- Test zero items, one item, long text, missing images, expired auth, slow/offline network, rate limiting, server errors, repeated taps, and account switching.

## Testing and release quality

- Add tests for important business behavior, API mapping, validation, and regression-prone flows using the test setup already present.
- Test both success and failure states, including malformed responses and timeouts.
- Verify navigation and authentication boundaries; a protected screen must not remain accessible after logout/expiry.
- Run typecheck, lint, unit tests, and Expo checks available in the repository. Do not invent package scripts; inspect `package.json`.
- Do not claim production readiness from a simulator screenshot or a successful development launch alone.
- Do not modify Expo SDK or native dependencies casually. Check compatibility with the current SDK and use the package manager's expected Expo-compatible install flow when relevant.
- Check release configuration, permissions, deep links, app identifiers, API environment, crash reporting, and source-map/secret handling before release.
- Never make a production release, publish a build, or change production credentials without explicit authorization.

## Required completion report

For each non-trivial task, report:
- What changed and why.
- Important edge cases handled.
- Tests/checks actually run and their outcomes.
- Anything not tested and why.
- Security, migration, API-contract, or release implications.
- Known limitations or follow-up work.
