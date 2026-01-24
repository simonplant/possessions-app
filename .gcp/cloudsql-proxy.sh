#!/bin/bash
#
# Cloud SQL Proxy for Local Development
#
# This script starts the Cloud SQL Auth Proxy to connect to your
# Cloud SQL instance from your local machine.
#
# Prerequisites:
#   - gcloud CLI installed and authenticated
#   - Cloud SQL Auth Proxy installed: https://cloud.google.com/sql/docs/postgres/connect-auth-proxy
#
# Usage:
#   .gcp/cloudsql-proxy.sh
#
# Then set DATABASE_URL in your .env.local:
#   DATABASE_URL=postgresql://USER:PASSWORD@localhost:5432/possessions
#

set -e

# Configuration (override via environment variables)
GCP_PROJECT_ID="${GCP_PROJECT_ID:-your-project-id}"
GCP_REGION="${GCP_REGION:-us-central1}"
INSTANCE_NAME="${CLOUD_SQL_INSTANCE:-possessions-db}"
LOCAL_PORT="${LOCAL_PORT:-5432}"

INSTANCE_CONNECTION_NAME="${GCP_PROJECT_ID}:${GCP_REGION}:${INSTANCE_NAME}"

echo "Starting Cloud SQL Auth Proxy..."
echo "  Instance: ${INSTANCE_CONNECTION_NAME}"
echo "  Local port: ${LOCAL_PORT}"
echo ""
echo "Set your DATABASE_URL to:"
echo "  postgresql://USER:PASSWORD@localhost:${LOCAL_PORT}/possessions"
echo ""
echo "Press Ctrl+C to stop the proxy."
echo ""

# Check if cloud-sql-proxy is installed
if command -v cloud-sql-proxy &> /dev/null; then
  # New version (v2)
  cloud-sql-proxy "${INSTANCE_CONNECTION_NAME}" --port "${LOCAL_PORT}"
elif command -v cloud_sql_proxy &> /dev/null; then
  # Old version (v1)
  cloud_sql_proxy -instances="${INSTANCE_CONNECTION_NAME}=tcp:${LOCAL_PORT}"
else
  echo "Error: Cloud SQL Auth Proxy not found."
  echo ""
  echo "Install it with one of:"
  echo "  # macOS"
  echo "  brew install cloud-sql-proxy"
  echo ""
  echo "  # Linux"
  echo "  curl -o cloud-sql-proxy https://storage.googleapis.com/cloud-sql-connectors/cloud-sql-proxy/v2.8.0/cloud-sql-proxy.linux.amd64"
  echo "  chmod +x cloud-sql-proxy"
  echo "  sudo mv cloud-sql-proxy /usr/local/bin/"
  echo ""
  echo "  # Or see: https://cloud.google.com/sql/docs/postgres/connect-auth-proxy"
  exit 1
fi
