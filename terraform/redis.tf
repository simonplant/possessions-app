# Memorystore for Redis
#
# Managed Redis instance for BullMQ job queue
# Only accessible via VPC (Cloud Run uses VPC Connector)

# Generate random Redis auth string
resource "random_password" "redis_auth" {
  length  = 32
  special = false
}

resource "google_redis_instance" "main" {
  name           = "possessions-redis"
  tier           = "BASIC" # STANDARD_HA for production high availability
  memory_size_gb = var.redis_memory_size_gb
  region         = var.region

  # Use same region for lower latency
  location_id = "${var.region}-a"

  # Redis version
  redis_version = "REDIS_7_0"

  # Network configuration - VPC only
  authorized_network = data.google_compute_network.default.id
  connect_mode       = "PRIVATE_SERVICE_ACCESS"

  # Authentication
  auth_enabled = true

  # Persistence (RDB snapshots)
  persistence_config {
    persistence_mode    = "RDB"
    rdb_snapshot_period = "TWELVE_HOURS"
  }

  # Maintenance window (Sunday 6am UTC)
  maintenance_policy {
    weekly_maintenance_window {
      day = "SUNDAY"
      start_time {
        hours   = 6
        minutes = 0
      }
    }
  }

  # Labels
  labels = {
    app         = "possessions"
    environment = var.environment
  }

  depends_on = [
    google_service_networking_connection.private_vpc_connection,
    google_project_service.apis,
  ]
}

output "redis_host" {
  value       = google_redis_instance.main.host
  description = "Redis host IP"
  sensitive   = true
}

output "redis_port" {
  value       = google_redis_instance.main.port
  description = "Redis port"
}
