# Run a single-user Airplan server

The default `s3` backend gives the CLI direct access to S3 credentials and
storage. The `airplan` backend sends the same operations to `airplan serve`, so
client machines only need a server URL and bearer token. The `local` backend
stores uploads in a directory on the machine instead of a bucket.

By default, Airplan v1 runs as a single-user service with one static bearer
token and no built-in accounts, roles, OAuth authorization server, or token
issuance. Behind a trusted authenticating reverse proxy, you can switch to
proxy-supplied trusted-header authentication (`--auth-mode=header` with
`--trust-proxy-auth`) and optionally isolate authenticated users into separate
storage prefixes and manifests with `--multi-user-prefix`. Run only one server
process for each manifest (or per isolated manifest tree in multi-user mode).

## Start the native server

Create a token file with at least 32 random bytes and restrict its permissions:

```sh
openssl rand -base64 32 > /run/secrets/airplan-token
chmod 600 /run/secrets/airplan-token
```

Start the server with a direct S3 profile and a persistent manifest path:

```sh
airplan --profile storage \
  --manifest /var/lib/airplan/manifest.jsonl \
  serve --token-file /run/secrets/airplan-token
```

`serve` defaults to `127.0.0.1:8080`. It checks storage before listening and
exposes:

- the authenticated REST API under `/api/v1`;
- authenticated MCP Streamable HTTP at `/mcp`;
- unauthenticated liveness at `/healthz`;
- the authoritative OpenAPI 3.0.3 schema at `/openapi.yaml`; and
- optional unauthenticated RFC 9728 OAuth protected-resource metadata at
  `/.well-known/oauth-protected-resource` (and
  `/.well-known/oauth-protected-resource<resource-path>` when configured).

With a `local` profile, `serve` additionally serves the stored objects for
anonymous `GET` and `HEAD` requests, with no bearer token. Each object is
served at exactly the path its printed URL names: `/<key>`, or
`/plans/<key>` when `public_base_url` is `https://example.com/plans`. In the
official image, set `AIRPLAN_STORAGE_DIR` to a location inside the state volume
such as `/var/lib/airplan/storage`. Point the reverse proxy that serves your
`public_base_url` at the server and forward the full request path unchanged;
a proxy that strips the base path breaks every link. Paths that start with
`.well-known`, `api`, `healthz`, `mcp`, or `openapi.yaml` stay fixed routes, so every
operation on a `local` profile rejects a `key_prefix` or `public_base_url`
path whose first segment is one of them. A `key_prefix` of `api` is fine
beneath a base path such as `/plans`.

Uploaded pages then share an origin with `/api` and `/mcp`. In default `bearer`
mode both authenticate only with the bearer token, which a browser never
attaches on its own, and hosted MCP rejects a request whose `Origin` header is
not allowlisted, so never add the `public_base_url` origin to `--allowed-origin`.
(When using `--auth-mode=header` behind a browser-cookie or session gateway,
serve uploaded objects from a separate hostname or sandboxed origin so
script-bearing pages cannot act same-origin against `/api` or `/mcp`.) To serve
the API from a separate hostname, have the public hostname answer
`/.well-known`, `/.well-known/*`, `/api`, `/api/*`, `/mcp`, `/mcp/*`, and
`/openapi.yaml` with a 404 and forward everything else, and have a second
hostname forward only those routes plus `/healthz` to the same server. Set client
`api_url` values to the second hostname. The README has a Caddyfile for both
layouts.

Terminate TLS at a trusted reverse proxy. HTTPS is required for non-loopback
client URLs, and a non-loopback listen address requires
`--allow-non-loopback`. Configure the proxy's body limits, buffering, and
timeouts for large streaming uploads and downloads.

## Configure clients

A client profile needs only the server URL and bearer token:

```toml
[profiles.shared]
backend = "airplan"
api_url = "https://airplan.example.com"
api_token = "..." # or AIRPLAN_API_TOKEN
```

Normal commands then use the server without local S3 credentials:

```sh
airplan --profile shared plan.md
airplan --profile shared list
airplan --profile shared list --remote
airplan --profile shared sync
airplan --profile shared purge --older-than 30d
```

