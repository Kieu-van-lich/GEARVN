"""
GEARVN Atelier — FastAPI Machine Learning Service (v2.0 Hybrid Engine).
Backward-compatible with all existing endpoints while adding Dynamic Catalog Sync,
3D Build Optimization, Setup Bundle Optimization, Similar/Complementary separation,
Multi-turn Vietnamese Chat, Feedback Telemetry, and Fail-Closed Security.
"""
from __future__ import annotations

from contextlib import asynccontextmanager
from typing import Any

from fastapi import Depends, FastAPI, HTTPException, Request, status
from fastapi.responses import JSONResponse
from pydantic import BaseModel, ConfigDict, Field

from app.core.config import MAX_CATALOG_ITEMS, MAX_MESSAGE_LENGTH, MODEL_VERSION, SIMILAR_MODEL_ID
from app.core.security import validate_component_codes, validate_slug, verify_api_key
from app.nlp.budget_parser import parse_vi_budget
from app.nlp.vietnamese import extract_vi_preferences
from app.recommender import GearTfidfRecommender

_recommender: GearTfidfRecommender | None = None
MAX_BODY_BYTES = 2 * 1024 * 1024  # 2 MB request cap


def get_recommender() -> GearTfidfRecommender:
    global _recommender
    if _recommender is None:
        _recommender = GearTfidfRecommender()
    return _recommender


def reset_recommender_for_tests(engine: GearTfidfRecommender | None = None) -> None:
    global _recommender
    _recommender = engine


@asynccontextmanager
async def lifespan(application: FastAPI):
    engine = get_recommender()
    application.state.recommender = engine
    print(f"[ai-service] Lifespan ready ({MODEL_VERSION}, indexed: {engine.item_count} products)")
    yield
    print("[ai-service] Shutting down")


app = FastAPI(
    title="GEARVN Gear AI / ML Service",
    version="2.0.0",
    lifespan=lifespan,
)


@app.middleware("http")
async def limit_request_size(request: Request, call_next):
    cl = request.headers.get("content-length")
    if cl and cl.isdigit() and int(cl) > MAX_BODY_BYTES:
        return JSONResponse(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            content={"detail": "Request payload exceeds maximum allowed size (2MB)."},
        )
    return await call_next(request)


# ---------------------------------------------------------------------------
# Request / Response Schemas (camelCase & snake_case compatible)
# ---------------------------------------------------------------------------

