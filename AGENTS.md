# airplan — agent guide

Go CLI + importable library that uploads plan documents (markdown,
HTML, plain text) to S3-compatible storage under an unguessable URL
and prints that URL.

## The one rule

**[SPEC.md](SPEC.md) is the authoritative behavior contract.** Any
change to observable behavior — CLI flags, output, config keys, key
scheme, manifest format, page features — updates SPEC.md **in the
same PR**, including its version per the semver rules at the top of
the file. Code comments reference spec sections (`SPEC.md §7`); keep
them accurate. [IMPLEMENTATION.md](IMPLEMENTATION.md) describes how
this implementation is built and must not contradict the spec.

## Task surface (mise)

| Task                                  | Purpose                                                    |
| ------------------------------------- | ---------------------------------------------------------- |
| `mise run treeboot`                   | bootstrap a linked worktree from the root checkout         |
| `mise run setup`                      | install tools + git hooks (run once)                       |
| `mise run check`                      | fast handoff gate: lint + generated files + format + tests |
| `mise run check:go`                   | Go-only gate: lint + generated files + format + tests      |
| `mise run check:go-version`           | check `.go-version` matches `go.mod`                       |
| `mise run check:spec-sync`            | check contract changes update spec versions                |
| `mise run test`                       | unit tests (no Docker needed)                              |
| `mise run test:coverage`              | unit tests + text and HTML statement coverage reports      |
| `mise run test-integration`           | MinIO round-trip via testcontainers (needs Docker)         |
| `mise run container:context`          | snapshot binaries + normalized image context               |
| `mise run container:build`            | build and load native image (needs Docker)                 |
| `mise run container:check`            | validate amd64 + arm64 images (needs Docker)               |
| `mise run test:container-integration` | MinIO image lifecycle (needs Docker)                       |
| `mise run test:browser`               | Chromium page smoke tests (installs browser on demand)     |
| `mise run audit:deps`                 | verify modules + scan Go and Bun dependencies              |
| `mise run lint`                       | all lints: Go, web, and workflows                          |
| `mise run format` / `format:check`    | write / check Go, web, and repository text                 |
| `mise run generate`                   | refresh committed generated files                          |
| `mise run generate:check`             | fail if generated files are stale                          |
| `mise run release:snapshot`           | build release artifacts without publishing                 |
| `mise run verify`                     | broad local check + integration + release snapshot         |
| `mise run build`                      | binary at `bin/airplan` (skipped when unchanged)           |

Run `mise run check` before handing off; `verify` for broad or risky
changes. Lefthook pre-commit hooks lint/format-check staged files and reject
stale generated browser assets.
Tool versions: major-version constraints live in `mise.toml`; exact
pins live in `mise.lock` (commit both when bumping tools).
The exact Go version lives in `.go-version`, is consumed by local mise and
Actions setup-go, and must match the `go` directive in `go.mod` and the Go
entry in `mise.lock`. When bumping Go, update `.go-version` and `go.mod`, then
run `mise lock go` and commit the refreshed lockfile.
CI additionally executes the unit tests on native Windows; that platform
coverage has no equivalent local task on non-Windows hosts.

## Conventions that bite

- **Output contract (SPEC §1)**: stdout carries the result URL (or
  one JSON object) and _nothing else_; everything else → stderr.
  Tests assert this; don't print to stdout casually in `cli/`.
- **SPEC synchronization sensor**: `mise run check:spec-sync` compares against
  `SPEC_SYNC_BASE` (default `origin/main`). It treats `main.go`, non-test Go
  files under `cli/` and `airplan/`, authored page behavior under `web/src/`
  and `web/styles/`, `airplan/assets/`, and `schema/airplan.schema.json` as
  contract-sensitive, including deletions and moves out of those paths. Local
  policy findings fail; PR CI reports them as warnings while signal quality
  matures. Git and parsing errors always fail.
  The checker reads the current contract from `HEAD`, not the working tree or
  index, so run it after committing the contract change.
- **CLI tests must clear `AIRPLAN_*` selectors**: worktree-local
  `mise.local.toml` commonly exports `AIRPLAN_PROFILE`, so `mise run check`
  runs `go test` with it set while a bare `go test` may not. Local listing
  consults it, so a test that only sets `XDG_STATE_HOME` silently sees an
  empty manifest. `isolateEnv` and `setListState` clear those variables; new
  CLI tests must use one of them rather than setting state paths by hand.
- **Golden files**: rendering snapshots live in `airplan/testdata/`;
  run `GOLDEN_UPDATE=1 go test ./airplan/ -run TestRenderMarkdownGolden`
  after template/CSS/JS changes.
