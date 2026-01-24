# GCP Configuration Directory

This directory contains configuration files for deploying to Google Cloud Platform.

## Files

| File | Purpose |
|------|---------|
| `cloudrun.yaml` | Cloud Run service definition with environment variables and scaling config |
| `cloudsql-proxy.sh` | Script to run Cloud SQL Auth Proxy for local development |
| `redis.conf` | Redis configuration for the GCE VM |
| `workers.service` | Systemd unit file for the workers container on GCE |

## Usage

### Local Development with Cloud SQL

To connect to your Cloud SQL database locally:

```bash
# Start the proxy (requires gcloud authentication)
.gcp/cloudsql-proxy.sh

# In another terminal, use this DATABASE_URL:
DATABASE_URL=postgresql://USER:PASSWORD@localhost:5432/possessions npm run dev
```

### Deploying to Cloud Run

The `cloudrun.yaml` file is used by the GitHub Actions workflow. For manual deployment:

```bash
# Substitute environment variables and deploy
envsubst < .gcp/cloudrun.yaml | gcloud run services replace - --region=$GCP_REGION
```

### Setting up the GCE VM

See [DEPLOYMENT.md](../DEPLOYMENT.md) for complete setup instructions.

## Environment Variables

These variables are used in the configuration files:

| Variable | Description |
|----------|-------------|
| `GCP_PROJECT_ID` | Your GCP project ID |
| `GCP_REGION` | Deployment region (e.g., `us-central1`) |
| `GCP_SA_EMAIL` | Service account email |
| `GCS_BUCKET_NAME` | Cloud Storage bucket for photos |
| `IMAGE_TAG` | Docker image tag (usually `latest` or git SHA) |
| `APP_URL` | Public URL of your app |

## Credentials

**Important**: Never commit credentials to git!

- Service account keys should be stored in `.gcp/*.json` (gitignored)
- Use `GOOGLE_APPLICATION_CREDENTIALS` environment variable for local development
- In production, use GCE metadata server or Workload Identity

## Security Notes

1. The `redis.conf` disables dangerous commands (FLUSHDB, FLUSHALL, CONFIG, DEBUG)
2. Redis requires password authentication (`REDIS_PASSWORD` environment variable)
3. Cloud Run uses Secret Manager for sensitive environment variables
4. The workers service runs with resource limits to prevent runaway processes
