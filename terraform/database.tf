# Cloud SQL - PostgreSQL Database
#
# Uses private IP for security (no public access)
# Cloud Run connects via VPC Connector

# Generate random database password
resource "random_password" "db_password" {
  length  = 24
  special = false # Avoid special chars for connection string compatibility
}

# Cloud SQL instance
resource "google_sql_database_instance" "main" {
  name             = "possessions-db-${random_id.suffix.hex}"
  database_version = "POSTGRES_16"
  region           = var.region

  # Prevent accidental deletion
  deletion_protection = var.environment == "prod"

  settings {
    tier              = var.cloud_sql_tier
    availability_type = var.environment == "prod" ? "REGIONAL" : "ZONAL"
    disk_size         = var.cloud_sql_disk_size
    disk_type         = "PD_SSD"
    disk_autoresize   = true

    # Private IP only - no public access
    ip_configuration {
      ipv4_enabled                                  = false
      private_network                               = data.google_compute_network.default.id
      enable_private_path_for_google_cloud_services = true
    }

    # Backup configuration
    backup_configuration {
      enabled                        = true
      start_time                     = "04:00" # UTC
      point_in_time_recovery_enabled = var.environment == "prod"
      backup_retention_settings {
        retained_backups = 7
      }
    }

    # Maintenance window (Sunday 5am UTC)
    maintenance_window {
      day          = 7
      hour         = 5
      update_track = "stable"
    }

    # Database flags for performance
    database_flags {
      name  = "max_connections"
      value = "100" # Sufficient for Cloud Run with app-level pooling
    }

    # Insights for query performance (optional, adds small cost)
    insights_config {
      query_insights_enabled  = var.environment == "prod"
      query_string_length     = 1024
      record_application_tags = true
      record_client_address   = false
    }
  }

  depends_on = [
    google_service_networking_connection.private_vpc_connection,
    google_project_service.apis,
  ]
}

# Database
resource "google_sql_database" "main" {
  name     = "possessions"
  instance = google_sql_database_instance.main.name
}

# Database user
resource "google_sql_user" "main" {
  name     = "possessions"
  instance = google_sql_database_instance.main.name
  password = random_password.db_password.result
}

# Output the connection info (for debugging - sensitive)
output "database_instance_name" {
  value       = google_sql_database_instance.main.name
  description = "Cloud SQL instance name"
}

output "database_private_ip" {
  value       = google_sql_database_instance.main.private_ip_address
  description = "Cloud SQL private IP"
  sensitive   = true
}
