export type RoleName = "CUSTOMER" | "STAFF" | "ADMIN";

export interface AddressDto {
  id: string;
  receiverName: string;
  phone: string;
  provinceCity: string;
  district: string;
  ward: string;
  streetDetail: string;
  isDefault: boolean;
  createdAt: string;
}

export interface UserProfileDto {
  id: string;
  email: string;
  fullName: string;
  phone?: string | null;
  role: RoleName;
  avatarUrl?: string | null;
  hasPassword: boolean;
  isGoogleLinked: boolean;
  createdAt: string;
  addresses: AddressDto[];
}

export interface AuthResponse {
  accessToken: string;
  expiresAtUtc: string;
  user: UserProfileDto;
}

export interface CategoryDto {
  id: string;
  name: string;
  slug: string;
  parentId?: string | null;
  description?: string | null;
  specSchemaJson?: string | null;
  sortOrder: number;
  productCount: number;
}

export interface ProductVariantSwatchDto {
  id: string;
  variantCode: string;
  name: string;
  swatchPrimary?: string | null;
  swatchAccent?: string | null;
  effectivePrice: number;
  stockQty: number;
}

export interface ProductSummaryDto {
  id: string;
  name: string;
  slug: string;
  brand: string;
  categorySlug: string;
  categoryName: string;
  basePrice: number;
  shortDesc?: string | null;
  specsJson?: string | null;
  isCustomizable3D: boolean;
  isExperienceable: boolean;
  model3DType: string;
  model3DUrl?: string | null;
  primaryImageUrl?: string | null;
  imageUrls?: string[];
  totalStockQty: number;
  averageRating: number;
  reviewCount: number;
  variants: ProductVariantSwatchDto[];
}

export interface ProductVariantDetailDto {
  id: string;
  sku: string;
  variantCode: string;
  name: string;
  swatchPrimary?: string | null;
  swatchAccent?: string | null;
  pbrConfigJson?: string | null;
  effectivePrice: number;
  stockQty: number;
}

export interface ProductImageDto {
  id: string;
  variantId?: string | null;
  url: string;
  altText?: string | null;
  sortOrder: number;
  isPrimary: boolean;
}

export interface ProductReviewDto {
  id: string;
  authorName: string;
  rating: number;
  comment?: string | null;
  isVerifiedPurchase: boolean;
  createdAt: string;
}

export interface ProductDetailDto {
  id: string;
  name: string;
  slug: string;
  brand: string;
  categorySlug: string;
  categoryName: string;
  basePrice: number;
  shortDesc?: string | null;
  descriptionMd?: string | null;
  specsJson?: string | null;
  isCustomizable3D: boolean;
  isExperienceable: boolean;
  model3DType: string;
  model3DUrl?: string | null;
  averageRating: number;
  reviewCount: number;
  variants: ProductVariantDetailDto[];
  images: ProductImageDto[];
  reviews: ProductReviewDto[];
}

export interface PagedResult<T> {
  items: T[];
  page: number;
  pageSize: number;
  totalItems: number;
  totalPages: number;
}

export interface CustomBuildComponentSummaryDto {
  groupKey: string;
  groupLabel: string;
  componentCode: string;
  componentName: string;
  priceDelta: number;
}

export interface CartItemDto {
  id: string;
  productId: string;
  productName: string;
  productSlug: string;
  itemType: "STANDARD" | "CUSTOM_3D" | string;
  variantId?: string | null;
  variantName?: string | null;
  skuOrBuildCode: string;
  savedConfigId?: string | null;
  shareCode?: string | null;
  customSnapshotJson?: string | null;
  engravingText?: string | null;
  customComponents?: CustomBuildComponentSummaryDto[];
  previewImageUrl?: string | null;
  unitPrice: number;
  quantity: number;
  lineTotal: number;
  availableStock: number;
}

export interface CartDto {
  id?: string | null;
  sessionToken?: string | null;
  items: CartItemDto[];
  totalQuantity: number;
  subtotal: number;
  updatedAt: string;
}

export interface VoucherValidationDto {
  isValid: boolean;
  code: string;
  discountAmount: number;
  message: string;
  discountType?: string | null;
  minOrderValue?: number | null;
  maxDiscount?: number | null;
}

export interface ShippingAddressDto {
  receiverName: string;
  phone: string;
  provinceCity: string;
  district: string;
  ward: string;
  streetDetail: string;
}

export interface OrderItemDto {
  id: string;
  productId: string;
  productSlug?: string | null;
  itemType: "STANDARD" | "CUSTOM_3D" | string;
  productNameSnapshot: string;
  skuOrBuildCode: string;
  configSnapshotJson?: string | null;
  engravingText?: string | null;
  customComponents?: CustomBuildComponentSummaryDto[];
  previewImageUrl?: string | null;
  unitPriceSnapshot: number;
  quantity: number;
  lineTotal: number;
}

