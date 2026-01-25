# Cloud Run - App and Workers
#
# Two services:
# - app: Next.js web application (public)
# - workers: BullMQ background job processor (internal only)

# =============================================================================
# App Service (Next.js)
# =============================================================================

resource "google_cloud_run_v2_service" "app" {
  name     = "possessions-app"
  location = var.region
  ingress  = "INGRESS_TRAFFIC_ALL"

  template {
    service_account = google_service_account.cloud_run.email

    scaling {
      min_instance_count = var.cloud_run_min_instances
      max_instance_count = var.cloud_run_max_instances
    }

    # VPC connector for private resources
    vpc_access {
      connector = google_vpc_access_connector.connector.id
      egress    = "PRIVATE_RANGES_ONLY"
    }

    containers {
      image = "${var.region}-docker.pkg.dev/${var.project_id}/possessions/app:${var.app_image_tag}"

      resources {
        limits = {
          cpu    = var.cloud_run_cpu
          memory = var.cloud_run_memory
        }
        cpu_idle          = true  # CPU throttling when idle
        startup_cpu_boost = true  # Faster cold starts
      }

      # Environment variables
      env {
        name  = "NODE_ENV"
        value = "production"
      }

      env {
        name  = "NEXT_PUBLIC_APP_URL"
        value = var.app_url
      }

      env {
        name  = "STORAGE_PROVIDER"
        value = "gcs"
      }

      env {
        name  = "GCS_BUCKET_NAME"
        value = google_storage_bucket.photos.name
      }

      env {
        name  = "GCP_PROJECT_ID"
        value = var.project_id
      }

      # Secrets
      env {
        name = "DATABASE_URL"
        value_source {
          secret_key_ref {
            secret  = google_secret_manager_secret.database_url.secret_id
            version = "latest"
          }
        }
      }

      env {
        name = "REDIS_URL"
        value_source {
          secret_key_ref {
            secret  = google_secret_manager_secret.redis_url.secret_id
            version = "latest"
          }
        }
      }

      env {
        name = "AUTH_SECRET"
        value_source {
          secret_key_ref {
            secret  = google_secret_manager_secret.auth_secret.secret_id
            version = "latest"
          }
        }
      }

      env {
        name = "ANTHROPIC_API_KEY"
        value_source {
          secret_key_ref {
            secret  = google_secret_manager_secret.anthropic_api_key.secret_id
            version = "latest"
          }
        }
      }

      # Health checks
      startup_probe {
        http_get {
          path = "/api/health"
          port = 3000
        }
        initial_delay_seconds = 0
        period_seconds        = 10
        failure_threshold     = 30
        timeout_seconds       = 5
      }

      liveness_probe {
        http_get {
          path = "/api/health"
          port = 3000
        }
        period_seconds    = 30
        failure_threshold = 3
        timeout_seconds   = 5
      }

      ports {
        container_port = 3000
      }
    }

    # Request timeout
    timeout = "300s"

    # Max concurrent requests per instance
    max_instance_request_concurrency = 80
  }

  # Traffic routing
  traffic {
    type    = "TRAFFIC_TARGET_ALLOCATION_TYPE_LATEST"
    percent = 100
  }

  depends_on = [
    google_secret_manager_secret_version.database_url,
    google_secret_manager_secret_version.redis_url,
    google_secret_manager_secret_version.auth_secret,
    google_secret_manager_secret_version.anthropic_api_key,
    google_project_service.apis,
  ]
}

# Allow unauthenticated access to app
resource "google_cloud_run_v2_service_iam_member" "app_public" {
  location = google_cloud_run_v2_service.app.location
  name     = google_cloud_run_v2_service.app.name
  role     = "roles/run.invoker"
  member   = "allUsers"
}

# =============================================================================
# Workers Service (BullMQ)
# =============================================================================

resource "google_cloud_run_v2_service" "workers" {
  name     = "possessions-workers"
  location = var.region
  ingress  = "INGRESS_TRAFFIC_INTERNAL_ONLY" # No external access

  template {
    service_account = google_service_account.cloud_run.email

    scaling {
      min_instance_count = var.workers_min_instances
      max_instance_count = var.workers_max_instances
    }

    # VPC connector for private resources
    vpc_access {
      connector = google_vpc_access_connector.connector.id
      egress    = "PRIVATE_RANGES_ONLY"
    }

    containers {
      image = "${var.region}-docker.pkg.dev/${var.project_id}/possessions/workers:${var.workers_image_tag}"

      resources {
        limits = {
          cpu    = "1"
          memory = "512Mi"
        }
        cpu_idle = false # Workers need consistent CPU for processing
      }

      # Environment variables
      env {
        name  = "NODE_ENV"
        value = "production"
      }

      env {
        name  = "STORAGE_PROVIDER"
        value = "gcs"
      }

      env {
        name  = "GCS_BUCKET_NAME"
        value = google_storage_bucket.photos.name
      }

      env {
        name  = "GCP_PROJECT_ID"
        value = var.project_id
      }

      # Secrets
      env {
        name = "DATABASE_URL"
        value_source {
          secret_key_ref {
            secret  = google_secret_manager_secret.database_url.secret_id
            version = "latest"
          }
        }
      }

      env {
        name = "REDIS_URL"
        value_source {
          secret_key_ref {
            secret  = google_secret_manager_secret.redis_url.secret_id
            version = "latest"
          }
        }
      }

      env {
        name = "ANTHROPIC_API_KEY"
        value_source {
          secret_key_ref {
            secret  = google_secret_manager_secret.anthropic_api_key.secret_id
            version = "latest"
          }
        }
      }

      # Health check for workers
      startup_probe {
        http_get {
          path = "/health"
          port = 8080
        }
        initial_delay_seconds = 5
        period_seconds        = 10
        failure_threshold     = 30
      }

      ports {
        container_port = 8080
      }
    }

    # Long timeout for worker processes
    timeout = "900s"

    # Workers handle one job at a time
    max_instance_request_concurrency = 1
  }

  depends_on = [
    google_secret_manager_secret_version.database_url,
    google_secret_manager_secret_version.redis_url,
    google_secret_manager_secret_version.anthropic_api_key,
    google_project_service.apis,
  ]
}

# =============================================================================
# Outputs
# =============================================================================

output "app_url" {
  value       = google_cloud_run_v2_service.app.uri
  description = "Cloud Run app URL"
}

output "workers_url" {
  value       = google_cloud_run_v2_service.workers.uri
  description = "Cloud Run workers URL (internal only)"
}
