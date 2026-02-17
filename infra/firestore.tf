# Iris — Firestore (native mode) and composite indexes
# Firestore is enabled at project level; indexes are created for queries in the design doc.

# Composite index: sessions by user, ordered by started_at (for "last session summary")
resource "google_firestore_index" "sessions_started" {
  project = var.project_id
  database = var.firestore_database_id

  collection_group = "sessions"
  query_scope      = "COLLECTION_GROUP"

  fields {
    field_path = "started_at"
    order      = "DESCENDING"
  }
}

# Composite index: medication_log by medication_id and date (for "taken today" check)
resource "google_firestore_index" "medication_log_confirmed" {
  project  = var.project_id
  database = var.firestore_database_id

  collection_group = "medication_log"
  query_scope      = "COLLECTION_GROUP"

  fields {
    field_path = "medication_id"
    order      = "ASCENDING"
  }
  fields {
    field_path = "confirmed_at"
    order      = "DESCENDING"
  }
}
