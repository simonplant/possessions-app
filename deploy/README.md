# Deploy

One Linux host with Docker, a domain, and ports 80 and 443 open. The stack: Postgres, a one-shot migration job,
the app, and Caddy (automatic TLS).

## First start

1. Point the domain's DNS (A/AAAA) at the host.
2. `cp deploy/.env.production.example deploy/.env.production` and fill it in.
3. `docker compose -f deploy/compose.yml --env-file deploy/.env.production up -d --build`
4. `curl https://<DOMAIN>/api/health` → `"status":"healthy"`.
5. Optional demo account: set `DEMO_EMAIL` and `DEMO_PASSWORD`, then
   `docker compose -f deploy/compose.yml --env-file deploy/.env.production run --rm migrate npm run db:seed-demo`.
6. Connect a client to `https://<DOMAIN>/api/mcp` (README, Connect).

## Tailscale Funnel host

Funnel terminates TLS, so Caddy stays off and the app listens on `127.0.0.1:3080`: set `DOMAIN` to the Funnel host
name, add `-f deploy/compose.funnel.yml` to every command, then `tailscale funnel --bg 3080`.

## Operate

| Task            | Command (from the repo root, `C="docker compose -f deploy/compose.yml --env-file deploy/.env.production"`, plus the overlay on a Funnel host) |
| --------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| Upgrade         | `git pull && $C up -d --build` (migrations run before the app starts)                                                                         |
| Logs            | `$C logs -f app`                                                                                                                              |
| Database backup | `$C exec db pg_dump -U possessions possessions > backup.sql`                                                                                  |
| File backup     | `docker run --rm -v possessions-prod_uploads:/u -v "$PWD":/b alpine tar czf /b/uploads.tgz -C /u .`                                           |
| Stop            | `$C down` (volumes keep the data)                                                                                                             |

## Notes

- Caddy ignores client-sent `X-Forwarded-*` headers, so the app sees one client address and one scheme
  (`TRUSTED_PROXY_HOPS=1`). Behind a load balancer, add `trusted_proxies static <its address range>` inside
  `reverse_proxy` in `deploy/Caddyfile` (so Caddy appends to the balancer's `X-Forwarded-For` instead of replacing
  it) and set `TRUSTED_PROXY_HOPS=2`; a balancer that forwards plain HTTP also needs `auto_https off` and an
  `http://` site address.
- `NEXT_PUBLIC_APP_URL` (from `DOMAIN`) and `NEXT_PUBLIC_SENTRY_DSN` are built into the image; changing them needs
  `up -d --build`.
- Photos and documents live in the `uploads` volume unless `STORAGE_PROVIDER=gcs`.
