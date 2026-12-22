# syntax=docker/dockerfile:1

# ---- Build Stage ----
# Uses the exact Go version specified in backend/go.mod (go 1.27.5).
FROM golang:1.27.5-alpine AS builder

WORKDIR /src

# Download module dependencies first for better Docker layer caching.
COPY go.mod go.sum ./
RUN go mod download

# Copy Go packages required to build the API binary.
COPY cmd ./cmd
COPY internal ./internal

ARG TARGETOS=linux
ARG TARGETARCH
RUN CGO_ENABLED=0 GOOS=${TARGETOS} GOARCH=${TARGETARCH} \
    go build -trimpath -ldflags="-s -w" -o /out/temaricom-api ./cmd/api

# ---- Runtime Stage ----
FROM alpine:3.25

RUN apk add --no-cache ca-certificates tzdata \
    && addgroup -S appgroup \
    && adduser -S appuser -G appgroup

WORKDIR /app

COPY --from=builder /out/temaricom-api /app/temaricom-api

USER appuser

EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
    CMD wget -qO- "http://127.0.0.1:${PORT:-3000}/api/v1/posts/health" >/dev/null || exit 1

ENTRYPOINT ["/app/temaricom-api"]
