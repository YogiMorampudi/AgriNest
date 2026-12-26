import { lightColors, type ThemeColors } from "./theme";

export function formatINR(value: string | number | null | undefined): string {
  const num = Number(value ?? 0);
  if (Number.isNaN(num)) return "₹0";
  return `₹${num.toLocaleString("en-IN", { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;
}

export function formatDate(value: string | null | undefined): string {
  if (!value) return "—";
  const normalized = /^\d{4}-\d{2}-\d{2}$/.test(value) ? `${value}T00:00:00Z` : value;
  const d = new Date(normalized);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
}

export function formatDateTime(value: string | null | undefined): string {
  if (!value) return "—";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
  });
}

export function todayISO(): string {
  return dateOffsetISO(0);
}

export function dateOffsetISO(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function orderStatusTone(
  status: string,
  palette: ThemeColors = lightColors,
): { bg: string; fg: string } {
  switch (status) {
    case "accepted":
    case "ready":
    case "delivered":
    case "paid":
    case "available":
    case "growing":
    case "active":
    case "ok":
    case "harvested":
    case "healthy":
    case "purchase":
    case "return":
      return { bg: palette.successSoft, fg: palette.success };
    case "pending":
    case "low_stock":
    case "expiring_soon":
    case "planned":
    case "watch":
    case "stressed":
    case "paused":
    case "usage":
    case "waste":
      return { bg: palette.warningSoft, fg: palette.warning };
    case "processing":
    case "shipped":
    case "refunded":
    case "dismissed":
      return { bg: palette.infoSoft, fg: palette.info };
    case "rejected":
    case "cancelled":
    case "failed":
    case "sold_out":
    case "expired":
    case "diseased":
    case "actioned":
      return { bg: palette.dangerSoft, fg: palette.danger };
    default:
      return { bg: palette.primarySoft, fg: palette.primary };
  }
}

export function humanize(value: string | null | undefined): string {
  if (!value) return "—";
  return value
    .replaceAll("_", " ")
    .replace(/\b\w/g, (char) => char.toUpperCase());
}

// Matches backend ProduceListing.Category
export const LISTING_CATEGORIES = [
  { value: "", label: "All" },
  { value: "vegetable", label: "Vegetables" },
  { value: "fruit", label: "Fruits" },
  { value: "grain", label: "Grains" },
  { value: "pulse", label: "Pulses" },
  { value: "spice", label: "Spices" },
  { value: "seed", label: "Seeds" },
  { value: "plant", label: "Plants" },
  { value: "flower", label: "Flowers" },
  { value: "herb", label: "Herbs" },
  { value: "crop", label: "Crops" },
  { value: "other", label: "Other" },
];

export const LISTING_AVAILABILITY = [
  { value: "available", label: "Available" },
  { value: "low_stock", label: "Low Stock" },
  { value: "sold_out", label: "Sold Out" },
  { value: "paused", label: "Paused" },
];

// Matches backend Crop.Category
export const CROP_CATEGORIES = [
  { value: "vegetable", label: "Vegetable" },
  { value: "fruit", label: "Fruit / Orchard" },
  { value: "grain", label: "Grain / Cereal" },
  { value: "legume", label: "Legume / Pulse" },
  { value: "oilseed", label: "Oilseed" },
  { value: "spice", label: "Spice" },
  { value: "cash_crop", label: "Cash Crop" },
  { value: "plantation", label: "Plantation" },
  { value: "herb", label: "Herb" },
  { value: "flower", label: "Flower" },
  { value: "fodder", label: "Fodder" },
  { value: "other", label: "Other" },
];

export const CROP_STATUSES = [
  { value: "planned", label: "Planned" },
  { value: "active", label: "Growing" },
  { value: "harvested", label: "Harvested" },
];

// Matches backend Crop.GrowthStage
export const GROWTH_STAGES = [
  { value: "seed_prep", label: "Seed Prep" },
  { value: "germination", label: "Germination" },
  { value: "seedling", label: "Seedling" },
  { value: "vegetative", label: "Vegetative" },
  { value: "flowering", label: "Flowering" },
  { value: "fruiting", label: "Fruiting" },
  { value: "maturity", label: "Maturity" },
  { value: "harvested", label: "Harvested" },
];

// Matches backend CropStageLog.HealthStatus
export const HEALTH_STATUSES = [
  { value: "healthy", label: "Healthy" },
  { value: "watch", label: "Needs Watch" },
  { value: "stressed", label: "Stressed" },
  { value: "diseased", label: "Pest / Disease" },
];

// Matches backend FarmActivity.ActivityType
export const ACTIVITY_TYPES = [
  { value: "", label: "All" },
  { value: "fertilization", label: "Fertilization" },
  { value: "pest_control", label: "Pest Control" },
  { value: "irrigation", label: "Irrigation" },
  { value: "harvest", label: "Harvest" },
  { value: "planting", label: "Planting" },
  { value: "weeding", label: "Weeding" },
  { value: "pruning", label: "Pruning" },
  { value: "scouting", label: "Scouting" },
  { value: "soil_test", label: "Soil Test" },
  { value: "maintenance", label: "Maintenance" },
  { value: "note", label: "Note" },
  { value: "other", label: "Other" },
];

// Matches backend InventoryItem.Category
export const INVENTORY_CATEGORIES = [
  { value: "", label: "All" },
  { value: "fertilizer", label: "Fertilizers" },
  { value: "pesticide", label: "Pesticides" },
  { value: "herbicide", label: "Herbicides" },
  { value: "seed", label: "Seeds" },
  { value: "tool", label: "Tools" },
  { value: "equipment", label: "Equipment" },
  { value: "fuel", label: "Fuel" },
  { value: "packaging", label: "Packaging" },
  { value: "other", label: "Other" },
];

export const INVENTORY_UNITS = ["kg", "g", "L", "mL", "bags", "packs", "bottles", "boxes", "units"];

export const STOCK_TX_TYPES = [
  { value: "purchase", label: "Purchase (+)" },
  { value: "usage", label: "Usage (-)" },
  { value: "return", label: "Return (+)" },
  { value: "waste", label: "Waste (-)" },
] as const;

// Matches backend FarmMembership.Role
export const FARM_ROLES = [
  { value: "farm_worker", label: "Worker" },
  { value: "farm_manager", label: "Manager" },
  { value: "farmer", label: "Farmer" },
  { value: "farm_admin", label: "Admin" },
];

export const LISTING_UNITS = ["kg", "quintal", "ton", "dozen", "litre", "piece", "box"];

export const PICKUP_TIME_SLOTS = [
  { value: "09:00 AM - 12:00 PM", label: "Morning (9–12)" },
  { value: "12:00 PM - 04:00 PM", label: "Afternoon (12–4)" },
  { value: "04:00 PM - 07:00 PM", label: "Evening (4–7)" },
];

export const REPORT_REASONS = [
  { value: "Inaccurate information", label: "Inaccurate info" },
  { value: "Misleading price", label: "Misleading price" },
  { value: "Out of stock / Unavailable", label: "Unavailable" },
  { value: "Spam or duplicate", label: "Spam / duplicate" },
];
