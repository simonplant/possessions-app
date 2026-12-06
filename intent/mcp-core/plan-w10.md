# Plan: W10 hosting (platform-independent part)

Owner decision pending: the platform. This part produces what runs on any Linux host with Docker and a domain.

## Starting point (facts)

- `Dockerfile` builds a standalone Next image (non-root, healthcheck). `docker-compose.yml` is Postgres for
  development only. Migrations run with `drizzle-kit migrate`, which the standalone image does not contain.
- Rate limits key on the leftmost `X-Forwarded-For` entry (`getClientIdentifier`, `src/lib/rate-limit.ts`), which a
  client can forge (PLAN Risks).
- Auth.js breaks on a comma list in `X-Forwarded-Proto` (`KNOWN_BUGS.md`); the proxy must send one value.
- `NEXT_PUBLIC_APP_URL` is inlined into client bundles at build time; `AUTH_URL` is read at run time.

## Design

### Client address

- `TRUSTED_PROXY_HOPS` (integer ≥ 0, default 1): the client is the `X-Forwarded-For` entry that many places from the
  right, the address the nearest trusted proxy appended. 0 ignores `X-Forwarded-For` and `X-Real-IP` (direct
  exposure). A header with fewer entries than hops → its leftmost entry. Malformed values fall back to the default.
- Every caller of `getClientIdentifier` (proxy rate limits) gets this behaviour.

### Production stack (`deploy/`)

- `deploy/compose.yml`:
  - `db`: `postgres:18-alpine`, internal network only, volume `pgdata`, healthcheck.
  - `migrate`: the Dockerfile `builder` stage, `npx drizzle-kit migrate`, runs once after `db` is healthy.
  - `app`: the Dockerfile `runner` stage; `env_file: .env.production`; `LOCAL_STORAGE_PATH=/data/uploads` on volume
    `uploads`; `TRUSTED_PROXY_HOPS=1`; starts after `migrate` completes; no published port.
  - `caddy`: `caddy:2-alpine`, ports 80 and 443, `deploy/Caddyfile`, volumes for certificates.
- `deploy/Caddyfile`: `{$DOMAIN}` → `reverse_proxy app:3000`. Caddy replaces client-sent `X-Forwarded-For` and
  `X-Forwarded-Proto` with single values (no `trusted_proxies`), so the app sees one client address and one scheme.
- `Dockerfile`: `ARG NEXT_PUBLIC_APP_URL` passed to the build; `/data/uploads` owned by the runtime user.
- `deploy/.env.production.example`: every variable the stack needs, no values.
- `deploy/README.md`: DNS → `cp .env.production.example .env.production` → `docker compose up -d --build` → seed
  demo (optional) → connect a client; backups (`pg_dump` and the `uploads` volume); upgrade (`git pull`, `up -d
--build`).

## Tests

| Test                                                                                                                                                                                                                                                                                                                                                                                                                              |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| In-process (proxy rate limit): with hops 1, two requests whose forged leftmost `X-Forwarded-For` differ but whose rightmost entry is the same share one bucket and hit the limit together; requests whose rightmost entries differ use separate buckets. Hops 0: `X-Forwarded-For` ignored. Hops 2: second from the right. Fewer entries than hops → leftmost. Unset or malformed → hops 1.                                       |
| Real stack (verifier, not CI): `docker compose -f deploy/compose.yml up -d --build` with `DOMAIN=localhost` (Caddy internal CA); `https://localhost/api/health` healthy; MCP `initialize` over HTTPS with an API key; a forged `X-Forwarded-For` does not change the rate-limit bucket; `X-Forwarded-Proto` reaches the app as one value (Auth.js session works through sign-in); `docker compose down` keeps data on `up` again. |

## Risks

- A load balancer in front of Caddy adds a hop: `trusted_proxies` in the Caddyfile and `TRUSTED_PROXY_HOPS=2`.
- Single host: no failover; backups are the operator's job (`deploy/README.md`).

## Rejected options

- Migrations inside the app container at start: the standalone image lacks drizzle-kit and running DDL from every
  replica races.
- Trusting client `X-Forwarded-*` in Caddy: forgeable.