class CatalogSyncRequest(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    catalog_version: str | None = Field(default=None, alias="catalogVersion")
    products: list[dict[str, Any]] = Field(default_factory=list, max_length=MAX_CATALOG_ITEMS)


class ChatRequest(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    message: str = Field(..., min_length=1, max_length=MAX_MESSAGE_LENGTH)
    history: list[dict[str, str]] = Field(default_factory=list)
    budget_vnd: int | None = Field(default=None, alias="budgetVnd")
    user_profile: dict[str, Any] | None = Field(default=None, alias="userProfile")


class RecommendRequest(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    product_slug: str = Field(..., min_length=1, alias="productSlug")
    category: str | None = None
    limit: int = Field(default=4, ge=1, le=12)


class Suggest3DBuildRequest(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    product_slug: str = Field(..., min_length=1, alias="productSlug")
    category_slug: str | None = Field(default=None, alias="categorySlug")
    prompt: str | None = Field(default=None, max_length=500)
    game_genres: list[str] = Field(default_factory=list, alias="gameGenres")
    grip_style: str | None = Field(default=None, alias="gripStyle")
    sound_preference: str | None = Field(default=None, alias="soundPreference")
    budget_vnd: int | None = Field(default=None, ge=0, alias="budgetVnd")
    preferred_color: str | None = Field(default=None, alias="preferredColor")
    selected_component_codes: list[str] = Field(default_factory=list, alias="selectedComponentCodes")
    locked_component_codes: list[str] = Field(default_factory=list, alias="lockedComponentCodes")
    optimization_mode: str = Field(default="balanced", alias="optimizationMode")
    preserve_selected_components: bool = Field(default=False, alias="preserveSelectedComponents")


class GearRecommendRequest(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    game_genres: list[str] = Field(default_factory=list, alias="gameGenres")
    grip_style: str | None = Field(default=None, alias="gripStyle")
    sound_preference: str | None = Field(default=None, alias="soundPreference")
    budget_vnd: int = Field(default=0, ge=0, alias="budgetVnd")
    category_slug: str | None = Field(default=None, alias="categorySlug")
    product_slug: str | None = Field(default=None, alias="productSlug")
    preferred_color: str | None = Field(default=None, alias="preferredColor")
    free_text: str | None = Field(default=None, max_length=500, alias="freeText")
    user_profile: dict[str, Any] | None = Field(default=None, alias="userProfile")
    limit: int = Field(default=3, ge=1, le=10)


class BundleRecommendRequest(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    required_categories: list[str] = Field(default_factory=list, alias="requiredCategories")
    total_budget_vnd: int = Field(default=0, ge=0, alias="totalBudgetVnd")
    game_genres: list[str] = Field(default_factory=list, alias="gameGenres")
    grip_style: str | None = Field(default=None, alias="gripStyle")
    sound_preference: str | None = Field(default=None, alias="soundPreference")
    locked_slugs: list[str] = Field(default_factory=list, alias="lockedSlugs")
    query_text: str = Field(default="", max_length=500, alias="queryText")


class FeedbackRequest(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    recommendation_id: str | None = Field(default=None, alias="recommendationId")
    product_slug: str | None = Field(default=None, alias="productSlug")
    feedback_type: str = Field(..., min_length=1, max_length=64, alias="feedbackType")
    rank_position: int | None = Field(default=None, ge=1, le=20, alias="rankPosition")


# ---------------------------------------------------------------------------
# Health Endpoints (Liveness + Readiness + Backward-Compatible /health)
# ---------------------------------------------------------------------------

@app.get("/health")
def health_check() -> dict[str, Any]:
    return get_recommender().health_payload()


@app.get("/health/live")
def health_live() -> dict[str, str]:
    return {"status": "alive"}


@app.get("/health/ready")
def health_ready() -> dict[str, Any]:
    payload = get_recommender().health_payload()
    if not payload["modelReady"]:
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail="Model not ready.")
    return payload


# ---------------------------------------------------------------------------
# Internal Authenticated ML Endpoints
# ---------------------------------------------------------------------------

@app.post("/internal/catalog/sync", dependencies=[Depends(verify_api_key)])
def sync_catalog(payload: CatalogSyncRequest) -> dict[str, Any]:
    engine = get_recommender()
    try:
        info = engine.sync_catalog(payload.products, catalog_version=payload.catalog_version)
        return {"status": "synced", **info}
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc


@app.get("/internal/metrics", dependencies=[Depends(verify_api_key)])
def internal_metrics() -> dict[str, Any]:
    return get_recommender().metrics_snapshot()


@app.post("/internal/recommend-gear", dependencies=[Depends(verify_api_key)])
def recommend_gear(payload: GearRecommendRequest) -> dict[str, Any]:
    cat_slug = validate_slug(payload.category_slug, "categorySlug")
    prod_slug = validate_slug(payload.product_slug, "productSlug")
    engine = get_recommender()
    return engine.recommend_gear(
        game_genres=payload.game_genres,
        grip_style=payload.grip_style,
        sound_preference=payload.sound_preference,
        budget_vnd=payload.budget_vnd,
        category_slug=cat_slug,
        product_slug=prod_slug,
        preferred_color=payload.preferred_color,
        free_text=payload.free_text,
        user_profile=payload.user_profile,
        limit=payload.limit,
    )


@app.post("/internal/chat", dependencies=[Depends(verify_api_key)])
def chat_advisor(payload: ChatRequest) -> dict[str, Any]:
    engine = get_recommender()
    return engine.chat(
        message=payload.message,
        history=payload.history,
        budget_vnd=payload.budget_vnd,
        user_profile=payload.user_profile,
    )


@app.post("/internal/recommend", dependencies=[Depends(verify_api_key)])
def recommend_products(payload: RecommendRequest) -> dict[str, Any]:
    prod_slug = validate_slug(payload.product_slug, "product_slug") or payload.product_slug
    cat = validate_slug(payload.category, "category")
    engine = get_recommender()
    items = engine.recommend_similar(
        product_slug=prod_slug,
        category=cat,
        limit=payload.limit,
    )
    return {
        "base_product": prod_slug,
        "recommended_slugs": [it["slug"] for it in items],
        "items": items,
        "model": SIMILAR_MODEL_ID,
        "modelVersion": MODEL_VERSION,
        "catalogVersion": engine.catalog_version,
    }


@app.post("/internal/recommend-similar", dependencies=[Depends(verify_api_key)])
def recommend_similar_endpoint(payload: RecommendRequest) -> dict[str, Any]:
    prod_slug = validate_slug(payload.product_slug, "productSlug") or payload.product_slug
    cat = validate_slug(payload.category, "category")
    engine = get_recommender()
    items = engine.recommend_similar(product_slug=prod_slug, category=cat, limit=payload.limit)
    return {
        "baseProductSlug": prod_slug,
        "modelVersion": MODEL_VERSION,
        "catalogVersion": engine.catalog_version,
        "items": items,
    }


@app.post("/internal/recommend-complementary", dependencies=[Depends(verify_api_key)])
def recommend_complementary_endpoint(payload: RecommendRequest) -> dict[str, Any]:
    prod_slug = validate_slug(payload.product_slug, "productSlug") or payload.product_slug
    engine = get_recommender()
    items = engine.recommend_complementary(product_slug=prod_slug, limit=payload.limit)
    return {
        "baseProductSlug": prod_slug,
        "sectionLabel": "Có thể dùng cùng",
        "modelVersion": MODEL_VERSION,
        "catalogVersion": engine.catalog_version,
        "items": items,
    }


@app.post("/internal/suggest-3d-build", dependencies=[Depends(verify_api_key)])
def suggest_3d_build(payload: Suggest3DBuildRequest) -> dict[str, Any]:
    prod_slug = validate_slug(payload.product_slug, "productSlug") or payload.product_slug
    selected_codes = validate_component_codes(payload.selected_component_codes)
    locked_codes = validate_component_codes(payload.locked_component_codes)

    sound = payload.sound_preference
    genres = list(payload.game_genres)
    grip = payload.grip_style
    budget = payload.budget_vnd or 0
    color = payload.preferred_color

    if payload.prompt and payload.prompt.strip():
        prefs = extract_vi_preferences(payload.prompt)
        parsed_budget = parse_vi_budget(payload.prompt)
        if not sound and prefs.sound_preference:
            sound = prefs.sound_preference
        if not genres and prefs.game_genres:
            genres = prefs.game_genres
        if not grip and prefs.grip_style:
            grip = prefs.grip_style
        if not color and prefs.preferred_color:
            color = prefs.preferred_color
        if budget <= 0 and parsed_budget.effective_max_vnd > 0:
            budget = parsed_budget.effective_max_vnd

    engine = get_recommender()
    res = engine.build_custom_preset(
        product_slug=prod_slug,
        sound_preference=sound,
        game_genres=genres,
        grip_style=grip,
        budget_vnd=budget,
        preferred_color=color,
        selected_component_codes=selected_codes,
        locked_component_codes=locked_codes,
        optimization_mode=payload.optimization_mode,
        preserve_selected_components=payload.preserve_selected_components,
    )
    primary = res.get("recommendedBuild")
    return {
        "product_slug": res["productSlug"],
        "productSlug": res["productSlug"],
        "prompt": payload.prompt or "",
        "component_codes": primary["componentCodes"] if primary else [],
        "componentCodes": primary["componentCodes"] if primary else [],
        "note": res["summaryReason"],
        "modelVersion": MODEL_VERSION,
        "catalogVersion": engine.catalog_version,
        **res,
    }


@app.post("/internal/recommend-bundle", dependencies=[Depends(verify_api_key)])
def recommend_bundle(payload: BundleRecommendRequest) -> dict[str, Any]:
    cats = [validate_slug(c, "requiredCategories") for c in payload.required_categories if c and c.strip()]
    locked = [validate_slug(s, "lockedSlugs") for s in payload.locked_slugs if s and s.strip()]
    engine = get_recommender()
    res = engine.recommend_bundle(
        required_categories=[c for c in cats if c],
        total_budget_vnd=payload.total_budget_vnd,
        game_genres=payload.game_genres,
        grip_style=payload.grip_style,
        sound_preference=payload.sound_preference,
        locked_slugs=[s for s in locked if s],
        query_text=payload.query_text,
    )
    return {
        "modelVersion": MODEL_VERSION,
        "catalogVersion": engine.catalog_version,
        **res,
    }


@app.post("/internal/feedback", dependencies=[Depends(verify_api_key)])
def submit_feedback(payload: FeedbackRequest) -> dict[str, Any]:
    engine = get_recommender()
    engine.record_feedback(payload.feedback_type)
    return {
        "status": "recorded",
        "modelVersion": MODEL_VERSION,
        "catalogVersion": engine.catalog_version,
    }
