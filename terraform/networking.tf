# Networking - VPC, Private Services, VPC Connector
#
# Cloud Run needs VPC Connector to reach:
# - Cloud SQL (private IP)
# - Memorystore Redis (VPC only)

# Use default VPC (simpler) or create custom VPC
data "google_compute_network" "default" {
  name = "default"
}

# Reserve IP range for private services (Cloud SQL, etc.)
resource "google_compute_global_address" "private_ip_range" {
  name          = "possessions-private-ip"
  purpose       = "VPC_PEERING"
  address_type  = "INTERNAL"
  prefix_length = 20
  network       = data.google_compute_network.default.id

  depends_on = [google_project_service.apis]
}

# Private connection to Google services
resource "google_service_networking_connection" "private_vpc_connection" {
  network                 = data.google_compute_network.default.id
  service                 = "servicenetworking.googleapis.com"
  reserved_peering_ranges = [google_compute_global_address.private_ip_range.name]

  depends_on = [google_project_service.apis]
}

# VPC Connector for Cloud Run to access private resources
resource "google_vpc_access_connector" "connector" {
  name          = "possessions-connector"
  region        = var.region
  ip_cidr_range = var.vpc_connector_cidr
  network       = "default"

  # Minimum throughput to reduce costs
  min_throughput = 200
  max_throughput = 300

  depends_on = [google_project_service.apis]
}
