"""Core configuration and feature flags for GEARVN AI Service."""
from __future__ import annotations

import os

SERVICE_NAME = "gearvn-ai-service"
MODEL_VERSION = "gearvn-hybrid-ml-v2.0"
LEGACY_SOURCE_ID = "gearvn-ai-tfidf-v1"
SIMILAR_MODEL_ID = "tfidf-cosine-v1"
MAX_HISTORY_TURNS = 12
MAX_MESSAGE_LENGTH = 1000
MAX_CATALOG_ITEMS = 5000


def get_env_str(name: str, default: str = "") -> str:
    return os.getenv(name, default).strip()


def get_env_bool(name: str, default: bool = False) -> bool:
    raw = os.getenv(name)
    if raw is None:
        return default
    return raw.strip().lower() in {"1", "true", "yes", "on"}


def is_production_env() -> bool:
    env = get_env_str("AI_ENV", get_env_str("ENVIRONMENT", "")).lower()
    if env in {"prod", "production"}:
        return True
    if get_env_bool("RENDER", False):
        return True
    return False


def is_insecure_dev_allowed() -> bool:
    if is_production_env():
        return False
    return get_env_bool("AI_ALLOW_INSECURE_DEV", False)


def is_semantic_embedding_enabled() -> bool:
    return get_env_bool("AI_ENABLE_SEMANTIC_EMBEDDING", False)


def get_embedding_model_name() -> str:
    return get_env_str(
        "AI_EMBEDDING_MODEL",
        "intfloat/multilingual-e5-small",
    )


def is_personalization_enabled() -> bool:
    return get_env_bool("AI_ENABLE_PERSONALIZATION", True)
