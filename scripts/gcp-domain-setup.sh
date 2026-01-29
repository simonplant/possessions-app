#!/bin/bash
#
# GCP Domain & DNS Setup Script
#
# This script configures DNS and domain mapping for the Possessions App:
# - Creates a Cloud DNS zone for possessions.app
# - Maps possessions.app to the Cloud Run service
# - Maps test.possessions.app subdomain to the same Cloud Run service
# - Updates storage bucket CORS to use the app domain
# - Outputs DNS records to configure at your registrar
#
# Usage:
#   ./scripts/gcp-domain-setup.sh              # Configure domain
#   ./scripts/gcp-domain-setup.sh --dry-run    # Show what would be done
#
# Prerequisites:
#   - gcloud CLI installed and authenticated
#   - GCP project with Cloud Run service already deployed
#   - You own the domain possessions.app
#
# Environment variables (required):
#   GCP_PROJECT_ID    - Your GCP project ID
#   GCP_REGION        - Deployment region (e.g., us-central1)
#

set -e

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[0;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# Configuration
DOMAIN="possessions.app"
DNS_ZONE="possessions-zone"
CLOUD_RUN_SERVICE="possessions-app"
BUCKET_NAME="possessions-photos"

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

GCP_REGION="${GCP_REGION:-us-central1}"
BUCKET_FULL="${GCP_PROJECT_ID}-${BUCKET_NAME}"

echo -e "${BLUE}======================================${NC}"
echo -e "${BLUE}  Domain & DNS Setup${NC}"
echo -e "${BLUE}======================================${NC}"
echo ""
echo -e "Project:  ${GREEN}${GCP_PROJECT_ID}${NC}"
echo -e "Region:   ${GREEN}${GCP_REGION}${NC}"
echo -e "Domain:   ${GREEN}${DOMAIN}${NC}"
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
  if eval "$check_cmd" >/dev/null 2>&1; then
    return 0
  else
    return 1
  fi
}

# Step 1: Enable Cloud DNS API
echo -e "${BLUE}Step 1: Enabling Cloud DNS API${NC}"
run_cmd gcloud services enable dns.googleapis.com --project="$GCP_PROJECT_ID"
echo ""

# Step 2: Create Cloud DNS zone
echo -e "${BLUE}Step 2: Creating Cloud DNS zone${NC}"
echo -e "  Checking for existing DNS zone..."
if resource_exists "gcloud dns managed-zones describe $DNS_ZONE --project=$GCP_PROJECT_ID"; then
  echo -e "  ${YELLOW}DNS zone already exists${NC}"
else
  run_cmd gcloud dns managed-zones create "$DNS_ZONE" \
    --dns-name="${DOMAIN}." \
    --description="DNS zone for ${DOMAIN}" \
    --project="$GCP_PROJECT_ID"
fi
echo ""

# Step 3: Create Cloud Run domain mapping
echo -e "${BLUE}Step 3: Creating Cloud Run domain mapping${NC}"
echo -e "  Setting run/region to ${GCP_REGION}..."
run_cmd gcloud config set run/region "$GCP_REGION"

# Check that the Cloud Run service exists first
echo -e "  Checking for Cloud Run service ${CLOUD_RUN_SERVICE}..."
if ! gcloud run services describe "$CLOUD_RUN_SERVICE" --project="$GCP_PROJECT_ID" --quiet >/dev/null 2>&1; then
  echo -e "  ${YELLOW}Cloud Run service '${CLOUD_RUN_SERVICE}' not found. Deploy the app first, then re-run this script.${NC}"
  echo -e "  ${YELLOW}Skipping domain mapping — continuing with remaining steps.${NC}"
else
  echo -e "  Checking for existing domain mapping..."
  if gcloud beta run domain-mappings list --project="$GCP_PROJECT_ID" --quiet | grep -q "$DOMAIN"; then
    echo -e "  ${YELLOW}Domain mapping already exists${NC}"
  else
    run_cmd gcloud beta run domain-mappings create \
      --service="$CLOUD_RUN_SERVICE" \
      --domain="$DOMAIN" \
      --project="$GCP_PROJECT_ID" \
      --quiet
  fi
fi
echo ""

# Step 3b: Create Cloud Run domain mapping for test subdomain
echo -e "${BLUE}Step 3b: Creating Cloud Run domain mapping for test.${DOMAIN}${NC}"
if ! gcloud run services describe "$CLOUD_RUN_SERVICE" --project="$GCP_PROJECT_ID" --quiet >/dev/null 2>&1; then
  echo -e "  ${YELLOW}Cloud Run service '${CLOUD_RUN_SERVICE}' not found. Skipping test subdomain mapping.${NC}"
