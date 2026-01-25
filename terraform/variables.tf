# Input Variables
#
# Required variables must be set in terraform.tfvars or via CLI
# Optional variables have sensible defaults

# =============================================================================
# Required Variables
# =============================================================================

variable "project_id" {
  description = "GCP project ID"
  type        = string
}

variable "region" {
  description = "GCP region for resources"
  type        = string
  default     = "us-central1"
}

variable "app_url" {
  description = "Public URL for the application (used for CORS, OAuth callbacks)"
  type        = string
}

variable "anthropic_api_key" {
  description = "Anthropic API key for Claude"
  type        = string
  sensitive   = true
}

# =============================================================================
# Optional Variables - Infrastructure Sizing
# =============================================================================

variable "environment" {
  description = "Environment name (dev, staging, prod)"
  type        = string
  default     = "prod"
}

variable "cloud_sql_tier" {
  description = "Cloud SQL machine tier"
  type        = string
  default     = "db-f1-micro" # ~$9/month, upgrade to db-g1-small for production
}

variable "cloud_sql_disk_size" {
  description = "Cloud SQL disk size in GB"
  type        = number
  default     = 10
}

variable "redis_memory_size_gb" {
  description = "Memorystore Redis memory size in GB"
  type        = number
  default     = 1 # Minimum size, ~$35/month
}

variable "cloud_run_min_instances" {
  description = "Minimum Cloud Run instances (0 = scale to zero)"
  type        = number
  default     = 0
}

variable "cloud_run_max_instances" {
  description = "Maximum Cloud Run instances"
  type        = number
  default     = 10
}

variable "cloud_run_memory" {
  description = "Cloud Run memory limit"
  type        = string
  default     = "512Mi"
}

variable "cloud_run_cpu" {
  description = "Cloud Run CPU limit"
  type        = string
  default     = "1"
}

variable "workers_min_instances" {
  description = "Minimum worker instances"
  type        = number
  default     = 1 # Workers should always run to process queue
}

variable "workers_max_instances" {
  description = "Maximum worker instances"
  type        = number
  default     = 3
}

# =============================================================================
# Optional Variables - Networking
# =============================================================================

variable "vpc_connector_cidr" {
  description = "CIDR range for VPC connector"
  type        = string
  default     = "10.8.0.0/28"
}

variable "private_ip_range" {
  description = "CIDR range for private services (Cloud SQL, Redis)"
  type        = string
  default     = "10.64.0.0/20"
}

# =============================================================================
# Optional Variables - Image Tags
# =============================================================================

variable "app_image_tag" {
  description = "Docker image tag for app (default: latest)"
  type        = string
  default     = "latest"
}

variable "workers_image_tag" {
  description = "Docker image tag for workers (default: latest)"
  type        = string
  default     = "latest"
}

# =============================================================================
# GitHub Actions (for Workload Identity Federation)
# =============================================================================

variable "github_owner" {
  description = "GitHub repository owner (username or org)"
  type        = string
}

variable "github_repo" {
  description = "GitHub repository name"
  type        = string
  default     = "possessions-app"
}

# =============================================================================
# Cost Estimation (for reference)
# =============================================================================
#
# Minimum monthly cost with defaults:
#   Cloud SQL db-f1-micro:     ~$9
#   Memorystore 1GB Basic:     ~$35
#   Cloud Run (scale to zero): ~$0 (pay per request)
#   Cloud Storage:             ~$1
#   VPC Connector:             ~$7
#   Secrets:                   ~$0
#   -----------------------------------
#   Total:                     ~$52/month
#
# To reduce costs:
#   - Use Cloud Run min_instances = 0 (scale to zero)
#   - Consider self-managed Redis on GCE for ~$7/month savings
#
