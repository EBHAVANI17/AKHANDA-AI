import io
import logging

import httpx

from app.config import settings
from app.services import sarvam_client

logger = logging.getLogger(__name__)

STT_MODEL = "saaras:v4"
BACKUP_URL = "https://api.groq.com/openai/v1/audio/transcriptions"
BACKUP_MODEL = "whisper-large-v3"


async def transcribe_audio(audio_bytes: bytes, filename: str) -> str:
    """Returns the transcript, or an empty string when no speech was heard."""
    file = io.BytesIO(audio_bytes)
    file.name = filename
    try:
        response = await sarvam_client.call(
            sarvam_client.get_client().speech_to_text.transcribe, file=file, model=STT_MODEL
        )
    except Exception as exc:
        if not settings.groq_api_key:
            raise
        logger.warning("Transcription failed: %s; using the backup", type(exc).__name__)
        return await _backup_transcribe(audio_bytes, filename)
    return (response.transcript or "").strip()


async def _backup_transcribe(audio_bytes: bytes, filename: str) -> str:
    async with httpx.AsyncClient(timeout=45.0) as client:
        resp = await client.post(
            BACKUP_URL,
            headers={"Authorization": f"Bearer {settings.groq_api_key}"},
            files={"file": (filename, audio_bytes)},
            data={"model": BACKUP_MODEL, "response_format": "verbose_json", "temperature": "0"},
        )
    if resp.status_code >= 400:
        raise RuntimeError(f"Backup transcription error {resp.status_code}")
    # Whisper invents words such as "Thank you" for silence, but marks those parts as probably not speech
    heard = [s["text"].strip() for s in resp.json().get("segments") or [] if s.get("no_speech_prob", 0) < 0.6]
    return " ".join(heard).strip()
