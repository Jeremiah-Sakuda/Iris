"""WebSocket /ws/session handler — placeholder for Sprint 2."""
from fastapi import APIRouter, WebSocket, WebSocketDisconnect

router = APIRouter()


@router.websocket("/ws/session")
async def session_websocket(websocket: WebSocket):
    """Real-time session: audio + video from client, audio from Gemini. Full impl in Sprint 2."""
    await websocket.accept()
    try:
        while True:
            data = await websocket.receive()
            if "text" in data:
                msg = data["text"]
                if msg == '{"type":"session_end"}':
                    break
                await websocket.send_json({"type": "state", "state": "listening"})
            elif "bytes" in data:
                # Binary: audio or VIDF video — demux in Sprint 2
                pass
    except WebSocketDisconnect:
        pass
    finally:
        await websocket.close()
