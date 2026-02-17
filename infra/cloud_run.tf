# Iris — Cloud Run service
# Build/push is done by Cloud Build; Terraform manages the service definition.

resource "google_cloud_run_v2_service" "iris" {
  name     = var.service_name
  location = var.region
  ingress  = "INGRESS_TRAFFIC_ALL"

  template {
    service_account = google_service_account.iris.email
    scaling {
      min_instance_count = var.min_instances
      max_instance_count = var.max_instances
    }
    timeout = "${var.request_timeout}s"
    containers {
      image = "gcr.io/${var.project_id}/${var.service_name}:latest"
      resources {
        limits = {
          cpu    = var.cpu
          memory = var.memory
        }
        cpu_idle          = false # Required for WebSocket
        startup_cpu_boost = true
      }
      ports {
        container_port = 8080
      }
      startup_probe {
        http_get {
          path = "/health"
          port = 8080
        }
        initial_delay_seconds = 5
        timeout_seconds      = 3
        period_seconds       = 5
        failure_threshold    = 3
      }
      liveness_probe {
        http_get {
          path = "/health"
          port = 8080
        }
        period_seconds = 30
      }
      env {
        name  = "GOOGLE_CLOUD_PROJECT"
        value = var.project_id
      }
      env {
        name  = "GEMINI_MODEL"
        value = "gemini-2.0-flash-exp"
      }
      env {
        name  = "FIRESTORE_DATABASE"
        value = var.firestore_database_id
      }
      # JWT_SECRET and optional SendGrid/Twilio should be set via Secret Manager in production
      env {
        name  = "JWT_SECRET"
        value = "change-me-use-secret-manager"
      }
    }
    session_affinity = true
  }
}

# Allow unauthenticated invocations (hackathon demo; restrict in production)
resource "google_cloud_run_v2_service_iam_member" "iris_public" {
  name     = google_cloud_run_v2_service.iris.name
  location = google_cloud_run_v2_service.iris.location
  role     = "roles/run.invoker"
  member   = "allUsers"
}
