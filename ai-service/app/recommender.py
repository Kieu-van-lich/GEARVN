from __future__ import annotations

from dataclasses import dataclass
from typing import Sequence

from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity


@dataclass(frozen=True)
class CatalogItemDoc:
    slug: str
    name: str
    category_slug: str
    category_name: str
    base_price: int
    is_customizable_3d: bool
    has_seeded_customizer: bool
    corpus_text: str
    highlight: str


CATALOG_DOCS: tuple[CatalogItemDoc, ...] = (
    CatalogItemDoc(
        slug="gearvn-k75-pro",
        name="GEARVN K-75 CNC Custom",
        category_slug="ban-phim-co",
        category_name="Bàn phím cơ",
        base_price=4_290_000,
        is_customizable_3d=True,
        has_seeded_customizer=True,
        corpus_text=(
            "ban phim co gearvn k75 cnc custom nhom 6063 gasket mount hot-swap 5-pin "
            "tri-mode wireless 75 percent thock clack creamy silent oil king holy panda "
            "work code office programming typing moba rpg studio custom 3d"
        ),
        highlight="nhôm CNC 6063 + Gasket Mount hỗ trợ custom 3D & tùy biến chất âm switch",
    ),
    CatalogItemDoc(
        slug="gearvn-k65-he",
        name="GEARVN K-65 Hall Effect",
        category_slug="ban-phim-co",
        category_name="Bàn phím cơ",
        base_price=3_490_000,
        is_customizable_3d=True,
        has_seeded_customizer=True,
        corpus_text=(
            "ban phim co hall effect gearvn k65 he rapid trigger socd 0.1mm true 8000hz 8k "
            "fps valorant cs2 apex shooter esports top mount clack phan hoi tuc thi"
        ),
        highlight="switch từ tính Hall Effect Rapid Trigger 0.1mm + 8000Hz cho FPS",
    ),
    CatalogItemDoc(
        slug="gearvn-m1-pro",
        name="GEARVN M1 Pro 8K",
        category_slug="chuot-gaming",
        category_name="Chuột Gaming",
        base_price=2_690_000,
        is_customizable_3d=True,
        has_seeded_customizer=True,
        corpus_text=(
            "chuot gaming gearvn m1 pro 8k 49g sieu nhe doi xung symmetric claw fingertip "
            "paw3950 30000 dpi 8000hz optical switch fps valorant cs2 apex shooter esports custom 3d"
        ),
        highlight="trọng lượng 49g dáng đối xứng Claw/Fingertip + sensor PAW3950 8000Hz",
    ),
    CatalogItemDoc(
        slug="gearvn-m2-ergo",
        name="GEARVN M2 Ergo Pro",
        category_slug="chuot-gaming",
        category_name="Chuột Gaming",
        base_price=2_390_000,
        is_customizable_3d=False,
        has_seeded_customizer=False,
        corpus_text=(
            "chuot gaming gearvn m2 ergo pro 56g cong thai hoc ergonomic palm grip paw3950 "
            "4000hz pin 90h moba rpg work office long session thoai mai"
        ),
        highlight="dáng công thái học chuẩn Palm Grip + pin 90 giờ êm tay dài lâu",
    ),
    CatalogItemDoc(
        slug="gearvn-arc-01",
        name="GEARVN ARC-01 Titanium",
        category_slug="tai-nghe",
        category_name="Tai nghe Audio",
        base_price=21_900_000,
        is_customizable_3d=True,
        has_seeded_customizer=True,
        corpus_text=(
            "tai nghe flagship gearvn arc 01 titanium grade 5 open back beryllium 50mm "
            "audiophile hifi studio mastering music neutral warm analytical thock soundstage custom 3d"
        ),
        highlight="khung Titanium Grade-5 + driver Beryllium 50mm Open-back chuẩn kiểm âm",
    ),
    CatalogItemDoc(
        slug="gearvn-arc-studio",
        name="GEARVN Studio Planar Closed",
        category_slug="tai-nghe",
        category_name="Tai nghe Audio",
        base_price=6_490_000,
        is_customizable_3d=False,
        has_seeded_customizer=False,
        corpus_text=(
            "tai nghe gearvn studio planar closed back 45mm cach am -26db fps valorant cs2 "
            "footstep stream net music audio bass chi tiet"
        ),
        highlight="Planar Magnetic 45mm Closed-back cách âm -26dB tách bạch tiếng bước chân",
    ),
    CatalogItemDoc(
        slug="gearvn-pad-obsidian",
        name="Lót chuột GEARVN Obsidian Control XL",
        category_slug="lot-chuot",
        category_name="Lót chuột",
        base_price=690_000,
        is_customizable_3d=False,
        has_seeded_customizer=False,
        corpus_text=(
            "lot chuot mousepad gearvn obsidian control xl 490x420 poron xsoft 4mm stopping power "
            "fps valorant cs2 tactical shooter kiem soat tam"
        ),
        highlight="đế Poron XSoft 4mm + bề mặt Control giữ điểm dừng vẩy tâm ổn định",
    ),
    CatalogItemDoc(
        slug="gearvn-pad-speed",
        name="Lót chuột Kính GEARVN Glass Speed",
        category_slug="lot-chuot",
        category_name="Lót chuột",
        base_price=1_890_000,
        is_customizable_3d=False,
        has_seeded_customizer=False,
        corpus_text=(
            "lot chuot kinh aluminosilicate gearvn glass speed 450x400 tracking nhanh muot "
            "apex overwatch fps esports ben bi"
        ),
        highlight="mặt kính Aluminosilicate khắc vi hạt cho độ lướt tracking siêu mượt",
    ),
    CatalogItemDoc(
        slug="gearvn-stand-cnc",
        name="Giá đỡ Laptop GEARVN Monolith CNC",
        category_slug="gia-do-laptop",
        category_name="Giá đỡ Laptop",
        base_price=1_290_000,
        is_customizable_3d=False,
        has_seeded_customizer=False,
        corpus_text=(
            "gia do laptop gearvn monolith cnc nhom nguyen khoi 8kg tan nhiet work code "
            "office programming setup toi gian cong thai hoc"
        ),
        highlight="nhôm CNC nguyên khối chịu tải 8kg giúp nâng tầm màn hình & tản nhiệt",
    ),
    CatalogItemDoc(
        slug="gearvn-stand-fold",
        name="Giá đỡ Laptop GEARVN Slim Fold",
        category_slug="gia-do-laptop",
        category_name="Giá đỡ Laptop",
        base_price=590_000,
        is_customizable_3d=False,
        has_seeded_customizer=False,
        corpus_text=(
            "gia do laptop gap gon gearvn slim fold 4mm di dong travel work office code "
            "nho gon tiet kiem"
        ),
        highlight="thiết kế gập phẳng dày 4mm cơ động cho dân văn phòng & lập trình viên",
    ),
)