- **zsh reserves lowercase `path`**: do not use it as a variable or loop
  iterator; assigning it rewrites `PATH` and makes commands unavailable in that
  shell process.
- **Repository text files use LF on every platform** via
  `.gitattributes`; byte-exact golden and generated-file tests depend
  on this even when Git runs on Windows.
- **Shell completions are Cobra-generated at runtime** for Bash, Zsh, Fish,
  and PowerShell. Keep the supported shell lists in README.md and SPEC.md
  aligned with the generated `airplan completion` subcommands.
- **Worktree bootstrap** (`.treeboot.toml`): copy the root checkout's
  ignored `mise.local.toml` once, then run `mise run setup`. Existing
  worktree-local copies are intentionally preserved.
- **Transient Lefthook replacement failure**: if worktree setup reports that it
  could not replace a missing shared `pre-commit` hook, rerun `mise run setup`.
  The second install completes after dependency seeding.
- **Removed worktree lint cache**: if `golangci-lint` reports source paths from
  a deleted worktree, run `golangci-lint cache clean` before retrying. Cached
  issues otherwise keep references to files that no longer exist.
- **Config schema**: `schema/airplan.schema.json` is generated from
  the config structs and golden-tested; refresh with
  `GOLDEN_UPDATE=1 go test ./airplan/ -run TestConfigSchema`. Unknown config
  keys are a hard error — parser and schema must not drift (SPEC §7).
- **HTTP API contract**: `api/openapi.yaml` is authoritative. The generated
  strict server and client are runtime boundaries, not documentation-only
  artifacts. Keep multipart upload parsing streaming, and run
  `mise run generate:check` after API changes.
- **Upload counts are write-side policy**: marker validation must never reject
  on object or item counts; `--max-files` and server limits apply only before
  writing, and the 4 MiB marker cap is the protocol ceiling. Named local inputs
  go through `airplan.LocalFile` (`Open` or `LazyReader`) so open descriptors
  stay bounded by the upload pool, never one per input.
- **Manifest reads**: handle empty non-EOF reads as errors before continuing;
  reading a directory can otherwise spin without making progress.
- **Ownership marker resolution**: targeted get/delete operations concurrently
  probe both exact marker names and fail closed unless exactly one exists.
  LIST-backed operations reuse their snapshot and reject dual-marker conflicts.
- **Remote reconciliation**: sync may parallelize marker GETs, but it must use
  one LIST snapshot, confirm apparent absence with a targeted not-found, and
  lock/reread/reduce before deterministic manifest appends. Purge deletions
  remain sequential even when marker inspection concurrency is overridden.
- **Conditional ETag claims need byte-distinct bodies**: S3-compatible stores
  may retain the same content-derived ETag when identical bytes are rewritten.
  Never use an identity PUT as a serialization claim; write a schema-equivalent
  but byte-distinct body and keep a real MinIO assertion that its ETag changes.
- **Page assets** (`web/`, `airplan/assets/generated/`): authored TypeScript and
  CSS are built by Bun into committed readable/minified assets embedded via
  go:embed. `generate:web:check` byte-compares a temporary rebuild. Mermaid is the
  only airplan-managed external load and is conditional. The pinned package is
  `@mermaid-js/mermaid-max`: standard `mermaid` 13 lacks ELK, math, hand-drawn,
  and HTML-label support. Update its pin with
  `mise run update:mermaid`; dependency-only updates never bump SPEC.md. The
  updater fails when an eligible newer major exists, after writing any
  same-major update. Review that major's breaking changes and its effect on
  `web/src/mermaid.ts`, then cross it with
  `mise run update:mermaid -- -major=allow`. The weekly workflow uses
  `-major=warn` to propose same-major updates and fails in a final dry run. The
  exact Mermaid version is also a development dependency for the real-runtime
  browser test. The updater changes the manifest, package pin, Bun lockfile,
  generated Go, and render goldens as one transaction.
  Shared base/theme assets and theme-toggle markup are baked into both complete
  standalone template outputs; document and collection assets remain
  page-specific. Keep new bake markers and assets covered by template
  round-trip and marker tests. Bun version bumps require `mise run test:browser`
  because its minifier output ships in rendered pages.
- **Body-level hidden helpers need resting coordinates**: the document shell is
  at least `100vh`, so an absolutely positioned helper appended to `body`
  without `top` and `left` keeps a static position below the shell and creates
  empty document scroll overflow.
