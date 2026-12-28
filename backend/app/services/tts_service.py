from sarvamai import SarvamAI

from app.config import settings
from app.schemas import LanguageCode
from app.services.languages import LANGUAGES


def _get_client() -> SarvamAI:
    if not settings.sarvam_api_key or settings.sarvam_api_key == "your_sarvam_api_key_here":
        raise RuntimeError("SARVAM_API_KEY is not configured in backend/.env")
    return SarvamAI(api_subscription_key=settings.sarvam_api_key)


async def synthesize_speech(text: str, language_code: LanguageCode, pace: float = 1.0) -> str:
    """
    Calls Sarvam Bulbul TTS and returns base64-encoded WAV audio.
    """
    language = LANGUAGES[language_code]
    if language.for_speech:
        text = language.for_speech(text)
    client = _get_client()

    response = client.text_to_speech.convert(
        text=text[:1500],
        language_code=language.voice_code or language_code,
        model=settings.sarvam_tts_model,
        speaker=language.speaker,
        pace=pace,
        speech_sample_rate=22050,
    )

    audios = getattr(response, "audios", None)
    if audios is None and isinstance(response, dict):
        audios = response.get("audios")

    if not audios:
        raise RuntimeError("Bulbul TTS did not return any audio data.")

    return audios[0]
