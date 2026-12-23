import { mobileRequest } from "./auth";
import type {
  CreateOrderPayload,
  Crop,
  CropPayload,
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
  MarketplaceNotification,
  PaginatedResponse,
  PaymentIntentResponse,
  ProduceListing,
  ProduceListingPayload,
  ProduceOrder,
} from "./types";

function unwrapList<T>(data: PaginatedResponse<T> | T[]): T[] {
  return Array.isArray(data) ? data : data.results ?? [];
}

function buildQuery(params: Record<string, string | number | boolean | undefined>) {
  const entries = Object.entries(params).filter(([, v]) => v !== undefined && v !== "");
  if (!entries.length) return "";
  return `?${entries.map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`).join("&")}`;
}

// Farms & Summary
export async function getFarmSummary(): Promise<FarmSummary> {
  return mobileRequest<FarmSummary>("/api/v1/farms/summary/");
}
export async function listFarms(): Promise<Farm[]> {
  return unwrapList(await mobileRequest<PaginatedResponse<Farm> | Farm[]>("/api/v1/farms/"));
}
export async function getFarm(id: string): Promise<Farm> {
  return mobileRequest<Farm>(`/api/v1/farms/${id}/`);
}
export async function createFarm(payload: FarmPayload): Promise<Farm> {
  return mobileRequest<Farm>("/api/v1/farms/", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}
export async function updateFarm(id: string, payload: Partial<FarmPayload>): Promise<Farm> {
  return mobileRequest<Farm>(`/api/v1/farms/${id}/`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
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
export async function removeFarmMember(farmId: string, membershipId: number): Promise<void> {
  await mobileRequest<void>(`/api/v1/farms/${farmId}/members/${membershipId}/`, {
    method: "DELETE",
  });
}

// Farm Activities (Fertilization, Pest Control, Irrigation, Harvest, Planting, etc.)
export async function listActivities(params?: {
  farm?: string;
  activity_type?: string;
}): Promise<FarmActivity[]> {
  const q = buildQuery({
    farm: params?.farm,
    activity_type: params?.activity_type,
  });
  return unwrapList(
    await mobileRequest<PaginatedResponse<FarmActivity> | FarmActivity[]>(
      `/api/v1/farms/activities/${q}`,
    ),
  );
}
export async function createActivity(payload: FarmActivityPayload): Promise<FarmActivity> {
  return mobileRequest<FarmActivity>("/api/v1/farms/activities/", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}
export async function deleteActivity(id: string): Promise<void> {
  await mobileRequest<void>(`/api/v1/farms/activities/${id}/`, { method: "DELETE" });
}

// Crops
export async function listCrops(farmId?: string): Promise<Crop[]> {
  const q = farmId ? buildQuery({ farm: farmId }) : "";
  return unwrapList(await mobileRequest<PaginatedResponse<Crop> | Crop[]>(`/api/v1/crops/${q}`));
}
export async function getCrop(id: string): Promise<Crop> {
  return mobileRequest<Crop>(`/api/v1/crops/${id}/`);
}
export async function createCrop(payload: CropPayload): Promise<Crop> {
  return mobileRequest<Crop>("/api/v1/crops/", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}
export async function updateCrop(id: string, payload: Partial<CropPayload>): Promise<Crop> {
  return mobileRequest<Crop>(`/api/v1/crops/${id}/`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}
export async function deleteCrop(id: string): Promise<void> {
  await mobileRequest<void>(`/api/v1/crops/${id}/`, { method: "DELETE" });
}

// Inventory (Seeds, Fertilizers, Pesticides, Herbicides, Tools, Equipment)
export async function listInventory(params?: {
  farm?: string;
  category?: string;
  low_stock?: boolean;
  expiry?: string;
}): Promise<InventoryItem[]> {
  const q = buildQuery({
    farm: params?.farm,
    category: params?.category,
    low_stock: params?.low_stock ? "true" : undefined,
    expiry: params?.expiry,
  });
  return unwrapList(
    await mobileRequest<PaginatedResponse<InventoryItem> | InventoryItem[]>(
      `/api/v1/inventory/${q}`,
    ),
  );
}
export async function createInventoryItem(payload: InventoryItemPayload): Promise<InventoryItem> {
  return mobileRequest<InventoryItem>("/api/v1/inventory/", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}
export async function deleteInventoryItem(id: string): Promise<void> {
  await mobileRequest<void>(`/api/v1/inventory/${id}/`, { method: "DELETE" });
}
export async function getInventoryReport(): Promise<InventoryReport> {
  return mobileRequest<InventoryReport>("/api/v1/inventory/report/");
}

// Marketplace Listings
export async function listListings(params?: {
  search?: string;
  category?: string;
  organic?: boolean;
  location?: string;
}): Promise<ProduceListing[]> {
  const q = buildQuery({
    search: params?.search,
    category: params?.category,
    organic: params?.organic ? "true" : undefined,
    location: params?.location,
  });
  return unwrapList(
    await mobileRequest<PaginatedResponse<ProduceListing> | ProduceListing[]>(
      `/api/v1/marketplace/listings/${q}`,
    ),
  );
}
export async function listMyListings(): Promise<ProduceListing[]> {
  return unwrapList(
    await mobileRequest<PaginatedResponse<ProduceListing> | ProduceListing[]>(
      "/api/v1/marketplace/listings/mine/",
    ),
  );
}
export async function listSavedListings(): Promise<ProduceListing[]> {
  return unwrapList(
    await mobileRequest<PaginatedResponse<ProduceListing> | ProduceListing[]>(
      "/api/v1/marketplace/listings/saved/",
    ),
  );
}
export async function getListing(id: string): Promise<ProduceListing> {
  return mobileRequest<ProduceListing>(`/api/v1/marketplace/listings/${id}/`);
}
export async function createListing(payload: ProduceListingPayload): Promise<ProduceListing> {
  return mobileRequest<ProduceListing>("/api/v1/marketplace/listings/", {
    method: "POST",
    body: JSON.stringify(payload),
  });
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

// Orders & Payments
export async function listOrders(role?: "buyer" | "seller"): Promise<ProduceOrder[]> {
  const q = buildQuery({ role });
  return unwrapList(
    await mobileRequest<PaginatedResponse<ProduceOrder> | ProduceOrder[]>(
      `/api/v1/marketplace/orders/${q}`,
    ),
  );
}
export async function getOrder(id: string): Promise<ProduceOrder> {
  return mobileRequest<ProduceOrder>(`/api/v1/marketplace/orders/${id}/`);
}
export async function createOrder(payload: CreateOrderPayload): Promise<ProduceOrder> {
  return mobileRequest<ProduceOrder>("/api/v1/marketplace/orders/", {
    method: "POST",
    body: JSON.stringify(payload),
  });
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

// Notifications
export async function listNotifications(): Promise<MarketplaceNotification[]> {
  return unwrapList(
    await mobileRequest<PaginatedResponse<MarketplaceNotification> | MarketplaceNotification[]>(
      "/api/v1/marketplace/notifications/",
    ),
  );
}
export async function markNotificationRead(id: number): Promise<void> {
  await mobileRequest(`/api/v1/marketplace/notifications/${id}/read/`, { method: "POST" });
}
export async function markAllNotificationsRead(): Promise<void> {
  await mobileRequest("/api/v1/marketplace/notifications/read-all/", { method: "POST" });
}
