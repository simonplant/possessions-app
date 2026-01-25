# Outputs - Values needed for CI/CD and debugging
#
# Non-sensitive outputs are shown after terraform apply
# Sensitive outputs require: terraform output -json

# =============================================================================
# Application URLs
# =============================================================================

output "application_url" {
  value       = google_cloud_run_v2_service.app.uri
  description = "Public URL for the application"
}

# =============================================================================
# GitHub Actions Configuration
# =============================================================================

output "github_actions_config" {
  value = {
    workload_identity_provider = google_iam_workload_identity_pool_provider.github.name
    service_account            = google_service_account.github_actions.email
    artifact_registry          = "${var.region}-docker.pkg.dev/${var.project_id}/possessions"
    app_service                = google_cloud_run_v2_service.app.name
    workers_service            = google_cloud_run_v2_service.workers.name
    region                     = var.region
  }
  description = "Configuration values for GitHub Actions workflow"
}

# =============================================================================
# Infrastructure Summary
# =============================================================================

output "infrastructure_summary" {
  value = {
    project_id       = var.project_id
    region           = var.region
    cloud_sql        = google_sql_database_instance.main.name
    redis            = google_redis_instance.main.name
    storage_bucket   = google_storage_bucket.photos.name
    vpc_connector    = google_vpc_access_connector.connector.name
  }
  description = "Summary of provisioned infrastructure"
}

# =============================================================================
# Setup Instructions (shown after apply)
# =============================================================================

output "next_steps" {
  value = <<-EOT

    ============================================================
    Infrastructure provisioned successfully!
    ============================================================

    Next steps:

    1. Update GitHub repository secrets:
       - Go to: https://github.com/${var.github_owner}/${var.github_repo}/settings/secrets/actions
       - Add these secrets (get values with: terraform output -json github_actions_config)

         GCP_PROJECT_ID: ${var.project_id}
         GCP_REGION: ${var.region}
         GCP_WORKLOAD_IDENTITY_PROVIDER: ${google_iam_workload_identity_pool_provider.github.name}
         GCP_SERVICE_ACCOUNT: ${google_service_account.github_actions.email}

    2. Build and push initial images:
       gcloud auth configure-docker ${var.region}-docker.pkg.dev
       docker build -t ${var.region}-docker.pkg.dev/${var.project_id}/possessions/app:latest .
       docker push ${var.region}-docker.pkg.dev/${var.project_id}/possessions/app:latest
       docker build -f Dockerfile.workers -t ${var.region}-docker.pkg.dev/${var.project_id}/possessions/workers:latest .
       docker push ${var.region}-docker.pkg.dev/${var.project_id}/possessions/workers:latest

    3. Run database migrations:
       # Use Cloud SQL Proxy for local access
       cloud-sql-proxy ${google_sql_database_instance.main.connection_name} &
       DATABASE_URL="postgresql://possessions:PASSWORD@localhost:5432/possessions" npm run db:push

    4. Push to main branch to trigger deployment:
       git push origin main

    Application URL: ${google_cloud_run_v2_service.app.uri}

  EOT
  description = "Post-deployment instructions"
}