export interface SepayQrInfoDto {
  bankCode: string;
  accountNumber: string;
  accountName: string;
  amount: number;
  transferContent: string;
  qrImageUrl: string;
  isSandbox?: boolean;
}

export interface SepayWebhookResultDto {
  success: boolean;
  status: string;
  alreadyProcessed: boolean;
  orderCode?: string | null;
  message?: string | null;
  externalTxId?: string | null;
  referenceCode?: string | null;
  isSandbox?: boolean;
}

export interface OrderDto {
  id: string;
  orderCode: string;
  userId?: string | null;
  guestEmail?: string | null;
  shippingAddress: ShippingAddressDto;
  subtotal: number;
  discountAmount: number;
  shippingFee: number;
  totalAmount: number;
  paymentMethod: "COD" | "SEPAY_VIETQR" | string;
  paymentStatus: string;
  orderStatus: string;
  sepayTransactionId?: string | null;
  paidAt?: string | null;
  note?: string | null;
  createdAt: string;
  items: OrderItemDto[];
  sepayQr?: SepayQrInfoDto | null;
}

export interface CreateAddressRequest {
  receiverName: string;
  phone: string;
  provinceCity: string;
  district: string;
  ward: string;
  streetDetail: string;
  isDefault: boolean;
}

export type UpdateAddressRequest = CreateAddressRequest;

export interface CreateOrderItemRequest {
  variantId?: string | null;
  savedConfigId?: string | null;
  shareCode?: string | null;
  quantity: number;
}

export interface CreateOrderRequest {
  shippingAddress: ShippingAddressDto;
  guestEmail?: string | null;
  paymentMethod: "COD" | "SEPAY_VIETQR" | string;
  voucherCode?: string | null;
  note?: string | null;
  sessionToken?: string | null;
  items?: CreateOrderItemRequest[] | null;
}

export interface OrderPaymentStatusDto {
  orderCode: string;
  paymentMethod: string;
  paymentStatus: string;
  orderStatus: string;
  totalAmount: number;
  paidAt?: string | null;
}

export interface CustomComponentOptionDto {
  id: string;
  code: string;
  name: string;
  priceDelta: number;
  stockQty: number;
  swatchHex?: string | null;
  pbrMaterialJson?: string | null;
  soundProfile?: string | null;
  compatibilityRulesJson?: string | null;
}

export interface CustomComponentGroupDto {
  id: string;
  groupKey: string;
  label: string;
  selectionType: "SINGLE" | "MULTI" | "TEXT_INPUT" | string;
  isRequired: boolean;
  sortOrder: number;
  options: CustomComponentOptionDto[];
}

export interface CustomizerCatalogDto {
  productId: string;
  productSlug: string;
  productName: string;
  basePrice: number;
  model3DType: "KEYBOARD_75" | "HEADPHONE_ARC" | "MOUSE_PRO" | string;
  model3DUrl?: string | null;
  groups: CustomComponentGroupDto[];
}

export interface CalculatePriceRequest {
  productSlug: string;
  selectedComponentCodes: string[];
  engravingText?: string | null;
}

export interface SaveConfigurationRequest {
  productSlug: string;
  selectedComponentCodes: string[];
  engravingText?: string | null;
  previewImageUrl?: string | null;
}

export interface BomLineDto {
  groupKey: string;
  groupLabel: string;
  componentCode: string;
  componentName: string;
  priceDelta: number;
  stockQty: number;
  soundProfile?: string | null;
}

export interface CalculatePriceResponse {
  productSlug: string;
  basePrice: number;
  componentsTotal: number;
  totalPrice: number;
  isValid: boolean;
  isInStock: boolean;
  maxBuildableQty: number;
  soundProfileSummary?: string | null;
  bomItems: BomLineDto[];
  compatibilityErrors: string[];
  outOfStockCodes: string[];
  warnings: string[];
}

export interface SavedConfigurationDto {
  id: string;
  shareCode: string;
  productId: string;
  productSlug: string;
  productName: string;
  model3DType: string;
  selectedComponentCodes: string[];
  selectedComponentsJson: string;
  engravingText?: string | null;
  computedPrice: number;
  previewImageUrl?: string | null;
  createdAt: string;
  pricing: CalculatePriceResponse;
}

export interface BookingItemDto {
  id: string;
  productId: string;
  productSlug: string;
  productName: string;
  variantId?: string | null;
  variantName?: string | null;
  savedConfigId?: string | null;
  shareCode?: string | null;
  preparedChecked: boolean;
}

export interface BookingDto {
  id: string;
  bookingCode: string;
  userId?: string | null;
  showroomId: string;
  showroomName: string;
  showroomAddress: string;
  stationId: string;
  stationName: string;
  bookingDate: string;
  timeSlot: string;
  guestName: string;
  guestPhone: string;
  guestEmail?: string | null;
  setupNotes?: string | null;
  status: string;
  qrToken: string;
  createdAt: string;
  items: BookingItemDto[];
}

