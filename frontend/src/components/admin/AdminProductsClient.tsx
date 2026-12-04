"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Archive,
  ChevronDown,
  ChevronUp,
  Edit3,
  Plus,
  Search,
  ShieldAlert,
  X,
} from "lucide-react";
import { apiFetch } from "@/lib/api-client";
import { formatVnd } from "@/lib/format";
import type {
  AdminCustomComponentDto,
  AdminProductSummaryDto,
  AdminVariantDto,
  CategoryDto,
  CreateAdminCustomComponentRequest,
  CreateAdminProductRequest,
  CreateAdminVariantRequest,
  CustomizerCatalogDto,
  PagedResult,
  UpdateAdminCustomComponentRequest,
  UpdateAdminProductRequest,
  UpdateAdminVariantRequest,
} from "@/lib/types";
import { useAuthStore } from "@/stores/auth-store";

type ProductsTab = "products" | "components";

export function AdminProductsClient() {
  const user = useAuthStore((s) => s.user);
  const isAdmin = user?.role === "ADMIN";

  const [activeTab, setActiveTab] = useState<ProductsTab>("products");
  const [notice, setNotice] = useState<{ type: "success" | "error"; text: string } | null>(null);

  // Tab 1: Products & Variants state
  const [categories, setCategories] = useState<CategoryDto[]>([]);
  const [productsData, setProductsData] = useState<PagedResult<AdminProductSummaryDto> | null>(null);
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [searchFilter, setSearchFilter] = useState("");
  const [page, setPage] = useState(1);
  const [isLoadingProducts, setIsLoadingProducts] = useState(false);
  const [expandedProductId, setExpandedProductId] = useState<string | null>(null);

  // Product Create/Edit Modal
  const [productModalOpen, setProductModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<AdminProductSummaryDto | null>(null);
  const [prodName, setProdName] = useState("");
  const [prodSlug, setProdSlug] = useState("");
  const [prodBrand, setProdBrand] = useState("GEARVN");
  const [prodCategorySlug, setProdCategorySlug] = useState("ban-phim-co");
  const [prodBasePrice, setProdBasePrice] = useState("2990000");
  const [prodShortDesc, setProdShortDesc] = useState("");
  const [prodModelType, setProdModelType] = useState("NONE");
  const [prodIsCustom3D, setProdIsCustom3D] = useState(false);
  const [prodIsExp, setProdIsExp] = useState(true);
  const [prodStatus, setProdStatus] = useState("ACTIVE");

  // Variant Create/Edit inline form
  const [addingVariantForProduct, setAddingVariantForProduct] = useState<string | null>(null);
  const [varSku, setVarSku] = useState("");
  const [varCode, setVarCode] = useState("");
  const [varName, setVarName] = useState("");
  const [varStock, setVarStock] = useState("10");
  const [varPriceOverride, setVarPriceOverride] = useState("");
  const [varPrimaryHex, setVarPrimaryHex] = useState("#232429");

  // Inline variant draft edits keyed by variantId
  const [variantEdits, setVariantEdits] = useState<Record<string, { stockQty: string; priceOverride: string }>>({});

  // Tab 2: Custom Components state
  const [compProductSlug, setCompProductSlug] = useState("gearvn-k75-pro");
  const [components, setComponents] = useState<AdminCustomComponentDto[]>([]);
  const [isLoadingComponents, setIsLoadingComponents] = useState(false);
  const [compEdits, setCompEdits] = useState<
    Record<string, { stockQty: string; priceDelta: string; soundProfile: string }>
  >({});

  // Create custom component modal
  const [compModalOpen, setCompModalOpen] = useState(false);
  const [availableGroups, setAvailableGroups] = useState<{ id: string; label: string }[]>([]);
  const [newCompGroupId, setNewCompGroupId] = useState("");
  const [newCompCode, setNewCompCode] = useState("");
  const [newCompName, setNewCompName] = useState("");
  const [newCompPriceDelta, setNewCompPriceDelta] = useState("0");
  const [newCompStock, setNewCompStock] = useState("15");
  const [newCompSwatch, setNewCompSwatch] = useState("#D84A2E");
  const [newCompSound, setNewCompSound] = useState("");

  const loadCategories = useCallback(async () => {
    try {
      const cats = await apiFetch<CategoryDto[]>("/api/categories", { trackColdStart: false });
      setCategories(cats);
    } catch {
      // Ignore quietly
    }
  }, []);

  const loadProducts = useCallback(async () => {
    setIsLoadingProducts(true);
    try {
      const qs = new URLSearchParams();
      qs.set("status", statusFilter);
      if (categoryFilter) qs.set("categorySlug", categoryFilter);
      if (searchFilter.trim()) qs.set("search", searchFilter.trim());
      qs.set("page", String(page));
      qs.set("pageSize", "10");

      const data = await apiFetch<PagedResult<AdminProductSummaryDto>>(
        `/api/admin/products?${qs.toString()}`,
        { trackColdStart: true },
      );
      setProductsData(data);
    } catch (err) {
      setNotice({
        type: "error",
        text: err instanceof Error ? err.message : "Không thể tải danh sách sản phẩm.",
      });
    } finally {
      setIsLoadingProducts(false);
    }
  }, [categoryFilter, page, searchFilter, statusFilter]);

  const loadComponents = useCallback(async () => {
    setIsLoadingComponents(true);
    try {
      const query = compProductSlug ? `?productSlug=${encodeURIComponent(compProductSlug)}` : "";
      const list = await apiFetch<AdminCustomComponentDto[]>(
        `/api/admin/custom-components${query}`,
        { trackColdStart: false },
      );
      setComponents(list);

      const groupMap = new Map<string, string>();
      list.forEach((c) => groupMap.set(c.groupId, `${c.productSlug} · ${c.groupLabel}`));
      if (groupMap.size === 0 && compProductSlug) {
        const cat = await apiFetch<CustomizerCatalogDto>(
          `/api/customizer/${encodeURIComponent(compProductSlug)}`,
          { trackColdStart: false },
        ).catch(() => null);
        cat?.groups.forEach((g) => groupMap.set(g.id, `${cat.productSlug} · ${g.label}`));
      }
      const groupList = Array.from(groupMap.entries()).map(([id, label]) => ({ id, label }));
      setAvailableGroups(groupList);
      if (groupList.length > 0) {
        setNewCompGroupId((prev) => prev || groupList[0].id);
      }
    } catch (err) {
      setNotice({
        type: "error",
        text: err instanceof Error ? err.message : "Không thể tải kho linh kiện 3D.",
      });
    } finally {
      setIsLoadingComponents(false);
    }
  }, [compProductSlug]);

  useEffect(() => {
    void loadCategories();
  }, [loadCategories]);

  useEffect(() => {
    if (activeTab === "products") {
      void loadProducts();
    } else {
      void loadComponents();
    }
  }, [activeTab, loadComponents, loadProducts]);

  const openCreateProductModal = () => {
    setEditingProduct(null);
    setProdName("");
    setProdSlug("");
    setProdBrand("GEARVN");
    setProdCategorySlug(categories[0]?.slug || "ban-phim-co");
    setProdBasePrice("2990000");
    setProdShortDesc("");
    setProdModelType("NONE");
    setProdIsCustom3D(false);
    setProdIsExp(true);
    setProdStatus("ACTIVE");
    setProductModalOpen(true);
  };

  const openEditProductModal = (prod: AdminProductSummaryDto) => {
    setEditingProduct(prod);
    setProdName(prod.name);
    setProdSlug(prod.slug);
    setProdBrand(prod.brand);
    setProdCategorySlug(prod.categorySlug);
    setProdBasePrice(String(prod.basePrice));
    setProdShortDesc(prod.shortDesc || "");
    setProdModelType(prod.model3DType);
    setProdIsCustom3D(prod.isCustomizable3D);
    setProdIsExp(prod.isExperienceable);
    setProdStatus(prod.status);
    setProductModalOpen(true);
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin) return;
    setNotice(null);

    try {
      if (editingProduct) {
        const req: UpdateAdminProductRequest = {
          name: prodName.trim(),
          brand: prodBrand.trim(),
          basePrice: Number(prodBasePrice) || 0,
          shortDesc: prodShortDesc.trim() || null,
          isCustomizable3D: prodIsCustom3D,
          isExperienceable: prodIsExp,
          model3DType: prodModelType,
          status: prodStatus,
        };
        await apiFetch<AdminProductSummaryDto>(`/api/admin/products/${editingProduct.id}`, {
          method: "PATCH",
          body: JSON.stringify(req),
        });
        setNotice({ type: "success", text: `Đã cập nhật sản phẩm ${prodName}.` });
      } else {
        const req: CreateAdminProductRequest = {
          categorySlug: prodCategorySlug,
          name: prodName.trim(),
          slug: prodSlug.trim(),
          brand: prodBrand.trim(),
          basePrice: Number(prodBasePrice) || 0,
          shortDesc: prodShortDesc.trim() || null,
          isCustomizable3D: prodIsCustom3D,
          isExperienceable: prodIsExp,
          model3DType: prodModelType,
          status: prodStatus,
        };
        await apiFetch<AdminProductSummaryDto>("/api/admin/products", {
          method: "POST",
          body: JSON.stringify(req),
        });
        setNotice({ type: "success", text: `Đã tạo sản phẩm mới ${prodName}.` });
      }
      setProductModalOpen(false);
      await loadProducts();
    } catch (err) {
      setNotice({
        type: "error",
        text: err instanceof Error ? err.message : "Không thể lưu sản phẩm.",
      });
    }
  };

  const handleArchiveProduct = async (prod: AdminProductSummaryDto) => {
    if (!isAdmin) return;
    try {
      await apiFetch<void>(`/api/admin/products/${prod.id}`, { method: "DELETE" });
      setNotice({ type: "success", text: `Đã lưu trữ (Archive) sản phẩm ${prod.name}.` });
      await loadProducts();
    } catch (err) {
      setNotice({
        type: "error",
        text: err instanceof Error ? err.message : "Không thể ẩn sản phẩm.",
      });
    }
  };

  const handleCreateVariant = async (productId: string) => {
    if (!isAdmin) return;
    try {
      const req: CreateAdminVariantRequest = {
        sku: varSku.trim(),
        variantCode: varCode.trim(),
        name: varName.trim(),
        swatchPrimary: varPrimaryHex,
        priceOverride: varPriceOverride.trim() ? Number(varPriceOverride) : null,
        stockQty: Math.max(0, Number(varStock) || 0),
        isActive: true,
      };
      await apiFetch<AdminVariantDto>(`/api/admin/products/${productId}/variants`, {
        method: "POST",
        body: JSON.stringify(req),
      });
      setAddingVariantForProduct(null);
      setVarSku("");
      setVarCode("");
      setVarName("");
      setNotice({ type: "success", text: "Đã thêm biến thể mới." });
      await loadProducts();
    } catch (err) {
      setNotice({
        type: "error",
        text: err instanceof Error ? err.message : "Không thể thêm biến thể.",
      });
    }
  };

  const handleQuickSaveVariant = async (variant: AdminVariantDto) => {
    if (!isAdmin) return;
    const draft = variantEdits[variant.id];
    if (!draft) return;

    try {
      const req: UpdateAdminVariantRequest = {
        stockQty: Math.max(0, Number(draft.stockQty) || 0),
        priceOverride: draft.priceOverride.trim() ? Number(draft.priceOverride) : null,
      };
      await apiFetch<AdminVariantDto>(`/api/admin/variants/${variant.id}`, {
        method: "PATCH",
        body: JSON.stringify(req),
      });
      setNotice({ type: "success", text: `Đã cập nhật tồn kho / giá cho ${variant.sku}.` });
      await loadProducts();
    } catch (err) {
      setNotice({
        type: "error",
        text: err instanceof Error ? err.message : "Không thể cập nhật biến thể.",
      });
    }
  };

  const handleDeactivateVariant = async (variant: AdminVariantDto) => {
    if (!isAdmin) return;
    try {
      await apiFetch<void>(`/api/admin/variants/${variant.id}`, { method: "DELETE" });
      setNotice({ type: "success", text: `Đã ngừng kích hoạt biến thể ${variant.sku}.` });
      await loadProducts();
    } catch (err) {
      setNotice({
        type: "error",
        text: err instanceof Error ? err.message : "Không thể ẩn biến thể.",
      });
    }
  };

  const handleSaveComponent = async (comp: AdminCustomComponentDto) => {
    if (!isAdmin) return;
    const draft = compEdits[comp.id];
    if (!draft) return;

    try {
      const req: UpdateAdminCustomComponentRequest = {
        stockQty: Math.max(0, Number(draft.stockQty) || 0),
        priceDelta: Number(draft.priceDelta) || 0,
        soundProfile: draft.soundProfile.trim() || null,
      };
      await apiFetch<AdminCustomComponentDto>(`/api/admin/custom-components/${comp.id}`, {
        method: "PATCH",
        body: JSON.stringify(req),
      });
      setNotice({ type: "success", text: `Đã cập nhật linh kiện ${comp.code}.` });
      await loadComponents();
    } catch (err) {
      setNotice({
        type: "error",
        text: err instanceof Error ? err.message : "Không thể cập nhật linh kiện 3D.",
      });
    }
  };

  const handleCreateComponent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin || !newCompGroupId) return;

    try {
      const req: CreateAdminCustomComponentRequest = {
        groupId: newCompGroupId,
        code: newCompCode.trim(),
        name: newCompName.trim(),
        priceDelta: Number(newCompPriceDelta) || 0,
        stockQty: Math.max(0, Number(newCompStock) || 0),
        swatchHex: newCompSwatch.trim() || null,
        soundProfile: newCompSound.trim() || null,
        isActive: true,
      };
      await apiFetch<AdminCustomComponentDto>("/api/admin/custom-components", {
        method: "POST",
        body: JSON.stringify(req),
      });
      setCompModalOpen(false);
      setNewCompCode("");
      setNewCompName("");
      setNotice({ type: "success", text: `Đã thêm linh kiện 3D ${req.code}.` });
      await loadComponents();
    } catch (err) {
      setNotice({
        type: "error",
        text: err instanceof Error ? err.message : "Không thể tạo linh kiện 3D mới.",
      });
    }
  };

  const handleDeactivateComponent = async (comp: AdminCustomComponentDto) => {
    if (!isAdmin) return;
    try {
      await apiFetch<void>(`/api/admin/custom-components/${comp.id}`, { method: "DELETE" });
      setNotice({ type: "success", text: `Đã ngừng kích hoạt linh kiện ${comp.code}.` });
      await loadComponents();
    } catch (err) {
      setNotice({
        type: "error",
        text: err instanceof Error ? err.message : "Không thể ẩn linh kiện 3D.",
      });
    }
  };

  const totalPages = useMemo(() => productsData?.totalPages ?? 1, [productsData]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="font-mono-tech text-[11px] uppercase tracking-[0.2em] text-[#C89B6E]">
            Catalog & 3D Parts Inventory
          </p>
          <h1 className="font-heading text-2xl font-bold sm:text-3xl">
            Sản phẩm, Biến thể & Kho linh kiện 3D
          </h1>
        </div>

        {!isAdmin && (
          <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/40 bg-amber-400/10 px-3.5 py-1.5 text-xs font-medium text-amber-200">
            <ShieldAlert className="h-3.5 w-3.5" />
            <span>Chế độ Chỉ xem (STAFF)</span>
          </span>
        )}
      </div>

      {/* Mode Switcher */}
      <div className="flex flex-wrap items-center gap-2 border-b border-white/10 pb-4">
        <button
          type="button"
          onClick={() => setActiveTab("products")}
          className={`rounded-full px-4 py-2 text-xs font-semibold transition ${
            activeTab === "products"
              ? "bg-[#D84A2E] text-[#F4F1EB]"
              : "border border-white/15 bg-[#131317] text-[#9E9A91]"
          }`}
        >
          Sản phẩm & Biến thể
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("components")}
          className={`rounded-full px-4 py-2 text-xs font-semibold transition ${
            activeTab === "components"
              ? "bg-[#D84A2E] text-[#F4F1EB]"
              : "border border-white/15 bg-[#131317] text-[#9E9A91]"
          }`}
        >
          Kho linh kiện Studio 3D
        </button>
      </div>

      {notice && (
        <div
          className={`rounded-2xl border px-4 py-3 text-xs ${
            notice.type === "success"
              ? "border-emerald-400/40 bg-emerald-400/10 text-emerald-300"
              : "border-[#D84A2E]/60 bg-[#D84A2E]/15 text-[#F4F1EB]"
          }`}
        >
          {notice.text}
        </div>
      )}

      {/* TAB 1: PRODUCTS & VARIANTS */}
      {activeTab === "products" && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/10 bg-[#131317] p-4">
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="pointer-events-none absolute top-2.5 left-3 h-3.5 w-3.5 text-[#9E9A91]" />
                <input
                  value={searchFilter}
                  onChange={(e) => {
                    setSearchFilter(e.target.value);
                    setPage(1);
                  }}
                  placeholder="Tìm tên, slug..."
                  className="rounded-xl border border-white/15 bg-[#0A0A0C] py-2 pr-3 pl-8 text-xs text-[#F4F1EB]"
                />
              </div>

              <select
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value);
                  setPage(1);
                }}
                className="rounded-xl border border-white/15 bg-[#0A0A0C] px-3 py-2 text-xs text-[#F4F1EB]"
              >
                <option value="ALL">Mọi trạng thái</option>
                <option value="ACTIVE">ACTIVE</option>
                <option value="DRAFT">DRAFT</option>
                <option value="ARCHIVED">ARCHIVED</option>
              </select>

              <select
                value={categoryFilter}
                onChange={(e) => {
                  setCategoryFilter(e.target.value);
                  setPage(1);
                }}
                className="rounded-xl border border-white/15 bg-[#0A0A0C] px-3 py-2 text-xs text-[#F4F1EB]"
              >
                <option value="">Tất cả danh mục</option>
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.slug}>
                    {cat.name}
                  </option>
                ))}
              </select>
            </div>

            {isAdmin && (
              <button
                type="button"
                onClick={openCreateProductModal}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#D84A2E] px-4 py-2 text-xs font-semibold text-[#F4F1EB] hover:bg-[#EA5A3D]"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Tạo sản phẩm mới</span>
              </button>
            )}
          </div>

          <div className="space-y-3">
            {isLoadingProducts ? (
              <div className="py-10 text-center text-xs text-[#9E9A91]">
                Đang tải danh sách sản phẩm…
              </div>
            ) : (
              (productsData?.items ?? []).map((prod) => {
                const expanded = expandedProductId === prod.id;
                return (
                  <div
                    key={prod.id}
                    className="rounded-2xl border border-white/10 bg-[#131317] p-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-heading text-sm font-semibold">{prod.name}</span>
                          <span className="font-mono-tech rounded bg-white/10 px-2 py-0.5 text-[10px]">
                            {prod.status}
                          </span>
                          {prod.isCustomizable3D && (
                            <span className="font-mono-tech rounded bg-[#D84A2E]/20 px-2 py-0.5 text-[10px] text-[#EA5A3D]">
                              Studio 3D
                            </span>
                          )}
                        </div>
                        <p className="font-mono-tech mt-1 text-xs text-[#9E9A91]">
                          {prod.slug} · {formatVnd(prod.basePrice)} · Tồn: {prod.totalStockQty} ·{" "}
                          {prod.variants.length} biến thể
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setExpandedProductId(expanded ? null : prod.id)}
                          className="inline-flex items-center gap-1 rounded-xl border border-white/15 px-3 py-1.5 text-xs hover:border-white/30"
                        >
                          <span>Biến thể</span>
                          {expanded ? (
                            <ChevronUp className="h-3.5 w-3.5" />
                          ) : (
                            <ChevronDown className="h-3.5 w-3.5" />
                          )}
                        </button>
                        {isAdmin && (
                          <>
                            <button
                              type="button"
                              onClick={() => openEditProductModal(prod)}
                              className="inline-flex items-center gap-1 rounded-xl border border-white/15 px-3 py-1.5 text-xs hover:border-[#D84A2E]"
                            >
                              <Edit3 className="h-3.5 w-3.5" />
                              <span>Sửa</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleArchiveProduct(prod)}
                              className="inline-flex items-center gap-1 rounded-xl border border-red-400/35 px-3 py-1.5 text-xs text-red-200 hover:bg-red-500/15"
                            >
                              <Archive className="h-3.5 w-3.5" />
                              <span>Ẩn</span>
                            </button>
                          </>
                        )}
                      </div>
                    </div>

                    {expanded && (
                      <div className="mt-4 space-y-3 border-t border-white/10 pt-4">
                        <div className="flex items-center justify-between">
                          <span className="font-mono-tech text-[11px] uppercase text-[#9E9A91]">
                            Danh sách Biến thể
                          </span>
                          {isAdmin && (
                            <button
                              type="button"
                              onClick={() =>
                                setAddingVariantForProduct(
                                  addingVariantForProduct === prod.id ? null : prod.id,
                                )
                              }
                              className="rounded-lg bg-[#D84A2E]/20 px-3 py-1 text-[11px] font-semibold text-[#EA5A3D]"
                            >
                              + Thêm biến thể
                            </button>
                          )}
                        </div>

                        {isAdmin && addingVariantForProduct === prod.id && (
                          <div className="grid grid-cols-1 gap-2 rounded-xl border border-white/10 bg-[#0A0A0C] p-3 sm:grid-cols-6">
                            <input
                              value={varSku}
                              onChange={(e) => setVarSku(e.target.value)}
                              placeholder="SKU"
                              className="rounded-lg border border-white/15 bg-[#131317] px-2.5 py-1.5 text-xs"
                            />
                            <input
                              value={varCode}
                              onChange={(e) => setVarCode(e.target.value)}
                              placeholder="VariantCode"
                              className="rounded-lg border border-white/15 bg-[#131317] px-2.5 py-1.5 text-xs"
                            />
                            <input
                              value={varName}
                              onChange={(e) => setVarName(e.target.value)}
                              placeholder="Tên biến thể"
                              className="rounded-lg border border-white/15 bg-[#131317] px-2.5 py-1.5 text-xs"
                            />
                            <input
                              type="number"
                              value={varStock}
                              onChange={(e) => setVarStock(e.target.value)}
                              placeholder="Tồn kho"
                              className="rounded-lg border border-white/15 bg-[#131317] px-2.5 py-1.5 text-xs"
                            />
                            <input
                              type="number"
                              value={varPriceOverride}
                              onChange={(e) => setVarPriceOverride(e.target.value)}
                              placeholder="Giá (bỏ trống = gốc)"
                              className="rounded-lg border border-white/15 bg-[#131317] px-2.5 py-1.5 text-xs"
                            />
                            <div className="flex gap-1.5">
                              <input
                                value={varPrimaryHex}
                                onChange={(e) => setVarPrimaryHex(e.target.value)}
                                className="w-20 rounded-lg border border-white/15 bg-[#131317] px-2 py-1.5 text-xs"
                              />
                              <button
                                type="button"
                                onClick={() => void handleCreateVariant(prod.id)}
                                className="flex-1 rounded-lg bg-[#D84A2E] px-2.5 py-1.5 text-xs font-semibold"
                              >
                                Lưu
                              </button>
                            </div>
                          </div>
                        )}

                        <div className="space-y-2">
                          {prod.variants.map((v) => {
                            const draft = variantEdits[v.id] ?? {
                              stockQty: String(v.stockQty),
                              priceOverride: v.priceOverride != null ? String(v.priceOverride) : "",
                            };
                            return (
                              <div
                                key={v.id}
                                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/5 bg-[#0A0A0C]/70 px-3 py-2 text-xs"
                              >
                                <div className="min-w-0">
                                  <span className="font-semibold">{v.name}</span>{" "}
                                  <span className="font-mono-tech text-[#9E9A91]">({v.sku})</span>
                                  {!v.isActive && (
                                    <span className="ml-2 text-[10px] text-red-300">INACTIVE</span>
                                  )}
                                </div>

                                <div className="flex flex-wrap items-center gap-2">
                                  <label className="flex items-center gap-1 text-[11px] text-[#9E9A91]">
                                    <span>Tồn:</span>
                                    <input
                                      type="number"
                                      disabled={!isAdmin}
                                      value={draft.stockQty}
                                      onChange={(e) =>
                                        setVariantEdits((prev) => ({
                                          ...prev,
                                          [v.id]: { ...draft, stockQty: e.target.value },
                                        }))
                                      }
                                      className="w-16 rounded border border-white/15 bg-[#131317] px-2 py-1 text-xs text-[#F4F1EB] disabled:opacity-60"
                                    />
                                  </label>
                                  <label className="flex items-center gap-1 text-[11px] text-[#9E9A91]">
                                    <span>Giá riêng:</span>
                                    <input
                                      type="number"
                                      disabled={!isAdmin}
                                      value={draft.priceOverride}
                                      placeholder={String(v.effectivePrice)}
                                      onChange={(e) =>
                                        setVariantEdits((prev) => ({
                                          ...prev,
                                          [v.id]: { ...draft, priceOverride: e.target.value },
                                        }))
                                      }
                                      className="w-24 rounded border border-white/15 bg-[#131317] px-2 py-1 text-xs text-[#F4F1EB] disabled:opacity-60"
                                    />
                                  </label>
                                  {isAdmin && (
                                    <>
                                      <button
                                        type="button"
                                        onClick={() => void handleQuickSaveVariant(v)}
                                        className="rounded-lg bg-white/10 px-2.5 py-1 text-[11px] font-semibold hover:bg-[#D84A2E]"
                                      >
                                        Lưu
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => void handleDeactivateVariant(v)}
                                        className="rounded-lg border border-red-400/35 px-2 py-1 text-[11px] text-red-200"
                                      >
                                        Ngừng
                                      </button>
                                    </>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>

          {totalPages > 1 && (
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="rounded-lg border border-white/15 px-3 py-1.5 text-xs disabled:opacity-45"
              >
                Trước
              </button>
              <span className="font-mono-tech text-xs text-[#9E9A91]">
                Trang {page}/{totalPages}
              </span>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => p + 1)}
                className="rounded-lg border border-white/15 px-3 py-1.5 text-xs disabled:opacity-45"
              >
                Sau
              </button>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: 3D CUSTOM COMPONENTS */}
      {activeTab === "components" && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/10 bg-[#131317] p-4">
            <select
              value={compProductSlug}
              onChange={(e) => setCompProductSlug(e.target.value)}
              className="rounded-xl border border-white/15 bg-[#0A0A0C] px-3 py-2 text-xs text-[#F4F1EB]"
            >
              <option value="">Tất cả sản phẩm 3D</option>
              <option value="gearvn-k75-pro">GEARVN K-75 CNC Custom</option>
              <option value="gearvn-arc-01">GEARVN ARC-01 Titanium</option>
              <option value="gearvn-m1-pro">GEARVN M1 Pro 8K</option>
            </select>

            {isAdmin && (
              <button
                type="button"
                onClick={() => setCompModalOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#D84A2E] px-4 py-2 text-xs font-semibold text-[#F4F1EB] hover:bg-[#EA5A3D]"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Thêm linh kiện 3D</span>
              </button>
            )}
          </div>

          <div className="space-y-2.5">
            {isLoadingComponents ? (
              <div className="py-10 text-center text-xs text-[#9E9A91]">
                Đang tải kho linh kiện 3D…
              </div>
            ) : (
              components.map((comp) => {
                const draft = compEdits[comp.id] ?? {
                  stockQty: String(comp.stockQty),
                  priceDelta: String(comp.priceDelta),
                  soundProfile: comp.soundProfile || "",
                };
                return (
                  <div
                    key={comp.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/10 bg-[#131317] p-4 text-xs"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <span
                        className="h-6 w-6 shrink-0 rounded-full border border-white/20"
                        style={{ backgroundColor: comp.swatchHex || "#232429" }}
                      />
                      <div className="min-w-0">
                        <p className="font-semibold text-[#F4F1EB]">
                          {comp.name}{" "}
                          {!comp.isActive && (
                            <span className="ml-1 text-[10px] text-red-300">(INACTIVE)</span>
                          )}
                        </p>
                        <p className="font-mono-tech text-[11px] text-[#9E9A91]">
                          {comp.code} · {comp.productSlug} · {comp.groupLabel}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <label className="flex items-center gap-1 text-[11px] text-[#9E9A91]">
                        <span>Giá +:</span>
                        <input
                          type="number"
                          disabled={!isAdmin}
                          value={draft.priceDelta}
                          onChange={(e) =>
                            setCompEdits((prev) => ({
                              ...prev,
                              [comp.id]: { ...draft, priceDelta: e.target.value },
                            }))
                          }
                          className="w-24 rounded-lg border border-white/15 bg-[#0A0A0C] px-2 py-1 text-xs text-[#F4F1EB] disabled:opacity-60"
                        />
                      </label>
                      <label className="flex items-center gap-1 text-[11px] text-[#9E9A91]">
                        <span>Tồn:</span>
                        <input
                          type="number"
                          disabled={!isAdmin}
                          value={draft.stockQty}
                          onChange={(e) =>
                            setCompEdits((prev) => ({
                              ...prev,
                              [comp.id]: { ...draft, stockQty: e.target.value },
                            }))
                          }
                          className="w-16 rounded-lg border border-white/15 bg-[#0A0A0C] px-2 py-1 text-xs text-[#F4F1EB] disabled:opacity-60"
                        />
                      </label>
                      <input
                        disabled={!isAdmin}
                        value={draft.soundProfile}
                        placeholder="sound"
                        onChange={(e) =>
                          setCompEdits((prev) => ({
                            ...prev,
                            [comp.id]: { ...draft, soundProfile: e.target.value },
                          }))
                        }
                        className="w-20 rounded-lg border border-white/15 bg-[#0A0A0C] px-2 py-1 text-xs text-[#F4F1EB] disabled:opacity-60"
                      />
                      {isAdmin && (
                        <>
                          <button
                            type="button"
                            onClick={() => void handleSaveComponent(comp)}
                            className="rounded-lg bg-[#D84A2E] px-3 py-1 font-semibold text-[#F4F1EB]"
                          >
                            Lưu
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDeactivateComponent(comp)}
                            className="rounded-lg border border-red-400/35 px-2.5 py-1 text-red-200"
                          >
                            Ẩn
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* Product Create / Edit Modal */}
      {productModalOpen && isAdmin && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <form
            onSubmit={(e) => void handleSaveProduct(e)}
            className="w-full max-w-lg space-y-4 rounded-3xl border border-white/15 bg-[#131317] p-6"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-heading text-lg font-bold">
                {editingProduct ? "Cập nhật Sản phẩm" : "Tạo Sản phẩm mới"}
              </h2>
              <button type="button" onClick={() => setProductModalOpen(false)}>
                <X className="h-5 w-5 text-[#9E9A91]" />
              </button>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <input
                required
                value={prodName}
                onChange={(e) => setProdName(e.target.value)}
                placeholder="Tên sản phẩm *"
                className="rounded-xl border border-white/15 bg-[#0A0A0C] px-3 py-2 text-xs"
              />
              <input
                required
                disabled={Boolean(editingProduct)}
                value={prodSlug}
                onChange={(e) => setProdSlug(e.target.value)}
                placeholder="Slug (vd: gearvn-m2)"
                className="rounded-xl border border-white/15 bg-[#0A0A0C] px-3 py-2 text-xs disabled:opacity-50"
              />
              <input
                required
                value={prodBrand}
                onChange={(e) => setProdBrand(e.target.value)}
                placeholder="Thương hiệu"
                className="rounded-xl border border-white/15 bg-[#0A0A0C] px-3 py-2 text-xs"
              />
              <select
                disabled={Boolean(editingProduct)}
                value={prodCategorySlug}
                onChange={(e) => setProdCategorySlug(e.target.value)}
                className="rounded-xl border border-white/15 bg-[#0A0A0C] px-3 py-2 text-xs disabled:opacity-50"
              >
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.slug}>
                    {cat.name}
                  </option>
                ))}
              </select>
              <input
                required
                type="number"
                value={prodBasePrice}
                onChange={(e) => setProdBasePrice(e.target.value)}
                placeholder="Giá cơ bản (VNĐ)"
                className="rounded-xl border border-white/15 bg-[#0A0A0C] px-3 py-2 text-xs"
              />
              <select
                value={prodModelType}
                onChange={(e) => setProdModelType(e.target.value)}
                className="rounded-xl border border-white/15 bg-[#0A0A0C] px-3 py-2 text-xs"
              >
                <option value="NONE">NONE</option>
                <option value="KEYBOARD_75">KEYBOARD_75</option>
                <option value="HEADPHONE_ARC">HEADPHONE_ARC</option>
                <option value="MOUSE_PRO">MOUSE_PRO</option>
              </select>
            </div>

            <input
              value={prodShortDesc}
              onChange={(e) => setProdShortDesc(e.target.value)}
              placeholder="Mô tả ngắn"
              className="w-full rounded-xl border border-white/15 bg-[#0A0A0C] px-3 py-2 text-xs"
            />

            <div className="flex flex-wrap items-center gap-4 text-xs">
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={prodIsCustom3D}
                  onChange={(e) => setProdIsCustom3D(e.target.checked)}
                />
                <span>Hỗ trợ Studio 3D</span>
              </label>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={prodIsExp}
                  onChange={(e) => setProdIsExp(e.target.checked)}
                />
                <span>Cho phép thử Showroom</span>
              </label>
              <select
                value={prodStatus}
                onChange={(e) => setProdStatus(e.target.value)}
                className="rounded-lg border border-white/15 bg-[#0A0A0C] px-2.5 py-1 text-xs"
              >
                <option value="ACTIVE">ACTIVE</option>
                <option value="DRAFT">DRAFT</option>
                <option value="ARCHIVED">ARCHIVED</option>
              </select>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setProductModalOpen(false)}
                className="rounded-xl border border-white/15 px-4 py-2 text-xs"
              >
                Hủy
              </button>
              <button
                type="submit"
                className="rounded-xl bg-[#D84A2E] px-5 py-2 text-xs font-semibold"
              >
                Lưu sản phẩm
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Custom Component Create Modal */}
      {compModalOpen && isAdmin && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <form
            onSubmit={(e) => void handleCreateComponent(e)}
            className="w-full max-w-md space-y-3 rounded-3xl border border-white/15 bg-[#131317] p-6"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-heading text-lg font-bold">Thêm Linh kiện 3D mới</h2>
              <button type="button" onClick={() => setCompModalOpen(false)}>
                <X className="h-5 w-5 text-[#9E9A91]" />
              </button>
            </div>

            <select
              required
              value={newCompGroupId}
              onChange={(e) => setNewCompGroupId(e.target.value)}
              className="w-full rounded-xl border border-white/15 bg-[#0A0A0C] px-3 py-2 text-xs"
            >
              {availableGroups.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.label}
                </option>
              ))}
            </select>

            <input
              required
              value={newCompCode}
              onChange={(e) => setNewCompCode(e.target.value)}
              placeholder="Mã linh kiện (vd: sw-tactile-pro)"
              className="w-full rounded-xl border border-white/15 bg-[#0A0A0C] px-3 py-2 text-xs"
            />
            <input
              required
              value={newCompName}
              onChange={(e) => setNewCompName(e.target.value)}
              placeholder="Tên linh kiện"
              className="w-full rounded-xl border border-white/15 bg-[#0A0A0C] px-3 py-2 text-xs"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                type="number"
                value={newCompPriceDelta}
                onChange={(e) => setNewCompPriceDelta(e.target.value)}
                placeholder="Giá chênh lệch"
                className="rounded-xl border border-white/15 bg-[#0A0A0C] px-3 py-2 text-xs"
              />
              <input
                type="number"
                value={newCompStock}
                onChange={(e) => setNewCompStock(e.target.value)}
                placeholder="Tồn kho"
                className="rounded-xl border border-white/15 bg-[#0A0A0C] px-3 py-2 text-xs"
              />
              <input
                value={newCompSwatch}
                onChange={(e) => setNewCompSwatch(e.target.value)}
                placeholder="#Hex màu"
                className="rounded-xl border border-white/15 bg-[#0A0A0C] px-3 py-2 text-xs"
              />
              <input
                value={newCompSound}
                onChange={(e) => setNewCompSound(e.target.value)}
                placeholder="Sound (thock/clack...)"
                className="rounded-xl border border-white/15 bg-[#0A0A0C] px-3 py-2 text-xs"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setCompModalOpen(false)}
                className="rounded-xl border border-white/15 px-4 py-2 text-xs"
              >
                Hủy
              </button>
              <button
                type="submit"
                className="rounded-xl bg-[#D84A2E] px-5 py-2 text-xs font-semibold"
              >
                Tạo linh kiện
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
