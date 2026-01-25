# Terraform - GCP Infrastructure

This directory contains Terraform configurations for provisioning all GCP infrastructure.

## Architecture

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                              Google Cloud Platform                          │
│                                                                             │
│  ┌─────────────────┐    ┌─────────────────┐    ┌─────────────────────────┐ │
│  │   Cloud Run     │    │   Cloud Run     │    │    Memorystore Redis   │ │
│  │   (app)         │    │   (workers)     │    │    (1GB, Basic)        │ │
│  │   0-10 instances│    │   1-3 instances │    │                        │ │
│  └────────┬────────┘    └────────┬────────┘    └───────────┬────────────┘ │
│           │                      │                         │              │
│           └──────────────────────┼─────────────────────────┘              │
│                                  │                                        │
│                         ┌────────┴────────┐                               │
│                         │  VPC Connector  │                               │
│                         └────────┬────────┘                               │
│                                  │                                        │
│                         ┌────────┴────────┐                               │
│                         │   Cloud SQL     │                               │
│                         │   PostgreSQL 16 │                               │
│                         │   (Private IP)  │                               │
│                         └─────────────────┘                               │
│                                                                           │
│  ┌─────────────────┐    ┌─────────────────┐    ┌─────────────────┐       │
│  │ Cloud Storage   │    │ Artifact        │    │ Secret Manager  │       │
│  │ (photos)        │    │ Registry        │    │ (4 secrets)     │       │
│  └─────────────────┘    └─────────────────┘    └─────────────────┘       │
└─────────────────────────────────────────────────────────────────────────────┘
```

## Files

| File | Purpose |
|------|---------|
| `main.tf` | Provider config, API enablement |
| `variables.tf` | Input variables with defaults |
| `outputs.tf` | Output values for CI/CD |
| `networking.tf` | VPC, VPC Connector, private services |
| `database.tf` | Cloud SQL PostgreSQL |
| `redis.tf` | Memorystore Redis |
| `storage.tf` | Cloud Storage bucket |
| `artifact-registry.tf` | Docker image registry |
| `secrets.tf` | Secret Manager secrets |
| `iam.tf` | Service accounts, Workload Identity |
| `cloud-run.tf` | App and workers services |

## Initial Setup (One-Time)

### 1. Prerequisites

```bash
# Install Terraform
brew install terraform  # or download from terraform.io

# Authenticate to GCP
gcloud auth application-default login
```

### 2. Create terraform.tfvars

```bash
cd terraform
cp terraform.tfvars.example terraform.tfvars
# Edit terraform.tfvars with your values
```

### 3. Initialize and Apply

```bash
terraform init
terraform plan
terraform apply
```

### 4. Bootstrap Workload Identity

After the first `terraform apply`, Workload Identity Federation is created.
Add the output values to GitHub Secrets:

```bash
# Get the values
terraform output -json github_actions_config

# Add to GitHub Secrets:
# - GCP_PROJECT_ID
# - GCP_REGION
# - GCP_WORKLOAD_IDENTITY_PROVIDER
# - GCP_SERVICE_ACCOUNT
# - APP_URL
# - ANTHROPIC_API_KEY
```

### 5. Push Initial Images

```bash
# Authenticate Docker
gcloud auth configure-docker us-central1-docker.pkg.dev

# Build and push
docker build -t us-central1-docker.pkg.dev/PROJECT/possessions/app:latest .
docker push us-central1-docker.pkg.dev/PROJECT/possessions/app:latest

docker build -f Dockerfile.workers -t us-central1-docker.pkg.dev/PROJECT/possessions/workers:latest .
docker push us-central1-docker.pkg.dev/PROJECT/possessions/workers:latest
```

## Ongoing Usage

After initial setup, all changes are managed via GitHub Actions:

1. **Infrastructure changes**: Edit files in `terraform/`, push to main
2. **App deployments**: Push code to main → automatic build & deploy

## Cost Estimate

| Resource | Specification | Monthly Cost |
|----------|---------------|--------------|
| Cloud SQL | db-f1-micro | ~$9 |
| Memorystore | 1GB Basic | ~$35 |
| VPC Connector | Min throughput | ~$7 |
| Cloud Run | Scale to zero | ~$0* |
| Cloud Storage | Standard | ~$1 |
| **Total** | | **~$52/month** |

*Cloud Run billed per request when scaled to zero

## Commands

```bash
# Format code
terraform fmt

# Validate configuration
terraform validate

# Plan changes
terraform plan

# Apply changes
terraform apply

# Show outputs
terraform output

# Destroy everything (careful!)
terraform destroy
```

## Troubleshooting

### "Error: API not enabled"

```bash
# Enable the required API
gcloud services enable SERVICE_NAME.googleapis.com
```

### "Error: Permission denied"

```bash
# Check current authentication
gcloud auth list

# Re-authenticate
gcloud auth application-default login
```

### "Error: Resource already exists"

Import the existing resource:
```bash
terraform import google_storage_bucket.photos PROJECT-possessions-photos
```
