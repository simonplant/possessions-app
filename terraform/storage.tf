# Cloud Storage - Photo uploads
#
# Public read access for serving photos via CDN

resource "google_storage_bucket" "photos" {
  name     = "${var.project_id}-possessions-photos"
  location = var.region

  # Standard storage class
  storage_class = "STANDARD"

  # Uniform bucket-level access (recommended)
  uniform_bucket_level_access = true

  # Versioning disabled for photos (saves storage costs)
  versioning {
    enabled = false
  }

  # Lifecycle rule - delete old temp files
  lifecycle_rule {
    condition {
      age        = 1
      with_state = "ANY"
      matches_prefix = ["temp/"]
    }
    action {
      type = "Delete"
    }
  }

  # CORS configuration for browser uploads
  cors {
    origin          = ["*"]
    method          = ["GET", "HEAD", "PUT", "POST"]
    response_header = ["Content-Type", "Content-Length", "Content-MD5"]
    max_age_seconds = 3600
  }

  # Prevent accidental deletion in production
  force_destroy = var.environment != "prod"

  depends_on = [google_project_service.apis]
}

# Public read access for photos
resource "google_storage_bucket_iam_member" "public_read" {
  bucket = google_storage_bucket.photos.name
  role   = "roles/storage.objectViewer"
  member = "allUsers"
}

output "storage_bucket" {
  value       = google_storage_bucket.photos.name
  description = "GCS bucket name for photos"
}

output "storage_url" {
  value       = "https://storage.googleapis.com/${google_storage_bucket.photos.name}"
  description = "Public URL for photos"
}