export interface ExperienceStationDto {
  id: string;
  name: string;
  stationType: string;
  maxConcurrentGuests: number;
}

export interface ShowroomDto {
  id: string;
  name: string;
  slug: string;
  address: string;
  city: string;
  openTime: string;
  closeTime: string;
  slotDurationMin: number;
  stations: ExperienceStationDto[];
}

export interface SlotAvailabilityDto {
  timeSlot: string;
  bookedCount: number;
  availableSpots: number;
  isBlocked: boolean;
  blockReason?: string | null;
  status: "AVAILABLE" | "LIMITED" | "FULL" | "BLOCKED" | string;
}

export interface StationAvailabilityResponse {
  showroomId: string;
  stationId: string;
  stationName: string;
  bookingDate: string;
  maxConcurrentGuests: number;
  slots: SlotAvailabilityDto[];
}

export interface CreateBookingItemRequest {
  productId?: string | null;
  productSlug?: string | null;
  variantId?: string | null;
  savedConfigId?: string | null;
  shareCode?: string | null;
}

export interface CreateBookingRequest {
  showroomId: string;
  stationId: string;
  bookingDate: string;
  timeSlot: string;
  guestName: string;
  guestPhone: string;
  guestEmail?: string | null;
  setupNotes?: string | null;
  items: CreateBookingItemRequest[];
}

export interface RescheduleBookingRequest {
  stationId?: string | null;
  bookingDate: string;
  timeSlot: string;
  guestPhone?: string | null;
  guestEmail?: string | null;
}

export interface CancelBookingRequest {
  guestPhone?: string | null;
  guestEmail?: string | null;
  reason?: string | null;
}

export interface GearRecommendRequest {
  gameGenres: string[];
  gripStyle?: string | null;
  soundPreference?: string | null;
  budgetVnd: number;
  categorySlug?: string | null;
}

export interface RecommendedProductDto {
  slug: string;
  matchScore: number;
  reason: string;
}

export interface SuggestedCustomBuildDto {
  productSlug: string;
  componentCodes: string[];
}

export interface GearRecommendResponse {
  source: string;
  summaryReason: string;
  recommendedProducts: RecommendedProductDto[];
  suggestedCustomBuild?: SuggestedCustomBuildDto | null;
}

// ============================================================================
// Admin & Staff Portal DTOs (Phase 5B)
// ============================================================================

export interface LowStockAlertDto {
  type: "VARIANT" | "CUSTOM_COMPONENT" | string;
  code: string;
  name: string;
  productName: string;
  stockQty: number;
}

export interface DailyRevenuePointDto {
  date: string;
  revenueVnd: number;
  orderCount: number;
}

export interface TopCustomComponentDto {
  code: string;
  name: string;
  timesUsed: number;
  stockQty: number;
}

export interface AdminAnalyticsOverviewDto {
  todayRevenueVnd: number;
  monthRevenueVnd: number;
  totalOrders: number;
  standardOrdersCount: number;
  custom3dOrdersCount: number;
  todayBookingsCount: number;
  lowStockAlerts: LowStockAlertDto[];
  dailyRevenue30Days: DailyRevenuePointDto[];
  topCustomComponents: TopCustomComponentDto[];
}

export interface AdminVariantDto {
  id: string;
  productId: string;
  sku: string;
  variantCode: string;
  name: string;
  swatchPrimary?: string | null;
  swatchAccent?: string | null;
  pbrConfigJson?: string | null;
  priceOverride?: number | null;
  effectivePrice: number;
  stockQty: number;
  isActive: boolean;
}

export interface AdminCategoryDto {
  id: string;
  name: string;
  slug: string;
  parentId?: string | null;
  description?: string | null;
  specSchemaJson?: string | null;
  sortOrder: number;
  isActive: boolean;
  productCount: number;
}

export interface CreateAdminCategoryRequest {
  name: string;
  slug?: string | null;
  parentId?: string | null;
  description?: string | null;
  specSchemaJson?: string | null;
  sortOrder?: number | null;
  isActive?: boolean;
}

export interface UpdateAdminCategoryRequest {
  name?: string | null;
  description?: string | null;
  specSchemaJson?: string | null;
  sortOrder?: number | null;
  isActive?: boolean | null;
}

export interface AdminProductSummaryDto {
  id: string;
  name: string;
  slug: string;
  brand: string;
  categoryId: string;
  categorySlug: string;
  categoryName: string;
  basePrice: number;
  shortDesc?: string | null;
  descriptionMd?: string | null;
  specsJson?: string | null;
  isCustomizable3D: boolean;
  isExperienceable: boolean;
  model3DType: string;
  model3DUrl?: string | null;
  status: string;
  primaryImageUrl?: string | null;
  imageUrls?: string[];
  totalStockQty: number;
  createdAt: string;
  variants: AdminVariantDto[];
}

