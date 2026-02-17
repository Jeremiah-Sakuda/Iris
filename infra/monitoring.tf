# Iris — Uptime check and optional alert policy (minimal for Sprint 1)

resource "google_monitoring_uptime_check_config" "iris" {
  display_name = "iris-health"
  project      = var.project_id
  timeout      = "10s"
  period       = "60s"

  http_check {
    path         = "/health"
    port         = 8080
    use_ssl      = true
    validate_ssl  = true
    request_method = "GET"
  }

  monitored_resource {
    type = "uptime_url"
    labels = {
      project_id = var.project_id
      host       = replace(replace(google_cloud_run_v2_service.iris.uri, "https://", ""), "/", "")
    }
  }
}
