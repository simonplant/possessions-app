#!/bin/bash
#
# Workload Identity Federation Setup for GitHub Actions
#
# This script creates the Workload Identity Pool and Provider
# that allows GitHub Actions to authenticate to GCP without
# service account keys.
#
# Usage:
#   ./scripts/gcp-wif-setup.sh <github-owner>/<github-repo>
#
# Example:
#   ./scripts/gcp-wif-setup.sh myuser/possessions-app
#
# Prerequisites:
#   - gcloud CLI installed and authenticated
#   - GCP project created with billing enabled
#   - ./scripts/gcp-setup.sh already run (creates the service account)
#
# Environment variables (required):
#   GCP_PROJECT_ID    - Your GCP project ID
#
# Environment variables (optional):
#   GCP_REGION        - Deployment region (default: us-central1)
#

set -e

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[0;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# Check arguments
if [ -z "$1" ]; then
  echo -e "${RED}Error: GitHub repository required${NC}"
  echo "Usage: $0 <github-owner>/<github-repo>"
  echo "Example: $0 myuser/possessions-app"
  exit 1
fi

GITHUB_REPO="$1"

# Check required environment variables
if [ -z "$GCP_PROJECT_ID" ]; then
  echo -e "${RED}Error: GCP_PROJECT_ID environment variable is required${NC}"
  echo "Set it with: export GCP_PROJECT_ID=your-project-id"
  exit 1
fi

GCP_REGION="${GCP_REGION:-us-central1}"

# Resource names
POOL_ID="github-actions"
PROVIDER_ID="github-oidc"
SA_NAME="possessions-sa"
SA_EMAIL="${SA_NAME}@${GCP_PROJECT_ID}.iam.gserviceaccount.com"
PROJECT_NUMBER=$(gcloud projects describe "$GCP_PROJECT_ID" --format="value(projectNumber)")

echo -e "${BLUE}======================================${NC}"
echo -e "${BLUE}  Workload Identity Federation Setup${NC}"
echo -e "${BLUE}======================================${NC}"
echo ""
echo -e "Project:     ${GREEN}${GCP_PROJECT_ID}${NC}"
echo -e "Project #:   ${GREEN}${PROJECT_NUMBER}${NC}"
echo -e "GitHub Repo: ${GREEN}${GITHUB_REPO}${NC}"
echo ""

# Step 1: Enable IAM Credentials API
echo -e "${BLUE}Step 1: Enabling IAM Credentials API${NC}"
gcloud services enable iamcredentials.googleapis.com --project="$GCP_PROJECT_ID"
echo ""

# Step 2: Create Workload Identity Pool
echo -e "${BLUE}Step 2: Creating Workload Identity Pool${NC}"
if gcloud iam workload-identity-pools describe "$POOL_ID" \
  --location=global \
  --project="$GCP_PROJECT_ID" &>/dev/null; then
  echo -e "  ${YELLOW}Pool already exists${NC}"
else
  gcloud iam workload-identity-pools create "$POOL_ID" \
    --location=global \
    --display-name="GitHub Actions" \
    --description="Pool for GitHub Actions CI/CD" \
    --project="$GCP_PROJECT_ID"
  echo -e "  ${GREEN}Pool created${NC}"
fi
echo ""

# Step 3: Create OIDC Provider
echo -e "${BLUE}Step 3: Creating OIDC Provider${NC}"
if gcloud iam workload-identity-pools providers describe "$PROVIDER_ID" \
  --workload-identity-pool="$POOL_ID" \
  --location=global \
  --project="$GCP_PROJECT_ID" &>/dev/null; then
  echo -e "  ${YELLOW}Provider already exists${NC}"
else
  gcloud iam workload-identity-pools providers create-oidc "$PROVIDER_ID" \
    --workload-identity-pool="$POOL_ID" \
    --location=global \
    --issuer-uri="https://token.actions.githubusercontent.com" \
    --attribute-mapping="google.subject=assertion.sub,attribute.actor=assertion.actor,attribute.repository=assertion.repository" \
    --attribute-condition="assertion.repository == '${GITHUB_REPO}'" \
    --project="$GCP_PROJECT_ID"
  echo -e "  ${GREEN}Provider created${NC}"
fi
echo ""

# Step 4: Grant the service account workloadIdentityUser role
echo -e "${BLUE}Step 4: Granting workloadIdentityUser role to service account${NC}"
gcloud iam service-accounts add-iam-policy-binding "$SA_EMAIL" \
  --role="roles/iam.workloadIdentityUser" \
  --member="principalSet://iam.googleapis.com/projects/${PROJECT_NUMBER}/locations/global/workloadIdentityPools/${POOL_ID}/attribute.repository/${GITHUB_REPO}" \
  --project="$GCP_PROJECT_ID"
echo ""

# Build the provider resource name
PROVIDER_NAME="projects/${PROJECT_NUMBER}/locations/global/workloadIdentityPools/${POOL_ID}/providers/${PROVIDER_ID}"

echo -e "${BLUE}======================================${NC}"
echo -e "${BLUE}  Setup Complete!${NC}"
echo -e "${BLUE}======================================${NC}"
echo ""
echo -e "${GREEN}Add these as GitHub repository secrets:${NC}"
echo ""
echo -e "  GCP_PROJECT_ID:"
echo -e "    ${GCP_PROJECT_ID}"
echo ""
echo -e "  GCP_REGION:"
echo -e "    ${GCP_REGION}"
echo ""
echo -e "  GCP_WORKLOAD_IDENTITY_PROVIDER:"
echo -e "    ${PROVIDER_NAME}"
echo ""
echo -e "  GCP_SERVICE_ACCOUNT:"
echo -e "    ${SA_EMAIL}"
echo ""
echo -e "${YELLOW}To add these secrets, go to:${NC}"
echo -e "  https://github.com/${GITHUB_REPO}/settings/secrets/actions"
echo ""
echo -e "Or use the GitHub CLI:"
echo -e "  gh secret set GCP_PROJECT_ID --body '${GCP_PROJECT_ID}'"
echo -e "  gh secret set GCP_REGION --body '${GCP_REGION}'"
echo -e "  gh secret set GCP_WORKLOAD_IDENTITY_PROVIDER --body '${PROVIDER_NAME}'"
echo -e "  gh secret set GCP_SERVICE_ACCOUNT --body '${SA_EMAIL}'"
echo ""
