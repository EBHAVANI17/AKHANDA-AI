from sarvamai import SarvamAI

from app.config import settings
from app.schemas import LanguageCode

DEFAULT_SPEAKERS: dict[LanguageCode, str] = {
    "en-IN": "aparna_en_edtech",
    "hi-IN": "kavya_hi_conversational",
    "te-IN": "kavitha_te_narration",
}


def _get_client() -> SarvamAI:
    if not settings.sarvam_api_key or settings.sarvam_api_key == "your_sarvam_api_key_here":
        raise RuntimeError("SARVAM_API_KEY is not configured in backend/.env")
    return SarvamAI(api_subscription_key=settings.sarvam_api_key)


async def synthesize_speech(text: str, language_code: LanguageCode, pace: float = 1.0) -> str:
    """
    Calls Sarvam Bulbul TTS and returns base64-encoded WAV audio.
    """
    client = _get_client()
    speaker = DEFAULT_SPEAKERS.get(language_code, "anushka")

    response = client.text_to_speech.convert(
        text=text[:1500],
        language_code=language_code,
        model=settings.sarvam_tts_model,
        speaker=speaker,
        pace=pace,
        speech_sample_rate=22050,
    )

    audios = getattr(response, "audios", None)
    if audios is None and isinstance(response, dict):
        audios = response.get("audios")

    if not audios:
        raise RuntimeError("Bulbul TTS did not return any audio data.")

    return audios[0]
