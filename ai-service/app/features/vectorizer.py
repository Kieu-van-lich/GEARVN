"""
Upgraded Dual TF-IDF Vectorizer (Word unigram/bigram + Char_wb 3-5 n-gram)
with generic noise damping (GEARVN/Gaming/Pro/Custom/CNC), Vietnamese normalization,
and optional feature-flagged semantic embedding support with graceful fallback.
"""
from __future__ import annotations

from dataclasses import dataclass
from typing import Any, Sequence

import numpy as np
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity

from app.catalog.models import CatalogItemRecord
from app.core.config import get_embedding_model_name, is_semantic_embedding_enabled
from app.features.extractor import ProductFeatures, extract_product_features
from app.nlp.vietnamese import normalize_vi_text

# Common catalog boilerplate words damped so they do NOT hijack cross-category similarity
NOISE_STOPWORDS: frozenset[str] = frozenset({
    "gearvn", "atelier", "gaming", "pro", "custom", "cnc", "san", "pham",
    "thiet", "bi", "cao", "cap", "chinh", "hang", "va", "cua", "cho", "voi",
    "tu", "tai", "la", "co", "duoc", "giup", "mang", "lai", "rat", "tot",
})


def build_category_aware_document(item: CatalogItemRecord, feats: ProductFeatures) -> str:
    """
    Constructs weighted, noise-damped searchable text strictly from verified product data.
    Separates product domain signals from generic boilerplate (GEARVN/Gaming/Pro/Custom/CNC).
    """
    parts: list[str] = []

    # 1. Category & Product Name (accent-insensitive normalized)
    cat_clean = normalize_vi_text(f"{item.category_name} {item.category_slug.replace('-', ' ')}")
    name_clean = normalize_vi_text(item.name)
    parts.extend([cat_clean, cat_clean, name_clean])

    # 2. Structured specs (weighted 2x for strong spec signal)
    spec_tokens = " ".join(f"{k} {v}" for k, v in (item.specs or {}).items() if v is not None)
    spec_clean = normalize_vi_text(spec_tokens)
    if spec_clean:
        parts.extend([spec_clean, spec_clean])

    # 3. Descriptions
    desc_clean = normalize_vi_text(f"{item.short_desc} {item.description_md}")
    if desc_clean:
        parts.append(desc_clean)

    # 4. Real customizer sound profiles / option signals (only if present)
    if feats.supported_sound_profiles:
        parts.append(" ".join(feats.supported_sound_profiles))
    if feats.grip_shape == "symmetric":
        parts.append("symmetric doi xung claw fingertip")
    elif feats.grip_shape == "ergonomic":
        parts.append("ergonomic cong thai hoc palm om tay")
    if feats.has_rapid_trigger:
        parts.append("rapid trigger hall effect socd fps valorant cs2")
    if feats.acoustic_type == "open-back":
        parts.append("open back kiem am audiophile hifi studio mastering")
    elif feats.acoustic_type == "closed-back":
        parts.append("closed back cach am thu dong hoc online stream fps footstep")
    if feats.pad_surface == "control":
        parts.append("control poron stopping power valorant cs2")
    elif feats.pad_surface == "speed":
        parts.append("speed glass kinh tracking apex overwatch")
    if feats.is_portable:
        parts.append("portable gap gon di dong mang di hoc travel")
    if feats.available_colors:
        parts.append(" ".join(feats.available_colors))

    # Strip generic noise words from the word corpus while retaining real technical tokens
    raw_joined = " ".join(parts)
    filtered_words = [tok for tok in raw_joined.split() if tok not in NOISE_STOPWORDS]
    return " ".join(filtered_words) or name_clean or item.slug


class OptionalSemanticEncoder:
    """
    Optional multilingual semantic embedding encoder gated by AI_ENABLE_SEMANTIC_EMBEDDING.
    Defaults to OFF (zero RAM overhead on Render Free tier). When enabled and sentence-transformers
    is installed, caches document embeddings per catalog snapshot and gracefully degrades if unavailable.
    """

    def __init__(self) -> None:
        self._model: Any = None
        self._ready = False
        self._model_name = get_embedding_model_name()
        if is_semantic_embedding_enabled():
            try:
                from sentence_transformers import SentenceTransformer  # type: ignore

                self._model = SentenceTransformer(self._model_name)
                self._ready = True
            except Exception:
                self._model = None
                self._ready = False

    @property
    def ready(self) -> bool:
        return self._ready

    def encode(self, texts: Sequence[str]) -> np.ndarray | None:
        if not self._ready or self._model is None or not texts:
            return None
        try:
            vecs = self._model.encode(list(texts), normalize_embeddings=True)
            return np.asarray(vecs, dtype=np.float32)
        except Exception:
            return None


