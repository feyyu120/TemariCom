## Summary

Describe the change, why it is needed, and any user-facing or API contract impact.

## Changes Made

- Backend:
- Mobile:
- Database migrations:

## Verification Checklist

- [ ] Backend checks ran cleanly (`gofmt -l .`, `go vet ./...`, `go test -race ./...`)
- [ ] PostgreSQL migrations verified cleanly up and down (if schema changed)
- [ ] Backend integration tests ran cleanly (`go test -tags=integration ./...`) if repository/SQL code changed
- [ ] Mobile checks ran cleanly (`npx tsc --noEmit`, `npm run lint`, `npx expo export --platform android`)
- [ ] API request/response DTOs and auth semantics stay aligned between `backend/` and `mobile/`
- [ ] No `.env` files, API keys, tokens, secrets, or personal data included in the diff
