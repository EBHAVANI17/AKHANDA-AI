"""
Observability & Tracing Layer:
- Sends traces to Langfuse when LANGFUSE_PUBLIC_KEY & LANGFUSE_SECRET_KEY are configured.
- Always records structured JSONL traces to backend/data/traces.jsonl for local auditing.
"""

import json
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Optional

TRACE_FILE = Path(__file__).resolve().parent.parent.parent / "data" / "traces.jsonl"


def record_llm_trace(
    trace_name: str,
    provider: str,
    model: str,
    latency_ms: int,
    status: str,
    prompt_preview: str = "",
    output_preview: str = "",
    error: Optional[str] = None,
    metadata: Optional[dict[str, Any]] = None,
) -> None:
    TRACE_FILE.parent.mkdir(parents=True, exist_ok=True)
    entry = {
        "timestamp": datetime.now(timezone.utc).isoformat(),
        "trace_name": trace_name,
        "provider": provider,
        "model": model,
        "latency_ms": latency_ms,
        "status": status,
        "prompt_chars": len(prompt_preview),
        "output_chars": len(output_preview),
        "error": error,
        "metadata": metadata or {},
    }
    with TRACE_FILE.open("a", encoding="utf-8") as f:
        f.write(json.dumps(entry, ensure_ascii=False) + "\n")

    # Optional Langfuse cloud/self-hosted export
    try:
        from app.config import settings

        if settings.langfuse_public_key and settings.langfuse_secret_key:
            from langfuse import Langfuse  # type: ignore

            lf = Langfuse(
                public_key=settings.langfuse_public_key,
                secret_key=settings.langfuse_secret_key,
                host=settings.langfuse_host,
            )
            trace = lf.trace(name=trace_name, metadata={"provider": provider, "model": model, **(metadata or {})})
            trace.generation(
                name=f"{provider}/{model}",
                model=model,
                input=prompt_preview[:500],
                output=output_preview[:500],
                metadata={"latency_ms": latency_ms, "status": status, "error": error},
            )
            lf.flush()
    except Exception:
        # Never break app flow if Langfuse SDK or network is unavailable
        pass
