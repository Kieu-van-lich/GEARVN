"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  Archive,
  ChevronDown,
  ChevronUp,
  Edit3,
  FolderPlus,
  ImageIcon,
  Plus,
  RotateCcw,
  Search,
  ShieldAlert,
  Tag,
  Trash2,
  X,
} from "lucide-react";
import { apiFetch } from "@/lib/api-client";
import { formatVnd, getFallbackProductImage, slugifyVi } from "@/lib/format";
import type {
  AdminCategoryDto,
  AdminCustomComponentDto,
  AdminProductSummaryDto,
  AdminVariantDto,
  CategoryDto,
  CreateAdminCategoryRequest,
  CreateAdminCustomComponentRequest,
  CreateAdminProductRequest,
  CreateAdminVariantRequest,
  CustomizerCatalogDto,
  PagedResult,
  UpdateAdminCategoryRequest,
  UpdateAdminCustomComponentRequest,
  UpdateAdminProductRequest,
  UpdateAdminVariantRequest,
} from "@/lib/types";
import { useAuthStore } from "@/stores/auth-store";

type ProductsTab = "products" | "categories" | "components";

export function AdminProductsClient() {
  const user = useAuthStore((s) => s.user);
  const isAdmin = user?.role === "ADMIN";

  const [activeTab, setActiveTab] = useState<ProductsTab>("products");
  const [notice, setNotice] = useState<{ type: "success" | "error"; text: string } | null>(null);

  // Tab 1 & Tab 2: Categories, Products & Variants state
  const [categories, setCategories] = useState<AdminCategoryDto[]>([]);
  const [productsData, setProductsData] = useState<PagedResult<AdminProductSummaryDto> | null>(null);
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [searchFilter, setSearchFilter] = useState("");
  const [page, setPage] = useState(1);
  const [isLoadingProducts, setIsLoadingProducts] = useState(false);
  const [expandedProductId, setExpandedProductId] = useState<string | null>(null);

  // Category Create / Edit Modal
  const [categoryModalOpen, setCategoryModalOpen] = useState(false);
  const [editingCategory, setEditingCategory] = useState<AdminCategoryDto | null>(null);
  const [catName, setCatName] = useState("");
  const [catSlug, setCatSlug] = useState("");
  const [catSlugTouched, setCatSlugTouched] = useState(false);
  const [catDesc, setCatDesc] = useState("");
  const [catSortOrder, setCatSortOrder] = useState("");
  const [catIsActive, setCatIsActive] = useState(true);

  // Product Create/Edit Modal
  const [productModalOpen, setProductModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<AdminProductSummaryDto | null>(null);
  const [prodName, setProdName] = useState("");
  const [prodSlug, setProdSlug] = useState("");
  const [prodSlugTouched, setProdSlugTouched] = useState(false);
  const [prodBrand, setProdBrand] = useState("GEARVN");
  const [prodCategorySlug, setProdCategorySlug] = useState("ban-phim-co");
  const [prodBasePrice, setProdBasePrice] = useState("2990000");
  const [prodShortDesc, setProdShortDesc] = useState("");
  const [prodImageUrlsText, setProdImageUrlsText] = useState("");
  const [prodInitialStock, setProdInitialStock] = useState("10");
  const [prodInitialVariantName, setProdInitialVariantName] = useState("Tiêu chuẩn");
  const [prodModelType, setProdModelType] = useState("NONE");
  const [prodIsCustom3D, setProdIsCustom3D] = useState(false);
  const [prodIsExp, setProdIsExp] = useState(true);
  const [prodStatus, setProdStatus] = useState("ACTIVE");

  // Hard Delete Confirmation Modal
  const [deleteTargetProduct, setDeleteTargetProduct] = useState<AdminProductSummaryDto | null>(null);
  const [isDeletingProduct, setIsDeletingProduct] = useState(false);
  const [deleteProductError, setDeleteProductError] = useState<string | null>(null);

  // Inline Quick Category Creator inside Product Modal
  const [quickCatOpen, setQuickCatOpen] = useState(false);
  const [quickCatName, setQuickCatName] = useState("");
  const [quickCatDesc, setQuickCatDesc] = useState("");
  const [quickCatSaving, setQuickCatSaving] = useState(false);
  const [quickCatError, setQuickCatError] = useState<string | null>(null);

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

  // Full Variant Edit Modal
  const [editingVariant, setEditingVariant] = useState<{
    productName: string;
    basePrice: number;
    variant: AdminVariantDto;
  } | null>(null);
  const [editVarSku, setEditVarSku] = useState("");
  const [editVarCode, setEditVarCode] = useState("");
  const [editVarName, setEditVarName] = useState("");
  const [editVarStock, setEditVarStock] = useState("0");
  const [editVarPriceOverride, setEditVarPriceOverride] = useState("");
  const [editVarSwatchPrimary, setEditVarSwatchPrimary] = useState("#232429");
  const [editVarIsActive, setEditVarIsActive] = useState(true);
  const [isSavingVariantModal, setIsSavingVariantModal] = useState(false);
  const [editVarError, setEditVarError] = useState<string | null>(null);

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
      const adminCats = await apiFetch<AdminCategoryDto[]>("/api/admin/categories", {
        trackColdStart: false,
      });
      setCategories(adminCats);
    } catch {
      try {
        const publicCats = await apiFetch<CategoryDto[]>("/api/categories", {
          trackColdStart: false,
        });
        setCategories(publicCats.map((c) => ({ ...c, isActive: true })));
      } catch {
        // Ignore quietly
      }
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
    } else if (activeTab === "categories") {
      void loadCategories();
    } else {
      void loadComponents();
    }
  }, [activeTab, loadCategories, loadComponents, loadProducts]);

  const openCreateCategoryModal = () => {
    setEditingCategory(null);
    setCatName("");
    setCatSlug("");
    setCatSlugTouched(false);
    setCatDesc("");
    setCatSortOrder("");
    setCatIsActive(true);
    setCategoryModalOpen(true);
  };

  const openEditCategoryModal = (cat: AdminCategoryDto) => {
    setEditingCategory(cat);
    setCatName(cat.name);
    setCatSlug(cat.slug);
    setCatSlugTouched(true);
    setCatDesc(cat.description || "");
    setCatSortOrder(String(cat.sortOrder));
    setCatIsActive(cat.isActive);
    setCategoryModalOpen(true);
  };

  const handleSaveCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin) return;
    setNotice(null);

    try {
      if (editingCategory) {
        const req: UpdateAdminCategoryRequest = {
          name: catName.trim(),
          description: catDesc.trim() || null,
          sortOrder: catSortOrder.trim() ? Number(catSortOrder) : null,
          isActive: catIsActive,
        };
        await apiFetch<AdminCategoryDto>(`/api/admin/categories/${editingCategory.id}`, {
          method: "PATCH",
          body: JSON.stringify(req),
        });
        setNotice({ type: "success", text: `Đã cập nhật danh mục "${catName.trim()}".` });
      } else {
        const req: CreateAdminCategoryRequest = {
          name: catName.trim(),
          slug: catSlug.trim() || null,
          description: catDesc.trim() || null,
          sortOrder: catSortOrder.trim() ? Number(catSortOrder) : null,
          isActive: catIsActive,
        };
        const created = await apiFetch<AdminCategoryDto>("/api/admin/categories", {
          method: "POST",
          body: JSON.stringify(req),
        });
        setNotice({
          type: "success",
          text: `Đã tạo danh mục mới "${created.name}" (${created.slug}).`,
        });
      }
      setCategoryModalOpen(false);
      await loadCategories();
    } catch (err) {
      setNotice({
        type: "error",
        text: err instanceof Error ? err.message : "Không thể lưu danh mục.",
      });
    }
  };

  const handleToggleCategoryActive = async (cat: AdminCategoryDto) => {
    if (!isAdmin) return;
    setNotice(null);
    try {
      if (cat.isActive) {
        await apiFetch<void>(`/api/admin/categories/${cat.id}`, { method: "DELETE" });
        setNotice({ type: "success", text: `Đã ẩn danh mục "${cat.name}".` });
      } else {
        await apiFetch<AdminCategoryDto>(`/api/admin/categories/${cat.id}`, {
          method: "PATCH",
          body: JSON.stringify({ isActive: true } satisfies UpdateAdminCategoryRequest),
        });
        setNotice({ type: "success", text: `Đã kích hoạt lại danh mục "${cat.name}".` });
      }
      await loadCategories();
    } catch (err) {
      setNotice({
        type: "error",
        text: err instanceof Error ? err.message : "Không thể cập nhật trạng thái danh mục.",
      });
    }
  };

  const handleQuickCreateCategory = async () => {
    if (!isAdmin) return;
    const trimmedName = quickCatName.trim();
    if (!trimmedName) {
      setQuickCatError("Vui lòng nhập tên danh mục mới (ví dụ: Găng tay).");
      return;
    }

    setQuickCatSaving(true);
    setQuickCatError(null);
    try {
      const created = await apiFetch<AdminCategoryDto>("/api/admin/categories", {
        method: "POST",
        body: JSON.stringify({
          name: trimmedName,
          slug: slugifyVi(trimmedName) || null,
          description: quickCatDesc.trim() || null,
          isActive: true,
        } satisfies CreateAdminCategoryRequest),
      });
      await loadCategories();
      setProdCategorySlug(created.slug);
      setQuickCatName("");
      setQuickCatDesc("");
      setQuickCatOpen(false);
      setNotice({
        type: "success",
        text: `Đã tạo và chọn danh mục mới "${created.name}" (${created.slug}).`,
      });
    } catch (err) {
      setQuickCatError(
        err instanceof Error ? err.message : "Không thể tạo danh mục mới.",
      );
    } finally {
      setQuickCatSaving(false);
    }
  };

  const openCreateProductModal = () => {
    const firstActiveCat = categories.find((c) => c.isActive) ?? categories[0];
    setEditingProduct(null);
    setProdName("");
    setProdSlug("");
    setProdSlugTouched(false);
    setProdBrand("GEARVN");
    setProdCategorySlug(firstActiveCat?.slug || "ban-phim-co");
    setProdBasePrice("299000");
    setProdShortDesc("");
    setProdImageUrlsText("");
    setProdInitialStock("10");
    setProdInitialVariantName("Tiêu chuẩn");
    setProdModelType("NONE");
    setProdIsCustom3D(false);
    setProdIsExp(true);
    setProdStatus("ACTIVE");
    setQuickCatOpen(false);
    setQuickCatName("");
    setQuickCatDesc("");
    setQuickCatError(null);
    setProductModalOpen(true);
  };

  const openEditProductModal = (prod: AdminProductSummaryDto) => {
    const existingImages =
      prod.imageUrls && prod.imageUrls.length > 0
        ? prod.imageUrls
        : prod.primaryImageUrl
          ? [prod.primaryImageUrl]
          : [];
    setEditingProduct(prod);
    setProdName(prod.name);
    setProdSlug(prod.slug);
    setProdSlugTouched(true);
    setProdBrand(prod.brand);
    setProdCategorySlug(prod.categorySlug);
    setProdBasePrice(String(prod.basePrice));
    setProdShortDesc(prod.shortDesc || "");
    setProdImageUrlsText(existingImages.join("\n"));
    const normalizedModelType = prod.model3DType || "NONE";
    setProdModelType(normalizedModelType);
    setProdIsCustom3D(normalizedModelType !== "NONE" && prod.isCustomizable3D);
    setProdIsExp(prod.isExperienceable);
    setProdStatus(prod.status);
    setQuickCatOpen(false);
    setQuickCatError(null);
    setProductModalOpen(true);
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin) return;
    setNotice(null);

    const parsedImageUrls = prodImageUrlsText
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter((line) => line.length > 0);

    const effectiveIsCustom3D = prodModelType !== "NONE" && prodIsCustom3D;

    try {
      if (editingProduct) {
        const req: UpdateAdminProductRequest = {
          categorySlug: prodCategorySlug || null,
          name: prodName.trim(),
          brand: prodBrand.trim(),
          basePrice: Number(prodBasePrice) || 0,
          shortDesc: prodShortDesc.trim() || null,
          isCustomizable3D: effectiveIsCustom3D,
          isExperienceable: prodIsExp,
          model3DType: prodModelType,
          status: prodStatus,
          imageUrls: parsedImageUrls,
        };
        await apiFetch<AdminProductSummaryDto>(`/api/admin/products/${editingProduct.id}`, {
          method: "PATCH",
          body: JSON.stringify(req),
        });
        setNotice({ type: "success", text: `Đã cập nhật sản phẩm ${prodName}.` });
      } else {
        const normalizedSlug = prodSlug.trim() || slugifyVi(prodName);
        const initialStockVal = Math.max(0, Number(prodInitialStock) || 0);
        const req: CreateAdminProductRequest = {
          categorySlug: prodCategorySlug,
          name: prodName.trim(),
          slug: normalizedSlug,
          brand: prodBrand.trim(),
          basePrice: Number(prodBasePrice) || 0,
          shortDesc: prodShortDesc.trim() || null,
          isCustomizable3D: effectiveIsCustom3D,
          isExperienceable: prodIsExp,
          model3DType: prodModelType,
          status: prodStatus,
          imageUrls: parsedImageUrls.length > 0 ? parsedImageUrls : null,
          initialStockQty: initialStockVal,
          initialVariantName: prodInitialVariantName.trim() || "Tiêu chuẩn",
        };
        await apiFetch<AdminProductSummaryDto>("/api/admin/products", {
          method: "POST",
          body: JSON.stringify(req),
        });
        setNotice({
          type: "success",
          text: `Đã tạo sản phẩm mới "${prodName.trim()}" (tồn kho mặc định: ${initialStockVal}).`,
        });
      }
      setProductModalOpen(false);
      await Promise.all([loadProducts(), loadCategories()]);
    } catch (err) {
      setNotice({
        type: "error",
        text: err instanceof Error ? err.message : "Không thể lưu sản phẩm.",
      });
    }
  };

  const handleToggleArchiveProduct = async (prod: AdminProductSummaryDto) => {
    if (!isAdmin) return;
    setNotice(null);
    const nextStatus = prod.status === "ARCHIVED" ? "ACTIVE" : "ARCHIVED";
    try {
      await apiFetch<AdminProductSummaryDto>(`/api/admin/products/${prod.id}`, {
        method: "PATCH",
        body: JSON.stringify({ status: nextStatus } satisfies UpdateAdminProductRequest),
      });
      setNotice({
        type: "success",
        text:
          nextStatus === "ARCHIVED"
            ? `Đã lưu trữ (ẩn) sản phẩm "${prod.name}".`
            : `Đã hiện lại sản phẩm "${prod.name}" (ACTIVE).`,
      });
      await Promise.all([loadProducts(), loadCategories()]);
    } catch (err) {
      setNotice({
        type: "error",
        text: err instanceof Error ? err.message : "Không thể cập nhật trạng thái sản phẩm.",
      });
    }
  };

  const openHardDeleteModal = (prod: AdminProductSummaryDto) => {
    setDeleteTargetProduct(prod);
    setDeleteProductError(null);
  };

  const handleConfirmHardDeleteProduct = async () => {
    if (!isAdmin || !deleteTargetProduct || isDeletingProduct) return;
    setIsDeletingProduct(true);
    setDeleteProductError(null);
    setNotice(null);
    try {
      await apiFetch<void>(`/api/admin/products/${deleteTargetProduct.id}`, {
        method: "DELETE",
      });
      const deletedName = deleteTargetProduct.name;
      setDeleteTargetProduct(null);
      setNotice({
        type: "success",
        text: `Đã xóa vĩnh viễn sản phẩm "${deletedName}" khỏi database và dọn file ảnh liên quan.`,
      });
      await Promise.all([loadProducts(), loadCategories()]);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Không thể xóa vĩnh viễn sản phẩm.";
      setDeleteProductError(msg);
      setNotice({
        type: "error",
        text: msg,
      });
    } finally {
      setIsDeletingProduct(false);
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

  const openEditVariantModal = (prod: AdminProductSummaryDto, variant: AdminVariantDto) => {
    setEditingVariant({
      productName: prod.name,
      basePrice: prod.basePrice,
      variant,
    });
    setEditVarSku(variant.sku);
    setEditVarCode(variant.variantCode);
    setEditVarName(variant.name);
    setEditVarStock(String(variant.stockQty));
    setEditVarPriceOverride(variant.priceOverride != null ? String(variant.priceOverride) : "");
    setEditVarSwatchPrimary(variant.swatchPrimary || "#232429");
    setEditVarIsActive(variant.isActive);
    setEditVarError(null);
  };

  const handleSaveVariantModal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin || !editingVariant || isSavingVariantModal) return;
    setIsSavingVariantModal(true);
    setEditVarError(null);
    setNotice(null);

    const trimmedPrice = editVarPriceOverride.trim();
    const parsedStock = Number(editVarStock);
    if (Number.isNaN(parsedStock) || parsedStock < 0) {
      setEditVarError("Tồn kho biến thể không hợp lệ.");
      setIsSavingVariantModal(false);
      return;
    }

    if (trimmedPrice && (Number.isNaN(Number(trimmedPrice)) || Number(trimmedPrice) < 0)) {
      setEditVarError("Giá riêng biến thể không hợp lệ.");
      setIsSavingVariantModal(false);
      return;
    }

    try {
      const req: UpdateAdminVariantRequest = {
        sku: editVarSku.trim(),
        variantCode: editVarCode.trim(),
        name: editVarName.trim(),
        stockQty: Math.trunc(parsedStock),
        priceOverride: trimmedPrice ? Number(trimmedPrice) : null,
        clearPriceOverride: trimmedPrice === "",
        swatchPrimary: editVarSwatchPrimary.trim(),
        isActive: editVarIsActive,
      };
      const updated = await apiFetch<AdminVariantDto>(
        `/api/admin/variants/${editingVariant.variant.id}`,
        {
          method: "PATCH",
          body: JSON.stringify(req),
        },
      );
      setVariantEdits((prev) => {
        const next = { ...prev };
        delete next[editingVariant.variant.id];
        return next;
      });
      setEditingVariant(null);
      setNotice({
        type: "success",
        text: `Đã cập nhật đầy đủ biến thể "${updated.name}" (${updated.sku}).`,
      });
      await loadProducts();
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Không thể cập nhật biến thể.";
      setEditVarError(msg);
      setNotice({ type: "error", text: msg });
    } finally {
      setIsSavingVariantModal(false);
    }
  };

  const handleQuickSaveVariant = async (variant: AdminVariantDto) => {
    if (!isAdmin) return;
    const draft = variantEdits[variant.id];
    if (!draft) return;

    const trimmedPrice = draft.priceOverride.trim();
    try {
      const req: UpdateAdminVariantRequest = {
        stockQty: Math.max(0, Number(draft.stockQty) || 0),
        priceOverride: trimmedPrice ? Number(trimmedPrice) : null,
        clearPriceOverride: trimmedPrice === "",
      };
      await apiFetch<AdminVariantDto>(`/api/admin/variants/${variant.id}`, {
        method: "PATCH",
        body: JSON.stringify(req),
      });
      setVariantEdits((prev) => {
        const next = { ...prev };
        delete next[variant.id];
        return next;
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

  const handleToggleVariantActive = async (variant: AdminVariantDto) => {
    if (!isAdmin) return;
    setNotice(null);
    const nextIsActive = !variant.isActive;
    try {
      const updated = await apiFetch<AdminVariantDto>(`/api/admin/variants/${variant.id}`, {
        method: "PATCH",
        body: JSON.stringify({ isActive: nextIsActive } satisfies UpdateAdminVariantRequest),
      });
      setNotice({
        type: "success",
        text: nextIsActive
          ? `Đã mở bán lại biến thể ${updated.sku} (tồn kho: ${updated.stockQty}).`
          : `Đã tạm ngưng bán biến thể ${updated.sku} (giữ nguyên tồn kho: ${updated.stockQty}).`,
      });
      await loadProducts();
    } catch (err) {
      setNotice({
        type: "error",
        text: err instanceof Error ? err.message : "Không thể đổi trạng thái biến thể.",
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

  const selectableCategories = useMemo(
    () =>
      categories.filter(
        (c) => c.isActive || (editingProduct && c.slug === editingProduct.categorySlug),
      ),
    [categories, editingProduct],
  );

  const previewImageUrl = useMemo(() => {
    const firstLine = prodImageUrlsText
      .split(/\r?\n/)
      .map((line) => line.trim())
      .find((line) => line.length > 0);
    if (
      firstLine &&
      (firstLine.startsWith("http://") ||
        firstLine.startsWith("https://") ||
        firstLine.startsWith("/"))
    ) {
      return firstLine;
    }
    return null;
  }, [prodImageUrlsText]);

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
          Sản phẩm &amp; Biến thể
        </button>
        <button
          type="button"
          data-testid="admin-tab-categories"
          onClick={() => setActiveTab("categories")}
          className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold transition ${
            activeTab === "categories"
              ? "bg-[#D84A2E] text-[#F4F1EB]"
              : "border border-white/15 bg-[#131317] text-[#9E9A91]"
          }`}
        >
          <Tag className="h-3.5 w-3.5" />
          <span>Danh mục ({categories.length})</span>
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
                      <div className="flex min-w-0 items-center gap-3">
                        <img
                          src={getFallbackProductImage(prod.slug, prod.primaryImageUrl)}
                          alt={prod.name}
                          className="h-12 w-14 shrink-0 rounded-xl border border-white/10 bg-[#0A0A0C] object-cover"
                        />
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-heading text-sm font-semibold">{prod.name}</span>
                            <span className="rounded border border-white/10 bg-white/5 px-2 py-0.5 text-[10px] text-[#C89B6E]">
                              {prod.categoryName}
                            </span>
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
                              data-testid={`admin-archive-product-${prod.slug}`}
                              onClick={() => void handleToggleArchiveProduct(prod)}
                              className={`inline-flex items-center gap-1 rounded-xl border px-3 py-1.5 text-xs ${
                                prod.status === "ARCHIVED"
                                  ? "border-emerald-400/35 text-emerald-300 hover:bg-emerald-500/15"
                                  : "border-amber-400/35 text-amber-200 hover:bg-amber-500/15"
                              }`}
                            >
                              {prod.status === "ARCHIVED" ? (
                                <>
                                  <RotateCcw className="h-3.5 w-3.5" />
                                  <span>Hiện lại</span>
                                </>
                              ) : (
                                <>
                                  <Archive className="h-3.5 w-3.5" />
                                  <span>Lưu trữ</span>
                                </>
                              )}
                            </button>
                            <button
                              type="button"
                              data-testid={`admin-delete-product-${prod.slug}`}
                              onClick={() => openHardDeleteModal(prod)}
                              className="inline-flex items-center gap-1 rounded-xl border border-red-500/45 bg-red-500/10 px-3 py-1.5 text-xs font-medium text-red-200 hover:bg-red-500/20"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              <span>Xóa vĩnh viễn</span>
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
                                <div className="flex min-w-0 items-center gap-2">
                                  <span
                                    className="h-3.5 w-3.5 shrink-0 rounded-full border border-white/25"
                                    style={{ backgroundColor: v.swatchPrimary || "#232429" }}
                                    title={v.swatchPrimary || "#232429"}
                                  />
                                  <div className="min-w-0">
                                    <span className="font-semibold">{v.name}</span>{" "}
                                    <span className="font-mono-tech text-[#9E9A91]">
                                      ({v.sku} · {v.variantCode})
                                    </span>
                                    {!v.isActive && (
                                      <span
                                        data-testid={`variant-inactive-badge-${v.id}`}
                                        className="ml-2 rounded bg-red-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-red-300"
                                      >
                                        Ngưng bán
                                      </span>
                                    )}
                                  </div>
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
                                        data-testid={`admin-edit-variant-${v.id}`}
                                        onClick={() => openEditVariantModal(prod, v)}
                                        className="inline-flex items-center gap-1 rounded-lg border border-white/15 px-2 py-1 text-[11px] text-[#F4F1EB] hover:border-[#D84A2E]"
                                      >
                                        <Edit3 className="h-3 w-3" />
                                        <span>Sửa</span>
                                      </button>
                                      <button
                                        type="button"
                                        data-testid={`admin-toggle-variant-${v.id}`}
                                        onClick={() => void handleToggleVariantActive(v)}
                                        className={
                                          v.isActive
                                            ? "rounded-lg border border-red-400/35 px-2 py-1 text-[11px] text-red-200 hover:bg-red-500/15"
                                            : "inline-flex items-center gap-1 rounded-lg border border-emerald-400/45 bg-emerald-500/15 px-2.5 py-1 text-[11px] font-semibold text-emerald-300 hover:bg-emerald-500/25"
                                        }
                                      >
                                        {v.isActive ? (
                                          <span>Ngưng</span>
                                        ) : (
                                          <>
                                            <RotateCcw className="h-3 w-3" />
                                            <span>Mở bán lại</span>
                                          </>
                                        )}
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

      {/* TAB 2: CATEGORIES */}
      {activeTab === "categories" && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/10 bg-[#131317] p-4">
            <p className="text-xs text-[#9E9A91]">
              Danh mục mới lưu trực tiếp vào bảng <code className="text-[#F4F1EB]">Categories</code>{" "}
              và tự động xuất hiện trên trang Sản phẩm &amp; Trợ lý AI mà không cần đổi cấu trúc DB.
            </p>
            {isAdmin && (
              <button
                type="button"
                data-testid="admin-create-category-btn"
                onClick={openCreateCategoryModal}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#D84A2E] px-4 py-2 text-xs font-semibold text-[#F4F1EB] hover:bg-[#EA5A3D]"
              >
                <FolderPlus className="h-3.5 w-3.5" />
                <span>Tạo danh mục mới</span>
              </button>
            )}
          </div>

          <div className="space-y-2.5">
            {categories.map((cat) => (
              <div
                key={cat.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/10 bg-[#131317] p-4 text-xs"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-heading text-sm font-semibold text-[#F4F1EB]">
                      {cat.name}
                    </span>
                    <span
                      className={`font-mono-tech rounded px-2 py-0.5 text-[10px] ${
                        cat.isActive
                          ? "bg-emerald-400/15 text-emerald-300"
                          : "bg-red-400/15 text-red-200"
                      }`}
                    >
                      {cat.isActive ? "ACTIVE" : "INACTIVE"}
                    </span>
                  </div>
                  <p className="font-mono-tech mt-1 text-[11px] text-[#9E9A91]">
                    slug: {cat.slug} · Thứ tự: {cat.sortOrder} · {cat.productCount} sản phẩm đang bán
                  </p>
                  {cat.description && (
                    <p className="mt-1 text-xs text-[#9E9A91]/90">{cat.description}</p>
                  )}
                </div>

                {isAdmin && (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => openEditCategoryModal(cat)}
                      className="inline-flex items-center gap-1 rounded-xl border border-white/15 px-3 py-1.5 text-xs hover:border-[#D84A2E]"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                      <span>Sửa</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleToggleCategoryActive(cat)}
                      className={`inline-flex items-center gap-1 rounded-xl border px-3 py-1.5 text-xs ${
                        cat.isActive
                          ? "border-red-400/35 text-red-200 hover:bg-red-500/15"
                          : "border-emerald-400/35 text-emerald-300 hover:bg-emerald-500/15"
                      }`}
                    >
                      {cat.isActive ? (
                        <>
                          <Archive className="h-3.5 w-3.5" />
                          <span>Ẩn</span>
                        </>
                      ) : (
                        <>
                          <RotateCcw className="h-3.5 w-3.5" />
                          <span>Hiện lại</span>
                        </>
                      )}
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 3: 3D CUSTOM COMPONENTS */}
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
              <option value="gearvn-k65-he">GEARVN K-65 Hall Effect</option>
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
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/75 p-4">
          <form
            onSubmit={(e) => void handleSaveProduct(e)}
            className="my-auto max-h-[92vh] w-full max-w-xl space-y-4 overflow-y-auto rounded-3xl border border-white/15 bg-[#131317] p-6"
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
                onChange={(e) => {
                  const val = e.target.value;
                  setProdName(val);
                  if (!editingProduct && !prodSlugTouched) {
                    setProdSlug(slugifyVi(val));
                  }
                }}
                placeholder="Tên sản phẩm * (vd: Găng tay Gaming)"
                className="rounded-xl border border-white/15 bg-[#0A0A0C] px-3 py-2 text-xs"
              />
              <input
                required
                disabled={Boolean(editingProduct)}
                value={prodSlug}
                onChange={(e) => {
                  setProdSlugTouched(true);
                  setProdSlug(e.target.value);
                }}
                placeholder="Slug (tự tạo: gang-tay-gaming)"
                className="rounded-xl border border-white/15 bg-[#0A0A0C] px-3 py-2 text-xs disabled:opacity-50"
              />
              <input
                required
                value={prodBrand}
                onChange={(e) => setProdBrand(e.target.value)}
                placeholder="Thương hiệu"
                className="rounded-xl border border-white/15 bg-[#0A0A0C] px-3 py-2 text-xs"
              />
              <div className="flex gap-1.5">
                <select
                  value={prodCategorySlug}
                  onChange={(e) => setProdCategorySlug(e.target.value)}
                  className="min-w-0 flex-1 rounded-xl border border-white/15 bg-[#0A0A0C] px-3 py-2 text-xs"
                >
                  {selectableCategories.map((cat) => (
                    <option key={cat.id} value={cat.slug}>
                      {cat.name}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  data-testid="quick-create-category-toggle"
                  onClick={() => {
                    setQuickCatOpen((prev) => !prev);
                    setQuickCatError(null);
                  }}
                  title="Tạo danh mục mới ngay tại đây"
                  className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-[#D84A2E]/50 bg-[#D84A2E]/15 px-2.5 py-2 text-[11px] font-semibold text-[#F4F1EB] hover:bg-[#D84A2E]/30"
                >
                  <FolderPlus className="h-3.5 w-3.5 text-[#EA5A3D]" />
                  <span>+ Mới</span>
                </button>
              </div>
              <input
                required
                type="number"
                min={0}
                value={prodBasePrice}
                onChange={(e) => setProdBasePrice(e.target.value)}
                placeholder="Giá cơ bản (VNĐ)"
                className="rounded-xl border border-white/15 bg-[#0A0A0C] px-3 py-2 text-xs"
              />
              <select
                value={prodModelType}
                onChange={(e) => {
                  const nextModel = e.target.value;
                  setProdModelType(nextModel);
                  if (nextModel === "NONE") {
                    setProdIsCustom3D(false);
                  }
                }}
                className="rounded-xl border border-white/15 bg-[#0A0A0C] px-3 py-2 text-xs"
              >
                <option value="NONE">NONE (Không dùng 3D)</option>
                <option value="KEYBOARD_75">KEYBOARD_75</option>
                <option value="KEYBOARD_65">KEYBOARD_65</option>
                <option value="HEADPHONE_ARC">HEADPHONE_ARC</option>
                <option value="MOUSE_PRO">MOUSE_PRO</option>
              </select>
            </div>

            {quickCatOpen && (
              <div className="space-y-2 rounded-2xl border border-[#D84A2E]/40 bg-[#0A0A0C] p-3">
                <div className="flex items-center justify-between">
                  <span className="font-mono-tech text-[11px] uppercase text-[#C89B6E]">
                    Tạo nhanh danh mục mới
                  </span>
                  <button
                    type="button"
                    onClick={() => setQuickCatOpen(false)}
                    className="text-xs text-[#9E9A91] hover:text-[#F4F1EB]"
                  >
                    Đóng
                  </button>
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <input
                    value={quickCatName}
                    onChange={(e) => setQuickCatName(e.target.value)}
                    placeholder="Tên danh mục (vd: Găng tay)"
                    className="rounded-xl border border-white/15 bg-[#131317] px-3 py-2 text-xs"
                  />
                  <input
                    value={quickCatDesc}
                    onChange={(e) => setQuickCatDesc(e.target.value)}
                    placeholder="Mô tả ngắn (không bắt buộc)"
                    className="rounded-xl border border-white/15 bg-[#131317] px-3 py-2 text-xs"
                  />
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono-tech text-[11px] text-[#9E9A91]">
                    Slug dự kiến: {slugifyVi(quickCatName) || "—"}
                  </span>
                  <button
                    type="button"
                    disabled={quickCatSaving}
                    onClick={() => void handleQuickCreateCategory()}
                    className="rounded-xl bg-[#D84A2E] px-3.5 py-1.5 text-xs font-semibold text-[#F4F1EB] hover:bg-[#EA5A3D] disabled:opacity-50"
                  >
                    {quickCatSaving ? "Đang tạo..." : "Tạo & Chọn danh mục"}
                  </button>
                </div>
                {quickCatError && <p className="text-[11px] text-red-300">{quickCatError}</p>}
              </div>
            )}

            <input
              value={prodShortDesc}
              onChange={(e) => setProdShortDesc(e.target.value)}
              placeholder="Mô tả ngắn"
              className="w-full rounded-xl border border-white/15 bg-[#0A0A0C] px-3 py-2 text-xs"
            />

            <div className="space-y-2">
              <label className="flex items-center gap-1.5 text-[11px] font-medium text-[#9E9A91]">
                <ImageIcon className="h-3.5 w-3.5 text-[#C89B6E]" />
                <span>URL ảnh sản phẩm (mỗi dòng 1 link https://... hoặc /images/...)</span>
              </label>
              <textarea
                rows={2}
                value={prodImageUrlsText}
                onChange={(e) => setProdImageUrlsText(e.target.value)}
                placeholder="https://... hoặc /images/products/..."
                className="w-full rounded-xl border border-white/15 bg-[#0A0A0C] px-3 py-2 text-xs text-[#F4F1EB]"
              />
              {previewImageUrl && (
                <div className="flex items-center gap-3 rounded-xl border border-white/10 bg-[#0A0A0C] p-2">
                  <img
                    src={previewImageUrl}
                    alt="Xem trước ảnh chính"
                    className="h-12 w-16 rounded-lg object-cover"
                  />
                  <span className="truncate font-mono-tech text-[11px] text-[#9E9A91]">
                    Ảnh chính: {previewImageUrl}
                  </span>
                </div>
              )}
            </div>

            {!editingProduct && (
              <div className="grid grid-cols-1 gap-3 rounded-2xl border border-white/10 bg-[#0A0A0C]/70 p-3 sm:grid-cols-2">
                <label className="space-y-1 text-[11px] text-[#9E9A91]">
                  <span>Tồn kho ban đầu (tạo sẵn biến thể bán ngay)</span>
                  <input
                    type="number"
                    min={0}
                    value={prodInitialStock}
                    onChange={(e) => setProdInitialStock(e.target.value)}
                    className="w-full rounded-xl border border-white/15 bg-[#131317] px-3 py-1.5 text-xs text-[#F4F1EB]"
                  />
                </label>
                <label className="space-y-1 text-[11px] text-[#9E9A91]">
                  <span>Tên phiên bản mặc định</span>
                  <input
                    value={prodInitialVariantName}
                    onChange={(e) => setProdInitialVariantName(e.target.value)}
                    placeholder="Tiêu chuẩn / Size M..."
                    className="w-full rounded-xl border border-white/15 bg-[#131317] px-3 py-1.5 text-xs text-[#F4F1EB]"
                  />
                </label>
              </div>
            )}

            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-4 text-xs">
                <label
                  className={`flex items-center gap-2 ${
                    prodModelType === "NONE" ? "cursor-not-allowed text-[#9E9A91]" : ""
                  }`}
                >
                  <input
                    type="checkbox"
                    disabled={prodModelType === "NONE"}
                    checked={prodModelType !== "NONE" && prodIsCustom3D}
                    onChange={(e) => setProdIsCustom3D(e.target.checked)}
                    className="disabled:cursor-not-allowed disabled:opacity-50"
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
              {prodModelType === "NONE" && (
                <p className="text-[11px] text-[#9E9A91]">
                  Chọn mô hình 3D hợp lệ (khác <span className="font-mono-tech">NONE</span>) để bật Studio 3D.
                </p>
              )}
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

      {/* Category Create / Edit Modal */}
      {categoryModalOpen && isAdmin && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <form
            onSubmit={(e) => void handleSaveCategory(e)}
            className="w-full max-w-md space-y-3 rounded-3xl border border-white/15 bg-[#131317] p-6"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-heading text-lg font-bold">
                {editingCategory ? "Cập nhật Danh mục" : "Tạo Danh mục mới"}
              </h2>
              <button type="button" onClick={() => setCategoryModalOpen(false)}>
                <X className="h-5 w-5 text-[#9E9A91]" />
              </button>
            </div>

            <input
              required
              value={catName}
              onChange={(e) => {
                const val = e.target.value;
                setCatName(val);
                if (!editingCategory && !catSlugTouched) {
                  setCatSlug(slugifyVi(val));
                }
              }}
              placeholder="Tên danh mục * (vd: Găng tay)"
              className="w-full rounded-xl border border-white/15 bg-[#0A0A0C] px-3 py-2 text-xs"
            />
            <input
              disabled={Boolean(editingCategory)}
              value={catSlug}
              onChange={(e) => {
                setCatSlugTouched(true);
                setCatSlug(e.target.value);
              }}
              placeholder="Slug (tự tạo: gang-tay)"
              className="w-full rounded-xl border border-white/15 bg-[#0A0A0C] px-3 py-2 text-xs disabled:opacity-50"
            />
            <input
              value={catDesc}
              onChange={(e) => setCatDesc(e.target.value)}
              placeholder="Mô tả ngắn (không bắt buộc)"
              className="w-full rounded-xl border border-white/15 bg-[#0A0A0C] px-3 py-2 text-xs"
            />
            <div className="flex items-center justify-between gap-3">
              <input
                type="number"
                value={catSortOrder}
                onChange={(e) => setCatSortOrder(e.target.value)}
                placeholder="Thứ tự (bỏ trống = tự tăng)"
                className="w-44 rounded-xl border border-white/15 bg-[#0A0A0C] px-3 py-2 text-xs"
              />
              <label className="flex items-center gap-2 text-xs">
                <input
                  type="checkbox"
                  checked={catIsActive}
                  onChange={(e) => setCatIsActive(e.target.checked)}
                />
                <span>Hiển thị công khai</span>
              </label>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setCategoryModalOpen(false)}
                className="rounded-xl border border-white/15 px-4 py-2 text-xs"
              >
                Hủy
              </button>
              <button
                type="submit"
                className="rounded-xl bg-[#D84A2E] px-5 py-2 text-xs font-semibold"
              >
                Lưu danh mục
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Hard Delete Product Confirmation Modal */}
      {deleteTargetProduct && isAdmin && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
          role="dialog"
          aria-modal="true"
          data-testid="hard-delete-product-modal"
        >
          <div className="w-full max-w-md space-y-4 rounded-3xl border border-red-500/35 bg-[#131317] p-6 text-[#F4F1EB] shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-red-500/20 text-red-300">
                  <AlertTriangle className="h-5 w-5" />
                </span>
                <div>
                  <h2 className="font-heading text-base font-bold text-red-200">
                    Xóa vĩnh viễn sản phẩm?
                  </h2>
                  <p className="font-mono-tech text-[11px] text-[#9E9A91]">
                    {deleteTargetProduct.slug}
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={isDeletingProduct}
                onClick={() => setDeleteTargetProduct(null)}
              >
                <X className="h-5 w-5 text-[#9E9A91]" />
              </button>
            </div>

            <div className="space-y-2 rounded-2xl border border-white/10 bg-[#0A0A0C] p-3.5 text-xs leading-relaxed text-[#F4F1EB]/90">
              <p>
                Bạn chuẩn bị xóa vĩnh viễn sản phẩm{" "}
                <strong className="text-white">{deleteTargetProduct.name}</strong> khỏi
                SQL Server Database.
              </p>
              <p className="text-[#9E9A91]">
                Thao tác này sẽ xóa sạch: biến thể, ảnh sản phẩm (gồm file ảnh cục bộ không
                dùng chung), cấu hình 3D, giỏ hàng, lịch thử và đánh giá liên quan.{" "}
                <strong className="text-red-300">Không thể hoàn tác.</strong>
              </p>
            </div>

            {deleteProductError && (
              <div
                role="alert"
                data-testid="hard-delete-product-error"
                className="space-y-2.5 rounded-2xl border border-red-400/40 bg-red-500/15 p-3.5 text-xs text-red-200"
              >
                <p>{deleteProductError}</p>
                {deleteTargetProduct.status !== "ARCHIVED" && (
                  <button
                    type="button"
                    data-testid="hard-delete-fallback-archive-btn"
                    onClick={async () => {
                      const target = deleteTargetProduct;
                      setDeleteTargetProduct(null);
                      await handleToggleArchiveProduct(target);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-amber-400/45 bg-amber-500/20 px-3 py-1.5 text-[11px] font-semibold text-amber-200 hover:bg-amber-500/30"
                  >
                    <Archive className="h-3.5 w-3.5" />
                    <span>Chuyển sang Lưu trữ (ẩn sản phẩm)</span>
                  </button>
                )}
              </div>
            )}

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                disabled={isDeletingProduct}
                onClick={() => setDeleteTargetProduct(null)}
                className="rounded-xl border border-white/15 px-4 py-2 text-xs text-[#F4F1EB] hover:border-white/30 disabled:opacity-50"
              >
                Hủy
              </button>
              <button
                type="button"
                data-testid="confirm-hard-delete-product-btn"
                disabled={isDeletingProduct}
                onClick={() => void handleConfirmHardDeleteProduct()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-red-600 px-4 py-2 text-xs font-semibold text-white hover:bg-red-500 disabled:opacity-60"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>
                  {isDeletingProduct ? "Đang xóa..." : "Xác nhận xóa vĩnh viễn"}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Variant Full Edit Modal */}
      {editingVariant && isAdmin && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
          role="dialog"
          aria-modal="true"
          data-testid="edit-variant-modal"
        >
          <form
            onSubmit={(e) => void handleSaveVariantModal(e)}
            className="w-full max-w-lg space-y-4 rounded-3xl border border-white/15 bg-[#131317] p-6 text-[#F4F1EB]"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="font-heading text-lg font-bold">Cập nhật Biến thể</h2>
                <p className="mt-0.5 text-xs text-[#9E9A91]">
                  {editingVariant.productName} · Giá gốc: {formatVnd(editingVariant.basePrice)}
                </p>
              </div>
              <button
                type="button"
                disabled={isSavingVariantModal}
                onClick={() => setEditingVariant(null)}
              >
                <X className="h-5 w-5 text-[#9E9A91]" />
              </button>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="space-y-1 text-[11px] text-[#9E9A91]">
                <span>SKU *</span>
                <input
                  required
                  maxLength={64}
                  data-testid="edit-variant-sku"
                  value={editVarSku}
                  onChange={(e) => setEditVarSku(e.target.value)}
                  placeholder="GVN-SKU-01"
                  className="font-mono-tech w-full rounded-xl border border-white/15 bg-[#0A0A0C] px-3 py-2 text-xs text-[#F4F1EB]"
                />
              </label>

              <label className="space-y-1 text-[11px] text-[#9E9A91]">
                <span>VariantCode *</span>
                <input
                  required
                  maxLength={64}
                  data-testid="edit-variant-code"
                  value={editVarCode}
                  onChange={(e) => setEditVarCode(e.target.value)}
                  placeholder="obsidian-black"
                  className="font-mono-tech w-full rounded-xl border border-white/15 bg-[#0A0A0C] px-3 py-2 text-xs text-[#F4F1EB]"
                />
              </label>

              <label className="space-y-1 text-[11px] text-[#9E9A91] sm:col-span-2">
                <span>Tên biến thể *</span>
                <input
                  required
                  maxLength={150}
                  data-testid="edit-variant-name"
                  value={editVarName}
                  onChange={(e) => setEditVarName(e.target.value)}
                  placeholder="Stealth Carbon / Đen nhám..."
                  className="w-full rounded-xl border border-white/15 bg-[#0A0A0C] px-3 py-2 text-xs text-[#F4F1EB]"
                />
              </label>

              <label className="space-y-1 text-[11px] text-[#9E9A91]">
                <span>Tồn kho *</span>
                <input
                  required
                  type="number"
                  min={0}
                  data-testid="edit-variant-stock"
                  value={editVarStock}
                  onChange={(e) => setEditVarStock(e.target.value)}
                  className="w-full rounded-xl border border-white/15 bg-[#0A0A0C] px-3 py-2 text-xs text-[#F4F1EB]"
                />
              </label>

              <label className="space-y-1 text-[11px] text-[#9E9A91]">
                <span>Giá riêng VNĐ (bỏ trống = dùng giá gốc)</span>
                <input
                  type="number"
                  min={0}
                  data-testid="edit-variant-price"
                  value={editVarPriceOverride}
                  onChange={(e) => setEditVarPriceOverride(e.target.value)}
                  placeholder={String(editingVariant.basePrice)}
                  className="w-full rounded-xl border border-white/15 bg-[#0A0A0C] px-3 py-2 text-xs text-[#F4F1EB]"
                />
              </label>

              <label className="space-y-1 text-[11px] text-[#9E9A91]">
                <span>Màu hiển thị (#Hex)</span>
                <div className="flex items-center gap-2">
                  <span
                    className="h-8 w-8 shrink-0 rounded-lg border border-white/20"
                    style={{ backgroundColor: editVarSwatchPrimary || "#232429" }}
                  />
                  <input
                    maxLength={20}
                    data-testid="edit-variant-swatch"
                    value={editVarSwatchPrimary}
                    onChange={(e) => setEditVarSwatchPrimary(e.target.value)}
                    placeholder="#232429"
                    className="font-mono-tech w-full rounded-xl border border-white/15 bg-[#0A0A0C] px-3 py-2 text-xs text-[#F4F1EB]"
                  />
                </div>
              </label>

              <div className="flex items-end pb-1">
                <label className="flex items-center gap-2 text-xs text-[#F4F1EB]">
                  <input
                    type="checkbox"
                    data-testid="edit-variant-active"
                    checked={editVarIsActive}
                    onChange={(e) => setEditVarIsActive(e.target.checked)}
                  />
                  <span>Đang mở bán</span>
                </label>
              </div>
            </div>

            {editVarError && (
              <p
                role="alert"
                data-testid="edit-variant-error"
                className="rounded-xl border border-red-400/40 bg-red-500/15 px-3 py-2 text-xs text-red-200"
              >
                {editVarError}
              </p>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={isSavingVariantModal}
                onClick={() => setEditingVariant(null)}
                className="rounded-xl border border-white/15 px-4 py-2 text-xs"
              >
                Hủy
              </button>
              <button
                type="submit"
                data-testid="save-variant-modal-btn"
                disabled={isSavingVariantModal}
                className="rounded-xl bg-[#D84A2E] px-5 py-2 text-xs font-semibold text-[#F4F1EB] hover:bg-[#EA5A3D] disabled:opacity-60"
              >
                {isSavingVariantModal ? "Đang lưu..." : "Lưu biến thể"}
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
