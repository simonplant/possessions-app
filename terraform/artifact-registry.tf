# Artifact Registry - Docker images
#
# Stores app and workers container images

resource "google_artifact_registry_repository" "main" {
  location      = var.region
  repository_id = "possessions"
  description   = "Docker images for Possessions App"
  format        = "DOCKER"

  # Cleanup policy - keep last 10 versions
  cleanup_policies {
    id     = "keep-recent"
    action = "KEEP"
    most_recent_versions {
      keep_count = 10
    }
  }

  # Delete untagged images after 7 days
  cleanup_policies {
    id     = "delete-untagged"
    action = "DELETE"
    condition {
      tag_state  = "UNTAGGED"
      older_than = "604800s" # 7 days
    }
  }

  depends_on = [google_project_service.apis]
}

output "artifact_registry" {
  value       = "${var.region}-docker.pkg.dev/${var.project_id}/possessions"
  description = "Artifact Registry URL"
}

output "app_image" {
  value       = "${var.region}-docker.pkg.dev/${var.project_id}/possessions/app"
  description = "App image URL (without tag)"
}

output "workers_image" {
  value       = "${var.region}-docker.pkg.dev/${var.project_id}/possessions/workers"
  description = "Workers image URL (without tag)"
}