- **Generated template delimiters fail closed**: production JavaScript uses
  Bun syntax/identifier minification without whitespace collapsing, then
  rejects unexpected `{{` or `}}` bytes unchanged. CSS only separates adjacent
  structural braces outside strings, comments, and escapes; quoted delimiters
  remain intact and cause generation to fail. Never globally rewrite brace
  pairs in generated assets.
- **Bun installs use the isolated linker**: transitive packages stay below
  ignored `node_modules/.bun/`. A hoisted dependency containing Go source can
  otherwise become an accidental package discovered by `go list ./...`.
- **Live demos**: README demo links are maintained by
  `.github/workflows/update-demos.yml`. Each demo declares its complete
  published object inventory with an object name and repository fixture path.
  Document-bundle demos use a committed upload-mode golden for every rendered
  page and authored fixtures for sources and assets. Freshness byte-compares
  every declared object, and publisher JSON must report the exact inventory
  before automation accepts a new URL. Published demo URLs are permanent;
  automation may replace README links but never deletes old or superseded
  uploads.
- **Browser smoke tests** (`tests/browser/`): Playwright generates its fixture
  through `airplan preview` with isolated configuration, then covers Chromium
  across desktop/narrow and light/dark projects. Keep selectors behavioral and
  accessible; screenshots and traces are failure evidence, not golden files.
  CI installs only Chromium's headless shell; keep the suite headless or update
  the browser install step before adding headed coverage.
  Compile through `go env GOROOT`'s own binary rather than PATH: both resolve
  to the same Go, but going direct keeps a mise shim from mutating the build
  environment. Set `GOENV=off` so a developer's persisted `go env -w` settings
  — `GOOS` and `GOFLAGS` especially — cannot reshape the fixture binary;
  exported process variables still apply.
  Execute airplan itself straight from `bin/`, never through a mise shim: a
  shim re-injects stripped `AIRPLAN_*` variables from worktree-local mise
  environment configuration. **Never compile inside a test hook**:
  `globalSetup` builds `bin/airplan-browser` once for the whole run, because
  hooks carry a 30s timeout that a cold Go cache overruns and every project
  would otherwise repeat the build. Global setup has no such deadline.
  After a same-origin page-link navigation, wait for the cross-document View
  Transition to finish (`trackPageTransitions`/`waitForPageTransition`) before
  the next click. The transition overlay intercepts the click, and
  Playwright's retry then scrolls containers such as the Pages rail itself.
- **Top-level browser and handoff checks are not worktree-concurrent**: run
  `mise run check` and `mise run test:browser` sequentially. Browser result
  cleanup can remove `test-results/` while the formatter is scanning it.
- **Keep release cross-compilation separate from the unit-test gate**:
  `TestSyncManifestConcurrencyLimit` measures exact overlap using a 10 ms
  storage delay and can undercount under CPU contention. If it reports 11
  instead of 12, rerun it without competing builds before diagnosing a regression.
- **Print disclosures**: Chromium hides closed `details` content through its
  `::details-content` box. Forced child display can expose hidden, script, or
  style content; use the pseudo-element fallback plus `beforeprint`/`afterprint`
  state handling. Cover frontmatter and authored disclosures in browser tests.
- **Markdown input is trusted content**: Goldmark's unsafe renderer is
  intentionally enabled so authored HTML and URL destinations survive.
  Do not add sanitization without changing the product trust boundary
  in SPEC.md.
- **Named-input text sniffing**: the 8 KiB document/collection sniff uses up to
  `utf8.UTFMax-1` bytes of lookahead so a valid rune split at the boundary is
  not mistaken for binary data. Preserve NUL detection and reject genuinely
  malformed UTF-8.
- **Strict RFC 3339 time filters**: Go's `time.Parse` accepts comma fractions
  and out-of-range numeric offsets such as `+24:00` and `+00:60`. Preserve the
  explicit syntax and offset-range guard before parsing list/purge boundaries.
- **Markdown alerts** (`airplan/alert.go`): Goldmark splits markers
  such as `[!NOTE]` across multiple text nodes. Reconstruct the first
  blockquote line when matching alerts; do not assume one marker node.
- **Markdown columns** (`airplan/columns.go`): pre-validate complete fenced
  containers before the Goldmark block parser creates custom nodes. Invalid
  or incomplete column syntax must remain ordinary literal Markdown.
- **Conventional commits are load-bearing**: PR titles are validated
  (semantic-pr) and release-please derives versions and changelogs
  from squash-merged titles.
- **Actions are SHA-pinned** (pinact); `mise run lint:workflows`
  fails on tag-pinned actions. `pinact run` re-pins after bumping.
