"""Gemini Live API session wrapper — text-only PoC in Sprint 1; full audio/video in Sprint 2."""
from __future__ import annotations

import os
from src.gemini.prompts import build_system_prompt

# Optional: use vertexai or google-genai depending on env
USE_VERTEX = os.environ.get("GEMINI_USE_VERTEX", "").lower() in ("1", "true", "yes")


async def run_text_poc() -> str:
    """
    Proof-of-concept: one text round-trip with Gemini.
    Validates SDK, config, and project setup. No audio/video.
    """
    try:
        from google import genai
        from google.genai import types
    except ImportError:
        return "error: pip install google-genai"

    api_key = os.environ.get("GOOGLE_API_KEY") or os.environ.get("GEMINI_API_KEY")
    project = os.environ.get("GOOGLE_CLOUD_PROJECT")
    if not api_key and not project:
        return "error: set GOOGLE_API_KEY or GEMINI_API_KEY (or GOOGLE_CLOUD_PROJECT for Vertex)"

    client = genai.Client(api_key=api_key) if api_key else genai.Client(vertexai=True)
    model = os.environ.get("GEMINI_MODEL", "gemini-2.0-flash-exp")
    prompt = build_system_prompt(user_name="Margaret", medication_schedule_json="[]", last_session_summary="None.")

    # Text-only PoC: generate_content validates SDK and API access
    try:
        response = client.models.generate_content(
            model=model,
            contents="Say hello in one short sentence as Iris, a friendly companion.",
            config=types.GenerateContentConfig(system_instruction=[prompt]),
        )
        if response and response.text:
            return response.text.strip()
        return "error: empty response"
    except Exception as e:
        return f"error: {e!s}"
