import { mobileRequest, mobileRequestText, mobileUploadWithProgress } from "./auth";
import type {
  AdminMarketplaceOverview,
  CreateOrderPayload,
  Crop,
  CropPayload,
  CropStageLog,
  CropStageLogPayload,
  Farm,
  FarmActivity,
  FarmActivityPayload,
  FarmMember,
  FarmPayload,
  FarmSummary,
  InventoryItem,
  InventoryItemPayload,
  InventoryReport,
  ListingContact,
  ListingEnquiry,
  ListingReport,
  MarketplaceNotification,
  MarketplacePaymentConfig,
  NotificationFeed,
  PaginatedResponse,
  PaymentIntentResponse,
  ProduceListing,
  ProduceListingPayload,
  ProduceOrder,
  SelectedUploadFile,
  StockTransaction,
  StockTransactionPayload,
} from "./types";

export type SelectedPhotoFile = SelectedUploadFile;

function unwrapList<T>(data: PaginatedResponse<T> | T[]): T[] {
  return Array.isArray(data) ? data : data.results ?? [];
}

function nextPagePath(nextUrl: string | null): string | null {
  if (!nextUrl) return null;
  try {
    const parsed = new URL(nextUrl, "https://agrinest.local");
    return `${parsed.pathname}${parsed.search}`;
  } catch {
    return null;
  }
}

async function fetchAllPages<T>(path: string, maxItems = 200): Promise<T[]> {
  const items: T[] = [];
  let currentPath: string | null = path;
  while (currentPath && items.length < maxItems) {
    const page: PaginatedResponse<T> | T[] = await mobileRequest<PaginatedResponse<T> | T[]>(
      currentPath,
    );
    if (Array.isArray(page)) {
      items.push(...page);
      break;
    }
    items.push(...(page.results ?? []));
    currentPath = nextPagePath(page.next);
  }
  return items;
}

