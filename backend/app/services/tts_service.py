from app.config import settings
from app.schemas import LanguageCode
from app.services import sarvam_client
from app.services.languages import LANGUAGES


async def synthesize_speech(text: str, language_code: LanguageCode, pace: float = 1.0) -> str:
    """Speaks text with Sarvam Bulbul and returns base64-encoded WAV audio."""
    language = LANGUAGES[language_code]
    if language.for_speech:
        text = language.for_speech(text)
    response = await sarvam_client.call(
        sarvam_client.get_client().text_to_speech.convert,
        text=text[:1500],
        language_code=language.voice_code or language_code,
        model=settings.sarvam_tts_model,
        speaker=language.speaker,
        pace=pace,
        speech_sample_rate=22050,
    )
    if not response.audios:
        raise RuntimeError("Bulbul TTS did not return any audio data.")
    return response.audios[0]
