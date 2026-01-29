# GCP Configuration Directory

Configuration files for deploying to Google Cloud Platform.

## Files

| File | Purpose |
|------|---------|
| `cloudrun.yaml` | Cloud Run service definition with environment variables and scaling config |
| `cloudsql-proxy.sh` | Script to run Cloud SQL Auth Proxy for local development |
| `pgbouncer.ini` | PgBouncer connection pooler config (transaction mode, 15 connections) |
| `redis.conf` | Redis configuration (256MB, `noeviction` policy for BullMQ) |
| `workers.service` | Systemd unit file for the workers container on GCE |

## Workers Service

The `workers.service` file is deployed to the GCE VM on every deploy via the
GitHub Actions workflow. It runs the workers Docker container with `node dist/workers.js`
(pre-compiled with esbuild, production deps only).

Key settings:
- `TimeoutStartSec=300` — allows time for Docker image pulls
- `ExecStartPre` removes stale containers before starting
- `ExecStop` tolerates failures (container may already be stopped)
- Environment variables loaded from `/etc/possessions/workers.env`

## Redis

Redis is configured with `noeviction` policy as required by BullMQ. The `CONFIG`
command is disabled for security — changes must be made in `redis.conf` and
Redis restarted.

## Local Development with Cloud SQL

```bash
# Start the proxy (requires gcloud authentication)
.gcp/cloudsql-proxy.sh

# In another terminal, use this DATABASE_URL:
DATABASE_URL=postgresql://USER:PASSWORD@localhost:5432/possessions npm run dev
```

## Environment Variables

| Variable | Description |
|----------|-------------|
| `GCP_PROJECT_ID` | Your GCP project ID |
| `GCP_REGION` | Deployment region (e.g., `us-central1`) |
| `DATABASE_URL` | PostgreSQL connection string (via PgBouncer) |
| `REDIS_URL` | Redis connection string |
| `ANTHROPIC_API_KEY` | Claude API key for AI features |

## Security Notes

1. Redis disables dangerous commands (FLUSHDB, FLUSHALL, CONFIG, DEBUG)
2. Redis requires password authentication
3. Cloud Run uses Secret Manager for sensitive environment variables
4. GitHub Actions uses Workload Identity Federation (no service account keys)
5. Workers service runs with resource limits (384MB memory, 50% CPU)
