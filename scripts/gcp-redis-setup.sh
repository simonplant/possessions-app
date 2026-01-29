#!/bin/bash
#
# GCE Redis + PgBouncer + Workers Setup Script
#
# This script configures the GCE VM with:
# - Redis server with password authentication
# - PgBouncer for database connection pooling
# - Cloud SQL Auth Proxy for secure database access
# - Docker for running workers container
# - Systemd services for auto-start
#
# Usage:
#   ./scripts/gcp-redis-setup.sh              # Configure VM via SSH
#   ./scripts/gcp-redis-setup.sh --update     # Update workers image only
#
# Prerequisites:
#   - GCP infrastructure created (run gcp-setup.sh first)
#   - gcloud CLI authenticated with SSH access
#
# Environment variables (required):
#   GCP_PROJECT_ID    - Your GCP project ID
#   GCP_REGION        - Deployment region (e.g., us-central1)
#   REDIS_PASSWORD    - Redis password
#   DB_PASSWORD       - PostgreSQL password (for PgBouncer)
#
# Environment variables (optional, auto-fetched from Secret Manager if not set):
#   DATABASE_URL      - PostgreSQL connection string
#   ANTHROPIC_API_KEY - Claude API key
#

set -e

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[0;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# Default values
GCE_INSTANCE="possessions-workers"

# Parse arguments
UPDATE_ONLY=false
while [[ $# -gt 0 ]]; do
  case $1 in
    --update)
      UPDATE_ONLY=true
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
  exit 1
fi

if [ -z "$GCP_REGION" ]; then
  echo -e "${RED}Error: GCP_REGION environment variable is required${NC}"
  exit 1
fi

if [ -z "$REDIS_PASSWORD" ] && [ "$UPDATE_ONLY" = false ]; then
  echo -e "${RED}Error: REDIS_PASSWORD environment variable is required${NC}"
  exit 1
fi

if [ -z "$DB_PASSWORD" ] && [ "$UPDATE_ONLY" = false ]; then
  echo -e "${RED}Error: DB_PASSWORD environment variable is required for PgBouncer${NC}"
  exit 1
fi

ZONE="${GCP_REGION}-a"

echo -e "${BLUE}======================================${NC}"
echo -e "${BLUE}  GCE Redis + Workers Setup${NC}"
echo -e "${BLUE}======================================${NC}"
echo ""
echo -e "Project:  ${GREEN}${GCP_PROJECT_ID}${NC}"
echo -e "Instance: ${GREEN}${GCE_INSTANCE}${NC}"
echo -e "Zone:     ${GREEN}${ZONE}${NC}"
echo ""

# Function to run commands on VM via SSH
ssh_run() {
  gcloud compute ssh "$GCE_INSTANCE" \
    --zone="$ZONE" \
    --project="$GCP_PROJECT_ID" \
    --command="$1"
}

# Function to copy file to VM
ssh_copy() {
  gcloud compute scp "$1" "$GCE_INSTANCE:$2" \
    --zone="$ZONE" \
    --project="$GCP_PROJECT_ID"
}

if [ "$UPDATE_ONLY" = true ]; then
  echo -e "${BLUE}Updating workers image...${NC}"

  IMAGE="${GCP_REGION}-docker.pkg.dev/${GCP_PROJECT_ID}/possessions/workers:latest"

  ssh_run "sudo docker pull $IMAGE && sudo systemctl restart possessions-workers"

  echo -e "${GREEN}Workers updated successfully!${NC}"
  exit 0
fi

echo -e "${BLUE}Step 1: Installing Redis${NC}"
ssh_run "sudo apt-get update && sudo apt-get install -y redis-server"

echo -e "${BLUE}Step 2: Configuring Redis${NC}"
# Copy redis config and inject password
cp .gcp/redis.conf /tmp/redis.conf
sed -i "s/REDIS_PASSWORD_PLACEHOLDER/${REDIS_PASSWORD}/" /tmp/redis.conf
ssh_copy "/tmp/redis.conf" "/tmp/redis.conf"
ssh_run "sudo mv /tmp/redis.conf /etc/redis/redis.conf && sudo chown redis:redis /etc/redis/redis.conf && sudo chmod 640 /etc/redis/redis.conf"
rm /tmp/redis.conf

# Remove any stale systemd override
ssh_run "sudo rm -rf /etc/systemd/system/redis.service.d"

# Create log directory
ssh_run "sudo mkdir -p /var/log/redis && sudo chown redis:redis /var/log/redis"

# Restart Redis
ssh_run "sudo systemctl daemon-reload && sudo systemctl reset-failed redis-server 2>/dev/null; sudo systemctl restart redis-server && sudo systemctl enable redis-server"

echo -e "${BLUE}Step 3: Installing Docker${NC}"
ssh_run "curl -fsSL https://get.docker.com | sudo sh"
ssh_run "sudo usermod -aG docker \$USER"

echo -e "${BLUE}Step 4: Configuring Docker authentication for Artifact Registry${NC}"
ssh_run "gcloud auth configure-docker ${GCP_REGION}-docker.pkg.dev --quiet"
# Also configure for root (systemd runs docker pull as root)
ssh_run "sudo gcloud auth configure-docker ${GCP_REGION}-docker.pkg.dev --quiet"

echo -e "${BLUE}Step 5: Installing Cloud SQL Auth Proxy${NC}"
# Download and install Cloud SQL Auth Proxy
ssh_run "curl -fsSL https://storage.googleapis.com/cloud-sql-connectors/cloud-sql-proxy/v2.14.3/cloud-sql-proxy.linux.amd64 -o /tmp/cloud-sql-proxy && sudo mv /tmp/cloud-sql-proxy /usr/local/bin/cloud-sql-proxy && sudo chmod +x /usr/local/bin/cloud-sql-proxy"

# Create socket directory
ssh_run "sudo mkdir -p /var/run/cloud-sql-proxy && sudo chown \$USER:\$USER /var/run/cloud-sql-proxy"

# Create systemd service for Cloud SQL Auth Proxy
CLOUDSQL_INSTANCE="${GCP_PROJECT_ID}:${GCP_REGION}:possessions-db"
cat > /tmp/cloud-sql-proxy.service << EOF
[Unit]
Description=Cloud SQL Auth Proxy
After=network.target
Wants=network-online.target

[Service]
Type=simple
User=root
ExecStart=/usr/local/bin/cloud-sql-proxy \\
    --unix-socket=/var/run/cloud-sql-proxy \\
    --health-check \\
    --http-port=9090 \\
    ${CLOUDSQL_INSTANCE}
Restart=always
RestartSec=5
StandardOutput=journal
StandardError=journal
SyslogIdentifier=cloud-sql-proxy

[Install]
WantedBy=multi-user.target
EOF

ssh_copy "/tmp/cloud-sql-proxy.service" "/tmp/cloud-sql-proxy.service"
ssh_run "sudo mv /tmp/cloud-sql-proxy.service /etc/systemd/system/cloud-sql-proxy.service"
rm /tmp/cloud-sql-proxy.service

ssh_run "sudo systemctl daemon-reload && sudo systemctl enable cloud-sql-proxy && sudo systemctl start cloud-sql-proxy"

echo -e "${BLUE}Step 6: Installing PgBouncer${NC}"
ssh_run "sudo apt-get install -y pgbouncer"

# Create PgBouncer directories
ssh_run "sudo mkdir -p /etc/pgbouncer /var/run/pgbouncer /var/log/pgbouncer"
ssh_run "sudo chown postgres:postgres /var/run/pgbouncer /var/log/pgbouncer"

# Copy PgBouncer config
ssh_copy ".gcp/pgbouncer.ini" "/tmp/pgbouncer.ini"

# Update config with actual Cloud SQL socket path
CLOUDSQL_SOCKET_DIR="/var/run/cloud-sql-proxy/${GCP_PROJECT_ID}:${GCP_REGION}:possessions-db"
ssh_run "sudo sed 's|\${CLOUDSQL_SOCKET_DIR}|${CLOUDSQL_SOCKET_DIR}|g' /tmp/pgbouncer.ini > /tmp/pgbouncer-configured.ini && sudo mv /tmp/pgbouncer-configured.ini /etc/pgbouncer/pgbouncer.ini"
rm -f /tmp/pgbouncer.ini 2>/dev/null || true

# Create userlist.txt for PgBouncer authentication
# Plain text format - PgBouncer handles SCRAM-SHA-256 negotiation with Cloud SQL
DB_USER="possessions"
cat > /tmp/userlist.txt << EOF
"${DB_USER}" "${DB_PASSWORD}"
EOF

ssh_copy "/tmp/userlist.txt" "/tmp/userlist.txt"
ssh_run "sudo mv /tmp/userlist.txt /etc/pgbouncer/userlist.txt && sudo chmod 600 /etc/pgbouncer/userlist.txt && sudo chown postgres:postgres /etc/pgbouncer/userlist.txt"
rm /tmp/userlist.txt

# Set ownership of config
ssh_run "sudo chown postgres:postgres /etc/pgbouncer/pgbouncer.ini && sudo chmod 640 /etc/pgbouncer/pgbouncer.ini"

# Create systemd override for PgBouncer (run as postgres user)
cat > /tmp/pgbouncer-override.conf << EOF
[Service]
User=postgres
Group=postgres
ExecStart=
ExecStart=/usr/sbin/pgbouncer /etc/pgbouncer/pgbouncer.ini
EOF

ssh_copy "/tmp/pgbouncer-override.conf" "/tmp/pgbouncer-override.conf"
ssh_run "sudo mkdir -p /etc/systemd/system/pgbouncer.service.d && sudo mv /tmp/pgbouncer-override.conf /etc/systemd/system/pgbouncer.service.d/override.conf"
rm /tmp/pgbouncer-override.conf

# Restart PgBouncer
ssh_run "sudo systemctl daemon-reload && sudo systemctl enable pgbouncer && sudo systemctl restart pgbouncer"

echo -e "${BLUE}Step 7: Creating workers environment file${NC}"
# Get GCE internal IP
GCE_INTERNAL_IP=$(gcloud compute instances describe "$GCE_INSTANCE" \
  --zone="$ZONE" \
  --format='get(networkInterfaces[0].networkIP)' \
  --project="$GCP_PROJECT_ID")

# Get bucket name
BUCKET_NAME="${GCP_PROJECT_ID}-possessions-photos"

# Pull secrets from Secret Manager if not provided via environment
if [ -z "$DATABASE_URL" ]; then
  echo -e "  Fetching DATABASE_URL from Secret Manager..."
  DATABASE_URL=$(gcloud secrets versions access latest --secret=database-url --project="$GCP_PROJECT_ID" 2>/dev/null || echo "")
  if [ -n "$DATABASE_URL" ]; then
    # Rewrite to use localhost PgBouncer instead of remote IP
    DATABASE_URL=$(echo "$DATABASE_URL" | sed 's/@[^/]*:6432/@localhost:6432/')
    echo -e "  ${GREEN}Got DATABASE_URL from Secret Manager (rewritten for localhost PgBouncer)${NC}"
  else
    echo -e "  ${YELLOW}Warning: database-url secret not found — set DATABASE_URL manually in /etc/possessions/workers.env${NC}"
  fi
fi

if [ -z "$ANTHROPIC_API_KEY" ]; then
  echo -e "  Fetching ANTHROPIC_API_KEY from Secret Manager..."
  ANTHROPIC_API_KEY=$(gcloud secrets versions access latest --secret=anthropic-api-key --project="$GCP_PROJECT_ID" 2>/dev/null || echo "")
  if [ -n "$ANTHROPIC_API_KEY" ]; then
    echo -e "  ${GREEN}Got ANTHROPIC_API_KEY from Secret Manager${NC}"
  else
    echo -e "  ${YELLOW}Warning: anthropic-api-key secret not found — set ANTHROPIC_API_KEY manually in /etc/possessions/workers.env${NC}"
  fi
fi

cat > /tmp/workers.env << EOF
DATABASE_URL=${DATABASE_URL}
REDIS_URL=redis://:${REDIS_PASSWORD}@localhost:6379
ANTHROPIC_API_KEY=${ANTHROPIC_API_KEY}
STORAGE_PROVIDER=gcs
GCS_BUCKET_NAME=${BUCKET_NAME}
GCP_PROJECT_ID=${GCP_PROJECT_ID}
GCP_REGION=${GCP_REGION}
NODE_ENV=production
EOF

ssh_run "sudo mkdir -p /etc/possessions"
ssh_copy "/tmp/workers.env" "/tmp/workers.env"
ssh_run "sudo mv /tmp/workers.env /etc/possessions/workers.env && sudo chmod 600 /etc/possessions/workers.env"
rm /tmp/workers.env

echo -e "${BLUE}Step 8: Installing workers systemd service${NC}"
# Update service file with correct values
cp .gcp/workers.service /tmp/possessions-workers.service

ssh_copy "/tmp/possessions-workers.service" "/tmp/possessions-workers.service"
ssh_run "sudo mv /tmp/possessions-workers.service /etc/systemd/system/possessions-workers.service"
rm /tmp/possessions-workers.service

ssh_run "sudo systemctl daemon-reload && sudo systemctl enable possessions-workers"

echo -e "${BLUE}Step 9: Creating health check script${NC}"
cat > /tmp/health-check.sh << 'EOF'
#!/bin/bash
# Health check for Redis, PgBouncer, Cloud SQL Proxy, and Workers

FAILED=0

echo "Checking Cloud SQL Auth Proxy..."
if curl -sf http://localhost:9090/readiness > /dev/null 2>&1; then
  echo "  Cloud SQL Proxy: OK"
else
  echo "  Cloud SQL Proxy: FAILED"
  FAILED=1
fi

echo "Checking PgBouncer..."
if systemctl is-active --quiet pgbouncer; then
  echo "  PgBouncer: OK (port 6432)"
else
  echo "  PgBouncer: NOT RUNNING"
  FAILED=1
fi

echo "Checking Redis..."
if redis-cli -a "$REDIS_PASSWORD" ping 2>/dev/null | grep -q PONG; then
  echo "  Redis: OK"
else
  echo "  Redis: FAILED"
  FAILED=1
fi

echo "Checking Workers container..."
if docker ps | grep -q possessions-workers; then
  echo "  Workers: OK"
else
  echo "  Workers: NOT RUNNING"
  FAILED=1
fi

if [ $FAILED -eq 0 ]; then
  echo ""
  echo "All checks passed!"
  exit 0
else
  echo ""
  echo "Some checks failed!"
  exit 1
fi
EOF

ssh_copy "/tmp/health-check.sh" "/tmp/health-check.sh"
ssh_run "sudo mv /tmp/health-check.sh /usr/local/bin/possessions-health && sudo chmod +x /usr/local/bin/possessions-health"
rm /tmp/health-check.sh

echo ""
echo -e "${BLUE}======================================${NC}"
echo -e "${BLUE}  Setup Complete!${NC}"
echo -e "${BLUE}======================================${NC}"
echo ""
echo -e "${GREEN}All services are running:${NC}"
echo -e "  - Cloud SQL Auth Proxy (connects to Cloud SQL)"
echo -e "  - PgBouncer (connection pooling on port 6432)"
echo -e "  - Redis (caching/queues on port 6379)"
echo ""
echo -e "${BLUE}Connection strings:${NC}"
echo ""
echo -e "PgBouncer (for Cloud Run DATABASE_URL):"
echo -e "  postgresql://possessions:***@${GCE_INTERNAL_IP}:6432/possessions"
echo ""
echo -e "Redis:"
echo -e "  redis://:${REDIS_PASSWORD}@${GCE_INTERNAL_IP}:6379"
echo ""
echo -e "${YELLOW}IMPORTANT: Update Secret Manager with PgBouncer URL${NC}"
echo ""
echo -e "Update the database-url secret to use PgBouncer:"
echo -e "  echo -n 'postgresql://possessions:YOUR_DB_PASSWORD@${GCE_INTERNAL_IP}:6432/possessions' | \\"
echo -e "    gcloud secrets versions add database-url --data-file=-"
echo ""
echo -e "${YELLOW}Next steps:${NC}"
echo ""
echo -e "1. Deploy the workers image (push to main or deploy manually),"
echo -e "   then start the service:"
echo -e "   gcloud compute ssh $GCE_INSTANCE --zone=$ZONE --command='sudo systemctl start possessions-workers'"
echo ""
echo -e "3. Check health:"
echo -e "   gcloud compute ssh $GCE_INSTANCE --zone=$ZONE --command='REDIS_PASSWORD=$REDIS_PASSWORD possessions-health'"
echo ""
echo -e "4. View logs:"
echo -e "   gcloud compute ssh $GCE_INSTANCE --zone=$ZONE --command='sudo journalctl -u possessions-workers -f'"
echo -e "   gcloud compute ssh $GCE_INSTANCE --zone=$ZONE --command='sudo journalctl -u pgbouncer -f'"
echo -e "   gcloud compute ssh $GCE_INSTANCE --zone=$ZONE --command='sudo journalctl -u cloud-sql-proxy -f'"
