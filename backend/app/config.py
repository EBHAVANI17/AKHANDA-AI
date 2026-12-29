from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    # Sarvam AI
    sarvam_api_key: str = ""
    sarvam_chat_model: str = "sarvam-105b"
    sarvam_tts_model: str = "bulbul:v4-flash"

    # The server picks the model; clients cannot. Others configured below are used as fallbacks.
    default_llm_provider: str = "sarvam"  # "sarvam" | "groq" | "openrouter" | "neon_ai_gateway" | "ollama"
    groq_api_key: str = ""
    groq_model: str = "openai/gpt-oss-120b"
    openrouter_api_key: str = ""
    openrouter_model: str = "meta-llama/llama-3.3-70b-instruct:free"
    ollama_enabled: bool = False
    ollama_base_url: str = "http://localhost:11434/v1"
    ollama_model: str = "qwen2.5:7b"

    # Neon (auto-pulled into project root .env.local by `neon deploy`)
    database_url: str = ""
    db_pool_size: int = 8
    neon_auth_base_url: str = ""
    neon_auth_jwks_url: str = ""
    neon_ai_gateway_base_url: str = ""
    neon_ai_gateway_token: str = ""
    neon_ai_gateway_model: str = "claude-haiku-4-5"

    allowed_origins: str = "http://localhost:3010"

    # Spend limits, in units (label scan 5, question 3, barcode 2, voice or translation 1).
    # Guests are counted per IP, and Indian mobile networks put many phones behind one IP.
    guest_units_per_hour: int = 120
    guest_units_per_day: int = 400
    user_units_per_hour: int = 240
    user_units_per_day: int = 1000
    global_units_per_day: int = 5000
    # Header holding the real client IP, set by the hosting proxy (e.g. "cf-connecting-ip").
    # Empty means the direct connection's address. Never name a header that clients can set themselves.
    client_ip_header: str = ""

    scan_retention_days: int = 365

    model_config = SettingsConfigDict(
        env_file=(".env", "../.env.local"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    def has_sarvam(self) -> bool:
        return bool(self.sarvam_api_key) and self.sarvam_api_key != "your_sarvam_api_key_here"


settings = Settings()
