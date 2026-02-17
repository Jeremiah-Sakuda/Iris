#!/usr/bin/env python3
"""Seed Firestore with sample user and medications for local/hackathon testing."""
import os
import sys
from datetime import datetime

# Add project root so we can import src
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from google.cloud import firestore

PROJECT_ID = os.environ.get("GOOGLE_CLOUD_PROJECT")
if not PROJECT_ID:
    print("Set GOOGLE_CLOUD_PROJECT to your GCP project ID")
    sys.exit(1)

db = firestore.Client(project=PROJECT_ID)
now = firestore.SERVER_TIMESTAMP

USER_ID = "demo-user"


def seed():
    # users/demo-user
    user_ref = db.collection("users").document(USER_ID)
    user_ref.set({
        "name": "Margaret",
        "timezone": "America/Phoenix",
        "voice_preference": "Aoede",
        "created_at": now,
        "updated_at": now,
        "caregiver": {
            "name": "Sarah",
            "email": "sarah@example.com",
            "phone": "+15551234567",
            "notify_on_hazard": True,
        },
    })
    print(f"Created user: {USER_ID}")

    # users/demo-user/medications
    meds = [
        {"name": "Metformin", "dosage": "500mg", "time_window": "morning", "instructions": "Take with food", "label_keywords": ["metformin", "glucophage"], "active": True},
        {"name": "Lisinopril", "dosage": "10mg", "time_window": "morning", "instructions": "Take in the morning", "label_keywords": ["lisinopril", "prinivil"], "active": True},
    ]
    for i, m in enumerate(meds):
        med_id = f"med_{i+1:03d}"
        user_ref.collection("medications").document(med_id).set({
            **m,
            "created_at": now,
            "updated_at": now,
        })
        print(f"  medication: {med_id} — {m['name']}")

    print("Seed done. User ID for testing:", USER_ID)


if __name__ == "__main__":
    seed()
