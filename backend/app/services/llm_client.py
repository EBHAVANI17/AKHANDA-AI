"""
Unified LLM Client with Automatic Fallback & Latency Tracking:
1. Sarvam AI (`sarvam-105b`)
2. Groq Free Tier (`llama-3.3-70b-versatile`)
3. OpenRouter Free Tier (`meta-llama/llama-3.3-70b-instruct:free`)
4. Ollama Local (`qwen2.5:7b` / `llama3.2`)
"""

import time
import httpx
from sarvamai import SarvamAI

from app.config import settings
from app.schemas import LLMProvider
from app.services.observability import record_llm_trace


def _is_provider_configured(provider: LLMProvider) -> bool:
    if provider == "sarvam":
        return bool(settings.sarvam_api_key and settings.sarvam_api_key != "your_sarvam_api_key_here")
    if provider == "groq":
        return bool(settings.groq_api_key)
    if provider == "openrouter":
        return bool(settings.openrouter_api_key)
    if provider == "neon_ai_gateway":
        return bool(settings.neon_ai_gateway_base_url and settings.neon_ai_gateway_token)
    if provider == "ollama":
        return True
    return False


async def _call_single_provider(
    provider: LLMProvider,
    system_prompt: str,
    user_prompt: str,
    temperature: float,
    max_tokens: int,
    json_mode: bool = False,
) -> tuple[str, str]:
    if provider == "sarvam":
        if not _is_provider_configured("sarvam"):
            raise RuntimeError("SARVAM_API_KEY is not configured in backend/.env")
        client = SarvamAI(api_subscription_key=settings.sarvam_api_key)
        kwargs: dict = {
            "model": settings.sarvam_chat_model,
            "messages": [
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": user_prompt},
            ],
            "temperature": temperature,
            "reasoning_effort": "low",
            "max_tokens": max_tokens,
        }
        if json_mode:
            kwargs["response_format"] = {"type": "json_object"}
        resp = client.chat.completions(**kwargs)
        return resp.choices[0].message.content or "", f"sarvam/{settings.sarvam_chat_model}"

    if provider == "groq":
        if not settings.groq_api_key:
            raise RuntimeError("GROQ_API_KEY is not set in backend/.env")
        return await _openai_compat_call(
            base_url="https://api.groq.com/openai/v1",
            api_key=settings.groq_api_key,
            model=settings.groq_model,
            system_prompt=system_prompt,
            user_prompt=user_prompt,
            temperature=temperature,
            max_tokens=max_tokens,
            label=f"groq/{settings.groq_model}",
        )

    if provider == "openrouter":
        if not settings.openrouter_api_key:
            raise RuntimeError("OPENROUTER_API_KEY is not set in backend/.env")
        return await _openai_compat_call(
            base_url="https://openrouter.ai/api/v1",
            api_key=settings.openrouter_api_key,
            model=settings.openrouter_model,
            system_prompt=system_prompt,
            user_prompt=user_prompt,
            temperature=temperature,
            max_tokens=max_tokens,
            label=f"openrouter/{settings.openrouter_model}",
        )

    if provider == "neon_ai_gateway":
        if not settings.neon_ai_gateway_base_url or not settings.neon_ai_gateway_token:
            raise RuntimeError("NEON_AI_GATEWAY_BASE_URL / NEON_AI_GATEWAY_TOKEN not configured")
        return await _openai_compat_call(
            base_url=f"{settings.neon_ai_gateway_base_url.rstrip('/')}/v1",
            api_key=settings.neon_ai_gateway_token,
            model=settings.neon_ai_gateway_model,
            system_prompt=system_prompt,
            user_prompt=user_prompt,
            temperature=temperature,
            max_tokens=max_tokens,
            label=f"neon_ai_gateway/{settings.neon_ai_gateway_model}",
        )

    if provider == "ollama":
        return await _openai_compat_call(
            base_url=settings.ollama_base_url,
            api_key="ollama",
            model=settings.ollama_model,
            system_prompt=system_prompt,
            user_prompt=user_prompt,
            temperature=temperature,
            max_tokens=max_tokens,
            label=f"ollama/{settings.ollama_model}",
        )

    raise RuntimeError(f"Unsupported LLM provider: {provider}")


async def call_chat_completion(
    provider: LLMProvider,
    system_prompt: str,
    user_prompt: str,
    temperature: float = 0.2,
    max_tokens: int = 1800,
    enable_fallback: bool = True,
    json_mode: bool = False,
) -> tuple[str, str]:
    """
    Calls the requested provider and, if enabled, falls back to other configured
    providers on failure, returning (response_text, 'provider/model (Xms)').
    """
    order: list[LLMProvider] = [provider]
    if enable_fallback:
        for candidate in ("sarvam", "groq", "openrouter", "ollama"):
            if candidate != provider and _is_provider_configured(candidate):  # type: ignore[arg-type]
                order.append(candidate)  # type: ignore[arg-type]

    errors: list[str] = []
    for p in order:
        t0 = time.perf_counter()
        try:
            text, label = await _call_single_provider(
                p, system_prompt, user_prompt, temperature, max_tokens, json_mode=json_mode
            )
            if not text.strip():
                # Reasoning models return nothing when max_tokens runs out before the answer
                raise RuntimeError("empty response")
            latency_ms = int((time.perf_counter() - t0) * 1000)
            record_llm_trace(
                trace_name="akhanda_chat_completion",
                provider=p,
                model=label,
                latency_ms=latency_ms,
                status="ok",
                prompt_preview=user_prompt,
                output_preview=text,
            )
            return text, f"{label} ({latency_ms}ms)"
        except Exception as exc:
            latency_ms = int((time.perf_counter() - t0) * 1000)
            record_llm_trace(
                trace_name="akhanda_chat_completion",
                provider=p,
                model=p,
                latency_ms=latency_ms,
                status="error",
                prompt_preview=user_prompt,
                error=str(exc),
            )
            errors.append(f"{p}: {exc}")

    raise RuntimeError("All LLM providers failed -> " + " | ".join(errors))


async def _openai_compat_call(
    base_url: str,
    api_key: str,
    model: str,
    system_prompt: str,
    user_prompt: str,
    temperature: float,
    max_tokens: int,
    label: str,
) -> tuple[str, str]:
    url = f"{base_url.rstrip('/')}/chat/completions"
    headers = {"Authorization": f"Bearer {api_key}", "Content-Type": "application/json"}
    payload = {
        "model": model,
        "messages": [
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": user_prompt},
        ],
        "temperature": temperature,
        "max_tokens": max_tokens,
    }
    async with httpx.AsyncClient(timeout=45.0) as client:
        resp = await client.post(url, headers=headers, json=payload)
        if resp.status_code >= 400:
            raise RuntimeError(f"{label} error ({resp.status_code}): {resp.text[:300]}")
        data = resp.json()
    content = data["choices"][0]["message"]["content"] or ""
    return content, label
