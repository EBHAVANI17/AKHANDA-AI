"""
Multimodal Speech-to-Text Service:
1. Primary: Sarvam STT (`saaras:v4`) for Indian languages + English
2. Fallback: Local Whisper (`faster-whisper` or `openai-whisper`) when Sarvam key is unavailable
"""

import io
import logging
import tempfile
from pathlib import Path
from sarvamai import SarvamAI

from app.config import settings

logger = logging.getLogger(__name__)

STT_MODEL = "saaras:v4"


def transcribe_audio_bytes(audio_bytes: bytes, filename: str = "question.webm") -> tuple[str, str]:
    """
    Returns (transcript_text, stt_provider_used).
    """
    # 1. Try Sarvam STT
    if settings.sarvam_api_key and settings.sarvam_api_key != "your_sarvam_api_key_here":
        try:
            client = SarvamAI(api_subscription_key=settings.sarvam_api_key)
            fobj = io.BytesIO(audio_bytes)
            fobj.name = filename
            resp = client.speech_to_text.transcribe(file=fobj, model=STT_MODEL)
            text = getattr(resp, "transcript", None) or (resp.get("transcript") if isinstance(resp, dict) else "") or ""
            if text.strip():
                return text.strip(), f"sarvam/{STT_MODEL}"
        except Exception:
            logger.warning("Sarvam STT failed; trying local Whisper", exc_info=True)

    # 2. Fallback to local faster-whisper (if installed)
    suffix = Path(filename).suffix or ".webm"
    with tempfile.NamedTemporaryFile(suffix=suffix, delete=True) as tmp:
        tmp.write(audio_bytes)
        tmp.flush()

        try:
            from faster_whisper import WhisperModel  # type: ignore

            model = WhisperModel("base", device="cpu", compute_type="int8")
            segments, _ = model.transcribe(tmp.name)
            text = " ".join(seg.text.strip() for seg in segments).strip()
            if text:
                return text, "faster-whisper/base"
        except ImportError:
            pass

        try:
            import whisper  # type: ignore

            model = whisper.load_model("base")
            result = model.transcribe(tmp.name)
            text = str(result.get("text") or "").strip()
            if text:
                return text, "openai-whisper/base"
        except ImportError:
            pass

    raise RuntimeError("No STT backend available. Set SARVAM_API_KEY or install faster-whisper.")
