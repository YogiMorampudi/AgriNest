import { mobileRequest } from "./auth";
import type {
  CreateOrderPayload,
  Crop,
  CropPayload,
  Farm,
  FarmPayload,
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

// Farms
export async function listFarms(): Promise<Farm[]> {
  return unwrapList(await mobileRequest<PaginatedResponse<Farm> | Farm[]>("/api/v1/farms/"));
}
export async function getFarm(id: number | string): Promise<Farm> {
  return mobileRequest<Farm>(`/api/v1/farms/${id}/`);
}
export async function createFarm(payload: FarmPayload): Promise<Farm> {
  return mobileRequest<Farm>("/api/v1/farms/", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}
export async function updateFarm(id: number | string, payload: Partial<FarmPayload>): Promise<Farm> {
  return mobileRequest<Farm>(`/api/v1/farms/${id}/`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}
export async function deleteFarm(id: number | string): Promise<void> {
  await mobileRequest<void>(`/api/v1/farms/${id}/`, { method: "DELETE" });
}

// Crops
export async function listCrops(farmId?: number | string): Promise<Crop[]> {
  const q = farmId ? buildQuery({ farm: farmId }) : "";
  return unwrapList(await mobileRequest<PaginatedResponse<Crop> | Crop[]>(`/api/v1/crops/${q}`));
}
export async function getCrop(id: number | string): Promise<Crop> {
  return mobileRequest<Crop>(`/api/v1/crops/${id}/`);
}
export async function createCrop(payload: CropPayload): Promise<Crop> {
  return mobileRequest<Crop>("/api/v1/crops/", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}
export async function updateCrop(id: number | string, payload: Partial<CropPayload>): Promise<Crop> {
  return mobileRequest<Crop>(`/api/v1/crops/${id}/`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}
export async function deleteCrop(id: number | string): Promise<void> {
  await mobileRequest<void>(`/api/v1/crops/${id}/`, { method: "DELETE" });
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
