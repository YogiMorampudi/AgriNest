import { colors } from "./theme";

export function formatINR(value: string | number | null | undefined): string {
  const num = Number(value ?? 0);
  if (Number.isNaN(num)) return "₹0";
  return `₹${num.toLocaleString("en-IN", { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;
}

export function formatDate(value: string | null | undefined): string {
  if (!value) return "—";
  const d = new Date(value);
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

export function orderStatusTone(status: string): { bg: string; fg: string } {
  switch (status) {
    case "accepted":
    case "ready":
    case "delivered":
    case "paid":
    case "available":
    case "growing":
    case "active":
      return { bg: colors.successSoft, fg: colors.success };
    case "pending":
    case "low_stock":
      return { bg: colors.warningSoft, fg: colors.warning };
    case "processing":
    case "shipped":
      return { bg: colors.infoSoft, fg: colors.info };
    case "rejected":
    case "cancelled":
    case "failed":
    case "sold_out":
      return { bg: colors.dangerSoft, fg: colors.danger };
    default:
      return { bg: colors.primarySoft, fg: colors.primary };
  }
}

export function humanize(value: string | null | undefined): string {
  if (!value) return "—";
  return value
    .replaceAll("_", " ")
    .replace(/\b\w/g, (char) => char.toUpperCase());
}

export const LISTING_CATEGORIES = [
  { value: "", label: "All" },
  { value: "vegetables", label: "Vegetables" },
  { value: "fruits", label: "Fruits" },
  { value: "grains", label: "Grains" },
  { value: "pulses", label: "Pulses" },
  { value: "spices", label: "Spices" },
  { value: "dairy", label: "Dairy" },
  { value: "other", label: "Other" },
];

export const CROP_CATEGORIES = [
  { value: "vegetable", label: "Vegetable" },
  { value: "fruit", label: "Fruit" },
  { value: "grain", label: "Grain" },
  { value: "pulse", label: "Pulse" },
  { value: "spice", label: "Spice" },
  { value: "other", label: "Other" },
];

export const GROWTH_STAGES = [
  { value: "seed", label: "Seed" },
  { value: "germination", label: "Germination" },
  { value: "vegetative", label: "Vegetative" },
  { value: "flowering", label: "Flowering" },
  { value: "fruiting", label: "Fruiting" },
  { value: "harvest", label: "Harvest" },
];

export const LISTING_UNITS = ["kg", "quintal", "ton", "dozen", "litre", "piece", "box"];
