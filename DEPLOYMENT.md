# Deployment Guide - Google Cloud Platform

This guide covers deploying the Possessions App to GCP with:
- **Cloud Run** for the Next.js application (serverless, scales to zero)
- **GCE e2-micro** for Redis and BullMQ workers (free tier, always-on)
- **Cloud SQL** for PostgreSQL (managed database)
- **Cloud Storage** for photos (S3-compatible object storage)

## Architecture

```
                    Internet
                        │
                  ┌─────┴─────┐
                  │ Cloud Run │
                  │ (Next.js) │
                  └─────┬─────┘
        ┌───────────────┼───────────────┐
        │               │               │
   ┌────┴────┐    ┌─────┴─────┐   ┌─────┴─────┐
   │Cloud SQL│    │GCE e2-micro│  │  Cloud    │
   │(Postgres)│   │Redis+Workers│  │ Storage  │
   └─────────┘    └───────────┘   └──────────┘
```

## Cost Estimate

| Service | Spec | Monthly Cost |
|---------|------|--------------|
| Cloud Run | 0-10 instances, 512MB | $0-15 (scales to zero) |
| Cloud SQL | db-f1-micro, 10GB | $7-10 |
| GCE | e2-micro (free tier) | $0 |
| Cloud Storage | ~5GB photos | $0.02/GB |
| Artifact Registry | Docker images | ~$0.10/GB |
| **Total** | | **~$15-25/month** |

## Prerequisites

1. **GCP Account** with billing enabled
2. **GCP Project** created
3. **gcloud CLI** installed and authenticated:
   ```bash
   brew install google-cloud-sdk  # macOS
   # or https://cloud.google.com/sdk/docs/install

   gcloud auth login
   gcloud config set project YOUR_PROJECT_ID
   ```

4. **Docker** installed (for local building)

## Initial Setup

### 1. Set Environment Variables

```bash
export GCP_PROJECT_ID=your-project-id
export GCP_REGION=us-central1  # or your preferred region
```

### 2. Run Infrastructure Setup

```bash
# Preview what will be created
./scripts/gcp-setup.sh --dry-run

# Create all resources
./scripts/gcp-setup.sh
```

This creates:
- Cloud SQL PostgreSQL instance
- GCE e2-micro VM
- Cloud Storage bucket (public for photos)
- Artifact Registry repository
- Service account with minimal permissions
- Required firewall rules

**Save the output!** It contains:
- Database password
- Redis password
- Connection strings

### 3. Configure Secrets in Secret Manager

```bash
# Database URL
echo 'postgresql://possessions:YOUR_DB_PASSWORD@/possessions?host=/cloudsql/PROJECT:REGION:possessions-db' | \
  gcloud secrets versions add database-url --data-file=-

# Redis URL (use the GCE internal IP from setup output)
echo 'redis://:YOUR_REDIS_PASSWORD@10.x.x.x:6379' | \
  gcloud secrets versions add redis-url --data-file=-

# Auth secret (generate a random 32+ character string)
openssl rand -base64 32 | gcloud secrets versions add auth-secret --data-file=-

# Anthropic API key
echo 'sk-ant-your-api-key' | gcloud secrets versions add anthropic-api-key --data-file=-
```

### 4. Set Up Redis and Workers on GCE

```bash
export REDIS_PASSWORD=your-redis-password

./scripts/gcp-redis-setup.sh
```

This installs and configures:
- Redis server with authentication
- Docker for running workers
- Systemd service for auto-start
- Health check script

### 5. Configure GitHub Secrets

Add these secrets to your GitHub repository (Settings → Secrets and variables → Actions):

| Secret | Value |
|--------|-------|
| `GCP_PROJECT_ID` | Your GCP project ID |
| `GCP_SA_KEY` | Service account JSON key (base64 encoded) |
| `GCP_REGION` | Your deployment region (e.g., `us-central1`) |
| `APP_URL` | Your app's public URL |

**To get the service account key:**
```bash
# Create and download key
gcloud iam service-accounts keys create key.json \
  --iam-account=possessions-sa@YOUR_PROJECT_ID.iam.gserviceaccount.com

# Base64 encode for GitHub secret
cat key.json | base64 | pbcopy  # macOS (copies to clipboard)
# or
cat key.json | base64 -w 0      # Linux

# Delete local key file after adding to GitHub
rm key.json
```

### 6. Initial Deployment

Push to `main` or manually trigger the workflow:

```bash
git push origin main

# Or trigger manually
gh workflow run deploy-gcp.yml
```

## Manual Deployment

### Deploy App to Cloud Run

