export interface MobileProfile {
  email: string;
  full_name: string;
  role: string;
  email_verified: boolean;
  mobile_number?: string;
  country?: string;
  state?: string;
  account_type?: "farmer" | "farm_manager" | "agricultural_business" | string;
}

export interface PaginatedResponse<T> {
  count: number;
  next: string | null;
  previous: string | null;
  results: T[];
}

export interface Farm {
  id: string;
  owner_id: number;
  can_manage: boolean;
  name: string;
  location: string;
  land_area_acres: string;
  soil_type: string;
  water_source: string;
  irrigation_type: string;
  has_cover_image: boolean;
  crop_count: number;
  member_count: number;
  created_at: string;
  updated_at: string;
}

export interface FarmPayload {
  name: string;
  location?: string;
  land_area_acres: string;
  soil_type?: string;
  water_source?: string;
  irrigation_type?: string;
}

export interface FarmMember {
  id: number;
  farm: string;
  user_email: string;
  full_name: string;
  role: string;
  is_owner: boolean;
  created_at: string;
}

export interface FarmActivity {
  id: string;
  farm: string;
  farm_name: string;
  crop: string | null;
  crop_name: string;
  activity_type: string;
  activity_type_label: string;
  title: string;
  description: string;
  performed_on: string;
  quantity: string | null;
  unit: string;
  cost: string | null;
  has_attachment: boolean;
  created_by_name: string;
  can_edit: boolean;
  can_delete: boolean;
  created_at: string;
  updated_at: string;
}

export interface FarmActivityPayload {
  farm: string;
  crop?: string | null;
  activity_type: string;
  title: string;
  description?: string;
  performed_on: string;
  quantity?: string | null;
  unit?: string;
  cost?: string | null;
}

export interface FarmSummary {
  farm_count: number;
  total_acres: string;
  allocated_acres: string;
  unallocated_acres: string;
  primary_farm_name: string;
  crop_count: number;
  active_crop_count: number;
  total_plants: number;
  status_counts: Record<string, number>;
  monthly_activity_trend: { label: string; activities: number; cost: number }[];
  recent_activities: {
    id: string;
    title: string;
    farm_name: string;
    crop_name: string;
    activity_type: string;
    activity_type_label: string;
    performed_on: string;
    cost: string | null;
  }[];
  upcoming_harvests: {
    id: string;
    name: string;
    variety: string;
    farm_name: string;
    growth_stage_label: string;
    expected_harvest_on: string;
    area_acres: string;
  }[];
  total_activity_cost?: string;
  activity_count?: number;
}

export interface Crop {
  id: string;
  farm: string;
  farm_name: string;
  can_manage: boolean;
  name: string;
  category: string;
  category_label: string;
  variety: string;
  area_acres: string;
  plant_count: number | null;
  planted_on: string | null;
  expected_harvest_on: string | null;
  status: string;
  growth_stage: string;
  growth_stage_label: string;
  has_photo: boolean;
  stage_log_count: number;
  notes: string;
  created_at: string;
  updated_at: string;
}

export interface CropPayload {
  farm: string;
  name: string;
  category?: string;
  variety?: string;
  area_acres: string;
  planted_on?: string | null;
  expected_harvest_on?: string | null;
  status?: string;
  growth_stage?: string;
  notes?: string;
}

export interface InventoryItem {
  id: string;
  farm: string;
  farm_name: string;
  name: string;
  category: string;
  category_label: string;
  sku: string;
  quantity: string;
  unit: string;
  reorder_level: string;
  purchase_price: string | null;
  total_value: string;
  supplier: string;
  expiry_date: string | null;
  expiry_status: "none" | "ok" | "expiring_soon" | "expired" | string;
  is_low_stock: boolean;
  storage_location: string;
  notes: string;
  can_manage: boolean;
  can_delete: boolean;
  transaction_count: number;
  created_at: string;
  updated_at: string;
}

