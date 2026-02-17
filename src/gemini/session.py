"""Gemini Live API session wrapper — text PoC + full audio/video bridge in Sprint 2."""
from __future__ import annotations

import asyncio
import json
import logging

from src.config import settings
from src.gemini.prompts import build_system_prompt
from src.gemini.tools import LIVE_SESSION_TOOLS

logger = logging.getLogger(__name__)

# 4-byte header for video frames (design doc)
VIDF_HEADER = b"VIDF"

# Generic error sent to clients — never expose internals
_CLIENT_ERROR = "An internal error occurred. Please try again."


def _get_client():
    from google import genai

    api_key = settings.google_api_key or settings.gemini_api_key
    if api_key:
        return genai.Client(api_key=api_key)
    if settings.google_cloud_project:
        return genai.Client(vertexai=True)
    raise RuntimeError("Set GOOGLE_API_KEY or GEMINI_API_KEY or GOOGLE_CLOUD_PROJECT")


def _live_model() -> str:
    if settings.gemini_live_model:
        return settings.gemini_live_model
    return settings.gemini_model


def _get_nested(obj, *attrs):
    """Safely traverse nested attributes, returning None if any is missing/falsy."""
    for attr in attrs:
        obj = getattr(obj, attr, None)
        if obj is None:
            return None
    return obj


async def run_text_poc() -> str:
    """Proof-of-concept: one text round-trip with Gemini (Sprint 1)."""
    try:
        from google.genai import types
    except ImportError:
        return "error: pip install google-genai"

    try:
        client = _get_client()
    except RuntimeError as e:
        return f"error: {e}"

    model = settings.gemini_model
    prompt = build_system_prompt(
        user_name="Margaret", medication_schedule_json="[]", last_session_summary="None."
    )
    try:
        response = await client.aio.models.generate_content(
            model=model,
            contents="Say hello in one short sentence as Iris, a friendly companion.",
            config=types.GenerateContentConfig(system_instruction=[prompt]),
        )
        if response and response.text:
            return response.text.strip()
        return "error: empty response"
    except Exception as e:
        return f"error: {e!s}"


async def run_live_session(
    websocket,
    user_id: str,
    user_name: str = "there",
    medication_schedule_json: str = "[]",
    last_session_summary: str = "No previous session.",
    session_end_event: asyncio.Event | None = None,
) -> None:
    """
    Run a Gemini Live session: bridge WebSocket (client) and Gemini Live API.
    - Receives from websocket: text (session_end), binary audio (PCM 16kHz), binary VIDF+JPEG video.
    - Sends to websocket: state (listening/speaking/thinking), binary audio (PCM 24kHz from Gemini).
    """
    from google.genai import types

    client = _get_client()
    model = _live_model()
    system_prompt = build_system_prompt(
        user_name=user_name,
        medication_schedule_json=medication_schedule_json,
        last_session_summary=last_session_summary,
    )
    config: dict = {
        "response_modalities": ["AUDIO"],
        "system_instruction": system_prompt,
    }
    if LIVE_SESSION_TOOLS:
        config["tools"] = LIVE_SESSION_TOOLS

    try:
        async with client.aio.live.connect(model=model, config=config) as session:
            end_ev = session_end_event or asyncio.Event()

            async def send_state(state: str) -> None:
                try:
                    await websocket.send_json({"type": "state", "state": state})
                except Exception:
                    pass

            async def producer() -> None:
                try:
                    while not end_ev.is_set():
                        try:
                            data = await asyncio.wait_for(websocket.receive(), timeout=1.0)
                        except asyncio.TimeoutError:
                            continue
                        if "text" in data:
                            try:
                                obj = json.loads(data["text"])
                                if obj.get("type") == "session_end":
                                    end_ev.set()
                                    return
                            except (json.JSONDecodeError, KeyError):
                                pass
                            continue
                        if "bytes" in data:
                            chunk = data["bytes"]
                            if len(chunk) >= 4 and chunk[:4] == VIDF_HEADER:
                                jpeg_data = chunk[4:]
                                if jpeg_data:
                                    await session.send_realtime_input(
                                        video=types.Blob(
                                            data=jpeg_data, mime_type="image/jpeg"
                                        ),
                                    )
                            else:
                                if chunk:
                                    await session.send_realtime_input(
                                        audio=types.Blob(
                                            data=chunk, mime_type="audio/pcm;rate=16000"
                                        ),
                                    )
                except asyncio.CancelledError:
                    pass
                except Exception:
                    logger.exception("Live session producer error")
                    try:
                        await websocket.send_json(
                            {"type": "error", "message": _CLIENT_ERROR}
                        )
                    except Exception:
                        pass
                    end_ev.set()

            async def consumer() -> None:
                try:
                    async for msg in session.receive():
                        if end_ev.is_set():
                            break
                        # Audio output: design doc says PCM 16-bit 24kHz
                        turn = _get_nested(msg, "server_content", "model_turn")
                        if turn:
                            parts = getattr(turn, "parts", None)
                            if parts:
                                for part in parts:
                                    inline = _get_nested(part, "inline_data")
                                    if inline and inline.data:
                                        await send_state("speaking")
                                        try:
                                            await websocket.send_bytes(inline.data)
                                        except Exception:
                                            pass
                        if getattr(msg, "text", None):
                            await send_state("thinking")
                        turn_complete = _get_nested(
                            msg, "server_content", "turn_complete"
                        )
                        if turn_complete:
                            await send_state("listening")
                except asyncio.CancelledError:
                    pass
                except Exception:
                    logger.exception("Live session consumer error")
                    if not end_ev.is_set():
                        try:
                            await websocket.send_json(
                                {"type": "error", "message": _CLIENT_ERROR}
                            )
                        except Exception:
                            pass
                    end_ev.set()

            await send_state("listening")
            prod = asyncio.create_task(producer())
            cons = asyncio.create_task(consumer())
            try:
                await end_ev.wait()
            finally:
                prod.cancel()
                cons.cancel()
                await asyncio.gather(prod, cons, return_exceptions=True)
    except Exception:
        logger.exception("Live session connection error")
        try:
            await websocket.send_json({"type": "error", "message": _CLIENT_ERROR})
        except Exception:
            pass