```bash
# Build and push image
docker build -t $GCP_REGION-docker.pkg.dev/$GCP_PROJECT_ID/possessions/app:latest .
docker push $GCP_REGION-docker.pkg.dev/$GCP_PROJECT_ID/possessions/app:latest

# Deploy
gcloud run deploy possessions-app \
  --image=$GCP_REGION-docker.pkg.dev/$GCP_PROJECT_ID/possessions/app:latest \
  --region=$GCP_REGION \
  --platform=managed \
  --allow-unauthenticated \
  --service-account=possessions-sa@$GCP_PROJECT_ID.iam.gserviceaccount.com \
  --add-cloudsql-instances=$GCP_PROJECT_ID:$GCP_REGION:possessions-db \
  --set-env-vars="NODE_ENV=production,STORAGE_PROVIDER=gcs,GCS_BUCKET_NAME=$GCP_PROJECT_ID-possessions-photos,GCP_PROJECT_ID=$GCP_PROJECT_ID" \
  --set-secrets="DATABASE_URL=database-url:latest,REDIS_URL=redis-url:latest,AUTH_SECRET=auth-secret:latest,ANTHROPIC_API_KEY=anthropic-api-key:latest"
```

### Deploy Workers to GCE

```bash
# Build and push workers image
docker build -f Dockerfile.workers -t $GCP_REGION-docker.pkg.dev/$GCP_PROJECT_ID/possessions/workers:latest .
docker push $GCP_REGION-docker.pkg.dev/$GCP_PROJECT_ID/possessions/workers:latest

# Update on GCE
./scripts/gcp-redis-setup.sh --update
```

### Run Database Migrations

```bash
# Start Cloud SQL proxy locally
.gcp/cloudsql-proxy.sh &

# Run migrations
DATABASE_URL="postgresql://possessions:PASSWORD@localhost:5432/possessions" npm run db:push

# Stop proxy
fg && Ctrl+C
```

## Local Development with GCP Resources

### Connect to Cloud SQL

```bash
# Start the proxy
.gcp/cloudsql-proxy.sh

# In .env.local, use:
DATABASE_URL=postgresql://possessions:YOUR_PASSWORD@localhost:5432/possessions
```

### Use GCS for Photos

```bash
# In .env.local:
STORAGE_PROVIDER=gcs
GCS_BUCKET_NAME=your-project-possessions-photos
GOOGLE_APPLICATION_CREDENTIALS=/path/to/service-account-key.json
```

## Operations

### View Logs

```bash
# Cloud Run logs
gcloud run services logs read possessions-app --region=$GCP_REGION

# Workers logs (on GCE)
gcloud compute ssh possessions-workers --zone=$GCP_REGION-a \
  --command='sudo journalctl -u possessions-workers -f'

# Redis logs
gcloud compute ssh possessions-workers --zone=$GCP_REGION-a \
  --command='sudo tail -f /var/log/redis/redis.log'
```

### Health Checks

```bash
# App health
curl https://your-app.run.app/api/health

# GCE services
gcloud compute ssh possessions-workers --zone=$GCP_REGION-a \
  --command='REDIS_PASSWORD=xxx possessions-health'
```

### Restart Services

```bash
# Restart Cloud Run (deploy same image)
gcloud run services update possessions-app --region=$GCP_REGION

# Restart workers
gcloud compute ssh possessions-workers --zone=$GCP_REGION-a \
  --command='sudo systemctl restart possessions-workers'

# Restart Redis
gcloud compute ssh possessions-workers --zone=$GCP_REGION-a \
  --command='sudo systemctl restart redis'
```

### Scale Cloud Run

```bash
# Set minimum instances (avoid cold starts)
gcloud run services update possessions-app \
  --min-instances=1 \
  --region=$GCP_REGION

# Set to zero (save money)
gcloud run services update possessions-app \
  --min-instances=0 \
  --region=$GCP_REGION
```

## Troubleshooting

### Cloud Run deployment fails

1. Check build logs in GitHub Actions
2. Verify image exists in Artifact Registry:
   ```bash
   gcloud artifacts docker images list $GCP_REGION-docker.pkg.dev/$GCP_PROJECT_ID/possessions
   ```
3. Check Cloud Run logs:
   ```bash
   gcloud run services logs read possessions-app --region=$GCP_REGION --limit=50
   ```

### Database connection issues

1. Verify Cloud SQL instance is running:
   ```bash
   gcloud sql instances describe possessions-db
   ```
2. Check secret is set correctly:
   ```bash
   gcloud secrets versions access latest --secret=database-url
   ```
3. Ensure service account has `roles/cloudsql.client`

### Workers not processing jobs

1. Check Redis connectivity:
   ```bash
   gcloud compute ssh possessions-workers --zone=$GCP_REGION-a \
     --command='redis-cli -a $REDIS_PASSWORD ping'
   ```
