"""Cuts the tests off from every live service. Runs before any test module can import `app`.

Run with `python -m unittest` from the backend folder, so that this package is loaded.
"""

import os

# backend/.env and .env.local hold real keys. Environment variables win over both files.
for _key in ("SARVAM_API_KEY", "GROQ_API_KEY", "OPENROUTER_API_KEY", "NEON_AI_GATEWAY_TOKEN", "CLIENT_IP_HEADER"):
    os.environ[_key] = ""
os.environ["OLLAMA_ENABLED"] = "false"
os.environ["DATABASE_URL"] = os.environ.get("TEST_DATABASE_URL", "")
os.environ["NEON_AUTH_BASE_URL"] = "https://auth.example.test/neondb/auth"
os.environ["NEON_AUTH_JWKS_URL"] = "https://auth.example.test/jwks"
