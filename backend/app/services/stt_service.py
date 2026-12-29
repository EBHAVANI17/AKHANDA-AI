import io

from app.services import sarvam_client

STT_MODEL = "saaras:v4"


async def transcribe_audio(audio_bytes: bytes, filename: str) -> str:
    """Returns the transcript, or an empty string when no speech was heard."""
    file = io.BytesIO(audio_bytes)
    file.name = filename
    response = await sarvam_client.call(
        sarvam_client.get_client().speech_to_text.transcribe, file=file, model=STT_MODEL
    )
    return (response.transcript or "").strip()
