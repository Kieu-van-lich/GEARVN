"""
Unified GEARVN Hybrid ML Recommender Facade.
Maintains full backward compatibility with `GearTfidfRecommender` imports while delegating
to AtomicCatalogStore, Dual TF-IDF Vectorizer, Hybrid Ranker, 3D Build Optimizer,
Setup Bundle Optimizer, Similar/Complementary Engine, and Multi-turn Vietnamese Chat.
"""
from __future__ import annotations

import threading
import time
from collections import deque
from typing import Any, Sequence

from app.catalog.models import CatalogItemRecord
from app.catalog.store import AtomicCatalogStore
from app.core.config import MODEL_VERSION
from app.features.vectorizer import VectorIndexPayload, build_vector_index
from app.nlp.chat_engine import run_multi_turn_chat
from app.optimization.build_optimizer import optimize_3d_builds
from app.optimization.bundle_optimizer import recommend_setup_bundle
from app.ranking.hybrid import recommend_gear_hybrid
from app.ranking.related import recommend_complementary_products, recommend_similar_products


class GearTfidfRecommender:
    """Thread-safe Hybrid Recommendation Engine with dynamic atomic catalog sync."""

    def __init__(self, initial_items: Sequence[CatalogItemRecord] | None = None) -> None:
        self._store = AtomicCatalogStore(
            index_builder=build_vector_index,
            initial_items=initial_items,
        )
        self._metrics_lock = threading.Lock()
        self._latencies_ms: deque[float] = deque(maxlen=500)
        self._total_requests = 0
        self._no_match_count = 0
        self._budget_exceeded_count = 0
        self._feedback_counts: dict[str, int] = {}

    @property
    def item_count(self) -> int:
        return len(self._store.snapshot.items)

    @property
    def catalog_version(self) -> str:
        return self._store.snapshot.catalog_version

    @property
    def embedding_ready(self) -> bool:
        idx: VectorIndexPayload = self._store.snapshot.index_payload
        return bool(idx.semantic_ready)

    def sync_catalog(self, raw_items: Sequence[dict[str, Any]], catalog_version: str | None = None) -> dict[str, Any]:
        return self._store.sync_from_records(raw_items, explicit_version=catalog_version)

    def health_payload(self) -> dict[str, Any]:
        freshness = self._store.freshness_info()
        idx: VectorIndexPayload = self._store.snapshot.index_payload
        return {
            "status": "ok",
            "service": "gearvn-ai-service",
            "phase": "phase-5-ml-ready",
            "modelVersion": MODEL_VERSION,
            "catalogVersion": freshness["catalogVersion"],
            "indexed_items": freshness["indexed_items"],
            "indexed_categories": freshness["indexed_categories"],
            "tfidf_ready": True,
            "lastSuccessfulSync": freshness["lastSuccessfulSync"],
            "catalogFreshness": freshness["catalogFreshness"],
            "modelReady": freshness["indexed_items"] > 0,
            "degradedMode": freshness["degradedMode"],
            "embeddingReady": bool(idx.semantic_ready),
        }

    def record_telemetry(self, elapsed_ms: float, result_status: str | None = None) -> None:
        with self._metrics_lock:
            self._total_requests += 1
            self._latencies_ms.append(round(elapsed_ms, 2))
            if result_status == "no_match":
                self._no_match_count += 1
            elif result_status == "budget_exceeded":
                self._budget_exceeded_count += 1

    def record_feedback(self, feedback_type: str) -> None:
        key = (feedback_type or "unknown").strip().lower()
        with self._metrics_lock:
            self._feedback_counts[key] = self._feedback_counts.get(key, 0) + 1

    def metrics_snapshot(self) -> dict[str, Any]:
        with self._metrics_lock:
            lats = sorted(self._latencies_ms)
            n = len(lats)
            p50 = lats[n // 2] if n > 0 else None
            p95 = lats[min(n - 1, int(n * 0.95))] if n > 0 else None
            return {
                "modelVersion": MODEL_VERSION,
                "totalRequests": self._total_requests,
                "p50LatencyMs": p50,
                "p95LatencyMs": p95,
                "noMatchCount": self._no_match_count,
                "budgetExceededCount": self._budget_exceeded_count,
                "feedbackCounts": dict(self._feedback_counts),
                "catalog": self._store.freshness_info(),
            }

    def recommend_gear(
        self,
        game_genres: Sequence[str] | None = None,
        grip_style: str | None = None,
        sound_preference: str | None = None,
        budget_vnd: int = 0,
        category_slug: str | None = None,
        product_slug: str | None = None,
        preferred_color: str | None = None,
        free_text: str | None = None,
        user_profile: dict[str, Any] | None = None,
        limit: int = 3,
    ) -> dict[str, Any]:
        t0 = time.perf_counter()
        snap = self._store.snapshot
        res = recommend_gear_hybrid(
            snap.index_payload,
            catalog_version=snap.catalog_version,
            game_genres=game_genres,
            grip_style=grip_style,
            sound_preference=sound_preference,
            budget_vnd=budget_vnd,
            category_slug=category_slug,
            product_slug=product_slug,
            preferred_color=preferred_color,
            free_text=free_text,
            user_profile=user_profile,
            limit=limit,
        )
        self.record_telemetry((time.perf_counter() - t0) * 1000.0, res.get("resultStatus"))
        return res

    def build_custom_preset(
        self,
        product_slug: str,
        sound_preference: str | None = None,
        game_genres: Sequence[str] | None = None,
        grip_style: str | None = None,
        budget_vnd: int = 0,
        preferred_color: str | None = None,
        selected_component_codes: Sequence[str] | None = None,
        locked_component_codes: Sequence[str] | None = None,
        optimization_mode: str = "balanced",
        preserve_selected_components: bool = False,
    ) -> dict[str, Any]:
        t0 = time.perf_counter()
        snap = self._store.snapshot
        norm_slug = product_slug.strip().lower()
        product = snap.by_slug.get(norm_slug)
        res = optimize_3d_builds(
            product,
            requested_slug=norm_slug,
            sound_preference=sound_preference,
            game_genres=game_genres,
            grip_style=grip_style,
            budget_vnd=budget_vnd,
            preferred_color=preferred_color,
            selected_component_codes=selected_component_codes,
            locked_component_codes=locked_component_codes,
            optimization_mode=optimization_mode,
            preserve_selected_components=preserve_selected_components,
        )
        self.record_telemetry((time.perf_counter() - t0) * 1000.0, res.get("status"))
        return res

    def recommend_similar(
        self,
        product_slug: str,
        category: str | None = None,
        limit: int = 4,
    ) -> list[dict[str, Any]]:
        snap = self._store.snapshot
        return recommend_similar_products(
            snap.index_payload,
            product_slug=product_slug,
            category=category,
            limit=limit,
        )

    def recommend_complementary(
        self,
        product_slug: str,
        limit: int = 4,
    ) -> list[dict[str, Any]]:
        snap = self._store.snapshot
        return recommend_complementary_products(
            snap.index_payload,
            product_slug=product_slug,
            limit=limit,
        )

    def recommend_bundle(
        self,
        required_categories: Sequence[str] | None = None,
        total_budget_vnd: int = 0,
        game_genres: Sequence[str] | None = None,
        grip_style: str | None = None,
        sound_preference: str | None = None,
        locked_slugs: Sequence[str] | None = None,
        query_text: str = "",
    ) -> dict[str, Any]:
        t0 = time.perf_counter()
        snap = self._store.snapshot
        res = recommend_setup_bundle(
            snap.index_payload,
            required_categories=required_categories,
            total_budget_vnd=total_budget_vnd,
            game_genres=game_genres,
            grip_style=grip_style,
            sound_preference=sound_preference,
            locked_slugs=locked_slugs,
            query_text=query_text,
        )
        self.record_telemetry((time.perf_counter() - t0) * 1000.0, res.get("status"))
        return res

    def chat(
        self,
        message: str,
        history: Sequence[dict[str, str]] | None = None,
        budget_vnd: int | None = None,
        user_profile: dict[str, Any] | None = None,
    ) -> dict[str, Any]:
        t0 = time.perf_counter()
        snap = self._store.snapshot
        res = run_multi_turn_chat(
            snap.index_payload,
            catalog_version=snap.catalog_version,
            message=message,
            history=history,
            budget_vnd=budget_vnd,
            user_profile=user_profile,
        )
        self.record_telemetry((time.perf_counter() - t0) * 1000.0, res.get("resultStatus"))
        return res
