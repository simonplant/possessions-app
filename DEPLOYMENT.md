# GCP Deployment Guide

Complete guide for deploying the Possessions App to Google Cloud Platform.

---

## Table of Contents

- [Architecture Overview](#architecture-overview)
- [Prerequisites](#prerequisites)
- [Quick Start](#quick-start)
- [Step-by-Step Setup](#step-by-step-setup)
  - [1. GCP Project Setup](#1-gcp-project-setup)
  - [2. Infrastructure Provisioning](#2-infrastructure-provisioning)
  - [3. Redis and Workers Setup](#3-redis-and-workers-setup)
  - [4. Secret Manager Configuration](#4-secret-manager-configuration)
  - [5. GitHub Actions Setup](#5-github-actions-setup)
- [Manual Deployment](#manual-deployment)
- [Environment Variables Reference](#environment-variables-reference)
- [Operations](#operations)
- [Troubleshooting](#troubleshooting)
- [Backup and Recovery](#backup-and-recovery)
- [Cost Breakdown](#cost-breakdown)
- [Cleanup](#cleanup)

---

## Architecture Overview

```
                                   GOOGLE CLOUD PLATFORM
    ┌─────────────────────────────────────────────────────────────────────────────────────┐
    │                                                                                     │
    │   ┌─────────────────────────────────────────────────────────────────────────────┐   │
    │   │                        CLOUD RUN (Serverless)                               │   │
    │   │                                                                             │   │
    │   │   ┌───────────────────────────────────────────────────────────────────┐     │   │
    │   │   │                    possessions-app                                │     │   │
    │   │   │                                                                   │     │   │
    │   │   │   Next.js 16 Application                                          │     │   │
    │   │   │   - Server-side rendering                                         │     │   │
    │   │   │   - API routes (272 endpoints)                                    │     │   │
    │   │   │   - Auto-scaling: 0-10 instances                                  │     │   │
    │   │   │   - Memory: 512MB per instance                                    │     │   │
    │   │   │   - CPU: 1 vCPU per instance                                      │     │   │
    │   │   │                                                                   │     │   │
    │   │   └───────────────────────────────────────────────────────────────────┘     │   │
    │   │                              │                                              │   │
    │   └──────────────────────────────┼──────────────────────────────────────────────┘   │
    │                                  │                                                  │
    │                    ┌─────────────┼─────────────┬─────────────────────┐              │
    │                    │             │             │                     │              │
    │                    ▼             ▼             ▼                     ▼              │
    │   ┌────────────────────┐ ┌─────────────┐ ┌─────────────┐ ┌──────────────────────┐   │
    │   │    CLOUD SQL       │ │ SECRET MGR  │ │   GCE VM    │ │   CLOUD STORAGE      │   │
    │   │                    │ │             │ │             │ │                      │   │
    │   │  PostgreSQL 18     │ │ Stores:     │ │ e2-micro    │ │  {project}-photos    │   │
    │   │  - db-f1-micro     │ │ - DB URL    │ │             │ │                      │   │
    │   │  - 10GB SSD        │ │ - Redis URL │ │ ┌─────────┐ │ │  - Public photos     │   │
    │   │  - Auto-backup     │ │ - Auth key  │ │ │  Redis  │ │ │  - CORS enabled      │   │
    │   │  - Daily 04:00 UTC │ │ - API keys  │ │ │  256MB  │ │ │  - Auto CDN          │   │
    │   │                    │ │             │ │ └────┬────┘ │ │                      │   │
    │   │  Connection:       │ │             │ │      │      │ │                      │   │
    │   │  /cloudsql/...     │ │             │ │ ┌────┴────┐ │ │                      │   │
    │   │                    │ │             │ │ │ Workers │ │ │                      │   │
    │   └────────────────────┘ └─────────────┘ │ │ Docker  │ │ └──────────────────────┘   │
    │                                          │ │ 384MB   │ │                            │
    │                                          │ └─────────┘ │                            │
    │                                          │             │                            │
    │                                          │ possessions-│                            │
    │                                          │ workers VM  │                            │
    │                                          └─────────────┘                            │
    │                                                                                     │
    │   ┌─────────────────────────────────────────────────────────────────────────────┐   │
    │   │                        ARTIFACT REGISTRY                                    │   │
    │   │                                                                             │   │
    │   │   Docker Images:                                                            │   │
    │   │   - possessions/app:latest     (Next.js application)                        │   │
    │   │   - possessions/workers:latest (BullMQ background workers)                  │   │
    │   │                                                                             │   │
    │   └─────────────────────────────────────────────────────────────────────────────┘   │
    │                                                                                     │
    └─────────────────────────────────────────────────────────────────────────────────────┘

                                       │
                                       │ HTTPS
                                       │
                                  ┌────┴────┐
                                  │  Users  │
                                  │ (Web +  │
                                  │ Mobile) │
                                  └─────────┘
```

### Component Summary

| Component           | GCP Service          | Specification                        | Purpose                                        |
| ------------------- | -------------------- | ------------------------------------ | ---------------------------------------------- |
| Web App             | Cloud Run            | 0-10 instances, 512MB, 1 vCPU        | Next.js application with API routes            |
| Database            | Cloud SQL            | PostgreSQL 18, db-f1-micro, 10GB     | Persistent data storage                        |
| **Connection Pool** | **PgBouncer on GCE** | **15 connections, transaction mode** | **Central DB connection pooling**              |
| Cloud SQL Proxy     | Docker on GCE        | Connects to Cloud SQL                | Secure database access from GCE                |
| Queue               | Redis on GCE         | 256MB max memory                     | BullMQ job queue                               |
| Workers             | Docker on GCE        | 384MB limit, 50% CPU                 | Background job processing                      |
| Photos              | Cloud Storage        | Standard class, public read          | User photo uploads                             |
| Secrets             | Secret Manager       | 4 secrets                            | DATABASE_URL, REDIS_URL, AUTH_SECRET, API keys |
| Images              | Artifact Registry    | Docker format                        | Container image storage                        |
| Service Account     | IAM                  | possessions-sa                       | Minimal-privilege access                       |

### Data Flow

1. **User Request** -> Cloud Run (Next.js handles SSR + API)
2. **Database Query** -> PgBouncer (port 6432) -> Cloud SQL Auth Proxy -> Cloud SQL
3. **Async Job** -> Redis queue -> Workers container processes job
4. **Photo Upload** -> Cloud Storage bucket -> Public URL returned
5. **AI Analysis** -> Workers call Anthropic API -> Results stored in DB

### Connection Pooling Architecture

```
┌─────────────┐     ┌─────────────┐     ┌─────────────────────────────────────────┐
│  Cloud Run  │────▶│  PgBouncer  │────▶│  Cloud SQL Auth Proxy  ──▶  Cloud SQL  │
│  (0-10)     │     │  (port 6432)│     │  (Unix socket)                         │
│  3 conn/inst│     │  15 pool    │     │                                        │
└─────────────┘     └─────────────┘     └─────────────────────────────────────────┘
                           │
                    GCE VM (possessions-workers)
```

- **Cloud Run**: Each instance limited to 3 DB connections (configurable via `DB_POOL_MAX`)
- **PgBouncer**: Transaction mode pooling, 15 active connections, 200 max clients
- **Cloud SQL**: db-f1-micro supports ~25 connections (leaves headroom for admin)

---

## Prerequisites

### Required Tools

#### 1. Google Cloud CLI (gcloud)

```bash
# macOS
brew install google-cloud-sdk

# Linux (Debian/Ubuntu)
sudo apt-get install apt-transport-https ca-certificates gnupg curl
echo "deb [signed-by=/usr/share/keyrings/cloud.google.gpg] https://packages.cloud.google.com/apt cloud-sdk main" | sudo tee /etc/apt/sources.list.d/google-cloud-sdk.list
curl https://packages.cloud.google.com/apt/doc/apt-key.gpg | sudo gpg --dearmor -o /usr/share/keyrings/cloud.google.gpg
sudo apt-get update && sudo apt-get install google-cloud-cli

# Windows
# Download installer from https://cloud.google.com/sdk/docs/install-sdk#windows

# Verify installation
gcloud --version
# Google Cloud SDK 458.0.0 or higher required
```

#### 2. Docker

```bash
# macOS
brew install docker

# Linux
curl -fsSL https://get.docker.com | sh

# Verify
docker --version
docker info  # Should show Docker is running
```

#### 3. Node.js 26+

```bash
# Using nvm (recommended)
nvm install 22
nvm use 22

# Verify
node --version  # v22.x.x
npm --version   # 10.x.x
```

### Required Accounts and Keys

| Account       | Purpose              | How to Get                                                           |
| ------------- | -------------------- | -------------------------------------------------------------------- |
| GCP Account   | Cloud infrastructure | [console.cloud.google.com](https://console.cloud.google.com)         |
| GCP Billing   | Pay for resources    | Enable in GCP Console > Billing                                      |
| Anthropic API | AI vision and chat   | [console.anthropic.com](https://console.anthropic.com/settings/keys) |
| GitHub        | CI/CD automation     | [github.com](https://github.com)                                     |

### Verify Prerequisites

Run this checklist before starting:

```bash
# 1. gcloud CLI installed and recent
gcloud --version | head -1
# Expected: Google Cloud SDK 458.0.0 or higher

# 2. Authenticated to GCP
gcloud auth list
# Expected: Your account listed with * (active)

# 3. Docker running
docker info > /dev/null 2>&1 && echo "Docker: OK" || echo "Docker: NOT RUNNING"

# 4. Node.js 26+
node -v
# Expected: v22.x.x

# 5. npm 10+
npm -v
# Expected: 10.x.x
```

---

## Quick Start

For experienced users. Expand each section for details.

```bash
# 1. Set environment variables
export GCP_PROJECT_ID=your-project-id
export GCP_REGION=us-central1

# 2. Authenticate and set project
gcloud auth login
gcloud config set project $GCP_PROJECT_ID

# 3. Provision infrastructure (~10 minutes)
./scripts/gcp-setup.sh
# SAVE THE OUTPUT - contains passwords and connection strings!

# 4. Set up Redis and workers on GCE
export REDIS_PASSWORD=<from-step-3-output>
./scripts/gcp-redis-setup.sh

# 5. Add secrets to Secret Manager
# Use connection strings from step 3 output
echo 'postgresql://possessions:PASS@/possessions?host=/cloudsql/PROJECT:REGION:possessions-db' | \
  gcloud secrets versions add database-url --data-file=-
echo 'redis://:REDIS_PASS@GCE_IP:6379' | \
  gcloud secrets versions add redis-url --data-file=-
openssl rand -base64 32 | gcloud secrets versions add auth-secret --data-file=-
echo 'sk-ant-api03-...' | gcloud secrets versions add anthropic-api-key --data-file=-

# 6. Configure GitHub secrets (see section below)

# 7. Deploy
git push origin main
```

---

## Step-by-Step Setup

### 1. GCP Project Setup

#### Create a New GCP Project

```bash
# Create project
gcloud projects create possessions-prod --name="Possessions App"

# Set as active project
gcloud config set project possessions-prod

# Verify
gcloud config get project
```

#### Link Billing Account

```bash
# List available billing accounts
gcloud billing accounts list

# Link billing to project
gcloud billing projects link possessions-prod \
  --billing-account=BILLING_ACCOUNT_ID
```

You can also do this in the [GCP Console](https://console.cloud.google.com/billing/linkedaccount).

#### Enable Required APIs

The setup script enables these automatically, but for manual setup:

```bash
gcloud services enable \
  run.googleapis.com \
  sqladmin.googleapis.com \
  compute.googleapis.com \
  storage.googleapis.com \
  artifactregistry.googleapis.com \
  secretmanager.googleapis.com

# Verify APIs are enabled
gcloud services list --enabled | grep -E "(run|sql|compute|storage|artifact|secret)"
```

### 2. Infrastructure Provisioning

#### Set Environment Variables

```bash
# Required
export GCP_PROJECT_ID=your-project-id
export GCP_REGION=us-central1  # Choose your region

# Optional (defaults shown)
export CLOUD_SQL_TIER=db-f1-micro      # Database size
export GCE_MACHINE_TYPE=e2-micro       # Worker VM size
```

#### Run Infrastructure Setup

```bash
# Preview what will be created (no changes made)
./scripts/gcp-setup.sh --dry-run

# Create all resources (takes ~10 minutes)
./scripts/gcp-setup.sh
```

#### What Gets Created

| Resource           | Name                                                            | Purpose                               |
| ------------------ | --------------------------------------------------------------- | ------------------------------------- |
| Cloud SQL Instance | `possessions-db`                                                | PostgreSQL 18 database                |
| Cloud SQL Database | `possessions`                                                   | Application database                  |
| Cloud SQL User     | `possessions`                                                   | Database credentials                  |
| GCE VM             | `possessions-workers`                                           | Redis + worker container host         |
| Storage Bucket     | `{project}-possessions-photos`                                  | Photo uploads                         |
| Artifact Registry  | `possessions`                                                   | Docker image repository               |
| Service Account    | `possessions-sa`                                                | Limited-privilege SA                  |
| Firewall Rule      | `allow-internal-redis`                                          | Internal Redis access (port 6379)     |
| Firewall Rule      | `allow-internal-pgbouncer`                                      | Internal PgBouncer access (port 6432) |
| Secrets (empty)    | `database-url`, `redis-url`, `auth-secret`, `anthropic-api-key` | Placeholders                          |

#### Save the Output

The script outputs critical information. Save these securely:

```
======================================
  Setup Complete!
======================================

Resources created:
  Cloud SQL:    possessions-db
  GCE VM:       possessions-workers (10.128.0.2)
  Bucket:       gs://your-project-possessions-photos
  Artifact Reg: us-central1-docker.pkg.dev/your-project/possessions
  Service Acct: possessions-sa@your-project.iam.gserviceaccount.com

Connection strings:
DATABASE_URL (for Secret Manager):
  postgresql://possessions:AbC123XyZ...@/possessions?host=/cloudsql/your-project:us-central1:possessions-db

REDIS_URL (for Secret Manager):
  redis://:DefGhi456...@10.128.0.2:6379

Important: Save these passwords securely!
  DB_PASSWORD:    AbC123XyZ...
  REDIS_PASSWORD: DefGhi456...
```

### 3. Redis, PgBouncer, and Workers Setup

After infrastructure provisioning, configure the GCE VM with connection pooling, Redis, and workers.

```bash
# Set required variables
export GCP_PROJECT_ID=your-project-id
export GCP_REGION=us-central1
export REDIS_PASSWORD=<password-from-setup-output>
export DB_PASSWORD=<database-password-from-setup-output>

# Run setup (connects via SSH, installs software)
./scripts/gcp-redis-setup.sh
```

#### What Gets Installed

| Component            | Configuration                                        |
| -------------------- | ---------------------------------------------------- |
| Cloud SQL Auth Proxy | v2.14.3, connects to Cloud SQL via Unix socket       |
| PgBouncer            | Transaction mode, 15 pool size, port 6432            |
| Redis                | Password auth, 256MB max memory, persistence enabled |
| Docker               | For running workers container                        |
| Systemd Services     | Auto-start for all components on boot                |
| Health Check         | `/usr/local/bin/possessions-health` script           |

#### Verify Setup

```bash
# Check Cloud SQL Proxy is running
gcloud compute ssh possessions-workers --zone=${GCP_REGION}-a \
  --command="curl -sf http://localhost:9090/readiness && echo 'Cloud SQL Proxy: OK'"

# Check PgBouncer is running
gcloud compute ssh possessions-workers --zone=${GCP_REGION}-a \
  --command="systemctl is-active pgbouncer && echo 'PgBouncer: OK'"

# Check Redis is running
gcloud compute ssh possessions-workers --zone=${GCP_REGION}-a \
  --command="redis-cli -a \$REDIS_PASSWORD ping"
# Expected: PONG

# Check Docker is installed
gcloud compute ssh possessions-workers --zone=${GCP_REGION}-a \
  --command="docker --version"
# Expected: Docker version 24.x.x

# Run full health check
gcloud compute ssh possessions-workers --zone=${GCP_REGION}-a \
  --command="REDIS_PASSWORD=\$REDIS_PASSWORD possessions-health"
```

### 4. Secret Manager Configuration

Add the actual secret values (from setup output).

#### Database URL (via PgBouncer)

Cloud Run connects to PgBouncer on the GCE VM for connection pooling.

```bash
# Get GCE internal IP
GCE_IP=$(gcloud compute instances describe possessions-workers \
  --zone=${GCP_REGION}-a --format='get(networkInterfaces[0].networkIP)')

# Format: postgresql://USER:PASSWORD@GCE_INTERNAL_IP:6432/DATABASE
echo "postgresql://possessions:YOUR_DB_PASSWORD@${GCE_IP}:6432/possessions" | \
  gcloud secrets versions add database-url --data-file=-
```

> **Note**: The DATABASE_URL now points to PgBouncer (port 6432) on the GCE VM, not directly to Cloud SQL. PgBouncer handles connection pooling and connects to Cloud SQL via Cloud SQL Auth Proxy.

#### Redis URL

```bash
# Format: redis://:PASSWORD@GCE_INTERNAL_IP:6379
echo 'redis://:YOUR_REDIS_PASSWORD@10.128.0.2:6379' | \
  gcloud secrets versions add redis-url --data-file=-
```

#### Auth Secret

```bash
# Generate a secure random string
openssl rand -base64 32 | gcloud secrets versions add auth-secret --data-file=-
```

#### Anthropic API Key

Get your API key from [console.anthropic.com/settings/keys](https://console.anthropic.com/settings/keys).

```bash
echo 'sk-ant-api03-your-key-here' | gcloud secrets versions add anthropic-api-key --data-file=-
```

#### Verify Secrets

```bash
# List secrets
gcloud secrets list

# Verify each has a version
for secret in database-url redis-url auth-secret anthropic-api-key; do
  echo -n "$secret: "
  gcloud secrets versions list $secret --limit=1 --format="value(name)" 2>/dev/null || echo "NO VERSION"
done
```

### 5. GitHub Actions Setup

The deployment workflow (`.github/workflows/deploy.yml`) needs these secrets.

#### Required GitHub Secrets

Navigate to: **Your Repository > Settings > Secrets and variables > Actions > New repository secret**

| Secret Name                      | Description                | How to Obtain                                    |
| -------------------------------- | -------------------------- | ------------------------------------------------ |
| `GCP_PROJECT_ID`                 | Your GCP project ID        | `gcloud config get project`                      |
| `GCP_REGION`                     | Deployment region          | e.g., `us-central1`                              |
| `GCP_WORKLOAD_IDENTITY_PROVIDER` | WIF provider resource name | See `scripts/gcp-wif-setup.sh`                   |
| `GCP_SERVICE_ACCOUNT`            | Service account email      | `possessions-sa@PROJECT.iam.gserviceaccount.com` |

#### Set Up Workload Identity Federation

The project uses Workload Identity Federation (no service account keys):

```bash
./scripts/gcp-wif-setup.sh
```

This creates a Workload Identity Pool and Provider that allows GitHub Actions
to authenticate without storing long-lived credentials.

#### Get APP_URL

After first deployment, get the Cloud Run URL:

```bash
gcloud run services describe possessions-app --region=${GCP_REGION} \
  --format="value(status.url)"
# Example: https://possessions-app-abc123-uc.a.run.app
```

Or use your custom domain if configured.

#### Trigger First Deployment

```bash
# Push to main branch
git push origin main

# Or manually trigger via GitHub UI:
# Actions > Deploy to GCP > Run workflow
```

---

## Manual Deployment

For debugging, testing, or when CI/CD is unavailable.

### Authenticate Docker to Artifact Registry

```bash
gcloud auth configure-docker ${GCP_REGION}-docker.pkg.dev
```

### Build and Push App Image

```bash
# Build
docker build -t ${GCP_REGION}-docker.pkg.dev/${GCP_PROJECT_ID}/possessions/app:latest .

# Push
docker push ${GCP_REGION}-docker.pkg.dev/${GCP_PROJECT_ID}/possessions/app:latest
```

### Build and Push Workers Image

```bash
# Build
docker build -f Dockerfile.workers \
  -t ${GCP_REGION}-docker.pkg.dev/${GCP_PROJECT_ID}/possessions/workers:latest .

# Push
docker push ${GCP_REGION}-docker.pkg.dev/${GCP_PROJECT_ID}/possessions/workers:latest
```

### Run Database Migrations

```bash
# Method 1: Using Cloud SQL Auth Proxy
# Install proxy (if needed)
brew install cloud-sql-proxy  # macOS
# Linux: see https://cloud.google.com/sql/docs/postgres/connect-auth-proxy#install

# Start proxy in background
cloud-sql-proxy ${GCP_PROJECT_ID}:${GCP_REGION}:possessions-db &
PROXY_PID=$!

# Wait for proxy
sleep 3

# Get password from Secret Manager
DB_PASS=$(gcloud secrets versions access latest --secret=database-url | sed -n 's/.*:\([^@]*\)@.*/\1/p')

# Run migrations
DATABASE_URL="postgresql://possessions:${DB_PASS}@localhost:5432/possessions" npm run db:push

# Stop proxy
kill $PROXY_PID
```

### Deploy to Cloud Run

```bash
gcloud run deploy possessions-app \
  --image=${GCP_REGION}-docker.pkg.dev/${GCP_PROJECT_ID}/possessions/app:latest \
  --region=${GCP_REGION} \
  --platform=managed \
  --allow-unauthenticated \
  --service-account=possessions-sa@${GCP_PROJECT_ID}.iam.gserviceaccount.com \
  --add-cloudsql-instances=${GCP_PROJECT_ID}:${GCP_REGION}:possessions-db \
  --min-instances=0 \
  --max-instances=10 \
  --memory=512Mi \
  --cpu=1 \
  --timeout=300s \
  --concurrency=80 \
  --set-env-vars="NODE_ENV=production,STORAGE_PROVIDER=gcs,GCS_BUCKET_NAME=${GCP_PROJECT_ID}-possessions-photos,GCP_PROJECT_ID=${GCP_PROJECT_ID}" \
  --set-secrets="DATABASE_URL=database-url:latest,REDIS_URL=redis-url:latest,AUTH_SECRET=auth-secret:latest,ANTHROPIC_API_KEY=anthropic-api-key:latest"
```

### Update Workers on GCE

```bash
# Pull latest image and restart
gcloud compute ssh possessions-workers --zone=${GCP_REGION}-a \
  --command="sudo docker pull ${GCP_REGION}-docker.pkg.dev/${GCP_PROJECT_ID}/possessions/workers:latest && sudo systemctl restart possessions-workers"

# Verify workers are running
gcloud compute ssh possessions-workers --zone=${GCP_REGION}-a \
  --command="sudo systemctl status possessions-workers"
```

---

## Environment Variables Reference

### Application Environment Variables

| Variable              | Required | Description                                | Example                                                                             |
| --------------------- | -------- | ------------------------------------------ | ----------------------------------------------------------------------------------- |
| `DATABASE_URL`        | Yes      | PostgreSQL connection string for Cloud SQL | `postgresql://possessions:pass@/possessions?host=/cloudsql/project:region:instance` |
| `REDIS_URL`           | Yes      | Redis connection string (GCE internal IP)  | `redis://:password@10.128.0.2:6379`                                                 |
| `AUTH_SECRET`         | Yes      | NextAuth.js encryption secret (32+ chars)  | `G8kP2mN4qR6tV8xZ...` (base64)                                                      |
| `ANTHROPIC_API_KEY`   | Yes      | Claude API key for AI features             | `sk-ant-api03-...`                                                                  |
| `NODE_ENV`            | Yes      | Environment mode                           | `production`                                                                        |
| `NEXT_PUBLIC_APP_URL` | Yes      | Public URL of the application              | `https://possessions-app-abc123-uc.a.run.app`                                       |
| `STORAGE_PROVIDER`    | Yes      | Storage backend type                       | `gcs` (production) or `local` (dev)                                                 |
| `GCS_BUCKET_NAME`     | Yes      | Cloud Storage bucket name                  | `your-project-possessions-photos`                                                   |
| `GCP_PROJECT_ID`      | Yes      | GCP project ID                             | `your-project-id`                                                                   |

### GitHub Actions Secrets

| Secret           | Required | Description                               | How to Obtain                             |
| ---------------- | -------- | ----------------------------------------- | ----------------------------------------- |
| `GCP_PROJECT_ID` | Yes      | Your GCP project ID                       | Run: `gcloud config get project`          |
| `GCP_SA_KEY`     | Yes      | Service account JSON key (base64 encoded) | Create key, then `cat key.json \| base64` |
| `GCP_REGION`     | Yes      | GCP region for deployment                 | e.g., `us-central1`, `europe-west1`       |
| `APP_URL`        | Yes      | Public URL of your deployed app           | Get from Cloud Run after first deploy     |

### GCP Secret Manager Secrets

| Secret              | Format                                                              | Description                            |
| ------------------- | ------------------------------------------------------------------- | -------------------------------------- |
| `database-url`      | `postgresql://USER:PASS@/DB?host=/cloudsql/PROJECT:REGION:INSTANCE` | Cloud SQL connection string            |
| `redis-url`         | `redis://:PASSWORD@IP:6379`                                         | Redis connection (use GCE internal IP) |
| `auth-secret`       | Random string (32+ chars)                                           | NextAuth.js session encryption         |
| `anthropic-api-key` | `sk-ant-api03-...`                                                  | Anthropic Claude API key               |

### Local Development (.env.local)

```bash
# Database (use Cloud SQL Proxy for remote, or local PostgreSQL)
DATABASE_URL=postgresql://possessions:possessions_dev@localhost:5432/possessions

# Redis (local instance)
REDIS_URL=redis://localhost:6379

# Auth (can differ from production)
AUTH_SECRET=local-development-secret-at-least-32-chars

# Anthropic API (same key works for dev)
ANTHROPIC_API_KEY=sk-ant-api03-your-key

# Local settings
NODE_ENV=development
NEXT_PUBLIC_APP_URL=http://localhost:3000

# Use local file storage in development
STORAGE_PROVIDER=local

# Or use GCS in development:
# STORAGE_PROVIDER=gcs
# GCS_BUCKET_NAME=your-dev-bucket
# GOOGLE_APPLICATION_CREDENTIALS=/path/to/sa-key.json
```

---

## Operations

### View Logs

#### Cloud Run Application Logs

```bash
# Recent logs
gcloud logging read "resource.type=cloud_run_revision AND resource.labels.service_name=possessions-app" \
  --limit=100 \
  --format="table(timestamp,textPayload)"

# Stream logs
gcloud beta run services logs tail possessions-app --region=${GCP_REGION}

# Or use Cloud Console:
# https://console.cloud.google.com/run/detail/${GCP_REGION}/possessions-app/logs
```

#### Workers Logs (on GCE)

```bash
# View recent logs
gcloud compute ssh possessions-workers --zone=${GCP_REGION}-a \
  --command="sudo journalctl -u possessions-workers -n 100"

# Stream logs
gcloud compute ssh possessions-workers --zone=${GCP_REGION}-a \
  --command="sudo journalctl -u possessions-workers -f"
```

#### Redis Logs

```bash
gcloud compute ssh possessions-workers --zone=${GCP_REGION}-a \
  --command="sudo tail -100 /var/log/redis/redis.log"
```

### Health Checks

```bash
# Check Cloud Run app
curl -s https://YOUR-CLOUD-RUN-URL/api/health | jq

# Check workers status
gcloud compute ssh possessions-workers --zone=${GCP_REGION}-a \
  --command="sudo systemctl status possessions-workers"

# Check Redis
gcloud compute ssh possessions-workers --zone=${GCP_REGION}-a \
  --command="redis-cli -a \$REDIS_PASSWORD ping"

# Run full health check on GCE
gcloud compute ssh possessions-workers --zone=${GCP_REGION}-a \
  --command="REDIS_PASSWORD=YOUR_PASS possessions-health"
```

### Service Management

```bash
# Restart Cloud Run (redeploy current image)
gcloud run services update possessions-app --region=${GCP_REGION}

# Restart workers
gcloud compute ssh possessions-workers --zone=${GCP_REGION}-a \
  --command="sudo systemctl restart possessions-workers"

# Restart Redis
gcloud compute ssh possessions-workers --zone=${GCP_REGION}-a \
  --command="sudo systemctl restart redis"

# Stop workers (maintenance)
gcloud compute ssh possessions-workers --zone=${GCP_REGION}-a \
  --command="sudo systemctl stop possessions-workers"
```

### Scaling

```bash
# Keep 1 instance warm (no cold starts, higher cost)
gcloud run services update possessions-app \
  --region=${GCP_REGION} \
  --min-instances=1

# Scale to zero when idle (cost savings, cold starts)
gcloud run services update possessions-app \
  --region=${GCP_REGION} \
  --min-instances=0

# Increase max instances for high traffic
gcloud run services update possessions-app \
  --region=${GCP_REGION} \
  --max-instances=20
```

### Update Secrets

```bash
# Update a secret value
echo 'new-secret-value' | gcloud secrets versions add SECRET_NAME --data-file=-

# Cloud Run picks up new secret automatically
# Workers need restart:
gcloud compute ssh possessions-workers --zone=${GCP_REGION}-a \
  --command="sudo systemctl restart possessions-workers"
```

### SSH into GCE VM

```bash
# Interactive SSH
gcloud compute ssh possessions-workers --zone=${GCP_REGION}-a

# Run single command
gcloud compute ssh possessions-workers --zone=${GCP_REGION}-a \
  --command="docker ps"

# Copy file to VM
gcloud compute scp ./local-file.txt possessions-workers:/tmp/ --zone=${GCP_REGION}-a

# Copy file from VM
gcloud compute scp possessions-workers:/var/lib/redis/dump.rdb ./redis-backup.rdb --zone=${GCP_REGION}-a
```

---

## Troubleshooting

### Deployment Issues

#### 1. "Permission denied" during Cloud Run deployment

**Symptoms:** Deployment fails with IAM permission errors.

**Cause:** Service account missing required roles.

**Solution:**

```bash
# Re-grant required roles
for role in roles/cloudsql.client roles/storage.admin roles/artifactregistry.reader roles/secretmanager.secretAccessor; do
  gcloud projects add-iam-policy-binding ${GCP_PROJECT_ID} \
    --member="serviceAccount:possessions-sa@${GCP_PROJECT_ID}.iam.gserviceaccount.com" \
    --role="$role"
done
```

#### 2. "Image not found" error

**Symptoms:** Cloud Run can't pull the Docker image.

**Cause:** Image doesn't exist or wrong tag.

**Solution:**

```bash
# Verify image exists
gcloud artifacts docker images list \
  ${GCP_REGION}-docker.pkg.dev/${GCP_PROJECT_ID}/possessions

# Check image tags
gcloud artifacts docker images list \
  ${GCP_REGION}-docker.pkg.dev/${GCP_PROJECT_ID}/possessions/app \
  --include-tags
```

#### 3. Build fails in GitHub Actions

**Symptoms:** Docker build step fails.

**Cause:** Usually missing dependencies or build errors.

**Solution:**

```bash
# Test build locally first
docker build -t test-build .

# Check GitHub Actions logs for specific error
# Common issues:
# - npm ci fails: Check package-lock.json is committed
# - TypeScript errors: Run `npm run type-check` locally
```

### Database Issues

#### 4. "Connection refused" to database

**Symptoms:** App can't connect to Cloud SQL.

**Cause:** Wrong connection string or Cloud SQL not accessible.

**Solution:**

```bash
# Verify Cloud SQL is running
gcloud sql instances describe possessions-db --format="value(state)"
# Should be: RUNNABLE

# Check connection string format
gcloud secrets versions access latest --secret=database-url
# Should be: postgresql://USER:PASS@/DATABASE?host=/cloudsql/PROJECT:REGION:INSTANCE

# Verify Cloud Run has Cloud SQL connection
gcloud run services describe possessions-app --region=${GCP_REGION} \
  --format="yaml(spec.template.metadata.annotations)"
# Should include: run.googleapis.com/cloudsql-instances
```

#### 5. Migration fails

**Symptoms:** `npm run db:push` fails with connection error.

**Cause:** Cloud SQL Proxy not running or wrong credentials.

**Solution:**

```bash
# Ensure proxy is running
ps aux | grep cloud-sql-proxy

# Test connection manually
psql "postgresql://possessions:PASSWORD@localhost:5432/possessions"

# If proxy fails to start, check authentication
gcloud auth application-default login
```

### Workers Issues

#### 6. Workers container keeps restarting

**Symptoms:** `systemctl status` shows repeated restarts.

**Cause:** Missing environment variables, Redis connection, or code errors.

**Solution:**

```bash
# Check logs for error message
gcloud compute ssh possessions-workers --zone=${GCP_REGION}-a \
  --command="sudo journalctl -u possessions-workers -n 50"

# Verify environment file
gcloud compute ssh possessions-workers --zone=${GCP_REGION}-a \
  --command="sudo cat /etc/possessions/workers.env"

# Test Redis connection
gcloud compute ssh possessions-workers --zone=${GCP_REGION}-a \
  --command="redis-cli -a YOUR_PASSWORD ping"
```

#### 7. Jobs stuck in queue

**Symptoms:** Jobs added but never processed.

**Cause:** Workers not running or Redis connection issue.

**Solution:**

```bash
# Check workers are running
gcloud compute ssh possessions-workers --zone=${GCP_REGION}-a \
  --command="docker ps | grep workers"

# Check Redis queue length
gcloud compute ssh possessions-workers --zone=${GCP_REGION}-a \
  --command="redis-cli -a PASSWORD LLEN bull:visionQueue:wait"

# Restart workers
gcloud compute ssh possessions-workers --zone=${GCP_REGION}-a \
  --command="sudo systemctl restart possessions-workers"
```

### Storage Issues

#### 8. Photos not loading (CORS errors)

**Symptoms:** Browser console shows CORS errors for images.

**Cause:** Bucket CORS not configured.

**Solution:**

```bash
# Create CORS config
cat > /tmp/cors.json << 'EOF'
[
  {
    "origin": ["*"],
    "method": ["GET", "HEAD"],
    "responseHeader": ["Content-Type"],
    "maxAgeSeconds": 3600
  }
]
EOF

# Apply to bucket
gcloud storage buckets update gs://${GCP_PROJECT_ID}-possessions-photos \
  --cors-file=/tmp/cors.json
```

#### 9. Photo upload fails

**Symptoms:** Upload returns error or times out.

**Cause:** Storage provider misconfigured or permissions.

**Solution:**

```bash
# Verify bucket exists
gcloud storage buckets describe gs://${GCP_PROJECT_ID}-possessions-photos

# Check STORAGE_PROVIDER env var
gcloud run services describe possessions-app --region=${GCP_REGION} \
  --format="yaml(spec.template.spec.containers[0].env)"

# Verify service account has storage.admin role
gcloud projects get-iam-policy ${GCP_PROJECT_ID} \
  --flatten="bindings[].members" \
  --filter="bindings.members:possessions-sa" \
  --format="table(bindings.role)"
```

### Performance Issues

#### 10. Cold start latency is high (5-10 seconds)

**Symptoms:** First request after idle period is slow.

**Cause:** Cloud Run scales to zero, needs to start fresh container.

**Solution:**

```bash
# Option 1: Keep minimum instances (adds ~$15-20/month)
gcloud run services update possessions-app \
  --region=${GCP_REGION} \
  --min-instances=1

# Option 2: Enable startup CPU boost (already configured)
# Verify it's enabled:
gcloud run services describe possessions-app --region=${GCP_REGION} \
  --format="yaml(spec.template.metadata.annotations)" | grep startup-cpu-boost

# Option 3: Optimize Docker image (reduce size)
docker images | grep possessions/app
```

### Secret Issues

#### 11. "Secret not found" errors

**Symptoms:** App crashes with secret access errors.

**Cause:** Secret doesn't exist or has no versions.

**Solution:**

```bash
# List all secrets
gcloud secrets list

# Check if secret has versions
gcloud secrets versions list database-url

# If no versions, add one
echo 'secret-value' | gcloud secrets versions add database-url --data-file=-

# Verify service account can access
gcloud secrets get-iam-policy database-url
```

### Network Issues

#### 12. Cannot SSH to GCE VM from GitHub Actions

**Symptoms:** Deployment workflow fails at SSH step.

**Cause:** OS Login or firewall configuration.

**Solution:**

```bash
# Enable OS Login
gcloud compute project-info add-metadata --metadata enable-oslogin=TRUE

# Grant OS Login role to service account
gcloud compute instances add-iam-policy-binding possessions-workers \
  --zone=${GCP_REGION}-a \
  --member="serviceAccount:possessions-sa@${GCP_PROJECT_ID}.iam.gserviceaccount.com" \
  --role="roles/compute.osLogin"

# Verify firewall allows SSH
gcloud compute firewall-rules list --filter="name~ssh"
```

### Useful Debug Commands

```bash
# View Cloud Run service details
gcloud run services describe possessions-app --region=${GCP_REGION}

# List all revisions
gcloud run revisions list --service=possessions-app --region=${GCP_REGION}

# View Cloud SQL metrics
gcloud sql instances describe possessions-db

# Check GCE VM status
gcloud compute instances describe possessions-workers --zone=${GCP_REGION}-a

# Test database connectivity from local
.gcp/cloudsql-proxy.sh &
psql "postgresql://possessions:PASSWORD@localhost:5432/possessions" -c "SELECT 1"
```

---

## Backup Strategy

Use the built-in backup scripts for local development and Cloud SQL for production.

```bash
npm run db:backup    # Create a local database backup
npm run db:restore   # Restore from a local backup
```

### Automated Backups

#### Cloud SQL (Database)

Cloud SQL automatically backs up daily:

- **Schedule:** Daily at 04:00 UTC
- **Retention:** 7 days
- **Type:** Full backup with Point-in-time recovery

```bash
# List backups
gcloud sql backups list --instance=possessions-db

# View backup details
gcloud sql backups describe BACKUP_ID --instance=possessions-db
```

#### Redis (Queue Data)

Redis RDB snapshots are stored on the GCE VM:

- **Location:** `/var/lib/redis/dump.rdb`
- **Schedule:** Every 15 minutes (if 1+ changes), hourly (if 10+ changes)

```bash
# Download Redis backup
gcloud compute scp possessions-workers:/var/lib/redis/dump.rdb ./redis-backup.rdb \
  --zone=${GCP_REGION}-a
```

### Manual Backups

#### Database

```bash
# Create on-demand backup
gcloud sql backups create --instance=possessions-db

# Export to Cloud Storage (for long-term storage)
gcloud sql export sql possessions-db gs://${GCP_PROJECT_ID}-backups/db-$(date +%Y%m%d).sql \
  --database=possessions
```

#### Photos

```bash
# Sync photos to backup bucket
gcloud storage rsync \
  gs://${GCP_PROJECT_ID}-possessions-photos \
  gs://${GCP_PROJECT_ID}-backups/photos/ \
  --recursive
```

### Backup Retention Policy

| Frequency | Retention | Type                           |
| --------- | --------- | ------------------------------ |
| Daily     | 7 days    | Cloud SQL automatic            |
| Weekly    | 4 weeks   | Manual export to Cloud Storage |
| Monthly   | 12 months | Archived to separate bucket    |

### Restore Procedure

#### Restore Database from Backup

```bash
# List available backups
gcloud sql backups list --instance=possessions-db

# Restore (WARNING: overwrites current data)
gcloud sql backups restore BACKUP_ID \
  --restore-instance=possessions-db \
  --backup-instance=possessions-db
```

#### Restore to Point in Time

```bash
# Restore to specific time (within last 7 days)
gcloud sql instances clone possessions-db possessions-db-restored \
  --point-in-time="2024-01-15T10:00:00Z"
```

#### Restore Redis

```bash
# Stop Redis
gcloud compute ssh possessions-workers --zone=${GCP_REGION}-a \
  --command="sudo systemctl stop redis"

# Copy backup file
gcloud compute scp ./redis-backup.rdb possessions-workers:/tmp/ --zone=${GCP_REGION}-a

# Replace dump file
gcloud compute ssh possessions-workers --zone=${GCP_REGION}-a \
  --command="sudo mv /tmp/redis-backup.rdb /var/lib/redis/dump.rdb && sudo chown redis:redis /var/lib/redis/dump.rdb"

# Start Redis
gcloud compute ssh possessions-workers --zone=${GCP_REGION}-a \
  --command="sudo systemctl start redis"
```

### Disaster Recovery Procedure

1. Assess the failure scope (database, application, infrastructure)
2. Restore database from the latest Cloud SQL backup or point-in-time recovery
3. Redeploy application via Cloud Run if needed
4. Verify data integrity and application functionality
5. Notify affected users if there was data loss

### Backup Verification Checklist

- [ ] Verify backup file exists and is non-empty
- [ ] Check backup file integrity (checksum validation)
- [ ] Test restore to a staging environment
- [ ] Confirm row counts match production
- [ ] Validate critical data (users, items, locations)

### Typical Backup Sizes

| Dataset Size       | Backup Size | Restore Time |
| ------------------ | ----------- | ------------ |
| < 1,000 items      | < 100MB     | < 10 min     |
| 1,000-10,000 items | 100MB-1GB   | 10-30 min    |
| 10,000+ items      | 1GB+        | 30+ min      |

### Pre-Migration Backup Checklist

- [ ] Create a fresh database backup before any migration
- [ ] Verify the backup completed successfully
- [ ] Document the current schema version
- [ ] Test the migration on a staging database first
- [ ] Confirm rollback procedure is ready

---

## Cost Breakdown

### Minimal Usage (Personal Project)

Estimated monthly costs for light usage:

| Service               | Tier        | Monthly Cost | Notes                                |
| --------------------- | ----------- | ------------ | ------------------------------------ |
| **Cloud Run**         | Pay-per-use | $0-5         | Scales to zero when idle             |
| **Cloud SQL**         | db-f1-micro | $7-10        | Shared vCPU, 614MB RAM, 10GB storage |
| **GCE VM**            | e2-micro    | $0-7         | Free tier eligible (1 per account)   |
| **Cloud Storage**     | Standard    | $0-2         | $0.02/GB/month, first 5GB free       |
| **Artifact Registry** | Standard    | $0-1         | $0.10/GB, first 500MB free           |
| **Secret Manager**    | Standard    | ~$0.06       | $0.03/10k accesses, 6 free secrets   |
| **Network Egress**    | Standard    | $0-1         | First 1GB/month free                 |
| **Cloud Logging**     | Standard    | $0           | First 50GB/month free                |

**Total Estimated: $7-25/month**

### Moderate Usage (Small Team)

| Service           | Tier           | Monthly Cost | Notes                      |
| ----------------- | -------------- | ------------ | -------------------------- |
| **Cloud Run**     | 1 min instance | $20-40       | No cold starts             |
| **Cloud SQL**     | db-g1-small    | $35-45       | Dedicated vCPU, 1.7GB RAM  |
| **GCE VM**        | e2-small       | $15-20       | 2GB RAM for workers        |
| **Cloud Storage** | Standard       | $2-5         | 50-100GB photos            |
| **Other**         | Various        | $5-10        | Registry, secrets, network |

**Total Estimated: $75-120/month**

### Production (High Traffic)

| Service           | Tier             | Monthly Cost | Notes                |
| ----------------- | ---------------- | ------------ | -------------------- |
| **Cloud Run**     | 2+ min instances | $100-200     | High availability    |
| **Cloud SQL**     | db-custom-2-8192 | $100-150     | 2 vCPU, 8GB RAM      |
| **GCE VM**        | e2-medium        | $30-40       | More worker capacity |
| **Cloud Storage** | Standard         | $20-50       | 500GB+ photos        |
| **Cloud Armor**   | Standard         | $5-20        | DDoS protection      |
| **Other**         | Various          | $20-50       | Monitoring, logging  |

**Total Estimated: $275-500/month**

### Cost Optimization Tips

1. **Use free tier VM**: One e2-micro per billing account is free (730 hours/month)
2. **Scale to zero**: Keep `min-instances=0` unless cold starts are unacceptable
3. **Use db-f1-micro**: Sufficient for personal use, upgrade only when needed
4. **Clean up old images**: Set lifecycle policy on Artifact Registry
5. **Committed Use Discounts**: 1-year commitment saves ~35% on compute

### Set Up Budget Alerts

```bash
# Create budget (requires Billing Account Admin)
gcloud billing budgets create \
  --billing-account=YOUR_BILLING_ACCOUNT \
  --display-name="Possessions App Budget" \
  --budget-amount=50USD \
  --threshold-rule=percent=50 \
  --threshold-rule=percent=80 \
  --threshold-rule=percent=100
```

Monitor costs at: [console.cloud.google.com/billing](https://console.cloud.google.com/billing)

---

## Cleanup

To completely remove all GCP resources:

```bash
# Set variables
export GCP_PROJECT_ID=your-project-id
export GCP_REGION=us-central1

# Delete Cloud Run service
gcloud run services delete possessions-app --region=${GCP_REGION} --quiet

# Delete GCE VM
gcloud compute instances delete possessions-workers --zone=${GCP_REGION}-a --quiet

# Delete Cloud SQL instance (WARNING: deletes all data)
gcloud sql instances delete possessions-db --quiet

# Delete Cloud Storage bucket (WARNING: deletes all photos)
gcloud storage rm -r gs://${GCP_PROJECT_ID}-possessions-photos

# Delete Artifact Registry
gcloud artifacts repositories delete possessions --location=${GCP_REGION} --quiet

# Delete secrets
for secret in database-url redis-url auth-secret anthropic-api-key; do
  gcloud secrets delete $secret --quiet
done

# Delete service account
gcloud iam service-accounts delete possessions-sa@${GCP_PROJECT_ID}.iam.gserviceaccount.com --quiet

# Delete firewall rules
gcloud compute firewall-rules delete allow-internal-redis --quiet
gcloud compute firewall-rules delete allow-internal-pgbouncer --quiet

# Optional: Delete the entire project
# gcloud projects delete ${GCP_PROJECT_ID}
```

---

## Support Resources

- **GCP Documentation**: [cloud.google.com/docs](https://cloud.google.com/docs)
- **Cloud Run**: [cloud.google.com/run/docs](https://cloud.google.com/run/docs)
- **Cloud SQL**: [cloud.google.com/sql/docs](https://cloud.google.com/sql/docs)
- **Secret Manager**: [cloud.google.com/secret-manager/docs](https://cloud.google.com/secret-manager/docs)
- **Artifact Registry**: [cloud.google.com/artifact-registry/docs](https://cloud.google.com/artifact-registry/docs)
- **GCP Pricing Calculator**: [cloud.google.com/products/calculator](https://cloud.google.com/products/calculator)
