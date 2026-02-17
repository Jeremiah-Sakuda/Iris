# Iris — Service account and IAM for Cloud Run

resource "google_service_account" "iris" {
  account_id   = "iris-cloudrun"
  display_name = "Iris Cloud Run"
  project      = var.project_id
}

# Cloud Run needs to call Gemini, Firestore, and Cloud Tasks
resource "google_project_iam_member" "iris_firestore" {
  project = var.project_id
  role    = "roles/datastore.user"
  member  = "serviceAccount:${google_service_account.iris.email}"
}

resource "google_project_iam_member" "iris_aiplatform" {
  project = var.project_id
  role    = "roles/aiplatform.user"
  member  = "serviceAccount:${google_service_account.iris.email}"
}

resource "google_project_iam_member" "iris_cloudtasks" {
  project = var.project_id
  role    = "roles/cloudtasks.enqueuer"
  member  = "serviceAccount:${google_service_account.iris.email}"
}

resource "google_project_iam_member" "iris_logging" {
  project = var.project_id
  role    = "roles/logging.logWriter"
  member  = "serviceAccount:${google_service_account.iris.email}"
}
