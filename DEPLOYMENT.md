# Deployment Guide - Digital Ocean App Platform

This guide covers deploying the Possessions App to Digital Ocean App Platform.

## Architecture Overview

```
┌─────────────────────────────────────────────────────────────────┐
│                    Digital Ocean App Platform                    │
├─────────────────────────────────────────────────────────────────┤
│                                                                  │
│   ┌─────────────┐     ┌─────────────┐     ┌─────────────┐      │
│   │   Web App   │     │   Workers   │     │  Scheduled  │      │
│   │  (Next.js)  │     │  (BullMQ)   │     │    Jobs     │      │
│   └──────┬──────┘     └──────┬──────┘     └─────────────┘      │
│          │                   │                                  │
│          └─────────┬─────────┘                                  │
│                    │                                            │
│   ┌────────────────┴────────────────┐                          │
│   │                                  │                          │
│   ▼                                  ▼                          │
│ ┌─────────────────┐    ┌─────────────────┐                     │
│ │  Managed Redis  │    │ Managed Postgres │                     │
│ │   (DO Redis)    │    │  (DO Database)   │                     │
│ └─────────────────┘    └─────────────────┘                     │
│                                                                  │
└─────────────────────────────────────────────────────────────────┘
```

## Prerequisites

1. **Digital Ocean Account** - Sign up at https://digitalocean.com
2. **GitHub Repository** - Code pushed to GitHub
3. **doctl CLI** (optional) - For command-line management

```bash
# Install doctl (macOS)
brew install doctl

# Authenticate
doctl auth init
```

## Step 1: Create Managed Database (PostgreSQL)

1. Go to Digital Ocean Console → Databases → Create Database
2. Choose:
   - **Engine**: PostgreSQL 16
   - **Region**: Same as your app (e.g., NYC1)
   - **Plan**: Basic ($15/mo) or higher for production
   - **Name**: `possessions-db`

3. After creation, get the connection string:
   - Go to Connection Details
   - Copy the "Connection String" (starts with `postgresql://`)

## Step 2: Create Managed Redis

1. Go to Databases → Create Database
2. Choose:
   - **Engine**: Redis 7
   - **Region**: Same as PostgreSQL
   - **Plan**: Basic ($15/mo)
   - **Name**: `possessions-redis`

3. Get the connection string from Connection Details

## Step 3: Create App Platform Application

### Option A: Via Console (Recommended for first deploy)

1. Go to Apps → Create App
2. Connect your GitHub repository
3. Select the `main` branch
4. Digital Ocean will detect Next.js automatically

5. Configure the Web Service:
   - **Name**: `possessions-web`
   - **Resource Type**: Web Service
   - **Plan**: Basic ($5/mo) or Pro ($12/mo)
   - **Instance Count**: 1 (scale later)
   - **HTTP Port**: 3000

6. Add the Worker Service:
   - Click "Add Resource" → Worker
   - **Name**: `possessions-workers`
   - **Build Command**: `npm ci`
   - **Run Command**: `npm run workers`

7. Configure Environment Variables (see below)

8. Click "Create Resources"

### Option B: Via App Spec (Infrastructure as Code)

Create `.do/app.yaml` in your repo:

```yaml
name: possessions-app
region: nyc
features:
  - buildpack-stack=ubuntu-22

services:
  # Next.js Web Application
  - name: web
    github:
      repo: YOUR_GITHUB_USERNAME/possessions-app
      branch: main
      deploy_on_push: true
    build_command: npm ci && npm run build
    run_command: npm run start
    http_port: 3000
    instance_count: 1
    instance_size_slug: basic-xs
    health_check:
      http_path: /api/health
      initial_delay_seconds: 30
      period_seconds: 30
    envs:
      - key: NODE_ENV
        value: production
      - key: DATABASE_URL
        value: ${db.DATABASE_URL}
      - key: REDIS_URL
        value: ${redis.REDIS_URL}
      - key: AUTH_SECRET
        type: SECRET
      - key: ANTHROPIC_API_KEY
        type: SECRET
      - key: NEXT_PUBLIC_APP_URL
        value: ${APP_URL}

workers:
  # Background Job Workers
  - name: workers
    github:
      repo: YOUR_GITHUB_USERNAME/possessions-app
      branch: main
      deploy_on_push: true
    build_command: npm ci
    run_command: npm run workers
    instance_count: 1
    instance_size_slug: basic-xs
    envs:
      - key: NODE_ENV
        value: production
      - key: DATABASE_URL
        value: ${db.DATABASE_URL}
      - key: REDIS_URL
        value: ${redis.REDIS_URL}
      - key: ANTHROPIC_API_KEY
        type: SECRET

databases:
  - name: db
    engine: PG
    version: "16"
    size: db-s-1vcpu-1gb
    num_nodes: 1

  - name: redis
    engine: REDIS
    version: "7"
    size: db-s-1vcpu-1gb
    num_nodes: 1
```