function buildQuery(params: Record<string, string | number | boolean | undefined>) {
  const entries = Object.entries(params).filter(([, v]) => v !== undefined && v !== "");
  if (!entries.length) return "";
  return `?${entries.map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`).join("&")}`;
}

function sendJsonOrMultipart<T>(
  path: string,
  method: "POST" | "PATCH",
  payload: object,
  fileField?: string,
  file?: SelectedUploadFile | null,
  onProgress?: (percent: number) => void,
): Promise<T> {
  if (!file || !fileField) {
    return mobileRequest<T>(path, {
      method,
      body: JSON.stringify(payload),
    });
  }
  const form = new FormData();
  Object.entries(payload as Record<string, unknown>).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== "") {
      form.append(key, String(value));
    }
  });
  form.append(fileField, {
    uri: file.uri,
    name: file.name,
    type: file.type,
  } as unknown as Blob);
  return mobileUploadWithProgress<T>(path, form, onProgress, method);
}

// Farms & Summary
export async function getFarmSummary(): Promise<FarmSummary> {
  return mobileRequest<FarmSummary>("/api/v1/farms/summary/");
}
export async function listFarms(params?: { search?: string; ordering?: string }): Promise<Farm[]> {
  const q = buildQuery({ search: params?.search, ordering: params?.ordering });
  return fetchAllPages<Farm>(`/api/v1/farms/${q}`);
}
export async function getFarm(id: string): Promise<Farm> {
  return mobileRequest<Farm>(`/api/v1/farms/${id}/`);
}
export async function createFarm(
  payload: FarmPayload,
  coverImage?: SelectedUploadFile | null,
  onProgress?: (percent: number) => void,
): Promise<Farm> {
  return sendJsonOrMultipart<Farm>("/api/v1/farms/", "POST", payload, "cover_image", coverImage, onProgress);
}
export async function updateFarm(
  id: string,
  payload: Partial<FarmPayload>,
  coverImage?: SelectedUploadFile | null,
  onProgress?: (percent: number) => void,
): Promise<Farm> {
  return sendJsonOrMultipart<Farm>(
    `/api/v1/farms/${id}/`,
    "PATCH",
    payload,
    "cover_image",
    coverImage,
    onProgress,
  );
}
export async function deleteFarm(id: string): Promise<void> {
  await mobileRequest<void>(`/api/v1/farms/${id}/`, { method: "DELETE" });
}

// Farm Members (Workers / Team)
export async function listFarmMembers(farmId: string): Promise<FarmMember[]> {
  return unwrapList(
    await mobileRequest<PaginatedResponse<FarmMember> | FarmMember[]>(
      `/api/v1/farms/${farmId}/members/`,
    ),
  );
}
export async function addFarmMember(
  farmId: string,
  payload: { email: string; role: string },
): Promise<FarmMember> {
  return mobileRequest<FarmMember>(`/api/v1/farms/${farmId}/members/`, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}
export async function updateFarmMemberRole(
  farmId: string,
  membershipId: number,
  role: string,
): Promise<FarmMember> {
  return mobileRequest<FarmMember>(`/api/v1/farms/${farmId}/members/${membershipId}/`, {
    method: "PATCH",
    body: JSON.stringify({ role }),
  });
}
export async function removeFarmMember(farmId: string, membershipId: number): Promise<void> {
  await mobileRequest<void>(`/api/v1/farms/${farmId}/members/${membershipId}/`, {
    method: "DELETE",
  });
}

// Farm Activities (Fertilization, Pest Control, Irrigation, Harvest, Planting, etc.)
export async function listActivities(params?: {
  farm?: string;
  crop?: string;
  activity_type?: string;
  search?: string;
  ordering?: string;
}): Promise<FarmActivity[]> {
  const q = buildQuery({
    farm: params?.farm,
    crop: params?.crop,
    activity_type: params?.activity_type,
    search: params?.search,
    ordering: params?.ordering,
  });
  return fetchAllPages<FarmActivity>(`/api/v1/farms/activities/${q}`);
}
export async function createActivity(
  payload: FarmActivityPayload,
  attachment?: SelectedUploadFile | null,
  onProgress?: (percent: number) => void,
): Promise<FarmActivity> {
  return sendJsonOrMultipart<FarmActivity>(
    "/api/v1/farms/activities/",
    "POST",
    payload,
    "attachment",
    attachment,
    onProgress,
  );
}
export async function updateActivity(
  id: string,
  payload: Partial<FarmActivityPayload>,
  attachment?: SelectedUploadFile | null,
  onProgress?: (percent: number) => void,
): Promise<FarmActivity> {
  return sendJsonOrMultipart<FarmActivity>(
    `/api/v1/farms/activities/${id}/`,
    "PATCH",
    payload,
    "attachment",
    attachment,
    onProgress,
  );
}
export async function deleteActivity(id: string): Promise<void> {
  await mobileRequest<void>(`/api/v1/farms/activities/${id}/`, { method: "DELETE" });
}

// Crops & Growth Stage Logs
export async function listCrops(
  params?:
    | string
    | {
        farm?: string;
        status?: string;
        category?: string;
        growth_stage?: string;
        search?: string;
        ordering?: string;
      },
): Promise<Crop[]> {
  const filterObj = typeof params === "string" ? { farm: params } : (params ?? {});
  const q = buildQuery(filterObj);
  return fetchAllPages<Crop>(`/api/v1/crops/${q}`);
}
export async function getCrop(id: string): Promise<Crop> {
  return mobileRequest<Crop>(`/api/v1/crops/${id}/`);
}
export async function createCrop(
  payload: CropPayload,
  photo?: SelectedUploadFile | null,
  onProgress?: (percent: number) => void,
): Promise<Crop> {
  return sendJsonOrMultipart<Crop>("/api/v1/crops/", "POST", payload, "photo", photo, onProgress);
}
export async function updateCrop(
  id: string,
  payload: Partial<CropPayload>,
  photo?: SelectedUploadFile | null,
  onProgress?: (percent: number) => void,
): Promise<Crop> {
  return sendJsonOrMultipart<Crop>(`/api/v1/crops/${id}/`, "PATCH", payload, "photo", photo, onProgress);
}
export async function deleteCrop(id: string): Promise<void> {
  await mobileRequest<void>(`/api/v1/crops/${id}/`, { method: "DELETE" });
}
export async function listCropStages(cropId: string): Promise<CropStageLog[]> {
  return unwrapList(
    await mobileRequest<PaginatedResponse<CropStageLog> | CropStageLog[]>(
      `/api/v1/crops/${cropId}/stages/`,
    ),
  );
}
export async function createCropStage(
  cropId: string,
  payload: CropStageLogPayload,
  photo?: SelectedUploadFile | null,
  onProgress?: (percent: number) => void,
): Promise<CropStageLog> {
  return sendJsonOrMultipart<CropStageLog>(
    `/api/v1/crops/${cropId}/stages/`,
    "POST",
    payload,
    "photo",
    photo,
    onProgress,
  );
}
export async function deleteCropStage(cropId: string, logId: string): Promise<void> {
  await mobileRequest<void>(`/api/v1/crops/${cropId}/stages/${logId}/`, { method: "DELETE" });
}

// Inventory (Seeds, Fertilizers, Pesticides, Herbicides, Tools, Equipment) & Stock Ledger
export async function listInventory(params?: {
  farm?: string;
  category?: string;
  low_stock?: boolean;
  expiry?: string;
  search?: string;
  ordering?: string;
}): Promise<InventoryItem[]> {
  const q = buildQuery({
    farm: params?.farm,
    category: params?.category,
    low_stock: params?.low_stock ? "true" : undefined,
    expiry: params?.expiry,
    search: params?.search,
    ordering: params?.ordering,
  });
  return fetchAllPages<InventoryItem>(`/api/v1/inventory/${q}`);
}
export async function getInventoryItem(id: string): Promise<InventoryItem> {
  return mobileRequest<InventoryItem>(`/api/v1/inventory/${id}/`);
}
export async function createInventoryItem(payload: InventoryItemPayload): Promise<InventoryItem> {
  return mobileRequest<InventoryItem>("/api/v1/inventory/", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}
export async function updateInventoryItem(
  id: string,
  payload: Partial<InventoryItemPayload>,
): Promise<InventoryItem> {
  return mobileRequest<InventoryItem>(`/api/v1/inventory/${id}/`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}
export async function deleteInventoryItem(id: string): Promise<void> {
  await mobileRequest<void>(`/api/v1/inventory/${id}/`, { method: "DELETE" });
}
export async function listStockTransactions(itemId: string): Promise<StockTransaction[]> {
  return unwrapList(
    await mobileRequest<PaginatedResponse<StockTransaction> | StockTransaction[]>(
      `/api/v1/inventory/${itemId}/transactions/`,
    ),
  );
}
export async function createStockTransaction(
  itemId: string,
  payload: StockTransactionPayload,
): Promise<StockTransaction> {
  return mobileRequest<StockTransaction>(`/api/v1/inventory/${itemId}/transactions/`, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}
export async function getInventoryReport(farmId?: string): Promise<InventoryReport> {
  const q = farmId ? buildQuery({ farm: farmId }) : "";
  return mobileRequest<InventoryReport>(`/api/v1/inventory/report/${q}`);
}
export async function exportInventoryCsv(params?: {
  farm?: string;
  category?: string;
  low_stock?: boolean;
  expiry?: string;
  search?: string;
}): Promise<string> {
  const q = buildQuery({
    farm: params?.farm,
    category: params?.category,
    low_stock: params?.low_stock ? "true" : undefined,
    expiry: params?.expiry,
    search: params?.search,
  });
  return mobileRequestText(`/api/v1/inventory/report/export/${q}`);
}

// Marketplace Listings
export async function listListings(params?: {
  search?: string;
  category?: string;
  organic?: boolean;
  location?: string;
  lat?: number;
  lng?: number;
  radius_km?: number;
  min_price?: string;
  max_price?: string;
  ordering?: string;
}): Promise<ProduceListing[]> {
  const q = buildQuery({
    search: params?.search,
    category: params?.category,
    organic: params?.organic ? "true" : undefined,
    location: params?.location,
    lat: params?.lat,
    lng: params?.lng,
    radius_km: params?.radius_km,
    min_price: params?.min_price,
    max_price: params?.max_price,
    ordering: params?.ordering,
  });
  return fetchAllPages<ProduceListing>(`/api/v1/marketplace/listings/${q}`);
}
export async function listMyListings(): Promise<ProduceListing[]> {
  return fetchAllPages<ProduceListing>("/api/v1/marketplace/listings/mine/");
}
export async function listSavedListings(): Promise<ProduceListing[]> {
  return fetchAllPages<ProduceListing>("/api/v1/marketplace/listings/saved/");
}
export async function getListing(id: string): Promise<ProduceListing> {
  return mobileRequest<ProduceListing>(`/api/v1/marketplace/listings/${id}/`);
}
export async function createListing(
  payload: ProduceListingPayload,
  photo?: SelectedPhotoFile | null,
  onProgress?: (percent: number) => void,
): Promise<ProduceListing> {
  return sendJsonOrMultipart<ProduceListing>(
    "/api/v1/marketplace/listings/",
    "POST",
    payload,
    "photo",
    photo,
    onProgress,
  );
}
export async function updateListing(
  id: string,
  payload: Partial<ProduceListingPayload>,
  photo?: SelectedPhotoFile | null,
  onProgress?: (percent: number) => void,
): Promise<ProduceListing> {
  return sendJsonOrMultipart<ProduceListing>(
    `/api/v1/marketplace/listings/${id}/`,
    "PATCH",
    payload,
    "photo",
    photo,
    onProgress,
  );
}
export async function deleteListing(id: string): Promise<void> {
  await mobileRequest<void>(`/api/v1/marketplace/listings/${id}/`, { method: "DELETE" });
}
export async function toggleSaveListing(id: string): Promise<{ saved: boolean }> {
  return mobileRequest<{ saved: boolean }>(`/api/v1/marketplace/listings/${id}/save/`, {
    method: "POST",
  });
}
export async function getListingContact(id: string): Promise<ListingContact> {
  return mobileRequest<ListingContact>(`/api/v1/marketplace/listings/${id}/contact/`);
}
export async function reportListing(
  id: string,
  payload: { reason: string; details?: string },
): Promise<ListingReport> {
  return mobileRequest<ListingReport>(`/api/v1/marketplace/listings/${id}/report/`, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

// Marketplace Enquiries
export async function listEnquiries(): Promise<ListingEnquiry[]> {
  return fetchAllPages<ListingEnquiry>("/api/v1/marketplace/enquiries/");
}
export async function createEnquiry(listing: string, message: string): Promise<ListingEnquiry> {
  return mobileRequest<ListingEnquiry>("/api/v1/marketplace/enquiries/", {
    method: "POST",
    body: JSON.stringify({ listing, message }),
  });
}
export async function replyEnquiry(id: string, reply: string): Promise<ListingEnquiry> {
  return mobileRequest<ListingEnquiry>(`/api/v1/marketplace/enquiries/${id}/`, {
    method: "PATCH",
    body: JSON.stringify({ reply }),
  });
}

// Orders & Payments
export async function listOrders(
  params?: "buyer" | "seller" | { role?: "buyer" | "seller"; status?: string },
): Promise<ProduceOrder[]> {
  const filterObj = typeof params === "string" ? { role: params } : (params ?? {});
  const q = buildQuery(filterObj);
  return fetchAllPages<ProduceOrder>(`/api/v1/marketplace/orders/${q}`);
}
export async function getOrder(id: string): Promise<ProduceOrder> {
  return mobileRequest<ProduceOrder>(`/api/v1/marketplace/orders/${id}/`);
}
export async function createOrder(
  payload: CreateOrderPayload,
  idempotencyKey?: string,
): Promise<ProduceOrder> {
  return mobileRequest<ProduceOrder>("/api/v1/marketplace/orders/", {
    method: "POST",
    ...(idempotencyKey ? { headers: { "Idempotency-Key": idempotencyKey } } : {}),
    body: JSON.stringify(payload),
  });
}
export async function getMarketplacePaymentConfig(): Promise<MarketplacePaymentConfig> {
  return mobileRequest<MarketplacePaymentConfig>("/api/v1/marketplace/payment-config/");
}
export async function updateOrderStatus(
  id: string,
  payload: { status: string; rejection_reason?: string; note?: string },
): Promise<ProduceOrder> {
  return mobileRequest<ProduceOrder>(`/api/v1/marketplace/orders/${id}/`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}
export async function createOrderPayment(id: string): Promise<PaymentIntentResponse> {
  return mobileRequest<PaymentIntentResponse>(`/api/v1/marketplace/orders/${id}/create-payment/`, {
    method: "POST",
  });
}
export async function verifyOrderPayment(
  id: string,
  payload: { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string },
): Promise<ProduceOrder> {
  return mobileRequest<ProduceOrder>(`/api/v1/marketplace/orders/${id}/verify-payment/`, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}
export async function reportOrderPaymentFailed(id: string, reason: string): Promise<ProduceOrder> {
  return mobileRequest<ProduceOrder>(`/api/v1/marketplace/orders/${id}/payment-failed/`, {
    method: "POST",
    body: JSON.stringify({ reason }),
  });
}
export async function confirmPickupPayment(id: string): Promise<ProduceOrder> {
  return mobileRequest<ProduceOrder>(`/api/v1/marketplace/orders/${id}/confirm-pickup-payment/`, {
    method: "POST",
  });
}
export async function verifyPickupOtp(id: string, otp: string): Promise<ProduceOrder> {
  return mobileRequest<ProduceOrder>(`/api/v1/marketplace/orders/${id}/verify-pickup-otp/`, {
    method: "POST",
    body: JSON.stringify({ otp }),
  });
}
export async function regeneratePickupOtp(id: string): Promise<ProduceOrder> {
  return mobileRequest<ProduceOrder>(`/api/v1/marketplace/orders/${id}/regenerate-pickup-otp/`, {
    method: "POST",
  });
}
export async function refundOrder(
  id: string,
  payload: { amount?: string; reason?: string },
): Promise<ProduceOrder> {
  return mobileRequest<ProduceOrder>(`/api/v1/marketplace/orders/${id}/refund/`, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

// Notifications
export async function listNotificationsFeed(): Promise<NotificationFeed> {
  const first = await mobileRequest<NotificationFeed>("/api/v1/marketplace/notifications/");
  const results = await fetchAllPages<MarketplaceNotification>("/api/v1/marketplace/notifications/");
  return {
    count: first.count ?? results.length,
    unread_count: first.unread_count ?? results.filter((n) => !n.is_read).length,
    results,
  };
}
export async function listNotifications(): Promise<MarketplaceNotification[]> {
  return fetchAllPages<MarketplaceNotification>("/api/v1/marketplace/notifications/");
}
export async function markNotificationRead(id: string): Promise<void> {
  await mobileRequest(`/api/v1/marketplace/notifications/${id}/read/`, { method: "POST" });
}
export async function markAllNotificationsRead(): Promise<void> {
  await mobileRequest("/api/v1/marketplace/notifications/read-all/", { method: "POST" });
}
export async function registerDevicePushToken(payload: {
  token: string;
  platform: "android" | "ios" | "web";
  device_name?: string;
}): Promise<void> {
  await mobileRequest("/api/v1/marketplace/notifications/register-device/", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}
export async function unregisterDevicePushToken(token: string): Promise<void> {
  await mobileRequest("/api/v1/marketplace/notifications/unregister-device/", {
    method: "POST",
    body: JSON.stringify({ token }),
  });
}

// Super Admin Moderation
export async function getAdminOverview(): Promise<AdminMarketplaceOverview> {
  return mobileRequest<AdminMarketplaceOverview>("/api/v1/marketplace/admin/overview/");
}
export async function moderateAdminReport(
  reportId: string,
  action: "dismiss" | "pause_listing",
): Promise<ListingReport> {
  return mobileRequest<ListingReport>(`/api/v1/marketplace/admin/reports/${reportId}/`, {
    method: "PATCH",
    body: JSON.stringify({ action }),
  });
}
export async function toggleAdminUser(
  userId: number,
  isActive: boolean,
): Promise<{ id: number; is_active: boolean }> {
  return mobileRequest<{ id: number; is_active: boolean }>(
    `/api/v1/marketplace/admin/users/${userId}/`,
    {
      method: "PATCH",
      body: JSON.stringify({ is_active: isActive }),
    },
  );
}