- **Dependency intake is delayed by three days** for routine Go module, Bun,
  GitHub Actions, and Docker updates. Security updates bypass the Dependabot
  cooldown.
  `mise run audit:deps` verifies Go modules, checks reachable Go
  vulnerabilities, and audits Bun development dependencies at high severity.
  Bun advisory ignores live in `internal/deps/bun-audit-ignores.json`, each
  with a reason and an `expires` date. From that UTC date the audit fails
  until the entry is removed or given a new date, so choose a date by which a
  fix or withdrawal is plausible rather than a distant one.
- **Cross-compilation target variables belong on the build step**, not the CI
  job. Job-level `GOOS`/`GOARCH` values make mise install target-platform Go
  tools that cannot run on the host runner.
- **Actions Go ownership**: setup-go installs Go from `.go-version` and owns
  module/build caching. Actions sets `MISE_DISABLE_TOOLS=go` so mise only
  installs non-Go tools, and mise shims stay off `PATH` so setup-go remains
  authoritative. Pull requests restore but do not save mise tool caches;
  production releases disable both setup-go and mise caches. Every workflow
  that disables Go also sets `MISE_LOCKED=true`: mise 2026.10.21 and later
  auto-lock during task runs and prune the disabled Go entry from
  `mise.lock`, which fails `check:go-version`.
- **mise-action keeps its GitHub token local**: later steps no longer receive
  `MISE_GITHUB_TOKEN`. A `mise run` or `mise exec` step without `--skip-tools`
  installs the remaining locked tools and can download artifacts for
  provenance verification, so jobs with such a step set
  `persist_github_token: true` to keep those requests authenticated. Jobs that
  pass `--skip-tools`, or give the step its own `GITHUB_TOKEN`, keep the
  default.
- **mise-action pins the mise binary**: every use sets the same exact
  `version`, which also keys its cache, so a cached older mise is never
  reused. Bump all uses together to a release at least three days old.
  Releases before 2026.12.0 saved GitHub's nonstandard `618 jwt:expired`
  CDN responses as tool downloads and then failed `mise.lock` checksums.
- **GoReleaser PR checks are opt-in**: apply the `ci:goreleaser`
  label when a PR changes `.goreleaser.yaml` or release packaging.
  The check remains unconditional on pushes to `main`.
- **Draft releases require an eager tag**: keep release-please's
  `force-tag-creation` enabled. It builds the next release PR immediately
  after creating a draft; without the tag it replays released commits.
- **Release verification version markers** live in
  `docs/release-verification.md`. Keep release-please's generic `extra-files`
  path pointed there when moving or renaming that guide.
- **Draft release assets require push access**: GitHub rejects a read-only
  token even when listing or downloading assets. Native macOS verification
  therefore uses `contents: write`, but exposes the token only to its download
  step and never to binary execution.
- **macOS releases fail closed**: production GoReleaser runs require all three
  Apple secrets and three identity variables, sign and notarize before
  packaging, and publish only after native Intel and Apple Silicon checks.
  Snapshots stay secretless. Raw executables cannot carry stapled notarization
  tickets, so first Gatekeeper assessment may require internet access.
  Keep the notarization timeout at or below 20 minutes; GoReleaser 2.18 rejects
  longer values because Apple limits the authentication token lifetime.
- **Cask publication is a downstream release step**: GoReleaser OSS generates the
  Cask without uploading it. Preserve it for seven days as a same-run immutable
  artifact. A separate downstream job atomically updates the tap only after
  native checks and immutable release publication pass. A failed update must
  leave the prior Cask working; re-run failed jobs to retry only that job.
- **Container binaries are GoReleaser artifacts**: never compile Go in the
  Dockerfile. Keep its context normalized through `artifacts.json`, with no
  target-platform `RUN` instruction and no QEMU setup.
- **Multi-platform image verification uses child digests**: Docker's classic
  graph-driver store cannot pull two platform variants through one image-index
  digest and fails with `cannot overwrite digest`. Resolve each platform's
  child manifest from the index before native binary verification; keep the
  index digest as the provenance subject and release-tag target.
- **Container runtime stays shell-free**: its exact `CMD` is `serve`, with
  host, port, and non-loopback defaults resolved by the executable rather than
  a baked listen argument or entrypoint interpolation.
- **Container config and state are distinct**:
  `/etc/airplan/config.toml` is optional default input, never a forced
  `AIRPLAN_CONFIG`; `/var/lib/airplan` is the owned persistent volume and only
  one active server may use each manifest.
- **Container config directories need traversal bits**: BuildKit can apply a
  leaf `COPY --chmod` mode to newly created parent directories. Copy the
  placeholder directory with mode `0555`, and keep non-root default-config
  discovery covered by the image checks.
