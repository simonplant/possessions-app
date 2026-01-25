# IAM - Service Accounts and Permissions
#
# Minimal-privilege service accounts for Cloud Run

# Service account for Cloud Run (app + workers)
resource "google_service_account" "cloud_run" {
  account_id   = "possessions-cloudrun"
  display_name = "Possessions Cloud Run Service Account"
  description  = "Service account for Possessions app and workers"
}

# Cloud SQL client (connect to database)
resource "google_project_iam_member" "cloud_run_sql" {
  project = var.project_id
  role    = "roles/cloudsql.client"
  member  = "serviceAccount:${google_service_account.cloud_run.email}"
}

# Storage admin (upload photos)
resource "google_storage_bucket_iam_member" "cloud_run_storage" {
  bucket = google_storage_bucket.photos.name
  role   = "roles/storage.objectAdmin"
  member = "serviceAccount:${google_service_account.cloud_run.email}"
}

# Artifact Registry reader (pull images)
resource "google_artifact_registry_repository_iam_member" "cloud_run_ar" {
  location   = google_artifact_registry_repository.main.location
  repository = google_artifact_registry_repository.main.name
  role       = "roles/artifactregistry.reader"
  member     = "serviceAccount:${google_service_account.cloud_run.email}"
}

# =============================================================================
# GitHub Actions - Workload Identity Federation
# =============================================================================

# Workload Identity Pool for GitHub Actions
resource "google_iam_workload_identity_pool" "github" {
  workload_identity_pool_id = "github-actions"
  display_name              = "GitHub Actions"
  description               = "Identity pool for GitHub Actions CI/CD"

  depends_on = [google_project_service.apis]
}

# Workload Identity Provider for GitHub
resource "google_iam_workload_identity_pool_provider" "github" {
  workload_identity_pool_id          = google_iam_workload_identity_pool.github.workload_identity_pool_id
  workload_identity_pool_provider_id = "github-provider"
  display_name                       = "GitHub Provider"

  attribute_mapping = {
    "google.subject"       = "assertion.sub"
    "attribute.actor"      = "assertion.actor"
    "attribute.repository" = "assertion.repository"
    "attribute.ref"        = "assertion.ref"
  }

  attribute_condition = "assertion.repository_owner == '${var.github_owner}'"

  oidc {
    issuer_uri = "https://token.actions.githubusercontent.com"
  }
}

# Service account for GitHub Actions deployments
resource "google_service_account" "github_actions" {
  account_id   = "github-actions-deploy"
  display_name = "GitHub Actions Deployment"
  description  = "Service account for GitHub Actions CI/CD"
}

# Allow GitHub Actions to impersonate the service account
resource "google_service_account_iam_member" "github_actions_wif" {
  service_account_id = google_service_account.github_actions.name
  role               = "roles/iam.workloadIdentityUser"
  member             = "principalSet://iam.googleapis.com/${google_iam_workload_identity_pool.github.name}/attribute.repository/${var.github_owner}/${var.github_repo}"
}

# GitHub Actions permissions
resource "google_project_iam_member" "github_actions" {
  for_each = toset([
    "roles/run.developer",           # Deploy Cloud Run
    "roles/artifactregistry.writer", # Push images
    "roles/cloudsql.client",         # Run migrations
    "roles/secretmanager.viewer",    # List secrets (not access values)
  ])

  project = var.project_id
  role    = each.value
  member  = "serviceAccount:${google_service_account.github_actions.email}"
}

# GitHub Actions can use Cloud Run service account
resource "google_service_account_iam_member" "github_use_cloud_run_sa" {
  service_account_id = google_service_account.cloud_run.name
  role               = "roles/iam.serviceAccountUser"
  member             = "serviceAccount:${google_service_account.github_actions.email}"
}

# =============================================================================
# Outputs
# =============================================================================

output "cloud_run_service_account" {
  value       = google_service_account.cloud_run.email
  description = "Cloud Run service account email"
}

output "github_actions_service_account" {
  value       = google_service_account.github_actions.email
  description = "GitHub Actions service account email"
}

output "workload_identity_provider" {
  value       = google_iam_workload_identity_pool_provider.github.name
  description = "Workload Identity Provider for GitHub Actions"
}