export interface CreateAdminProductRequest {
  categoryId?: string | null;
  categorySlug?: string | null;
  name: string;
  slug: string;
  brand: string;
  basePrice: number;
  shortDesc?: string | null;
  descriptionMd?: string | null;
  specsJson?: string | null;
  isCustomizable3D: boolean;
  isExperienceable: boolean;
  model3DType: string;
  model3DUrl?: string | null;
  status: string;
  imageUrls?: string[] | null;
  initialStockQty?: number | null;
  initialVariantName?: string | null;
  initialSku?: string | null;
}

export interface UpdateAdminProductRequest {
  categoryId?: string | null;
  categorySlug?: string | null;
  name?: string | null;
  brand?: string | null;
  basePrice?: number | null;
  shortDesc?: string | null;
  descriptionMd?: string | null;
  specsJson?: string | null;
  isCustomizable3D?: boolean | null;
  isExperienceable?: boolean | null;
  model3DType?: string | null;
  model3DUrl?: string | null;
  status?: string | null;
  imageUrls?: string[] | null;
}

export interface CreateAdminVariantRequest {
  sku: string;
  variantCode: string;
  name: string;
  swatchPrimary?: string | null;
  swatchAccent?: string | null;
  pbrConfigJson?: string | null;
  priceOverride?: number | null;
  stockQty: number;
  isActive: boolean;
}

export interface UpdateAdminVariantRequest {
  sku?: string | null;
  variantCode?: string | null;
  name?: string | null;
  swatchPrimary?: string | null;
  swatchAccent?: string | null;
  pbrConfigJson?: string | null;
  priceOverride?: number | null;
  clearPriceOverride?: boolean;
  stockQty?: number | null;
  isActive?: boolean | null;
}

export interface AdminCustomComponentDto {
  id: string;
  groupId: string;
  groupKey: string;
  groupLabel: string;
  productId: string;
  productSlug: string;
  productName: string;
  code: string;
  name: string;
  priceDelta: number;
  stockQty: number;
  swatchHex?: string | null;
  pbrMaterialJson?: string | null;
  soundProfile?: string | null;
  compatibilityRulesJson?: string | null;
  isActive: boolean;
}

export interface CreateAdminCustomComponentRequest {
  groupId: string;
  code: string;
  name: string;
  priceDelta: number;
  stockQty: number;
  swatchHex?: string | null;
  pbrMaterialJson?: string | null;
  soundProfile?: string | null;
  compatibilityRulesJson?: string | null;
  isActive: boolean;
}

export interface UpdateAdminCustomComponentRequest {
  name?: string | null;
  priceDelta?: number | null;
  stockQty?: number | null;
  swatchHex?: string | null;
  pbrMaterialJson?: string | null;
  soundProfile?: string | null;
  compatibilityRulesJson?: string | null;
  isActive?: boolean | null;
}

export interface AdminOrderStatusHistoryDto {
  id: string;
  fromStatus?: string | null;
  toStatus: string;
  changedBy?: string | null;
  note?: string | null;
  createdAt: string;
}

export interface AdminPaymentTransactionDto {
  id: string;
  gateway: string;
  externalTxId: string;
  transferAmount: number;
  content?: string | null;
  referenceCode?: string | null;
  createdAt: string;
}

export interface AdminOrderDetailDto {
  id: string;
  orderCode: string;
  userId?: string | null;
  customerName?: string | null;
  guestEmail?: string | null;
  shippingAddress: ShippingAddressDto;
  subtotal: number;
  discountAmount: number;
  shippingFee: number;
  totalAmount: number;
  paymentMethod: string;
  paymentStatus: string;
  orderStatus: string;
  sepayTransactionId?: string | null;
  paidAt?: string | null;
  note?: string | null;
  createdAt: string;
  items: OrderItemDto[];
  statusHistories: AdminOrderStatusHistoryDto[];
  paymentTransactions: AdminPaymentTransactionDto[];
}

export interface UpdateOrderStatusRequest {
  toStatus: string;
  note?: string | null;
}

export interface UpdateBookingStatusRequest {
  status: string;
  note?: string | null;
}

export interface CheckInQrRequest {
  qrToken?: string | null;
  bookingCode?: string | null;
}

export interface UpdateBookingItemPreparedRequest {
  preparedChecked: boolean;
}

export interface CreateBlockedSlotRequest {
  blockedDate: string;
  timeSlot: string;
  reason?: string | null;
}

export interface BlockedSlotDto {
  id: string;
  stationId: string;
  stationName: string;
  blockedDate: string;
  timeSlot: string;
  reason?: string | null;
}
