/**
 * CampusHub 后端 API 客户端（对齐 openapi.yaml / 迭代三切片三）
 *
 * 仅通过 /api/v1 访问后端；开发环境由 vite.config.ts 代理到 http://localhost:8080。
 * 所有成功响应统一解包 ApiResponse.data；失败响应解析 ErrorResponse 并抛出 ApiError。
 */

export const API_BASE = import.meta.env.VITE_API_BASE_URL || "/api/v1";

const TOKEN_KEY = "campushub-token";

export class ApiError extends Error {
  status: number;
  code?: string;
  details?: unknown;

  constructor(status: number, code?: string, message?: string, details?: unknown) {
    super(message || code || `HTTP ${status}`);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export const getToken = (): string | null => {
  try {
    return window.localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
};

export const setToken = (token: string | null) => {
  try {
    if (token) window.localStorage.setItem(TOKEN_KEY, token);
    else window.localStorage.removeItem(TOKEN_KEY);
  } catch {
    // 浏览器存储不可用时仅保留内存态。
  }
};

export const newIdempotencyKey = (): string => {
  const cryptoObj = window.crypto as Crypto | undefined;
  if (cryptoObj?.randomUUID) return cryptoObj.randomUUID();
  return `idem-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
};

type RequestOptions = {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  body?: unknown;
  idempotencyKey?: string;
  timeoutMs?: number;
};

async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const controller = new AbortController();
  const timeout = options.timeoutMs ? window.setTimeout(() => controller.abort(), options.timeoutMs) : null;
  const headers: Record<string, string> = {};
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  if (options.body !== undefined) headers["Content-Type"] = "application/json";
  if (options.idempotencyKey) headers["Idempotency-Key"] = options.idempotencyKey;

  try {
    const response = await fetch(`${API_BASE}${path}`, {
      method: options.method ?? "GET",
      headers,
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      signal: controller.signal,
    });

    if (response.status === 204) return undefined as T;

    const payload = await response.json().catch(() => null);
    if (!response.ok) {
      throw new ApiError(response.status, payload?.code, payload?.message, payload?.details ?? payload);
    }
    return (payload?.data ?? payload) as T;
  } finally {
    if (timeout) window.clearTimeout(timeout);
  }
}

// ---------------------------------------------------------------------------
// 通用类型
// ---------------------------------------------------------------------------

export type DecimalString = string;
export type InstantString = string;

export type ApiPage<T> = {
  page: number;
  size: number;
  total: number;
  items: T[];
};

export type UserProfile = {
  id: number;
  nickname: string;
  avatarUrl?: string | null;
  itemsInSaleCount?: number;
  ratingAverage?: string | null;
  ratingCount?: number;
  createdAt?: InstantString;
};

export type TradeZone = {
  id: number;
  code: string;
  name: string;
  zoneType: string;
  parentZoneId?: number | null;
  sortOrder?: number;
  active?: boolean;
};

export type PickupPoint = {
  id: number;
  code: string;
  name: string;
  pointType: string;
  tradeZoneId: number;
  description?: string;
  sortOrder?: number;
};

export type Category = { id: number; code: string; name: string; sortOrder?: number };
export type ItemCondition = { id: number; code: string; name: string; sortOrder?: number };

export type CurrentUser = {
  id: number;
  username: string;
  email?: string | null;
  nickname: string;
  avatarUrl?: string | null;
  role: "USER" | "ADMIN";
  status: "ACTIVE" | "RESTRICTED" | "BANNED";
  restrictedUntil?: InstantString | null;
  tradeZones?: TradeZone[];
  version?: number;
  createdAt?: InstantString;
};

export type AuthTokenResponse = {
  accessToken: string;
  tokenType: string;
  expiresIn: number;
  expiresAt: InstantString;
  refreshToken?: string | null;
  user: UserProfile;
};

export type ItemStatus = "DRAFT" | "IN_SALE" | "RESERVED" | "SWAPPING" | "SOLD" | "OFF_SHELF" | "BANNED";
export type SwapPreference = "ACCEPTING" | "NOT_ACCEPTING";

export type ItemSummary = {
  id: number;
  title: string;
  coverImageUrl?: string | null;
  estimatedPrice: DecimalString;
  currency?: string;
  status: ItemStatus;
  swapPreference: SwapPreference;
  categoryId: number;
  categoryName: string;
  conditionId: number;
  conditionName: string;
  tradeZoneId: number;
  tradeZoneName: string;
  sellerId: number;
  sellerNickname: string;
  publishedAt: InstantString;
};

export type ItemDetail = {
  id: number;
  title: string;
  description?: string | null;
  estimatedPrice: DecimalString;
  currency?: string;
  priceDisclaimer?: string | null;
  status: ItemStatus;
  swapPreference: SwapPreference;
  swapDisplayStatus?: string;
  category: Category;
  condition: ItemCondition;
  tradeZone: TradeZone;
  images?: { id: number; imageUrl: string; sortOrder?: number }[];
  seller: UserProfile;
  bannedReason?: string | null;
  version?: number;
  publishedAt: InstantString;
  updatedAt?: InstantString;
};

export type CartItem = {
  id: number;
  itemId: number;
  quantity: number;
  item: ItemSummary;
  purchasable: boolean;
  unavailableReason?: string | null;
  addedAt?: InstantString;
};

export type CartGroup = {
  seller: UserProfile;
  items: CartItem[];
  groupTotal: DecimalString;
  purchasableCount: number;
};

export type CartView = {
  groups: CartGroup[];
  totalItems: number;
  totalAmount: DecimalString;
  priceDisclaimer?: string;
};

export type OrderStatus = "PENDING_PAYMENT" | "PAID" | "DELIVERED" | "COMPLETED" | "CANCELLED" | "TIMEOUT_CANCELLED";
export type OrderCancelReason = "BUYER_CANCELLED" | "PAYMENT_TIMEOUT" | "ADMIN_TAKEDOWN";
export type ReviewStatus = "OPEN" | "BUYER_REVIEWED" | "SELLER_REVIEWED" | "BOTH_REVIEWED" | "WINDOW_CLOSED";

export type OrderItemDto = {
  id: number;
  itemId: number;
  titleSnapshot: string;
  priceSnapshot: DecimalString;
  conditionSnapshot?: string | null;
  coverImageUrl?: string | null;
};

export type OrderSummary = {
  id: number;
  orderNo: string;
  status: OrderStatus;
  role: "BUYER" | "SELLER";
  estimatedTotal: DecimalString;
  itemCount: number;
  coverImageUrl?: string | null;
  counterparty: UserProfile;
  tradeZoneId: number;
  pickupPointName?: string | null;
  expiresAt?: InstantString | null;
  remainingSeconds?: number | null;
  createdAt: InstantString;
};

export type OrderDetail = {
  id: number;
  orderNo: string;
  status: OrderStatus;
  role: "BUYER" | "SELLER";
  estimatedTotal: DecimalString;
  priceDisclaimer?: string | null;
  items: OrderItemDto[];
  buyer: UserProfile;
  seller: UserProfile;
  tradeZone: TradeZone;
  pickupPoint?: PickupPoint | null;
  expiresAt?: InstantString | null;
  remainingSeconds?: number | null;
  paidAt?: InstantString | null;
  deliveredAt?: InstantString | null;
  completedAt?: InstantString | null;
  cancelledAt?: InstantString | null;
  cancelReason?: OrderCancelReason | null;
  cancelNote?: string | null;
  reviewStatus?: ReviewStatus;
  reviewDeadline?: InstantString | null;
  canReview?: boolean;
  version?: number;
  createdAt: InstantString;
};

export type SubmitOrderResponse = { orders: OrderDetail[]; split: boolean; orderCount: number };
export type PaymentResult = {
  orderId: number;
  orderNo: string;
  status: OrderStatus;
  amount: DecimalString;
  channel: string;
  paidAt?: InstantString;
  mockNotice?: string;
};

export type SwapBundleStatus = "DRAFT" | "PACKED" | "IN_SWAP" | "OCCUPIED" | "RELEASED" | "COMPLETED";
export type SwapProposalStatus = "PENDING" | "ACCEPTED" | "REJECTED" | "COUNTERED" | "EXPIRED" | "CANCELLED" | "COMPLETED";
export type SwapCodeStatus = "ISSUED" | "VERIFIED" | "EXPIRED";

export type SwapBundleItemDto = {
  id: number;
  itemId: number;
  item: ItemSummary;
  itemStatus: string;
  priceSnapshot: DecimalString;
  releasedAt?: InstantString | null;
  releaseReason?: string | null;
};

export type SwapBundleDetail = {
  id: number;
  title: string;
  owner: UserProfile;
  status: SwapBundleStatus;
  estimatedTotal: DecimalString;
  priceDisclaimer?: string | null;
  tradeZone: TradeZone;
  items: SwapBundleItemDto[];
  editable: boolean;
  version: number;
  createdAt: InstantString;
  updatedAt: InstantString;
};

export type SwapBundleSummary = {
  id: number;
  title: string;
  status: SwapBundleStatus;
  estimatedTotal: DecimalString;
  itemCount: number;
  tradeZoneId: number;
  packedAt?: InstantString | null;
  createdAt: InstantString;
};

export type SwapProposalItemDto = {
  id: number;
  itemId: number;
  titleSnapshot: string;
  priceSnapshot: DecimalString;
  item?: ItemSummary | null;
};

export type SwapCode = {
  id: number;
  code: string;
  status: SwapCodeStatus;
  verifiedAt?: InstantString | null;
  verifiedBy?: number | null;
  expiresAt?: InstantString | null;
  notice?: string;
};

export type SwapProposalDetail = {
  id: number;
  proposalNo: string;
  status: SwapProposalStatus;
  role: "PROPOSER" | "TARGET";
  proposer: UserProfile;
  target: UserProfile;
  offerBundle: SwapBundleDetail;
  wantItems: SwapProposalItemDto[];
  offerTotal: DecimalString;
  wantTotal: DecimalString;
  priceDisclaimer?: string | null;
  message?: string | null;
  tradeZone: TradeZone;
  counterDepth: number;
  parentProposalId?: number | null;
  canCounter: boolean;
  canAccept: boolean;
  canReject: boolean;
  canCancel: boolean;
  terminationReason?: string | null;
  expiresAt?: InstantString | null;
  remainingSeconds?: number | null;
  acceptedAt?: InstantString | null;
  swapCode?: SwapCode | null;
  proposerConfirmedAt?: InstantString | null;
  targetConfirmedAt?: InstantString | null;
  myConfirmed?: boolean;
  version: number;
  createdAt: InstantString;
  updatedAt?: InstantString;
  completedAt?: InstantString | null;
};

export type SwapProposalSummary = {
  id: number;
  proposalNo: string;
  status: SwapProposalStatus;
  role: "PROPOSER" | "TARGET";
  counterparty: UserProfile;
  offerTotal: DecimalString;
  wantTotal: DecimalString;
  offerItemCount: number;
  wantItemCount: number;
  counterDepth: number;
  expiresAt?: InstantString | null;
  remainingSeconds?: number | null;
  createdAt: InstantString;
};

export type ReviewDto = {
  id: number;
  orderId?: number | null;
  swapProposalId?: number | null;
  reviewer: UserProfile;
  reviewee: UserProfile;
  reviewerRole: "BUYER" | "SELLER";
  rating: number;
  content?: string | null;
  createdAt: InstantString;
};

// ---------------------------------------------------------------------------
// 认证（切片一，切片三联调的前置）
// ---------------------------------------------------------------------------

export type RegisterPayload = { username: string; email?: string; password: string; nickname: string };

export const auth = {
  register: (body: RegisterPayload) =>
    request<CurrentUser>("/auth/register", { method: "POST", body }),
  login: (username: string, password: string) =>
    request<AuthTokenResponse>("/auth/login", { method: "POST", body: { username, password } }),
  me: () => request<CurrentUser>("/auth/me", { timeoutMs: 8000 }),
  logout: () => request<void>("/auth/logout", { method: "POST" }),
};

export const user = {
  setTradeZones: (tradeZoneIds: number[]) =>
    request<CurrentUser>("/users/me/trade-zones", { method: "PUT", body: { tradeZoneIds } }),
};

// ---------------------------------------------------------------------------
// 字典与商品（只读前置）
// ---------------------------------------------------------------------------

export const dictionary = {
  tradeZones: () => request<TradeZone[]>("/trade-zones", { timeoutMs: 8000 }),
  pickupPoints: (tradeZoneId: number) => request<PickupPoint[]>(`/trade-zones/${tradeZoneId}/pickup-points`),
  categories: () => request<Category[]>("/categories"),
  itemConditions: () => request<ItemCondition[]>("/item-conditions"),
};

export type ItemWritePayload = {
  title: string;
  description?: string;
  categoryId: number;
  conditionId: number;
  tradeZoneId: number;
  estimatedPrice: string;
  imageUrls: string[];
  swapPreference?: SwapPreference;
  version?: number;
};

async function uploadImage(file: File): Promise<{ imageUrl: string; contentType: string; fileSize: number }> {
  const form = new FormData();
  form.append("file", file);
  form.append("purpose", "ITEM_IMAGE");
  const token = getToken();
  const response = await fetch(`${API_BASE}/files/images`, {
    method: "POST",
    headers: token ? { Authorization: `Bearer ${token}` } : undefined,
    body: form,
  });
  const payload = await response.json().catch(() => null);
  if (!response.ok) throw new ApiError(response.status, payload?.code, payload?.message, payload?.details);
  return payload.data;
}

export const items = {
  list: (page = 0, size = 100) => request<ApiPage<ItemSummary>>(`/items?page=${page}&size=${size}`),
  mine: (page = 0, size = 100) => request<ApiPage<ItemSummary>>(`/items/mine?page=${page}&size=${size}`),
  detail: (itemId: number) => request<ItemDetail>(`/items/${itemId}`),
  create: (body: ItemWritePayload, idempotencyKey: string) =>
    request<ItemDetail>("/items", { method: "POST", body, idempotencyKey }),
  update: (itemId: number, body: ItemWritePayload, idempotencyKey?: string) =>
    request<ItemDetail>(`/items/${itemId}`, { method: "PUT", body, idempotencyKey }),
  offShelf: (itemId: number) => request<ItemDetail>(`/items/${itemId}/off-shelf`, { method: "POST" }),
  relist: (itemId: number) => request<ItemDetail>(`/items/${itemId}/relist`, { method: "POST" }),
  updateSwapPreference: (itemId: number, body: { swapPreference: SwapPreference; version: number }) =>
    request<ItemDetail>(`/items/${itemId}/swap-preference`, { method: "PUT", body }),
  uploadImage,
};

// ---------------------------------------------------------------------------
// 购物车（切片三 3A）
// ---------------------------------------------------------------------------

export const cart = {
  get: () => request<CartView>("/cart"),
  add: (itemId: number, idempotencyKey?: string) =>
    request<CartItem>("/cart/items", { method: "POST", body: { itemId }, idempotencyKey }),
  update: (cartItemId: number, version?: number) =>
    request<CartItem>(`/cart/items/${cartItemId}`, { method: "PATCH", body: { version } }),
  remove: (cartItemId: number) =>
    request<void>(`/cart/items/${cartItemId}`, { method: "DELETE" }),
};

// ---------------------------------------------------------------------------
// 订单与付款（切片三 3A）
// ---------------------------------------------------------------------------

export const orders = {
  submit: (body: { cartItemIds: number[]; tradeZoneId: number; note?: string }, idempotencyKey: string) =>
    request<SubmitOrderResponse>("/orders", { method: "POST", body, idempotencyKey }),
  list: (page = 0, size = 100) => request<ApiPage<OrderSummary>>(`/orders?page=${page}&size=${size}`),
  detail: (orderId: number) => request<OrderDetail>(`/orders/${orderId}`),
  pay: (orderId: number, idempotencyKey: string) =>
    request<PaymentResult>(`/orders/${orderId}/mock-pay`, { method: "POST", body: { confirm: true }, idempotencyKey }),
  cancel: (orderId: number, idempotencyKey?: string) =>
    request<OrderDetail>(`/orders/${orderId}/cancel`, { method: "POST", body: { reason: "Buyer cancelled" }, idempotencyKey }),
  selectPickupPoint: (orderId: number, body: { pickupPointId: number; version?: number }, idempotencyKey?: string) =>
    request<OrderDetail>(`/orders/${orderId}/pickup-point`, { method: "PUT", body, idempotencyKey }),
  deliver: (orderId: number, idempotencyKey?: string) =>
    request<OrderDetail>(`/orders/${orderId}/deliver`, { method: "POST", idempotencyKey }),
  confirmReceipt: (orderId: number, idempotencyKey?: string) =>
    request<OrderDetail>(`/orders/${orderId}/confirm-receipt`, { method: "POST", idempotencyKey }),
};

// ---------------------------------------------------------------------------
// 交换包与交换提议（切片三 3B）
// ---------------------------------------------------------------------------

export const swap = {
  listBundles: (page = 0, size = 100) => request<ApiPage<SwapBundleSummary>>(`/swap-bundles?page=${page}&size=${size}`),
  getBundle: (bundleId: number) => request<SwapBundleDetail>(`/swap-bundles/${bundleId}`),
  createBundle: (body: { itemIds: number[]; title: string; tradeZoneId: number }, idempotencyKey: string) =>
    request<SwapBundleDetail>("/swap-bundles", { method: "POST", body, idempotencyKey }),
  updateBundle: (bundleId: number, body: { itemIds: number[]; title: string; version: number }, idempotencyKey?: string) =>
    request<SwapBundleDetail>(`/swap-bundles/${bundleId}`, { method: "PUT", body, idempotencyKey }),
  deleteBundle: (bundleId: number) => request<void>(`/swap-bundles/${bundleId}`, { method: "DELETE" }),

  listProposals: (page = 0, size = 100) => request<ApiPage<SwapProposalSummary>>(`/swap-proposals?page=${page}&size=${size}`),
  getProposal: (proposalId: number) => request<SwapProposalDetail>(`/swap-proposals/${proposalId}`),
  createProposal: (body: { proposerBundleId: number; targetItemIds: number[]; tradeZoneId: number; message?: string }, idempotencyKey: string) =>
    request<SwapProposalDetail>("/swap-proposals", { method: "POST", body, idempotencyKey }),
  acceptProposal: (proposalId: number, idempotencyKey: string) =>
    request<SwapProposalDetail>(`/swap-proposals/${proposalId}/accept`, { method: "POST", idempotencyKey }),
  rejectProposal: (proposalId: number, idempotencyKey?: string) =>
    request<SwapProposalDetail>(`/swap-proposals/${proposalId}/reject`, { method: "POST", body: { reason: "TARGET_REJECTED" }, idempotencyKey }),
  counterProposal: (proposalId: number, body: { targetBundleId: number; targetItemIds?: number[]; message?: string }, idempotencyKey: string) =>
    request<SwapProposalDetail>(`/swap-proposals/${proposalId}/counter`, { method: "POST", body, idempotencyKey }),
  cancelProposal: (proposalId: number, idempotencyKey?: string) =>
    request<SwapProposalDetail>(`/swap-proposals/${proposalId}/cancel`, { method: "POST", idempotencyKey }),
  getSwapCode: (proposalId: number) => request<SwapCode>(`/swap-proposals/${proposalId}/swap-code`),
  verifySwapCode: (proposalId: number, code: string, idempotencyKey?: string) =>
    request<SwapCode>(`/swap-proposals/${proposalId}/swap-code/verify`, { method: "POST", body: { code }, idempotencyKey }),
  confirm: (proposalId: number, idempotencyKey?: string) =>
    request<SwapProposalDetail>(`/swap-proposals/${proposalId}/confirm`, { method: "POST", body: { confirm: true }, idempotencyKey }),
  createReview: (proposalId: number, body: { rating: number; content?: string }, idempotencyKey: string) =>
    request<ReviewDto>(`/swap-proposals/${proposalId}/reviews`, { method: "POST", body, idempotencyKey }),
};