2. Check workers service status:
   ```bash
   gcloud compute ssh possessions-workers --zone=$GCP_REGION-a \
     --command='sudo systemctl status possessions-workers'
   ```
3. Check workers logs for errors

### Photos not uploading

1. Verify bucket exists and is public:
   ```bash
   gcloud storage buckets describe gs://$GCP_PROJECT_ID-possessions-photos
   ```
2. Check STORAGE_PROVIDER env var is set to 'gcs'
3. Verify service account has `roles/storage.admin`

### Cold start is slow

Cloud Run cold starts can take 5-10 seconds. Options:
1. Set `--min-instances=1` to keep one instance warm
2. Enable startup CPU boost (already configured)
3. Optimize Docker image size

## Backup Strategy

The app uses multiple backup mechanisms to ensure data durability.

### Cloud SQL Managed Backups

Cloud SQL provides automatic daily backups with Point-in-time recovery:
- Automatic backups run daily at 04:00 UTC
- Point-in-time recovery available for up to 7 days
- Backups are geo-redundant by default

```bash
# Create manual backup
gcloud sql backups create --instance=possessions-db

# List backups
gcloud sql backups list --instance=possessions-db
```

### Local Database Backups

For additional backup control, use the local backup scripts:

```bash
# Create a local backup
npm run db:backup

# Backup to specific directory
./scripts/db-backup.sh --output-dir /path/to/backups
```

### Restore Procedure

To restore from a Cloud SQL backup:

```bash
# Restore from Cloud SQL backup
gcloud sql backups restore BACKUP_ID --restore-instance=possessions-db
```

To restore from a local backup:

```bash
# Restore from local backup file
npm run db:restore
./scripts/db-restore.sh /path/to/backup.sql
```

### Backup Retention Policy

| Type | Retention | Storage Location |
|------|-----------|------------------|
| Daily | 7 days | Cloud SQL automatic |
| Weekly | 4 weeks | Local / Cloud Storage |
| Monthly | 12 months | Cloud Storage archive |

### Typical Backup Sizes

| Data Volume | Backup Size | Backup Time |
|-------------|-------------|-------------|
| < 1000 items | < 100MB | < 10 min |
| 1000-10000 items | 100MB-1GB | 10-30 min |
| > 10000 items | 1GB+ | 30+ min |

### Disaster Recovery Procedure

1. **Assess damage** - Determine what data was lost
2. **Stop traffic** - Update Cloud Run to maintenance mode
3. **Restore database** - Use most recent backup
4. **Verify data** - Run integrity checks
5. **Restore service** - Resume normal traffic
6. **Post-mortem** - Document incident and improvements

### Backup Verification Checklist

- [ ] Backup completed without errors
- [ ] Backup file size is reasonable (not 0 bytes)
- [ ] Test restore to staging environment monthly
- [ ] Verify critical data is present after restore
- [ ] Document backup location and credentials

### Pre-Migration Backup Checklist

Before any major migration or upgrade:

- [ ] Create fresh database backup
- [ ] Download backup to local machine
- [ ] Verify backup integrity
- [ ] Document current state (row counts, etc.)
- [ ] Test restore procedure
- [ ] Have rollback plan ready

### Redis Data

Redis RDB snapshots are stored in `/var/lib/redis/dump.rdb` on the GCE VM.

```bash
# Copy backup locally
gcloud compute scp possessions-workers:/var/lib/redis/dump.rdb ./redis-backup.rdb \
  --zone=$GCP_REGION-a
```

### Photos

Cloud Storage provides 99.999999999% durability. For additional backup:

```bash
# Sync to another bucket or local
gcloud storage rsync gs://$GCP_PROJECT_ID-possessions-photos gs://backup-bucket
```

## Cleanup

To remove all GCP resources:

```bash
# Delete Cloud Run service
gcloud run services delete possessions-app --region=$GCP_REGION

# Delete GCE VM
gcloud compute instances delete possessions-workers --zone=$GCP_REGION-a

# Delete Cloud SQL instance (CAUTION: data loss)
gcloud sql instances delete possessions-db

# Delete Cloud Storage bucket (CAUTION: data loss)
gcloud storage rm -r gs://$GCP_PROJECT_ID-possessions-photos

# Delete Artifact Registry repository
gcloud artifacts repositories delete possessions --location=$GCP_REGION

# Delete secrets
for secret in database-url redis-url auth-secret anthropic-api-key; do
  gcloud secrets delete $secret
done

# Delete service account
gcloud iam service-accounts delete possessions-sa@$GCP_PROJECT_ID.iam.gserviceaccount.com

# Delete firewall rule
gcloud compute firewall-rules delete allow-internal-redis
```
