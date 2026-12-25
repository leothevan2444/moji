# syntax=docker/dockerfile:1
FROM --platform=$BUILDPLATFORM node:26-bookworm-slim AS web
WORKDIR /src/web
COPY web/package.json web/package-lock.json ./
RUN --mount=type=cache,target=/root/.npm npm ci
COPY web/ ./
ARG VERSION
RUN test -n "$VERSION" && MOJI_BUILD_VERSION="$VERSION" npm run build

FROM --platform=$BUILDPLATFORM golang:1.25-bookworm AS backend
WORKDIR /src
ENV CGO_ENABLED=0 GOTOOLCHAIN=local
COPY go.mod go.sum ./
RUN --mount=type=cache,target=/go/pkg/mod go mod download
COPY cmd/ ./cmd/
COPY internal/ ./internal/
COPY pkg/ ./pkg/
COPY version.go ./
ARG VERSION
ARG TARGETOS
ARG TARGETARCH
# Make, Compose and CI resolve VERSION from Git before sending the build context.
RUN --mount=type=cache,target=/go/pkg/mod \
    --mount=type=cache,target=/root/.cache/go-build \
    test -n "$VERSION" \
    && GOOS="$TARGETOS" GOARCH="$TARGETARCH" go build -trimpath -ldflags "-s -w -X github.com/leothevan2444/moji.releaseVersion=$VERSION" -o /out/moji ./cmd/moji

FROM alpine:3.23 AS runtime
RUN apk add --no-cache ca-certificates curl ffmpeg tini tzdata \
    && ffmpeg -version >/dev/null \
    && ffprobe -version >/dev/null \
    && addgroup -g 1000 moji \
    && adduser -D -u 1000 -G moji -h /data moji \
    && mkdir -p /data /downloads /library \
    && chown moji:moji /data /downloads /library
COPY --from=backend /out/moji /usr/local/bin/moji
COPY --from=web /src/web/dist/ /opt/moji/web/dist/
COPY docker/config.example.yaml /opt/moji/config.example.yaml
COPY internal/cardigann/NOTICE.md internal/cardigann/DOTNET-LICENSE.txt /usr/share/licenses/moji/cardigann/
COPY internal/cardigann/licenses/ /usr/share/licenses/moji/cardigann/licenses/
ARG VERSION
# Run the actual target binary, including cross-built images, before publishing.
RUN test "$(/usr/local/bin/moji --version)" = "moji $VERSION"
ARG VCS_REF=unknown
LABEL org.opencontainers.image.title="Moji" \
      org.opencontainers.image.description="Moji with web UI, FFmpeg and ffprobe" \
      org.opencontainers.image.version="$VERSION" \
      org.opencontainers.image.revision="$VCS_REF"
ENV MOJI_CONFIG=/data/config.yaml \
    MOJI_WEB_DIST=/opt/moji/web/dist \
    TMPDIR=/data
WORKDIR /data
USER 1000:1000
EXPOSE 10000
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 \
    CMD curl --fail --silent --show-error http://127.0.0.1:10000/healthz || exit 1
ENTRYPOINT ["/sbin/tini", "--", "/usr/local/bin/moji"]
CMD ["-addr", ":10000"]
