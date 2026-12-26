export interface MobileProfile {
  email: string;
  full_name: string;
  role: string;
  email_verified: boolean;
  mobile_number?: string;
  country?: string;
  state?: string;
  upi_id?: string;
  account_type?: "farmer" | "farm_manager" | "agricultural_business" | string;
}

export interface PaginatedResponse<T> {
  count: number;
  next: string | null;
  previous: string | null;
  results: T[];
}

export interface SelectedUploadFile {
  uri: string;
  name: string;
  type: string;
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
  category_distribution?: { key: string; name: string; value: number; acres: string }[];
  growth_stage_counts?: { key: string; name: string; value: number }[];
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
  plant_count?: number | null;
  planted_on?: string | null;
  expected_harvest_on?: string | null;
  status?: string;
  growth_stage?: string;
  notes?: string;
}

export interface CropStageLog {
  id: string;
  crop: string;
  stage: string;
  stage_label: string;
  observed_on: string;
  plant_count: number | null;
  health_status: "healthy" | "watch" | "stressed" | "diseased" | string;
  health_status_label: string;
  notes: string;
  has_photo: boolean;
  recorded_by_name: string;
  created_at: string;
}

export interface CropStageLogPayload {
  stage: string;
  observed_on: string;
  plant_count?: number | null;
  health_status: string;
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

export interface StockTransaction {
  id: string;
  item: string;
  item_name: string;
  unit: string;
  farm: string;
  farm_name: string;
  crop: string | null;
  crop_name: string;
  transaction_type: "purchase" | "usage" | "return" | "waste" | string;
  transaction_type_label: string;
  quantity: string;
  unit_price: string | null;
  supplier: string;
  performed_on: string;
  notes: string;
  recorded_by_name: string;
  created_at: string;
}

export interface StockTransactionPayload {
  transaction_type: "purchase" | "usage" | "return" | "waste";
  quantity: string;
  crop?: string | null;
  unit_price?: string | null;
  supplier?: string;
  performed_on: string;
  notes?: string;
}

export interface InventoryReport {
  total_items: number;
  total_value: string;
  low_stock_count: number;
  expired_count: number;
  expiring_soon_count: number;
  purchase_spend_30d: string;
  usage_count_30d: number;
  by_category: { key: string; name: string; count: number; value: string }[];
  low_stock_items: {
    id: string;
    name: string;
    farm_name: string;
    quantity: string;
    reorder_level: string;
    unit: string;
  }[];
  expiring_items: {
    id: string;
    name: string;
    farm_name: string;
    expiry_date: string;
    expiry_status: string;
  }[];
  recent_transactions: StockTransaction[];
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
  availability_status: "available" | "low_stock" | "sold_out" | "paused" | string;
  availability_status_label: string;
  available_from: string | null;
  location_name: string;
  district: string;
  state: string;
  country: string;
  postal_code: string;
  latitude?: number | null;
  longitude?: number | null;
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
  availability_status?: string;
  available_from?: string | null;
  location_name?: string;
  district?: string;
  state?: string;
  country?: string;
  postal_code?: string;
  latitude?: number | null;
  longitude?: number | null;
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
  id: string;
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
  listing_latitude?: number | null;
  listing_longitude?: number | null;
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
  payment_status: "pending" | "paid" | "failed" | "refunded" | string;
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
  pickup_date?: string | null;
  pickup_time_slot?: string;
  pickup_otp?: string;
  has_pickup_otp?: boolean;
  pickup_verified_at?: string | null;
  refund_id?: string;
  refund_amount?: string;
  refund_reason?: string;
  refunded_at?: string | null;
  allowed_next_statuses: string[];
  status_history: OrderStatusHistory[];
  approved_at?: string | null;
  rejected_at?: string | null;
  processing_at?: string | null;
  ready_at?: string | null;
  shipped_at?: string | null;
  delivered_at?: string | null;
  cancelled_at?: string | null;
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
  pickup_date?: string;
  pickup_time_slot?: string;
}

export interface PaymentIntentResponse {
  key_id: string;
  razorpay_order_id: string;
  order_reference?: string;
  merchant_upi_id?: string;
  seller_upi_id?: string;
  upi_source?: string;
  upi_config_issue?: string;
  merchant_name?: string;
  merchant_category_code?: string;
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

export interface MarketplacePaymentConfig {
  online_upi_enabled: boolean;
  direct_upi_enabled?: boolean;
  merchant_upi_id?: string;
  merchant_name?: string;
  merchant_category_code?: string;
  upi_config_issue?: string;
  pay_at_pickup_enabled: boolean;
  advance_discount_percent: string;
}

export interface MarketplaceNotification {
  id: string;
  order: string | null;
  notification_type: string;
  title: string;
  message: string;
  is_read: boolean;
  created_at: string;
}

export interface NotificationFeed {
  count: number;
  unread_count: number;
  results: MarketplaceNotification[];
}

export interface ListingEnquiry {
  id: string;
  listing: string;
  listing_title: string;
  sender: number;
  sender_name: string;
  recipient: number;
  recipient_name: string;
  is_recipient?: boolean;
  message: string;
  reply: string;
  replied_at: string | null;
  created_at: string;
}

export interface ListingReport {
  id: string;
  listing: string;
  listing_title: string;
  reporter: number;
  reporter_name: string;
  reason: string;
  details: string;
  status: "open" | "dismissed" | "actioned" | string;
  status_label: string;
  created_at: string;
  updated_at: string;
}

export interface AdminMarketplaceOverview {
  stats: {
    total_users: number;
    total_listings: number;
    active_listings: number;
    total_orders: number;
    gross_order_volume: string;
    open_reports: number;
  };
  categories: { key: string; name: string; count: number }[];
  reports: ListingReport[];
  users: {
    id: number;
    email: string;
    full_name: string;
    role: string;
    email_verified: boolean;
    is_active: boolean;
    date_joined: string;
  }[];
  recent_orders: ProduceOrder[];
}