else
  echo -e "  Checking for existing test subdomain mapping..."
  if gcloud beta run domain-mappings list --project="$GCP_PROJECT_ID" --quiet | grep -q "test.${DOMAIN}"; then
    echo -e "  ${YELLOW}Test subdomain mapping already exists${NC}"
  else
    run_cmd gcloud beta run domain-mappings create \
      --service="$CLOUD_RUN_SERVICE" \
      --domain="test.${DOMAIN}" \
      --project="$GCP_PROJECT_ID" \
      --quiet
  fi

  # Add CNAME record for test subdomain
  echo -e "  Adding CNAME record for test.${DOMAIN}..."
  if gcloud dns record-sets describe "test.${DOMAIN}." --zone="$DNS_ZONE" --type=CNAME --project="$GCP_PROJECT_ID" >/dev/null 2>&1; then
    echo -e "  ${YELLOW}CNAME record already exists${NC}"
  else
    run_cmd gcloud dns record-sets create "test.${DOMAIN}." \
      --zone="$DNS_ZONE" \
      --type=CNAME \
      --ttl=300 \
      --rrdatas="ghs.googlehosted.com." \
      --project="$GCP_PROJECT_ID"
  fi
fi
echo ""

# Step 4: Update storage bucket CORS
echo -e "${BLUE}Step 4: Updating storage bucket CORS${NC}"
if [ "$DRY_RUN" = true ]; then
  echo -e "${YELLOW}[DRY-RUN]${NC} Would update CORS on gs://${BUCKET_FULL} to allow https://${DOMAIN} and http://localhost:3000"
else
  cat > /tmp/cors-domain.json << EOF
[
  {
    "origin": ["https://${DOMAIN}", "https://test.${DOMAIN}", "http://localhost:3000"],
    "method": ["GET", "HEAD"],
    "responseHeader": ["Content-Type"],
    "maxAgeSeconds": 3600
  }
]
EOF
  run_cmd gcloud storage buckets update "gs://$BUCKET_FULL" --cors-file=/tmp/cors-domain.json
  rm /tmp/cors-domain.json
fi
echo ""

# Output DNS records
echo -e "${BLUE}======================================${NC}"
echo -e "${BLUE}  DNS Records${NC}"
echo -e "${BLUE}======================================${NC}"
echo ""

if [ "$DRY_RUN" = false ]; then
  # Get NS records from the zone
  echo -e "${GREEN}Name server records (set these at your registrar):${NC}"
  gcloud dns managed-zones describe "$DNS_ZONE" \
    --project="$GCP_PROJECT_ID" \
    --format="value(nameServers)" | tr ';' '\n' | while read -r ns; do
    echo -e "  NS  ${DOMAIN}  →  $ns"
  done
  echo ""

  # Get domain mapping records
  echo -e "${GREEN}DNS records from domain mapping (${DOMAIN}):${NC}"
  gcloud beta run domain-mappings describe \
    --domain="$DOMAIN" \
    --project="$GCP_PROJECT_ID" \
    --format="yaml(status.resourceRecords)"
  echo ""

  echo -e "${GREEN}DNS records from domain mapping (test.${DOMAIN}):${NC}"
  gcloud beta run domain-mappings describe \
    --domain="test.${DOMAIN}" \
    --project="$GCP_PROJECT_ID" \
    --format="yaml(status.resourceRecords)" 2>/dev/null || echo -e "  ${YELLOW}Not yet available — run script again after mapping propagates${NC}"
  echo ""
else
  echo -e "${YELLOW}Run without --dry-run to see the actual DNS records${NC}"
  echo ""
  echo -e "You will need to configure at your registrar:"
  echo -e "  1. NS records pointing to Google Cloud DNS name servers"
  echo -e "  2. A/AAAA records from the Cloud Run domain mapping"
fi

echo ""
echo -e "${YELLOW}Next steps:${NC}"
echo -e "1. Update your domain registrar's name servers to point to Google Cloud DNS"
echo -e "2. Add the A/AAAA records from the domain mapping to the DNS zone:"
echo -e "   gcloud dns record-sets create ${DOMAIN}. --zone=${DNS_ZONE} --type=A --rrdatas=<IP> --project=${GCP_PROJECT_ID}"
echo -e "3. Wait for DNS propagation and SSL certificate provisioning"
echo -e "4. Verify: curl https://${DOMAIN}"
echo ""
