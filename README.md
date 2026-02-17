# Iris — AI Companion for Independent Aging

Real-time, multimodal AI companion for elderly users aging at home. Uses the **Gemini Live API** for simultaneous audio and video from a tablet, with a FastAPI backend on **Google Cloud Run** and **Firestore** for persistence.

- **Tech stack:** Python 3.12, FastAPI, google-genai (Gemini 2.0 Flash), Cloud Run, Firestore, vanilla HTML/JS PWA, Terraform, Cloud Build.

## Quick start (local)

### Prerequisites

- Python 3.12+
- [Optional] Docker for containerized run
- [Optional] GCP project for Cloud Run and Firestore

### 1. Clone and install

```bash
git clone https://github.com/Jeremiah-Sakuda/Iris.git
cd Iris
python -m venv .venv
.venv\Scripts\activate   # Windows
# source .venv/bin/activate  # macOS/Linux
pip install -r requirements.txt
```

### 2. Environment

Create a `.env` file (or set env vars):

```bash
GOOGLE_CLOUD_PROJECT=your-gcp-project-id
# For Gemini API key auth (optional if using Vertex):
GOOGLE_API_KEY=your-gemini-api-key
# Or: GEMINI_API_KEY=...
```

### 3. Run the backend

```bash
set PYTHONPATH=%CD%   # Windows
# export PYTHONPATH=$(pwd)  # macOS/Linux
uvicorn src.main:app --reload --port 8080
```

- **Health:** [http://localhost:8080/health](http://localhost:8080/health)
- **Companion UI:** [http://localhost:8080/](http://localhost:8080/)
- **Caregiver portal:** [http://localhost:8080/caregiver](http://localhost:8080/caregiver)

### 4. Gemini PoC (text-only)

```bash
set GOOGLE_API_KEY=your-key
python scripts/run_gemini_poc.py
```

### 5. Voice loop (Sprint 2)

Start the backend, open `/` in a browser, allow camera/mic, tap **Start**. The app connects to `/ws/session`, sends PCM 16 kHz audio and VIDF-prefixed JPEG video to Gemini Live, and plays back 24 kHz audio. Set `GEMINI_LIVE_MODEL` if your Live API requires a different model (e.g. `gemini-live-2.5-flash-preview`).

### 6. Seed Firestore (optional)

With Firestore enabled and `GOOGLE_APPLICATION_CREDENTIALS` or gcloud auth set:

```bash
python scripts/seed_firestore.py
```

## Docker

```bash
docker build -t iris .
docker run -p 8080:8080 -e GOOGLE_CLOUD_PROJECT=your-project iris
```

## Deploy to Cloud Run (CI/CD)

1. **Infrastructure (once):** In `infra/`, set `project_id` (e.g. via `terraform.tfvars` or env) and run:

   ```bash
   cd infra
   terraform init
   terraform plan
   terraform apply
   ```

2. **Build and deploy:** Use the included `cloudbuild.yaml`:

   - Connect the repo to **Cloud Build** and set a trigger on `main`.
   - Or run manually: `gcloud builds submit --config=cloudbuild.yaml .`

   Pipeline: lint → test → build image → push to GCR → deploy to Cloud Run.

## Repository layout

```
iris/
├── README.md, Dockerfile, cloudbuild.yaml, pyproject.toml, requirements.txt
├── infra/          # Terraform (Cloud Run, Firestore, IAM, monitoring)
├── src/             # FastAPI app, API, Gemini, services, models
├── frontend/        # PWA (index.html, caregiver.html, app.js, style.css, manifest, sw.js)
├── scripts/         # seed_firestore.py, run_gemini_poc.py
└── tests/           # pytest (Sprint 5)
```

## Hackathon

**Gemini Live Agent Challenge — Live Agents.** Deadline: March 16, 2026, 5:00 PM PT.

See the Engineering Design Document for full architecture, API contracts, data models, and sprint plan.