@dataclass(frozen=True)
class VectorIndexPayload:
    items: tuple[CatalogItemRecord, ...]
    features_by_slug: dict[str, ProductFeatures]
    documents: tuple[str, ...]
    word_vectorizer: TfidfVectorizer
    word_matrix: Any
    char_vectorizer: TfidfVectorizer
    char_matrix: Any
    semantic_embeddings: np.ndarray | None
    semantic_ready: bool


_SHARED_ENCODER: OptionalSemanticEncoder | None = None


def get_semantic_encoder() -> OptionalSemanticEncoder:
    global _SHARED_ENCODER
    if _SHARED_ENCODER is None:
        _SHARED_ENCODER = OptionalSemanticEncoder()
    return _SHARED_ENCODER


def build_vector_index(items: tuple[CatalogItemRecord, ...]) -> VectorIndexPayload:
    """Fits dual TF-IDF vectorizers (word + char_wb) once per catalog text change."""
    features_by_slug = {it.slug: extract_product_features(it) for it in items}
    docs = tuple(build_category_aware_document(it, features_by_slug[it.slug]) for it in items)

    word_vec = TfidfVectorizer(
        ngram_range=(1, 2),
        lowercase=True,
        sublinear_tf=True,
        token_pattern=r"(?u)\b[a-z0-9][a-z0-9\.\-\+%]*\b",
    )
    char_vec = TfidfVectorizer(
        analyzer="char_wb",
        ngram_range=(3, 5),
        lowercase=True,
        sublinear_tf=True,
    )

    if docs:
        word_mat = word_vec.fit_transform(docs)
        char_mat = char_vec.fit_transform(docs)
    else:
        word_mat = word_vec.fit_transform(["gearvn"])
        char_mat = char_vec.fit_transform(["gearvn"])

    encoder = get_semantic_encoder()
    sem_vecs = encoder.encode(docs) if (encoder.ready and docs) else None

    return VectorIndexPayload(
        items=items,
        features_by_slug=features_by_slug,
        documents=docs,
        word_vectorizer=word_vec,
        word_matrix=word_mat,
        char_vectorizer=char_vec,
        char_matrix=char_mat,
        semantic_embeddings=sem_vecs,
        semantic_ready=sem_vecs is not None,
    )


def compute_content_similarities(index: VectorIndexPayload, query_text: str) -> np.ndarray:
    """
    Computes blended word TF-IDF (72%) + char_wb TF-IDF (28%) similarity,
    optionally blended with semantic embeddings (35%) when enabled & ready.
    """
    if not index.items:
        return np.zeros(0, dtype=np.float64)

    norm_q = normalize_vi_text(query_text)
    filtered_q = " ".join(tok for tok in norm_q.split() if tok not in NOISE_STOPWORDS) or norm_q
    if not filtered_q:
        return np.zeros(len(index.items), dtype=np.float64)

    w_sim = cosine_similarity(index.word_vectorizer.transform([filtered_q]), index.word_matrix).ravel()
    c_sim = cosine_similarity(index.char_vectorizer.transform([filtered_q]), index.char_matrix).ravel()
    tfidf_blend = 0.72 * w_sim + 0.28 * c_sim

    if index.semantic_ready and index.semantic_embeddings is not None:
        encoder = get_semantic_encoder()
        q_emb = encoder.encode([query_text])
        if q_emb is not None and q_emb.shape[0] == 1:
            sem_sim = np.clip((index.semantic_embeddings @ q_emb[0]), 0.0, 1.0)
            return np.clip(0.65 * tfidf_blend + 0.35 * sem_sim, 0.0, 1.0)

    return np.clip(tfidf_blend, 0.0, 1.0)
