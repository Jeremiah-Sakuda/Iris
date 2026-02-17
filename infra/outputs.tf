# Iris — Terraform outputs

output "cloud_run_url" {
  value       = google_cloud_run_v2_service.iris.uri
  description = "URL of the deployed Iris Cloud Run service"
}

output "service_account_email" {
  value       = google_service_account.iris.email
  description = "Cloud Run service account email"
}

output "project_id" {
  value       = var.project_id
  description = "GCP project ID"
}
