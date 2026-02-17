"""WebSocket /ws/session handler — real-time Gemini Live bridge (Sprint 2)."""
import asyncio
import json
import logging

from fastapi import APIRouter, WebSocket, WebSocketDisconnect

from src.gemini.session import run_live_session

router = APIRouter()
logger = logging.getLogger(__name__)

# Max incoming WebSocket message: 1 MB (prevents memory exhaustion from oversized frames)
WS_MAX_SIZE = 1_048_576


@router.websocket("/ws/session")
async def session_websocket(websocket: WebSocket):
    """
    Real-time session: client sends session_start (user_id, token), then audio/video.
    Server bridges to Gemini Live and forwards audio + state (listening/speaking/thinking).
    """
    await websocket.accept()
    user_id = None
    session_end = asyncio.Event()

    try:
        # First message must be session_start (design doc)
        data = await websocket.receive()
        if "text" not in data:
            await websocket.send_json({"type": "error", "message": "Send session_start first"})
            await websocket.close()
            return
        try:
            msg = json.loads(data["text"])
            if msg.get("type") != "session_start":
                await websocket.send_json(
                    {"type": "error", "message": "First message must be session_start"}
                )
                await websocket.close()
                return
            user_id = msg.get("user_id") or "default"
            # token could be validated here (Sprint 4)
        except (json.JSONDecodeError, KeyError):
            await websocket.send_json({"type": "error", "message": "Invalid session_start"})
            await websocket.close()
            return

        # Sprint 4: load user + medications from Firestore; for now use defaults
        user_name = "there"
        medication_schedule_json = "[]"
        last_session_summary = "No previous session."

        await run_live_session(
            websocket=websocket,
            user_id=user_id,
            user_name=user_name,
            medication_schedule_json=medication_schedule_json,
            last_session_summary=last_session_summary,
            session_end_event=session_end,
        )
    except WebSocketDisconnect:
        logger.info("WebSocket disconnected user_id=%s", user_id)
    except Exception:
        logger.exception("Session error for user_id=%s", user_id)
        try:
            await websocket.send_json(
                {"type": "error", "message": "An internal error occurred. Please try again."}
            )
        except Exception:
            pass
    finally:
        session_end.set()
        try:
            await websocket.close()
        except Exception:
            pass
