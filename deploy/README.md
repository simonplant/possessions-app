# Deploy

One Linux host with Docker, a domain, and ports 80 and 443 open. The stack: Postgres, a one-shot migration job,
the app, and Caddy (automatic TLS).

## First start

1. Point the domain's DNS (A/AAAA) at the host.
2. `cp deploy/.env.production.example deploy/.env.production` and fill it in.
3. `docker compose -f deploy/compose.yml --env-file deploy/.env.production up -d --build`
4. `curl https://<DOMAIN>/api/health` → `"database":"healthy"`.
5. Optional demo account: set `DEMO_EMAIL` and `DEMO_PASSWORD`, then
   `docker compose -f deploy/compose.yml --env-file deploy/.env.production run --rm migrate npm run db:seed-demo`.
6. Connect a client to `https://<DOMAIN>/api/mcp` (README, Connect).

## Operate

| Task            | Command (from the repo root, `C="docker compose -f deploy/compose.yml --env-file deploy/.env.production"`) |
| --------------- | ---------------------------------------------------------------------------------------------------------- |
| Upgrade         | `git pull && $C up -d --build` (migrations run before the app starts)                                      |
| Logs            | `$C logs -f app`                                                                                           |
| Database backup | `$C exec db pg_dump -U possessions possessions > backup.sql`                                               |
| File backup     | `docker run --rm -v possessions_uploads:/u -v "$PWD":/b alpine tar czf /b/uploads.tgz -C /u .`             |
| Stop            | `$C down` (volumes keep the data)                                                                          |

## Notes

- Caddy ignores client-sent `X-Forwarded-*` headers, so the app sees one client address and one scheme
  (`TRUSTED_PROXY_HOPS=1`). Behind another TLS-terminating proxy or load balancer, set `TRUSTED_PROXY_HOPS=2`.
- `NEXT_PUBLIC_APP_URL` is built into the image from `DOMAIN`; changing the domain needs `up -d --build`.
- Photos and documents live in the `uploads` volume unless `STORAGE_PROVIDER=gcs`.
