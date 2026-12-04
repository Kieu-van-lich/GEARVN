import os
from contextlib import asynccontextmanager
from typing import Any

from fastapi import Depends, FastAPI, Header, HTTPException, status
from pydantic import BaseModel, ConfigDict, Field

from app.recommender import GearTfidfRecommender

_recommender: GearTfidfRecommender | None = None


def get_recommender() -> GearTfidfRecommender:
    global _recommender
    if _recommender is None:
        _recommender = GearTfidfRecommender()
    return _recommender


@asynccontextmanager
async def lifespan(application: FastAPI):
    engine = get_recommender()
    application.state.recommender = engine
    print(f"[ai-service] Lifespan ready (TF-IDF loaded: {engine.item_count} products)")
    yield
    print("[ai-service] Shutting down")


app = FastAPI(
    title="GEARVN Gear AI / ML Service",
    version="1.0.0",
    lifespan=lifespan,
)


def verify_api_key(x_api_key: str | None = Header(default=None, alias="X-API-Key")) -> None:
    expected = os.getenv("AI_API_KEY", "").strip()
    if not expected:
        # Allow local development when AI_API_KEY is intentionally unset.
        return
    if x_api_key != expected:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid X-API-Key header",
        )


class ChatRequest(BaseModel):
    message: str = Field(..., min_length=1, max_length=1000)
    history: list[dict[str, str]] = Field(default_factory=list)
    budget_vnd: int | None = None


class RecommendRequest(BaseModel):
    product_slug: str = Field(..., min_length=1)
    category: str | None = None
    limit: int = Field(default=4, ge=1, le=12)


class Suggest3DBuildRequest(BaseModel):
    product_slug: str = Field(..., min_length=1)
    prompt: str = Field(..., min_length=2, max_length=500)
    budget_vnd: int | None = None


class GearRecommendRequest(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    game_genres: list[str] = Field(default_factory=list, alias="gameGenres")
    grip_style: str | None = Field(default=None, alias="gripStyle")
    sound_preference: str | None = Field(default=None, alias="soundPreference")
    budget_vnd: int = Field(default=0, ge=0, alias="budgetVnd")
    category_slug: str | None = Field(default=None, alias="categorySlug")


class RecommendedProductDto(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    slug: str
    match_score: float = Field(..., alias="matchScore")
    reason: str


class SuggestedCustomBuildDto(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    product_slug: str = Field(..., alias="productSlug")
    component_codes: list[str] = Field(default_factory=list, alias="componentCodes")


class GearRecommendResponse(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    source: str
    summary_reason: str = Field(..., alias="summaryReason")
    recommended_products: list[RecommendedProductDto] = Field(
        default_factory=list, alias="recommendedProducts"
    )
    suggested_custom_build: SuggestedCustomBuildDto | None = Field(
        default=None, alias="suggestedCustomBuild"
    )


@app.get("/health")
def health_check() -> dict[str, Any]:
    engine = get_recommender()
    return {
        "status": "ok",
        "service": "gearvn-ai-service",
        "phase": "phase-5-ml-ready",
        "tfidf_ready": True,
        "indexed_items": engine.item_count,
    }


@app.post("/internal/chat", dependencies=[Depends(verify_api_key)])
def chat_advisor(payload: ChatRequest) -> dict[str, Any]:
    engine = get_recommender()
    msg_low = payload.message.lower()
    inferred_genres = [w for w in ("fps", "valorant", "cs2", "moba", "work", "audio") if w in msg_low]
    inferred_sound = next((s for s in ("thock", "clack", "creamy", "silent") if s in msg_low), None)
    result = engine.recommend_gear(
        game_genres=inferred_genres,
        sound_preference=inferred_sound,
        budget_vnd=payload.budget_vnd or 0,
    )
    suggested_slugs = [p["slug"] for p in result["recommendedProducts"]]
    return {
        "reply": result["summaryReason"],
        "received_message": payload.message,
        "suggested_slugs": suggested_slugs,
        "suggested_custom_build": result["suggestedCustomBuild"],
    }


@app.post("/internal/recommend", dependencies=[Depends(verify_api_key)])
def recommend_products(payload: RecommendRequest) -> dict[str, Any]:
    engine = get_recommender()
    slugs = engine.recommend_similar(
        product_slug=payload.product_slug,
        category=payload.category,
        limit=payload.limit,
    )
    return {
        "base_product": payload.product_slug,
        "recommended_slugs": slugs,
        "model": "tfidf-cosine-v1",
    }


@app.post("/internal/suggest-3d-build", dependencies=[Depends(verify_api_key)])
def suggest_3d_build(payload: Suggest3DBuildRequest) -> dict[str, Any]:
    engine = get_recommender()
    prompt_low = payload.prompt.lower()
    sound = next((s for s in ("thock", "clack", "creamy", "silent") if s in prompt_low), None)
    genres = [w for w in ("fps", "valorant", "cs2", "audio", "mastering", "work") if w in prompt_low]
    grip = next((g for g in ("claw", "fingertip", "palm") if g in prompt_low), None)

    preset = engine.build_custom_preset(
        product_slug=payload.product_slug,
        sound_preference=sound,
        game_genres=genres,
        grip_style=grip,
        budget_vnd=payload.budget_vnd or 0,
    )
    return {
        "product_slug": preset["productSlug"],
        "prompt": payload.prompt,
        "component_codes": preset["componentCodes"],
        "note": "Cấu hình tối ưu tương thích sinh bởi mô hình GEARVN TF-IDF.",
    }


@app.post(
    "/internal/recommend-gear",
    dependencies=[Depends(verify_api_key)],
    response_model=GearRecommendResponse,
    response_model_by_alias=True,
)
def recommend_gear(payload: GearRecommendRequest) -> GearRecommendResponse:
    engine = get_recommender()
    result = engine.recommend_gear(
        game_genres=payload.game_genres,
        grip_style=payload.grip_style,
        sound_preference=payload.sound_preference,
        budget_vnd=payload.budget_vnd,
        category_slug=payload.category_slug,
    )

    suggested = result.get("suggestedCustomBuild")
    return GearRecommendResponse(
        source=result["source"],
        summary_reason=result["summaryReason"],
        recommended_products=[
            RecommendedProductDto(
                slug=p["slug"],
                match_score=p["matchScore"],
                reason=p["reason"],
            )
            for p in result["recommendedProducts"]
        ],
        suggested_custom_build=(
            SuggestedCustomBuildDto(
                product_slug=suggested["productSlug"],
                component_codes=suggested["componentCodes"],
            )
            if suggested
            else None
        ),
    )
