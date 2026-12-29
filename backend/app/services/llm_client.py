"""Chat completion on the server's chosen provider, falling back to the other configured ones."""

import logging
import time

import httpx

from app import metrics
from app.config import settings
from app.schemas import LLMProvider
from app.services import sarvam_client

logger = logging.getLogger(__name__)

FALLBACK_ORDER: tuple[LLMProvider, ...] = ("sarvam", "groq", "openrouter", "neon_ai_gateway", "ollama")


def _is_provider_configured(provider: str) -> bool:
    return {
        "sarvam": settings.has_sarvam(),
        "groq": bool(settings.groq_api_key),
        "openrouter": bool(settings.openrouter_api_key),
        "neon_ai_gateway": bool(settings.neon_ai_gateway_base_url and settings.neon_ai_gateway_token),
        "ollama": settings.ollama_enabled,
    }.get(provider, False)


async def _call_single_provider(
    provider: LLMProvider,
    system_prompt: str,
    user_prompt: str,
    temperature: float,
    max_tokens: int,
    json_mode: bool = False,
) -> tuple[str, str]:
    if provider == "sarvam":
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
        resp = await sarvam_client.call(sarvam_client.get_client().chat.completions, **kwargs)
        return resp.choices[0].message.content or "", f"sarvam/{settings.sarvam_chat_model}"

    if provider == "groq":
        return await _openai_compat_call(
            base_url="https://api.groq.com/openai/v1",
            api_key=settings.groq_api_key,
            model=settings.groq_model,
            system_prompt=system_prompt,
            user_prompt=user_prompt,
            temperature=temperature,
            max_tokens=max_tokens,
            label=f"groq/{settings.groq_model}",
            json_mode=json_mode,
        )

    if provider == "openrouter":
        return await _openai_compat_call(
            base_url="https://openrouter.ai/api/v1",
            api_key=settings.openrouter_api_key,
            model=settings.openrouter_model,
            system_prompt=system_prompt,
            user_prompt=user_prompt,
            temperature=temperature,
            max_tokens=max_tokens,
            label=f"openrouter/{settings.openrouter_model}",
            json_mode=json_mode,
        )

    if provider == "neon_ai_gateway":
        return await _openai_compat_call(
            base_url=f"{settings.neon_ai_gateway_base_url.rstrip('/')}/v1",
            api_key=settings.neon_ai_gateway_token,
            model=settings.neon_ai_gateway_model,
            system_prompt=system_prompt,
            user_prompt=user_prompt,
            temperature=temperature,
            max_tokens=max_tokens,
            label=f"neon_ai_gateway/{settings.neon_ai_gateway_model}",
            json_mode=json_mode,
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
            json_mode=json_mode,
        )

    raise RuntimeError(f"Unsupported LLM provider: {provider}")


async def call_chat_completion(
    system_prompt: str,
    user_prompt: str,
    temperature: float = 0.2,
    max_tokens: int = 1800,
    json_mode: bool = False,
) -> tuple[str, str]:
    """Returns (text, "provider/model"). Raises RuntimeError when every provider fails."""
    order = [settings.default_llm_provider, *(p for p in FALLBACK_ORDER if p != settings.default_llm_provider)]
    for provider in filter(_is_provider_configured, order):
        started = time.perf_counter()
        try:
            text, label = await _call_single_provider(
                provider, system_prompt, user_prompt, temperature, max_tokens, json_mode=json_mode  # type: ignore[arg-type]
            )
            if not text.strip():
                # Reasoning models return nothing when max_tokens runs out before the answer
                raise RuntimeError("empty response")
        except Exception as exc:
            # Type only: provider error bodies can echo the prompt, which may hold health details
            logger.warning(
                "llm_call provider=%s status=error error=%s ms=%d",
                provider, type(exc).__name__, (time.perf_counter() - started) * 1000,
            )
            metrics.record(f"AI {provider}", False, (time.perf_counter() - started) * 1000)
            continue
        logger.info("llm_call provider=%s status=ok ms=%d", label, (time.perf_counter() - started) * 1000)
        metrics.record(f"AI {provider}", True, (time.perf_counter() - started) * 1000)
        metrics.record_ai_answer(True)
        return text, label
    metrics.record_ai_answer(False)
    raise RuntimeError("No LLM provider could answer")


async def _openai_compat_call(
    base_url: str,
    api_key: str,
    model: str,
    system_prompt: str,
    user_prompt: str,
    temperature: float,
    max_tokens: int,
    label: str,
    json_mode: bool,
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
    if json_mode:
        payload["response_format"] = {"type": "json_object"}
    async with httpx.AsyncClient(timeout=45.0) as client:
        resp = await client.post(url, headers=headers, json=payload)
        if resp.status_code >= 400:
            raise RuntimeError(f"{label} error {resp.status_code}")
        data = resp.json()
    content = data["choices"][0]["message"]["content"] or ""
    return content, label