The server renders uploads with its own theme and template configuration. A
client cannot override the server's storage connection, source policy,
indexability, Mermaid policy, or theme catalog.

Clients negotiate document-bundle and revision-route support through
`/api/v1/capabilities` before streaming an upload. They do not replay a
partially sent body after probing an unsupported route.

## Authentication modes and proxy trust

By default (`--auth-mode=bearer`), `airplan serve` authenticates `/api/v1/*` and
`/mcp` with one static bearer token.

When deployed behind an authenticating reverse proxy (such as an ingress forward-auth
gateway that validates OAuth bearer tokens, session cookies, or HTTP Basic
credentials and injects an identity header), you can switch `serve` to header
authentication:

```sh
airplan --profile storage serve \
  --auth-mode=header \
  --trust-proxy-auth \
  --auth-user-header=Remote-User
```

Because header authentication trusts the incoming request header directly:

- `--auth-mode=header` requires explicit `--trust-proxy-auth` acknowledgement
  (`AIRPLAN_SERVER_TRUST_PROXY_AUTH=true`). `--trust-proxy-auth` is rejected in
  `bearer` mode.
- `--auth-user-header` (`AIRPLAN_SERVER_AUTH_USER_HEADER`) defaults to
  `Remote-User` and must be a valid HTTP header field name (RFC 9110 token). It
  is rejected if explicitly set in `bearer` mode.
- `--token-file`, `AIRPLAN_SERVER_TOKEN_FILE`, and `AIRPLAN_SERVER_TOKEN` are
  rejected when `--auth-mode=header` is selected.
- The server rejects missing, duplicate, empty, whitespace-containing,
  invalid-UTF-8, or Unicode control-character identity header values with
  `401 Unauthorized` before reading request bodies, never logs header values,
  and sets `Cache-Control: no-store` on all header-authenticated responses.
- For REST endpoints in `header` mode, unsafe methods enforce a same-origin
  browser check (`Sec-Fetch-Site` and `Origin` vs `Host`) before reading request
  bodies and reject cross-origin writes with `403 Forbidden`.
- **Reverse-proxy requirement**: ensure your reverse proxy strips any
  client-supplied copies of the configured identity header on every forwarded
  request, blocks direct network access to the `airplan serve` listener from
  untrusted clients, and serves uploaded pages from a separate origin when
  using browser sessions. When using browser MCP connectors or RFC 9728
  discovery, also allow unauthenticated `OPTIONS` preflight requests on `/mcp`
  and `/mcp/` to reach Airplan's Origin check, and either forward
  unauthenticated `/mcp` requests (with the identity header stripped) so
  Airplan emits `401` with `WWW-Authenticate` and allowlisted CORS headers or
  return that configured challenge and applicable CORS headers from the gateway
  itself (never a login redirect on `/mcp`).

### Multi-user prefix mode

When running `--auth-mode=header --trust-proxy-auth`, you can add
`--multi-user-prefix` (`AIRPLAN_SERVER_MULTI_USER_PREFIX=true`) to isolate
authenticated users into separate `key_prefix` namespaces and separate manifest
files on one server:

```sh
airplan --profile storage serve \
  --auth-mode=header \
  --trust-proxy-auth \
  --multi-user-prefix
```

- `--multi-user-prefix` requires `--auth-mode=header` (and `--trust-proxy-auth`)
  and is rejected in `bearer` mode before touching storage.
- Authenticated usernames must match `^[a-zA-Z0-9][a-zA-Z0-9._-]{0,63}$`. With
  the `local` backend, when neither `public_base_url` path nor `key_prefix`
  supplies a preceding path segment, usernames matching reserved server route
  segments (`.well-known`, `api`, `healthz`, `mcp`, `openapi.yaml`) are also
  rejected; when a base segment such as `key_prefix = "users"` or
  `public_base_url = "https://plans.example.com/plans"` is present (or when
  using `s3`), names like `api` or `mcp` remain allowed.
- Invalid or reserved usernames are rejected with `403 Forbidden` (`forbidden`)
  and `Cache-Control: no-store` before reading request bodies, invoking MCP
  handlers, or creating user clients/manifests, without logging or reflecting the
  untrusted username value.
