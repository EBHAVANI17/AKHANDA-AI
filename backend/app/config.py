from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    # Sarvam AI
    sarvam_api_key: str = ""
    sarvam_chat_model: str = "sarvam-105b"
    sarvam_tts_model: str = "bulbul:v4-flash"

    # Free Open-Source LLM Options (Groq free tier / Ollama local / OpenRouter free)
    default_llm_provider: str = "sarvam"  # "sarvam" | "groq" | "ollama" | "openrouter"
    groq_api_key: str = ""
    groq_model: str = "llama-3.3-70b-versatile"
    ollama_base_url: str = "http://localhost:11434/v1"
    ollama_model: str = "qwen2.5:7b"
    openrouter_api_key: str = ""
    openrouter_model: str = "meta-llama/llama-3.3-70b-instruct:free"

    # Observability (Langfuse optional)
    langfuse_public_key: str = ""
    langfuse_secret_key: str = ""
    langfuse_host: str = "https://cloud.langfuse.com"

    # Neon Platform (auto-pulled into project root .env.local by `neon deploy`)
    database_url: str = ""
    database_url_unpooled: str = ""
    neon_branch: str = ""
    neon_branch_id: str = ""
    neon_function_host_suffix: str = ""
    neon_auth_base_url: str = ""
    neon_auth_jwks_url: str = ""
    neon_ai_gateway_base_url: str = ""
    neon_ai_gateway_token: str = ""
    neon_ai_gateway_model: str = "claude-haiku-4-5"
    neon_realtime_url: str = ""
    neon_realtime_secret: str = ""

    allowed_origins: str = "http://localhost:3000"

    model_config = SettingsConfigDict(
        env_file=(".env", "../.env.local"),
        env_file_encoding="utf-8",
        extra="ignore",
    )


settings = Settings()
