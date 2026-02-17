# Firestore Schema — Iris

Collections and document structure per Engineering Design Doc Section 5.

## users

**Path:** `users/{user_id}`

| Field | Type | Description |
|-------|------|--------------|
| name | string | User display name |
| timezone | string | e.g. America/Phoenix |
| voice_preference | string | Gemini voice name (e.g. Aoede) |
| created_at | Timestamp | |
| updated_at | Timestamp | |
| caregiver | map | name, email, phone (optional), notify_on_hazard |

## users/{user_id}/medications

**Path:** `users/{user_id}/medications/{med_id}`

| Field | Type | Description |
|-------|------|--------------|
| name | string | e.g. Metformin |
| dosage | string | e.g. 500mg |
| time_window | string | morning \| afternoon \| evening |
| instructions | string | e.g. Take with food |
| label_keywords | array | For fuzzy matching (e.g. metformin, glucophage) |
| active | boolean | |

## users/{user_id}/sessions

**Path:** `users/{user_id}/sessions/{session_id}`

| Field | Type | Description |
|-------|------|--------------|
| started_at | Timestamp | |
| ended_at | Timestamp | |
| duration_seconds | number | |
| summary | string | Session summary for next context |
| hazards_detected | array | { type, severity, timestamp, alert_sent } |
| medications_checked | array | Medication names checked |

## users/{user_id}/medication_log

**Path:** `users/{user_id}/medication_log/{log_id}`

| Field | Type | Description |
|-------|------|--------------|
| medication_id | string | |
| medication_name | string | |
| confirmed_at | Timestamp | |
| confirmed_by | string | vision \| verbal \| reminder |
| session_id | string | |

## Indexes

- `sessions`: collection group index on `started_at` DESC (last session summary).
- `medication_log`: composite on `medication_id`, `confirmed_at` (taken today check).

Run `scripts/seed_firestore.py` (with GOOGLE_CLOUD_PROJECT set) to create sample data.