- **Container MinIO setup is stateless**: `mc` aliases do not survive separate
  `docker run --rm` calls. Pass `MC_HOST_local` to each invocation and retry
  idempotent bucket creation as the readiness check.
- **Container integration diagnostics must stay secret-safe**: keep phase and
  line/status reporting around suppressed Docker and HTTP checks. Do not enable
  shell tracing because credentials are passed in command arguments.
- **Container release tags fail closed within the workflow**: serialize all
  workflow-owned GHCR mutations with one package-scoped `queue: max` group,
  reject observed exact-tag conflicts, and publish/verify by digest before
  assigning the exact version and a still-current `latest`. GHCR does not
  enforce tag immutability against external writers; consumers needing that
  guarantee must pin the index digest.
- **Workflow lint runs arbitre and Zizmor**: arbitre's default profile
  checks workflow syntax, bug patterns, and policy rules for the workflows and
  `.github/dependabot.yml`. Zizmor adds its security audits.
  `.github/arbitre.yaml` lowers the Dependabot cooldown minimum to the
  repository's three days. Every job that runs steps sets `timeout-minutes`;
  size it from the job's slowest passing run, not a typical one. The browser
  job has passed after a 14-minute Playwright install.
- **Concurrency groups cancel only superseded pull request runs**: group on
  the pull request number and fall back to `github.run_id`, so runs on `main`
  and scheduled runs never share a group. The GoReleaser check also gives a
  `labeled` event for any other label its own group, because that run skips
  the job and would otherwise cancel a real one.
- **Workflow scripts with pipelines start with `set -o pipefail`**: the
  default `bash -e {0}` shell hides a failure on the left of a pipe. Check
  that no reader exits early before adding one, since that turns `SIGPIPE`
  into a step failure.
- **Same-repository workflow calls use `$/`**: Zizmor requires GitHub's
  self-repository syntax, as in `uses: $/.github/workflows/release.yml`. A `./`
  reference fails `mise run lint:workflows`.
- **MinIO is immutable-pinned** in `airplan/integration_test.go` and
  `scripts/container/integration.sh`: upstream MinIO no longer publishes
  community images, so both pin Chainguard's build by multi-platform digest.
  Chainguard only offers the moving `latest` tag. Pick a digest at least three
  days old from its tag history
  (`https://cgr.dev/v2/chainguard/minio/_chainguard/history/latest`, and the
  same path for `minio-client`). Run the server image with `--version` and
  update the MinIO release recorded in the Go test comment; the image labels
  do not carry it. Then run `mise run test-integration` and
  `mise run test:container-integration`. The client image must keep
  `/usr/bin/chown`, which the fixture-ownership phase runs.
- **Real R2 release smoke tests may use `AIRPLAN_TIMEOUT=60s`** when
  local firewall approval could interrupt the sequence. The product
  default remains 30 seconds.
- **Unsigned macOS development binaries may be denied R2 access** even when
  the public URL and an installed Developer ID-signed Airplan binary work.
  Confirm the signature difference before diagnosing storage. For a local
  smoke or demo refresh, sign a temporary build with an available Developer ID
  identity and verify it; never overwrite the managed installation.

## Layout

`airplan/` — core library, one cohesive package, public Go API
(`LoadConfig` / `New` / `Client.Upload` / `RenderInput`). `cli/` —
cobra commands, no business logic; anything the CLI does must be
possible through the library. `main.go` — shim. `skills/airplan/` —
the _product's_ agent skill shipped to users (not guidance for
working on this repo).

## Verification beyond tests

A real end-to-end check needs an S3 target: integration tests spin
MinIO; a genuine R2 smoke test needs the developer's own
`~/.config/airplan/config.toml` (never commit credentials, never
print secret values). Rendered-page changes deserve a real-browser
look — light + dark (`prefers-color-scheme`) and narrow viewports.
For an isolated module-version `go install` smoke test, invoke
`$(mise which go)` directly; the mise Go shim can reset a temporary
`GOBIN` to mise's managed binary directory.

## Releases

Merge to main → release-please maintains the release PR → merging it
creates a tag and notes-bearing draft release → the reusable release
workflow builds with GoReleaser, uploads and verifies every asset, records
attestations, publishes the immutable release and locks its tag, then pushes
the generated Homebrew Cask. Retry failed draft publications with the release
workflow's manual tag/SHA inputs. Credentials come from the release bot GitHub
App; no PATs. Keep the release-please
release name and GoReleaser `name_template` equal to the full tag:
GoReleaser finds an existing draft by title, not `tag_name`.
