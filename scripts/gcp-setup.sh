#!/bin/bash
#
# GCP Infrastructure Setup Script
#
# This script provisions all GCP resources needed for the Possessions App:
# - Cloud SQL PostgreSQL instance
# - GCE e2-micro VM for Redis and workers
# - Cloud Storage bucket for photos
# - Artifact Registry for Docker images
# - Service account with minimal permissions
#
# Usage:
#   ./scripts/gcp-setup.sh              # Provision resources
#   ./scripts/gcp-setup.sh --dry-run    # Show what would be created
#
# Prerequisites:
#   - gcloud CLI installed and authenticated
#   - GCP project created
#
# Environment variables (required):
#   GCP_PROJECT_ID    - Your GCP project ID
#   GCP_REGION        - Deployment region (e.g., us-central1)
#
# Environment variables (optional):
#   CLOUD_SQL_TIER    - Cloud SQL machine tier (default: db-f1-micro)
#   GCE_MACHINE_TYPE  - GCE machine type (default: e2-micro)
#   DB_PASSWORD       - Database password (generated if not set)
#   REDIS_PASSWORD    - Redis password (generated if not set)
#

set -e

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[0;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# Default values
DEFAULT_REGION="us-central1"
DEFAULT_SQL_TIER="db-f1-micro"
DEFAULT_GCE_TYPE="e2-micro"

# Resource names
APP_NAME="possessions"
SQL_INSTANCE="${APP_NAME}-db"
GCE_INSTANCE="${APP_NAME}-workers"
BUCKET_NAME="${APP_NAME}-photos"
AR_REPO="${APP_NAME}"
SA_NAME="${APP_NAME}-sa"

# Parse arguments
DRY_RUN=false
while [[ $# -gt 0 ]]; do
  case $1 in
    --dry-run)
      DRY_RUN=true
      shift
      ;;
    *)
      echo -e "${RED}Unknown option: $1${NC}"
      exit 1
      ;;
  esac
done

# Check required environment variables
if [ -z "$GCP_PROJECT_ID" ]; then
  echo -e "${RED}Error: GCP_PROJECT_ID environment variable is required${NC}"
  echo "Set it with: export GCP_PROJECT_ID=your-project-id"
  exit 1
fi

# Set defaults for optional variables
GCP_REGION="${GCP_REGION:-$DEFAULT_REGION}"
CLOUD_SQL_TIER="${CLOUD_SQL_TIER:-$DEFAULT_SQL_TIER}"
GCE_MACHINE_TYPE="${GCE_MACHINE_TYPE:-$DEFAULT_GCE_TYPE}"

# Generate passwords if not set
DB_PASSWORD="${DB_PASSWORD:-$(openssl rand -base64 24 | tr -d '/+=' | head -c 24)}"
REDIS_PASSWORD="${REDIS_PASSWORD:-$(openssl rand -base64 24 | tr -d '/+=' | head -c 24)}"

# Full bucket name (must be globally unique)
BUCKET_FULL="${GCP_PROJECT_ID}-${BUCKET_NAME}"

# Service account email
SA_EMAIL="${SA_NAME}@${GCP_PROJECT_ID}.iam.gserviceaccount.com"

echo -e "${BLUE}======================================${NC}"
echo -e "${BLUE}  GCP Infrastructure Setup${NC}"
echo -e "${BLUE}======================================${NC}"
echo ""
echo -e "Project:     ${GREEN}${GCP_PROJECT_ID}${NC}"
echo -e "Region:      ${GREEN}${GCP_REGION}${NC}"
echo -e "SQL Tier:    ${GREEN}${CLOUD_SQL_TIER}${NC}"
echo -e "GCE Type:    ${GREEN}${GCE_MACHINE_TYPE}${NC}"
echo ""

if [ "$DRY_RUN" = true ]; then
  echo -e "${YELLOW}=== DRY RUN MODE - No changes will be made ===${NC}"
  echo ""
fi

# Function to run or simulate commands
run_cmd() {
  if [ "$DRY_RUN" = true ]; then
    echo -e "${YELLOW}[DRY-RUN]${NC} $*"
  else
    echo -e "${GREEN}[RUNNING]${NC} $*"
    "$@"
  fi
}

# Function to check if resource exists
resource_exists() {
  local check_cmd="$1"
  if eval "$check_cmd" &>/dev/null; then
    return 0
  else
    return 1
  fi
}

echo -e "${BLUE}Step 1: Setting project and enabling APIs${NC}"
run_cmd gcloud config set project "$GCP_PROJECT_ID"

APIS="run.googleapis.com sqladmin.googleapis.com compute.googleapis.com storage.googleapis.com artifactregistry.googleapis.com secretmanager.googleapis.com iamcredentials.googleapis.com vpcaccess.googleapis.com"
for api in $APIS; do
  echo -e "  Enabling $api..."
  run_cmd gcloud services enable "$api"
done
echo ""

echo -e "${BLUE}Step 2: Creating service account${NC}"
if resource_exists "gcloud iam service-accounts describe $SA_EMAIL --project=$GCP_PROJECT_ID"; then
  echo -e "  ${YELLOW}Service account already exists${NC}"
else
  run_cmd gcloud iam service-accounts create "$SA_NAME" \
    --display-name="Possessions App Service Account" \
    --project="$GCP_PROJECT_ID"
  echo -e "  Waiting for service account to propagate..."
  sleep 10
fi

# Grant necessary roles
ROLES="roles/cloudsql.client roles/cloudsql.viewer roles/storage.admin roles/artifactregistry.writer roles/secretmanager.secretAccessor roles/run.admin roles/iam.serviceAccountUser roles/compute.instanceAdmin.v1 roles/iap.tunnelResourceAccessor"
for role in $ROLES; do
  echo -e "  Granting $role..."
  run_cmd gcloud projects add-iam-policy-binding "$GCP_PROJECT_ID" \
    --member="serviceAccount:$SA_EMAIL" \
    --role="$role" \
    --quiet
done
echo ""

echo -e "${BLUE}Step 3: Creating Cloud SQL instance${NC}"
if resource_exists "gcloud sql instances describe $SQL_INSTANCE --project=$GCP_PROJECT_ID"; then
  echo -e "  ${YELLOW}Cloud SQL instance already exists${NC}"
else
  run_cmd gcloud sql instances create "$SQL_INSTANCE" \
    --database-version=POSTGRES_18 \
    --edition=ENTERPRISE \
    --tier="$CLOUD_SQL_TIER" \
    --region="$GCP_REGION" \
    --storage-type=SSD \
    --storage-size=10GB \
    --storage-auto-increase \
    --backup-start-time=04:00 \
    --maintenance-window-day=SUN \
    --maintenance-window-hour=04 \
    --project="$GCP_PROJECT_ID"

  # Create database and user
  echo -e "  Creating database..."
  run_cmd gcloud sql databases create possessions \
    --instance="$SQL_INSTANCE" \
    --project="$GCP_PROJECT_ID"

  echo -e "  Creating database user..."
  run_cmd gcloud sql users create possessions \
    --instance="$SQL_INSTANCE" \
    --password="$DB_PASSWORD" \
    --project="$GCP_PROJECT_ID"
fi
echo ""

echo -e "${BLUE}Step 4: Creating GCE VM for Redis and workers${NC}"
if resource_exists "gcloud compute instances describe $GCE_INSTANCE --zone=${GCP_REGION}-a --project=$GCP_PROJECT_ID"; then
  echo -e "  ${YELLOW}GCE instance already exists${NC}"
else
  run_cmd gcloud compute instances create "$GCE_INSTANCE" \
    --machine-type="$GCE_MACHINE_TYPE" \
    --zone="${GCP_REGION}-a" \
    --image-family=debian-12 \
    --image-project=debian-cloud \
    --boot-disk-size=20GB \
    --boot-disk-type=pd-standard \
    --tags=possessions-workers \
    --service-account="$SA_EMAIL" \
    --scopes=cloud-platform \
    --project="$GCP_PROJECT_ID"
fi

# Create firewall rule for internal Redis access
if ! resource_exists "gcloud compute firewall-rules describe allow-internal-redis --project=$GCP_PROJECT_ID"; then
  echo -e "  Creating firewall rule for internal Redis access..."
  run_cmd gcloud compute firewall-rules create allow-internal-redis \
    --direction=INGRESS \
    --priority=1000 \
    --network=default \
    --action=ALLOW \
    --rules=tcp:6379 \
    --source-ranges=10.0.0.0/8 \
    --target-tags=possessions-workers \
    --project="$GCP_PROJECT_ID"
fi

# Create firewall rule for internal PgBouncer access
if ! resource_exists "gcloud compute firewall-rules describe allow-internal-pgbouncer --project=$GCP_PROJECT_ID"; then
  echo -e "  Creating firewall rule for internal PgBouncer access..."
  run_cmd gcloud compute firewall-rules create allow-internal-pgbouncer \
    --direction=INGRESS \
    --priority=1000 \
    --network=default \
    --action=ALLOW \
    --rules=tcp:6432 \
    --source-ranges=10.0.0.0/8 \
    --target-tags=possessions-workers \
    --project="$GCP_PROJECT_ID"
fi
echo ""

echo -e "${BLUE}Step 5: Creating Cloud Storage bucket${NC}"
if resource_exists "gcloud storage buckets describe gs://$BUCKET_FULL --project=$GCP_PROJECT_ID"; then
  echo -e "  ${YELLOW}Bucket already exists${NC}"
else
  run_cmd gcloud storage buckets create "gs://$BUCKET_FULL" \
    --location="$GCP_REGION" \
    --uniform-bucket-level-access \
    --project="$GCP_PROJECT_ID"

  # Set CORS policy
  echo -e "  Setting CORS policy..."
  cat > /tmp/cors.json << 'EOF'
[
  {
    "origin": ["https://possessions.app", "https://test.possessions.app", "http://localhost:3000"],
    "method": ["GET", "HEAD"],
    "responseHeader": ["Content-Type"],
    "maxAgeSeconds": 3600
  }
]
EOF
  run_cmd gcloud storage buckets update "gs://$BUCKET_FULL" --cors-file=/tmp/cors.json
  rm /tmp/cors.json

  # Make bucket publicly readable for photos
  echo -e "  Setting public access..."
  run_cmd gcloud storage buckets add-iam-policy-binding "gs://$BUCKET_FULL" \
    --member=allUsers \
    --role=roles/storage.objectViewer
fi
echo ""

echo -e "${BLUE}Step 6: Creating Artifact Registry repository${NC}"
if resource_exists "gcloud artifacts repositories describe $AR_REPO --location=$GCP_REGION --project=$GCP_PROJECT_ID"; then
  echo -e "  ${YELLOW}Artifact Registry repository already exists${NC}"
else
  run_cmd gcloud artifacts repositories create "$AR_REPO" \
    --repository-format=docker \
    --location="$GCP_REGION" \
    --description="Possessions App Docker images" \
    --project="$GCP_PROJECT_ID"
fi
echo ""

echo -e "${BLUE}Step 7: Creating Serverless VPC Access connector${NC}"
if resource_exists "gcloud compute networks vpc-access connectors describe possessions-connector --region=$GCP_REGION --project=$GCP_PROJECT_ID"; then
  echo -e "  ${YELLOW}VPC connector already exists${NC}"
else
  run_cmd gcloud compute networks vpc-access connectors create possessions-connector \
    --region="$GCP_REGION" \
    --range=10.8.0.0/28 \
    --project="$GCP_PROJECT_ID"
fi
echo ""

echo -e "${BLUE}Step 8: Creating secrets in Secret Manager${NC}"
SECRETS="database-url redis-url auth-secret anthropic-api-key"
for secret in $SECRETS; do
  if resource_exists "gcloud secrets describe $secret --project=$GCP_PROJECT_ID"; then
    echo -e "  ${YELLOW}Secret $secret already exists${NC}"
  else
    echo -e "  Creating secret $secret..."
    run_cmd gcloud secrets create "$secret" \
      --replication-policy=automatic \
      --project="$GCP_PROJECT_ID"
  fi
done
echo ""

# Get GCE internal IP
if [ "$DRY_RUN" = false ]; then
  GCE_INTERNAL_IP=$(gcloud compute instances describe "$GCE_INSTANCE" \
    --zone="${GCP_REGION}-a" \
    --format='get(networkInterfaces[0].networkIP)' \
    --project="$GCP_PROJECT_ID" 2>/dev/null || echo "PENDING")
else
  GCE_INTERNAL_IP="10.x.x.x"
fi

echo -e "${BLUE}======================================${NC}"
echo -e "${BLUE}  Setup Complete!${NC}"
echo -e "${BLUE}======================================${NC}"
echo ""
echo -e "${GREEN}Resources created:${NC}"
echo -e "  Cloud SQL:    ${SQL_INSTANCE}"
echo -e "  GCE VM:       ${GCE_INSTANCE} (${GCE_INTERNAL_IP})"
echo -e "  Bucket:       gs://${BUCKET_FULL}"
echo -e "  Artifact Reg: ${GCP_REGION}-docker.pkg.dev/${GCP_PROJECT_ID}/${AR_REPO}"
echo -e "  Service Acct: ${SA_EMAIL}"
echo ""
echo -e "${GREEN}Connection strings:${NC}"
echo ""
echo -e "DATABASE_URL for Secret Manager (via PgBouncer on GCE VM):"
echo -e "  postgresql://possessions:${DB_PASSWORD}@${GCE_INTERNAL_IP}:6432/possessions"
echo -e "  ${YELLOW}^ Use this URL in Secret Manager. Cloud Run connects via VPC connector to PgBouncer.${NC}"
echo ""
echo -e "DATABASE_URL for direct access (via Cloud SQL Auth Proxy socket):"
echo -e "  postgresql://possessions:${DB_PASSWORD}@/possessions?host=/cloudsql/${GCP_PROJECT_ID}:${GCP_REGION}:${SQL_INSTANCE}"
echo -e "  ${YELLOW}^ Only for local development with Cloud SQL Proxy. Do NOT put this in Secret Manager.${NC}"
echo ""
echo -e "REDIS_URL (for Secret Manager):"
echo -e "  redis://:${REDIS_PASSWORD}@${GCE_INTERNAL_IP}:6379"
echo ""
echo -e "${YELLOW}Next steps:${NC}"
echo -e "1. Set up Redis and PgBouncer on the GCE VM:"
echo -e "   export GCP_PROJECT_ID=$GCP_PROJECT_ID GCP_REGION=$GCP_REGION"
echo -e "   export DB_PASSWORD='$DB_PASSWORD' REDIS_PASSWORD='$REDIS_PASSWORD'"
echo -e "   ./scripts/gcp-redis-setup.sh"
echo ""
echo -e "2. Add secrets to Secret Manager (use PgBouncer URL for database-url):"
echo -e "   echo -n 'postgresql://possessions:${DB_PASSWORD}@${GCE_INTERNAL_IP}:6432/possessions' | gcloud secrets versions add database-url --data-file=-"
echo -e "   echo -n 'redis://:${REDIS_PASSWORD}@${GCE_INTERNAL_IP}:6379' | gcloud secrets versions add redis-url --data-file=-"
echo -e "   echo -n \"\$(openssl rand -base64 32)\" | gcloud secrets versions add auth-secret --data-file=-"
echo -e "   echo -n 'sk-ant-...' | gcloud secrets versions add anthropic-api-key --data-file=-"
echo ""
echo -e "3. Set up GitHub Actions authentication:"
echo -e "   ./scripts/gcp-wif-setup.sh <github-owner>/<github-repo>"
echo ""
echo -e "${YELLOW}Important: Save these passwords securely!${NC}"
echo -e "  DB_PASSWORD:    ${DB_PASSWORD}"
echo -e "  REDIS_PASSWORD: ${REDIS_PASSWORD}"