VALID_SOUND_PROFILES = {"thock", "clack", "creamy", "silent"}


def _sanitize_compatible_codes(product_slug: str, codes: list[str]) -> list[str]:
    """Guarantees seeded compatibility rules (e.g. never return case-pc + plate-brass together)."""
    lowered = {c.lower() for c in codes}
    if product_slug == "gearvn-k75-pro" and "case-pc" in lowered and "plate-brass" in lowered:
        return [c if c.lower() != "plate-brass" else "plate-pc" for c in codes]
    return codes


class GearTfidfRecommender:
    def __init__(self, docs: Sequence[CatalogItemDoc] = CATALOG_DOCS) -> None:
        self.docs = list(docs)
        self.vectorizer = TfidfVectorizer(ngram_range=(1, 2), lowercase=True)
        self.doc_matrix = self.vectorizer.fit_transform([d.corpus_text for d in self.docs])

    @property
    def item_count(self) -> int:
        return len(self.docs)

    def _build_query_text(
        self,
        game_genres: Sequence[str],
        grip_style: str | None,
        sound_preference: str | None,
        category_slug: str | None,
    ) -> str:
        tokens: list[str] = []
        if category_slug:
            tokens.append(category_slug.replace("-", " "))
        for genre in game_genres:
            g = genre.strip().lower()
            if not g:
                continue
            tokens.append(g)
            if g in {"fps", "valorant", "cs2", "apex", "shooter", "esports"}:
                tokens.append("fps valorant cs2 8000hz rapid trigger sieu nhe")
            elif g in {"moba", "rpg", "work", "code", "office", "programming"}:
                tokens.append("moba rpg work office code cong thai hoc 75 percent gasket")
            elif g in {"audio", "music", "mastering", "studio", "hifi"}:
                tokens.append("audiophile studio mastering open back closed back planar beryllium")

        if grip_style:
            grip = grip_style.strip().lower()
            tokens.append(grip)
            if grip in {"claw", "fingertip"}:
                tokens.append("doi xung symmetric 49g")
            elif grip == "palm":
                tokens.append("cong thai hoc ergonomic palm")

        if sound_preference:
            sound = sound_preference.strip().lower()
            tokens.append(sound)
            tokens.append("ban phim co gasket switch custom")

        return " ".join(tokens) if tokens else "gearvn gaming gear custom 3d flagship"

    def recommend_gear(
        self,
        game_genres: Sequence[str] | None = None,
        grip_style: str | None = None,
        sound_preference: str | None = None,
        budget_vnd: int = 0,
        category_slug: str | None = None,
        limit: int = 3,
    ) -> dict:
        genres = [g for g in (game_genres or []) if g.strip()]
        query_text = self._build_query_text(genres, grip_style, sound_preference, category_slug)
        query_vec = self.vectorizer.transform([query_text])
        sims = cosine_similarity(query_vec, self.doc_matrix).ravel()

        normalized_cat = category_slug.strip().lower() if category_slug else ""
        expanded_from_category = False
        candidate_indices = list(range(len(self.docs)))

        if normalized_cat:
            cat_indices = [
                i for i, d in enumerate(self.docs) if d.category_slug.lower() == normalized_cat
            ]
            if cat_indices:
                if budget_vnd > 0 and not any(self.docs[i].base_price <= budget_vnd for i in cat_indices):
                    expanded_from_category = True
                else:
                    candidate_indices = cat_indices

        scored: list[tuple[CatalogItemDoc, float, str]] = []
        for idx in candidate_indices:
            doc = self.docs[idx]
            cos = float(sims[idx])
            score = 0.34 + cos * 0.42

            reasons: list[str] = []
            if cos >= 0.08:
                reasons.append(f"tương đồng TF-IDF cao ({cos:.2f}) với nhu cầu")

            if normalized_cat:
                if doc.category_slug.lower() == normalized_cat:
                    score += 0.24
                    reasons.append(f"đúng danh mục {doc.category_name}")
                else:
                    score -= 0.16

            if budget_vnd > 0:
                if doc.base_price <= budget_vnd:
                    score += 0.15
                    if doc.base_price >= int(budget_vnd * 0.4):
                        score += 0.04
                    reasons.append(f"nằm gọn ngân sách {budget_vnd:,}₫".replace(",", "."))
                elif doc.base_price <= int(budget_vnd * 1.25):
                    score -= 0.08
                else:
                    score -= 0.24

            if sound_preference and doc.slug == "gearvn-k75-pro":
                score += 0.18
                reasons.append(f"tùy biến trực tiếp switch profile '{sound_preference.strip().lower()}'")

            if grip_style:
                g_low = grip_style.strip().lower()
                if g_low in {"claw", "fingertip"} and doc.slug == "gearvn-m1-pro":
                    score += 0.18
                    reasons.append(f"chuẩn dáng đối xứng cho {grip_style.strip()}")
                elif g_low == "palm" and doc.slug == "gearvn-m2-ergo":
                    score += 0.18
                    reasons.append("chuẩn form công thái học Palm Grip")

            if doc.is_customizable_3d:
                score += 0.03

            final_score = round(max(0.10, min(0.99, score)), 2)
            reason_text = f"{doc.name}: {doc.highlight}"
            if reasons:
                reason_text += f" ({', '.join(reasons)})."
            else:
                reason_text += "."
            scored.append((doc, final_score, reason_text))

        scored.sort(
            key=lambda item: (item[1], item[0].is_customizable_3d, -item[0].base_price),
            reverse=True,
        )
        top_items = scored[:limit]

        # Select best seeded 3D build candidate matching the query
        build_target = next((doc for doc, _, _ in scored if doc.has_seeded_customizer), None)
        if build_target is None:
            build_target = next(
                (doc for doc in self.docs if doc.has_seeded_customizer and doc.category_slug == normalized_cat),
                self.docs[0],
            )

        suggested_build = self.build_custom_preset(
            product_slug=build_target.slug,
            sound_preference=sound_preference,
            game_genres=genres,
            grip_style=grip_style,
            budget_vnd=budget_vnd,
        )

        criteria: list[str] = []
        if normalized_cat:
            criteria.append(f"danh mục {normalized_cat}")
        if genres:
            criteria.append(f"nhu cầu {', '.join(genres)}")
        if grip_style:
            criteria.append(f"kiểu cầm {grip_style.strip()}")
        if sound_preference:
            criteria.append(f"chất âm {sound_preference.strip()}")
        if budget_vnd > 0:
            criteria.append(f"ngân sách {budget_vnd:,}₫".replace(",", "."))

        if expanded_from_category:
            summary_prefix = (
                f"Ngân sách chưa khớp mẫu trong danh mục {normalized_cat}, mô hình TF-IDF mở rộng đề xuất "
                f"{len(top_items)} sản phẩm theo "
            )
        else:
            summary_prefix = f"Mô hình TF-IDF + Cosine đề xuất {len(top_items)} gear GEARVN tối ưu theo "

        summary_reason = (
            f"{summary_prefix}{'; '.join(criteria)}."
            if criteria
            else f"Mô hình TF-IDF đề xuất {len(top_items)} thiết bị GEARVN nổi bật nhất."
        )

        return {
            "source": "gearvn-ai-tfidf-v1",
            "summaryReason": summary_reason,
            "recommendedProducts": [
                {"slug": doc.slug, "matchScore": score, "reason": reason}
                for doc, score, reason in top_items
            ],
            "suggestedCustomBuild": suggested_build,
        }

    def build_custom_preset(
        self,
        product_slug: str,
        sound_preference: str | None = None,
        game_genres: Sequence[str] | None = None,
        grip_style: str | None = None,
        budget_vnd: int = 0,
    ) -> dict:
        target = product_slug.strip().lower()
        if target not in {"gearvn-k75-pro", "gearvn-k65-he", "gearvn-arc-01", "gearvn-m1-pro"}:
            if "arc" in target:
                target = "gearvn-arc-01"
            elif "m1" in target or "mouse" in target or "chuot" in target:
                target = "gearvn-m1-pro"
            elif "k65" in target:
                target = "gearvn-k65-he"
            else:
                target = "gearvn-k75-pro"

        sound = (sound_preference or "").strip().lower()
        genres_low = {g.strip().lower() for g in (game_genres or [])}

        if target == "gearvn-k65-he":
            if sound == "creamy":
                codes = ["k65-case-frost", "k65-plate-fr4", "k65-sw-lekker", "k65-kc-chalk", "k65-ac-cobalt"]
            elif sound == "thock":
                codes = ["k65-case-stealth", "k65-plate-fr4", "k65-sw-amber", "k65-kc-carbon", "k65-ac-gold"]
            else:
                codes = ["k65-case-stealth", "k65-plate-cf", "k65-sw-jade", "k65-kc-carbon", "k65-ac-vermilion"]
        elif target == "gearvn-k75-pro":
            if sound == "clack":
                codes = ["case-titanium", "plate-brass", "sw-panda", "kc-a-dolch", "kc-m-slate", "kc-ac-brass"]
            elif sound == "creamy":
                codes = ["case-ewhite", "plate-fr4", "sw-cream", "kc-a-chalk", "kc-m-navy", "kc-ac-vermilion"]
            elif sound == "silent":
                codes = ["case-cobalt", "plate-pc", "sw-silent", "kc-a-graphite", "kc-m-slate", "kc-ac-cobalt"]
            else:
                codes = ["case-obsidian", "plate-pc", "sw-oilking", "kc-a-chalk", "kc-m-obsidian", "kc-ac-vermilion"]
            codes = _sanitize_compatible_codes(target, codes)
        elif target == "gearvn-arc-01":
            if "audio" in genres_low or "mastering" in genres_low or sound in {"neutral", "analytical"}:
                codes = ["hp-m-raw", "hp-r-champagne", "hp-e-stone", "hp-c-xlr"]
            else:
                codes = ["hp-m-obsidian", "hp-r-vermilion", "hp-e-espresso", "hp-c-std"]
        else:
            is_esports = bool(genres_low & {"fps", "valorant", "cs2", "apex", "esports"}) or (
                (grip_style or "").strip().lower() in {"claw", "fingertip"}
            )
            if budget_vnd >= 3_600_000 and is_esports:
                codes = ["ms-s-titanium", "ms-w-vermilion", "ms-b-accent", "ms-f-glass"]
            elif is_esports:
                codes = ["ms-s-carbon", "ms-w-vermilion", "ms-b-accent", "ms-f-8k"]
            else:
                codes = ["ms-s-chalk", "ms-w-gold", "ms-b-dark", "ms-f-ptfe"]

        return {"productSlug": target, "componentCodes": codes}

    def recommend_similar(self, product_slug: str, category: str | None = None, limit: int = 4) -> list[str]:
        idx = next((i for i, d in enumerate(self.docs) if d.slug == product_slug), None)
        if idx is None:
            res = self.recommend_gear(category_slug=category, limit=limit)
            return [p["slug"] for p in res["recommendedProducts"]]

        sims = cosine_similarity(self.doc_matrix[idx], self.doc_matrix).ravel()
        ranked = [
            self.docs[i].slug
            for i in sims.argsort()[::-1]
            if self.docs[i].slug != product_slug
            and (not category or self.docs[i].category_slug == category)
        ]
        return ranked[:limit]