Deploy with:
```bash
doctl apps create --spec .do/app.yaml
```

## Step 4: Configure Environment Variables

In the App Platform console, add these environment variables:

### Required Variables

| Variable | Value | Type |
|----------|-------|------|
| `NODE_ENV` | `production` | Plain |
| `DATABASE_URL` | (from Step 1) | Secret |
| `REDIS_URL` | (from Step 2) | Secret |
| `AUTH_SECRET` | (generate: `openssl rand -base64 32`) | Secret |
| `ANTHROPIC_API_KEY` | (your API key) | Secret |
| `NEXT_PUBLIC_APP_URL` | `https://your-app.ondigitalocean.app` | Plain |

### Optional Variables

| Variable | Purpose |
|----------|---------|
| `NEXT_PUBLIC_SENTRY_DSN` | Error reporting (Sentry) |
| `GOOGLE_CLIENT_ID` | Google OAuth |
| `GOOGLE_CLIENT_SECRET` | Google OAuth |
| `STRIPE_SECRET_KEY` | Payments |

## Step 5: Run Database Migrations

After first deploy, run migrations:

```bash
# Option 1: Via doctl console
doctl apps console YOUR_APP_ID web

# Then run:
npm run db:push

# Option 2: Add as a job in app spec
jobs:
  - name: migrate
    kind: PRE_DEPLOY
    run_command: npm run db:push
```

## Step 6: Verify Deployment

1. **Check App Status**:
   ```bash
   doctl apps list
   doctl apps logs YOUR_APP_ID --type=run
   ```

2. **Test Health Endpoint**:
   ```bash
   curl https://your-app.ondigitalocean.app/api/health
   ```

   Should return:
   ```json
   {
     "status": "healthy",
     "timestamp": "2026-01-11T...",
     "version": "0.1.0",
     "checks": [
       {"name": "database", "status": "healthy"},
       {"name": "redis", "status": "healthy"}
     ]
   }
   ```

3. **Test Authentication**:
   - Visit the app URL
   - Try signing up/logging in

## Cost Estimate

| Resource | Plan | Monthly Cost |
|----------|------|--------------|
| Web Service | Basic ($5) or Pro ($12) | $5-12 |
| Workers | Basic-XS | $5 |
| PostgreSQL | Basic | $15 |
| Redis | Basic | $15 |
| **Total** | | **$40-47/mo** |

## Scaling

### Horizontal Scaling
```bash
# Scale web instances
doctl apps update YOUR_APP_ID --spec-path .do/app.yaml
# Edit instance_count in spec
```

### Vertical Scaling
Upgrade instance sizes:
- `basic-xxs`: 512MB RAM, 1 vCPU
- `basic-xs`: 1GB RAM, 1 vCPU
- `basic-s`: 2GB RAM, 1 vCPU
- `professional-xs`: 1GB RAM, 1 vCPU (dedicated)

## Monitoring

### Built-in Monitoring
- App Platform provides CPU, memory, and request metrics
- View in Console → Apps → YOUR_APP → Insights

### Add Sentry (Recommended)
1. Create account at sentry.io
2. Get DSN from project settings
3. Add to environment: `NEXT_PUBLIC_SENTRY_DSN=https://...`
4. Install SDK: `npm install @sentry/nextjs`

## Rollback

```bash
# List deployments
doctl apps list-deployments YOUR_APP_ID

# Rollback to previous
doctl apps create-deployment YOUR_APP_ID --force-rebuild
```

## Troubleshooting

### App won't start
```bash
# Check build logs
doctl apps logs YOUR_APP_ID --type=build

# Check runtime logs
doctl apps logs YOUR_APP_ID --type=run
```

### Database connection issues
- Verify DATABASE_URL is correct
- Check if database is in same region
- Ensure database allows connections from App Platform

### Health check failing
- Verify `/api/health` endpoint works locally
- Check that database and Redis are accessible
- Review app logs for startup errors

## Custom Domain

1. Go to Apps → YOUR_APP → Settings → Domains
2. Click "Add Domain"
3. Enter your domain (e.g., `app.yourdomain.com`)
4. Add the provided CNAME record to your DNS
5. Wait for SSL certificate provisioning (automatic)

## Backup Strategy

### Database Backups
- Digital Ocean automatically backs up managed databases daily
- Retention: 7 days
- Point-in-time recovery available on higher tiers

### Manual Backup
```bash
# Export database
pg_dump $DATABASE_URL > backup-$(date +%Y%m%d).sql

# Restore
psql $DATABASE_URL < backup-20260111.sql
```