- Each validated user receives `<base_key_prefix>/<user>` (or `<user>` when
  no base `key_prefix` is set) and, unless manifests are disabled, an isolated
  manifest and lock file at `<dir>/users/<hex(user)>/<manifest-file>` (lowercase
  hex encoding of the username bytes so case-distinct names such as `Alice` and
  `alice` remain separate even on case-insensitive filesystems) relative to the
  configured `--manifest` / `AIRPLAN_MANIFEST` or platform default manifest
  path.
- REST endpoints and hosted MCP tools operate exclusively within that user's
  `key_prefix` and manifest. Cross-user URLs, keys, marker keys, and upload IDs
  are refused or treated as missing. Published capability URLs remain unguessable
  public links (and for `local` profiles, remain anonymously served by the
  server's object handler under `/<base_prefix>/<user>/<id>/...`).

## Connect MCP clients

Remote MCP clients connect to `https://airplan.example.com/mcp`. In default
`bearer` mode they send `Authorization: Bearer <token>`.

### Hosted MCP OAuth discovery (RFC 9728)

To let hosted or browser MCP connectors discover an external OAuth authorization
server (for example when paired with `--auth-mode=header` behind a proxy that
validates OAuth bearer tokens), configure:

- `--mcp-resource-url` (`AIRPLAN_SERVER_MCP_RESOURCE_URL`): canonical HTTPS URL
  of the MCP endpoint (or `http://` for loopback testing), without userinfo,
  query, or fragment.
- `--mcp-auth-server-url` (`AIRPLAN_SERVER_MCP_AUTH_SERVER_URL`): one or more
  authorization server URLs using the same URL rules.
- `--mcp-oauth-scopes` (`AIRPLAN_SERVER_MCP_OAUTH_SCOPES`): optional list of
  non-empty RFC 6749 `scope-token` strings (printable ASCII excluding `"`, `\`,
  whitespace, and control characters).

Both `--mcp-resource-url` and at least one `--mcp-auth-server-url` must be set
together. When configured:

- `serve` mounts an unauthenticated JSON metadata endpoint at
  `/.well-known/oauth-protected-resource` and, when the resource URL has a
  non-root path (normalized without trailing slashes, such as `/mcp`), also at
  `/.well-known/oauth-protected-resource/mcp`. It answers `GET`, `HEAD` (empty
  body), and `OPTIONS` (`204`), rejects other methods with `405`
  (`Allow: GET, HEAD, OPTIONS`), and emits `Cache-Control: no-store` and
  `Access-Control-Allow-Origin: *`.
- Unauthenticated `/mcp` requests return `401 Unauthorized` with
  `WWW-Authenticate: Bearer resource_metadata="<metadataURL>"`, while
  `/api/v1/*` keeps plain `WWW-Authenticate: Bearer`.

### MCP CORS and Origin policy

Hosted MCP enforces `--allowed-origin` (`AIRPLAN_SERVER_ALLOWED_ORIGINS`) and
CORS headers **before** authentication on `/mcp` and `/mcp/` so browser clients
can complete unauthenticated `OPTIONS` preflight requests and inspect
`WWW-Authenticate` on `401` responses:

- Requests with duplicate `Origin` headers or an `Origin` not on the allowlist
  are rejected with `403 Forbidden` and `Vary: Origin`, without reflecting the
  origin or emitting `*`.
- Allowlisted `Origin` requests receive `Access-Control-Allow-Origin: <origin>`,
  `Vary: Origin`, and `Access-Control-Expose-Headers: Mcp-Session-Id, WWW-Authenticate`
  on both `401` and authenticated responses; `/mcp` never emits
  `Access-Control-Allow-Origin: *`.
- `OPTIONS` preflight requests (with an absent or allowlisted `Origin`) return
  `204 No Content` before authentication with `Access-Control-Allow-Methods`,
  `Access-Control-Allow-Headers`, `Access-Control-Max-Age: 86400`, and
  `Vary: Origin`.

The MCP server exposes upload, revision, list, inspect, delete, sync, two-phase
purge, and preview-first document upgrade tools. Hosted MCP accepts inline UTF-8
pages and base64 assets, but never server-local paths. Inline assets have a 32
MiB decoded aggregate limit in addition to the hosted request-body limit.

Local agents can run `airplan mcp` as a stdio server. Stdio follows the selected
`s3` or `airplan` profile and adds path-based upload tools when the operation is
local. Template dumping, config inspection, arbitrary object access, and
filesystem browsing are not exposed through MCP.

## Configure logs

The default `info` level keeps stderr quiet apart from the listening line and
server failures. `warn` and `error` suppress the listening line. Use
`--log-level debug` for request completion, safe authentication rejection
reasons, Origin and size-limit failures, and MCP tool outcomes:

```sh
airplan --profile storage serve \
  --token-file /run/secrets/airplan-token \
  --log-level debug
```

`--log-level trace` also reports sanitized request starts, MCP protocol methods,
and SDK lifecycle events. `AIRPLAN_SERVER_LOG_LEVEL` is the environment
fallback; an explicit flag wins.

Logs never include Authorization values, request or MCP bodies, tool arguments
or results, uploaded content, capability URLs, storage identity, credentials,
or filesystem paths.

## Share the manifest safely

The manifest must live on persistent storage. A same-user local CLI and native
server share the platform manifest by default, so local `airplan list` includes
uploads received through the API when both processes select the same S3 profile.

Containers and services often use a different state directory. Mount a
persistent directory and pass the same `--manifest` path when shared local
history is wanted. The server scopes manifest results to its configured profile,
bucket, and key prefix. It does not expose unrelated records from a shared file.

`airplan sync` can reconstruct remote uploads that still have ownership markers
after manifest loss. It may not recover every historical or local field, and the
server does not sync automatically at startup. Back up the manifest when upload
history matters.

## Run the container

The official image is available for `linux/amd64` and `linux/arm64`:

```sh
docker pull ghcr.io/jimeh/airplan:latest
```

Use an exact unprefixed version or image index digest for reproducible
deployments. [Verify a release](release-verification.md) explains the image
attestation and digest checks.

The container defaults to `airplan serve`, listens on `0.0.0.0:8080`, runs as
UID/GID `65532:65532`, and stores its manifest at
`/var/lib/airplan/manifest.jsonl`. Give that directory a named volume:

```sh
docker volume create airplan-data

docker run --detach --name airplan \
  --publish 127.0.0.1:8080:8080 \
  --env-file ./airplan.env \
  --mount type=volume,source=airplan-data,target=/var/lib/airplan \
  --mount type=bind,source="$PWD/airplan-token",\
target=/run/secrets/airplan-token,readonly \
  --env AIRPLAN_SERVER_TOKEN_FILE=/run/secrets/airplan-token \
  ghcr.io/jimeh/airplan:<version>
```

`airplan.env` may contain the environment-only storage configuration:

```dotenv
AIRPLAN_ENDPOINT=https://<account-id>.r2.cloudflarestorage.com
AIRPLAN_BUCKET=plans
AIRPLAN_REGION=auto
AIRPLAN_ACCESS_KEY_ID=...
AIRPLAN_SECRET_ACCESS_KEY=...
AIRPLAN_PUBLIC_BASE_URL=https://plans.example.com
AIRPLAN_REPO=none
```

For the `local` backend, replace the S3 variables with the backend selection
and a storage directory. The image sets none; `/var/lib/airplan/storage` is
recommended because it lies inside the volume above, and the same run command
then works unchanged:

```dotenv
AIRPLAN_BACKEND=local
AIRPLAN_STORAGE_DIR=/var/lib/airplan/storage
AIRPLAN_PUBLIC_BASE_URL=https://plans.example.com
AIRPLAN_REPO=none
```

To keep objects on a host path instead, bind-mount it and point
`AIRPLAN_STORAGE_DIR` at it; the path must be writable by UID/GID
`65532:65532`. The variable is inactive for the other backends, so unset it
in a deployment that does not use `local`.

Protect both files from other users. The mode-0600 token file must be owned by
UID/GID `65532:65532` so the container can read it. Prefer a runtime secret
manager over a plaintext environment file in production.

### Mount a config file

For file-based configuration, omit the storage variables and mount the file at
the optional default path:

```sh
docker run --detach --name airplan \
  --publish 127.0.0.1:8080:8080 \
  --mount type=volume,source=airplan-data,target=/var/lib/airplan \
  --mount type=bind,source="$PWD/config.toml",\
target=/etc/airplan/config.toml,readonly \
  --mount type=bind,source="$PWD/airplan-token",\
target=/run/secrets/airplan-token,readonly \
  --env AIRPLAN_PROFILE=storage \
  --env AIRPLAN_SERVER_TOKEN_FILE=/run/secrets/airplan-token \
  ghcr.io/jimeh/airplan:<version>
```

The container discovers `/etc/airplan/config.toml` without
`AIRPLAN_CONFIG`. If `AIRPLAN_CONFIG` is set explicitly, the selected file must
exist.

### Use Docker Compose

A minimal Compose service is:

```yaml
services:
  airplan:
    image: ghcr.io/jimeh/airplan:<version>
    restart: unless-stopped
    ports:
      - "127.0.0.1:8080:8080"
    environment:
      AIRPLAN_PROFILE: storage
      AIRPLAN_SERVER_TOKEN_FILE: /run/secrets/airplan-token
    volumes:
      - airplan-data:/var/lib/airplan
      - ./config.toml:/etc/airplan/config.toml:ro
      - ./airplan-token:/run/secrets/airplan-token:ro

volumes:
  airplan-data:
```

Run one container against the volume. Anonymous volumes can become orphaned
when a container is replaced. For a state bind mount, make the host directory
writable by UID/GID `65532:65532`. Mode-0600 config and token bind mounts must
be owned by the same IDs.

The image declares `EXPOSE 8080`, which does not publish the port. If
`AIRPLAN_SERVER_PORT` changes, update the Docker port mapping, reverse-proxy
target, and external `/healthz` probe. The image contains no shell, probe
utility, credentials, config, token, or in-image healthcheck.

## Server option precedence

An explicit flag wins over its environment fallback, followed by the native
default:

| Concern                | Flag                    | Environment fallback                         |
| ---------------------- | ----------------------- | -------------------------------------------- |
| Listen address         | `--listen`              | `AIRPLAN_SERVER_HOST`, `AIRPLAN_SERVER_PORT` |
| Non-loopback consent   | `--allow-non-loopback`  | `AIRPLAN_SERVER_ALLOW_NON_LOOPBACK`          |
| Authentication mode    | `--auth-mode`           | `AIRPLAN_SERVER_AUTH_MODE`                   |
| Proxy auth consent     | `--trust-proxy-auth`    | `AIRPLAN_SERVER_TRUST_PROXY_AUTH`            |
| Multi-user isolation   | `--multi-user-prefix`   | `AIRPLAN_SERVER_MULTI_USER_PREFIX`           |
| Auth user header       | `--auth-user-header`    | `AIRPLAN_SERVER_AUTH_USER_HEADER`            |
| Token file             | `--token-file`          | `AIRPLAN_SERVER_TOKEN_FILE`                  |
| Hosted MCP origins     | `--allowed-origin`      | `AIRPLAN_SERVER_ALLOWED_ORIGINS`             |
| MCP resource URL       | `--mcp-resource-url`    | `AIRPLAN_SERVER_MCP_RESOURCE_URL`            |
| MCP auth server URLs   | `--mcp-auth-server-url` | `AIRPLAN_SERVER_MCP_AUTH_SERVER_URL`         |
| MCP OAuth scopes       | `--mcp-oauth-scopes`    | `AIRPLAN_SERVER_MCP_OAUTH_SCOPES`            |
| Upload spool directory | `--temp-dir`            | `AIRPLAN_SERVER_TEMP_DIR`                    |
| Log level              | `--log-level`           | `AIRPLAN_SERVER_LOG_LEVEL`                   |

`AIRPLAN_SERVER_TOKEN` is the alternative token-value source. Do not set it
together with a resolved token file. The origins environment value is a
comma-separated list. Server ports are decimal values from 0 through 65535, and
server booleans accept exactly `true` or `false`.

The image sets host `0.0.0.0`, port `8080`, and non-loopback consent `true`.
Native execution retains the safer `127.0.0.1:8080` and `false` defaults.

For the full wire contract and operation ownership rules, see
[SPEC.md section 11](../SPEC.md#11-backends-http-server-rest-api-and-mcp) and
the authoritative [OpenAPI schema](../api/openapi.yaml).