export interface InventoryItemPayload {
  farm: string;
  name: string;
  category: string;
  sku?: string;
  quantity: string;
  unit: string;
  reorder_level?: string;
  purchase_price?: string | null;
  supplier?: string;
  expiry_date?: string | null;
  storage_location?: string;
  notes?: string;
}

export interface InventoryReport {
  total_items?: number;
  low_stock_count?: number;
  expired_count?: number;
  expiring_soon_count?: number;
  total_stock_value?: string;
  categories?: { category: string; label: string; count: number; total_value?: string }[];
  [key: string]: unknown;
}

export interface ProduceListing {
  id: string;
  seller_id: number;
  seller_name: string;
  is_owner: boolean;
  is_saved: boolean;
  farm: string | null;
  farm_name: string;
  crop: string | null;
  crop_name: string;
  title: string;
  category: string;
  category_label: string;
  variety: string;
  description: string;
  price_per_unit: string;
  unit: string;
  quantity_available: string;
  min_order_quantity: string;
  is_organic: boolean;
  availability_status: "available" | "low_stock" | "sold_out" | string;
  availability_status_label: string;
  available_from: string | null;
  location_name: string;
  district: string;
  state: string;
  country: string;
  postal_code: string;
  distance_km: number | null;
  has_photo: boolean;
  created_at: string;
  updated_at: string;
}

export interface ProduceListingPayload {
  title: string;
  category: string;
  variety?: string;
  description?: string;
  price_per_unit: string;
  unit: string;
  quantity_available: string;
  min_order_quantity?: string;
  is_organic?: boolean;
  location_name?: string;
  district?: string;
  state?: string;
  farm?: string | null;
  crop?: string | null;
}

export interface ListingContact {
  seller_name: string;
  email: string;
  mobile_number: string;
  location_name: string;
  district: string;
  state: string;
  postal_code: string;
}

export interface OrderStatusHistory {
  id: number;
  from_status: string;
  to_status: string;
  to_status_label: string;
  changed_by_name: string;
  note: string;
  created_at: string;
}

export interface ProduceOrder {
  id: string;
  listing: string;
  listing_title: string;
  listing_unit: string;
  listing_location: string;
  listing_available_quantity: string;
  buyer: number;
  buyer_name: string;
  buyer_email: string;
  seller: number;
  seller_name: string;
  seller_email: string;
  seller_phone: string;
  user_role: "buyer" | "seller" | "";
  quantity: string;
  unit_price: string;
  total_price: string;
  discount_amount: string;
  final_payable_amount: string;
  payment_method: "online_upi" | "pay_at_pickup" | string;
  payment_method_label: string;
  payment_status: "pending" | "paid" | "failed" | string;
  payment_status_label: string;
  razorpay_order_id: string;
  razorpay_payment_id: string;
  payment_failure_reason: string;
  paid_at: string | null;
  status: string;
  status_label: string;
  inventory_deducted: boolean;
  rejection_reason: string;
  status_note: string;
  delivery_location: string;
  contact_phone: string;
  notes: string;
  allowed_next_statuses: string[];
  status_history: OrderStatusHistory[];
  created_at: string;
  updated_at: string;
}

export interface CreateOrderPayload {
  listing: string;
  quantity: string;
  payment_method: "online_upi" | "pay_at_pickup";
  delivery_location?: string;
  contact_phone?: string;
  notes?: string;
}

export interface PaymentIntentResponse {
  key_id: string;
  razorpay_order_id: string;
  amount_paise: number;
  currency: string;
  amount: string;
  discount_percent: string;
  discount_amount: string;
  final_payable_amount: string;
  order_id: string;
  listing_title: string;
  buyer_name: string;
  buyer_email: string;
  contact_phone: string;
}

export interface MarketplaceNotification {
  id: number;
  order: string | null;
  notification_type: string;
  title: string;
  message: string;
  is_read: boolean;
  created_at: string;
}
