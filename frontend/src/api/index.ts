/**
 * CampusHub 后端 API 客户端（对齐 openapi.yaml / 迭代三切片三）
 *
 * 仅通过 /api/v1 访问后端；开发环境由 vite.config.ts 代理到 http://localhost:8080。
 * 所有成功响应统一解包 ApiResponse.data；失败响应解析 ErrorResponse 并抛出 ApiError。
 */

export const API_BASE = import.meta.env.VITE_API_BASE_URL || "/api/v1";

const TOKEN_KEY = "campushub-token";
export const SESSION_EXPIRED_EVENT = "campushub:session-expired";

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
  const multipart = options.body instanceof FormData;
  if (options.body !== undefined && !multipart) headers["Content-Type"] = "application/json";
  if (options.idempotencyKey) headers["Idempotency-Key"] = options.idempotencyKey;

  try {
    const response = await fetch(`${API_BASE}${path}`, {
      method: options.method ?? "GET",
      headers,
      body: options.body instanceof FormData ? options.body : JSON.stringify(options.body),
      signal: controller.signal,
    });

    if (response.status === 204) return undefined as T;

    const payload = await response.json().catch(() => null);
    if (!response.ok) {
      if (response.status === 401 && token && token === getToken() && path !== "/auth/login" && path !== "/auth/register" && payload?.code !== "AUTH_INVALID_CREDENTIALS") {
        setToken(null);
        window.dispatchEvent(new Event(SESSION_EXPIRED_EVENT));
      }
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
  myReviewed?: boolean;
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
    request<AuthTokenResponse>("/auth/login", { method: "POST", body: { username, password }, timeoutMs: 8000 }),
  changePassword: (oldPassword: string, newPassword: string) =>
    request<void>("/auth/password", { method: "PUT", body: { oldPassword, newPassword } }),
  me: () => request<CurrentUser>("/auth/me", { timeoutMs: 8000 }),
  logout: () => request<void>("/auth/logout", { method: "POST" }),
};

export const user = {
  updateProfile: (body: { nickname: string; avatarUrl: string | null }) =>
    request<CurrentUser>("/users/me/profile", { method: "PUT", body }),
  notificationSettings: () => request<{ inAppEnabled: boolean; emailEnabled: boolean }>("/users/me/notification-settings"),
  updateNotificationSettings: (inAppEnabled: boolean) =>
    request<{ inAppEnabled: boolean; emailEnabled: boolean }>("/users/me/notification-settings", { method: "PUT", body: { inAppEnabled } }),
  publicProfile: (id: number) => request<UserProfile>(`/users/${id}/public-profile`),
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

function uploadImage(file: File, purpose: "ITEM_IMAGE" | "AVATAR" = "ITEM_IMAGE") {
  const form = new FormData();
  form.append("file", file);
  form.append("purpose", purpose);
  return request<{ imageUrl: string; contentType: string; fileSize: number }>("/files/images", { method: "POST", body: form });
}

export const items = {
  list: (page = 0, size = 100, query: { keyword?: string; categoryId?: number; tradeZoneId?: number; sellerId?: number; sort?: string } = {}) =>
    request<ApiPage<ItemSummary>>(pagePath("/items", page, { size, ...query }) + (query.sort ? `&sort=${encodeURIComponent("published_at,desc")}` : "")),
  occupation: (id: number) => request<{ itemId: number; itemStatus: ItemStatus; occupation?: { refType: "ORDER" | "SWAP"; refId: number; occupiedAt: InstantString } }>(`/items/${id}/occupation`),
  mine: (page = 0, size = 100) => request<ApiPage<ItemSummary>>(`/items/mine?page=${page}&size=${size}`),
  detail: (itemId: number) => request<ItemDetail>(`/items/${itemId}`),
  create: (body: ItemWritePayload, idempotencyKey: string) =>
    request<ItemDetail>("/items", { method: "POST", body, idempotencyKey }),
  update: (itemId: number, body: Partial<ItemWritePayload>, idempotencyKey?: string) =>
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
  list: (page = 0, size = 100, role?: "BUYER" | "SELLER") => request<ApiPage<OrderSummary>>(pagePath("/orders", page, { size, role })),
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

export type NotificationDto = {
  id: number;
  title: string;
  body: string;
  isRead: boolean;
  createdAt: InstantString;
};

export type OrderReviewStatus = {
  reviewStatus: "OPEN" | "BUYER_REVIEWED" | "SELLER_REVIEWED" | "BOTH_REVIEWED" | "WINDOW_CLOSED";
  canReview: boolean;
  deadline?: InstantString;
  myReview?: ReviewDto;
  counterpartyReview?: ReviewDto;
};

export const notifications = {
  list: (page = 0) => request<ApiPage<NotificationDto>>(`/notifications?page=${page}`),
  unreadCount: () => request<{ unreadCount: number }>("/notifications/unread-count"),
  markRead: (ids?: number[]) => request<{ unreadCount: number }>("/notifications/read", { method: "POST", body: ids ? { ids } : {} }),
};

export const reviews = {
  order: (id: number) => request<OrderReviewStatus>(`/orders/${id}/reviews`),
  createOrder: (id: number, body: { rating: number; content?: string }, idempotencyKey: string) =>
    request<ReviewDto>(`/orders/${id}/reviews`, { method: "POST", body, idempotencyKey }),
  received: (page = 0) => request<ApiPage<ReviewDto>>(`/users/me/reviews?page=${page}`),
};

export const reportReasons = {
  FAKE_INFO: "Misleading information",
  PROHIBITED_ITEM: "Prohibited item",
  WRONG_CATEGORY: "Wrong category",
  SUSPECTED_FRAUD: "Suspected fraud",
  OTHER: "Other",
} as const;
export type ReportReason = keyof typeof reportReasons;
export type ReportDto = {
  id: number; itemId: number; itemTitle: string; reporter?: UserProfile; reason: ReportReason;
  detail?: string; status: "PENDING" | "HANDLED" | "DISMISSED"; handleNote?: string;
  handledAt?: InstantString; createdAt: InstantString;
};
export type PenaltyDto = {
  id: number; penaltyType: "BAN_3D" | "ITEM_TAKEDOWN"; targetUser?: UserProfile; itemId?: number;
  status: "ACTIVE" | "APPEALING" | "LIFTED" | "EXPIRED"; reason: string;
  startedAt?: InstantString; endsAt?: InstantString; liftedAt?: InstantString; liftReason?: string;
};
export type AppealDto = {
  id: number; penaltyId: number; appellant?: UserProfile; reason: string;
  status: "SUBMITTED" | "APPROVED" | "REJECTED"; resolutionNote?: string; resolvedAt?: InstantString;
  createdAt: InstantString;
};
export const reports = {
  create: (id: number, body: { reason: ReportReason; detail?: string }, idempotencyKey: string) =>
    request<ReportDto>(`/items/${id}/reports`, { method: "POST", body, idempotencyKey }),
  mine: (page: number) => request<ApiPage<ReportDto>>(`/users/me/reports?page=${page}`),
  detail: (id: number) => request<ReportDto>(`/reports/${id}`),
};
export const standing = {
  penalties: (page: number) => request<ApiPage<PenaltyDto>>(`/users/me/penalties?page=${page}`),
  appeals: (page: number) => request<ApiPage<AppealDto>>(`/appeals/mine?page=${page}`),
  appeal: (id: number, reason: string, idempotencyKey: string) =>
    request<AppealDto>(`/penalties/${id}/appeals`, { method: "POST", body: { reason }, idempotencyKey }),
};

export type AdminUserDto = UserProfile & {
  username: string; email?: string; role: CurrentUser["role"]; status: CurrentUser["status"];
  activePenaltyId?: number; penaltyCount?: number; restrictedUntil?: InstantString;
};
export type AuditDto = {
  id: number; actorNickname?: string; action: string; targetType: string; targetId?: number; reason?: string;
  beforeState?: Record<string, unknown>; afterState?: Record<string, unknown>; createdAt: InstantString;
};

function pagePath(path: string, page: number, query: Record<string, string | number | undefined> = {}) {
  const params = new URLSearchParams({ page: String(page) });
  for (const [name, value] of Object.entries(query)) {
    if (value !== undefined && value !== "") params.set(name, String(value));
  }
  return `${path}?${params}`;
}

function governanceWrite<T>(path: string, body: object, idempotencyKey: string) {
  return request<T>(path, { method: "POST", body, idempotencyKey });
}

export const admin = {
  users: (page: number, keyword?: string, size?: number) => request<ApiPage<AdminUserDto>>(pagePath("/admin/users", page, { keyword, size })),
  user: (id: number) => request<{ user: AdminUserDto; itemsInSale: ItemSummary[]; penalties: PenaltyDto[]; reports: ReportDto[]; appeals: AppealDto[] }>(`/admin/users/${id}`),
  ban: (id: number, reason: string, key: string) => governanceWrite<PenaltyDto>(`/admin/users/${id}/ban`, { reason }, key),
  userPenalties: (id: number, page: number) => request<ApiPage<PenaltyDto>>(pagePath(`/admin/users/${id}/penalties`, page)),
  penalties: (page: number, status?: PenaltyDto["status"], size?: number) => request<ApiPage<PenaltyDto>>(pagePath("/admin/penalties", page, { status, size })),
  lift: (id: number, reason: string, key: string) => governanceWrite<PenaltyDto>(`/admin/penalties/${id}/lift`, { reason }, key),
  takedown: (id: number, reason: string, key: string) =>
    governanceWrite<{ affectedOrders: number; voidedSwapProposals: number }>(`/admin/items/${id}/takedown`, { reason }, key),
  restore: (id: number, reason: string, restoreTo: "IN_SALE" | "OFF_SHELF", key: string) =>
    governanceWrite<ItemDetail>(`/admin/items/${id}/restore`, { reason, restoreTo }, key),
  reports: (page: number, status?: ReportDto["status"], size?: number) => request<ApiPage<ReportDto>>(pagePath("/admin/reports", page, { status, size })),
  handleReport: (id: number, status: "HANDLED" | "DISMISSED", note: string, key: string) =>
    governanceWrite<ReportDto>(`/admin/reports/${id}/handle`, { status, note }, key),
  appeals: (page: number, status?: AppealDto["status"], size?: number) => request<ApiPage<AppealDto>>(pagePath("/admin/appeals", page, { status, size })),
  resolveAppeal: (id: number, decision: "APPROVED" | "REJECTED", note: string, key: string) =>
    governanceWrite<AppealDto>(`/admin/appeals/${id}/resolve`, { decision, note }, key),
  audit: (page: number) => request<ApiPage<AuditDto>>(pagePath("/admin/audit-logs", page)),
};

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
