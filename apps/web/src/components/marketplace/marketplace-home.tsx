"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  ExternalLink,
  Flower2,
  Heart,
  Leaf,
  List,
  LoaderCircle,
  LocateFixed,
  Mail,
  Map as MapIcon,
  MapPin,
  Moon,
  Package,
  Phone,
  Search,
  ShoppingBag,
  ShoppingCart,
  Sprout,
  Sun,
  Trash2,
  Wheat,
  X,
} from "lucide-react";
import { authRequest } from "@/lib/auth-client";
import { roleDashboard, useAuth } from "@/components/auth/auth-provider";
import { PrivateImage } from "@/components/dashboard/activities-panel";
import type { ApiPage } from "@/lib/api-pagination";
import "./marketplace.css";

export type ProduceCategory =
  | "vegetable"
  | "fruit"
  | "flower"
  | "grain"
  | "pulse"
  | "seed"
  | "plant"
  | "crop"
  | "spice"
  | "herb"
  | "other";

export interface ListingRecord {
  id: string;
  seller_id: number;
  seller_name: string;
  is_owner: boolean;
  is_saved?: boolean;
  title: string;
  category: ProduceCategory;
  category_label: string;
  variety: string;
  description: string;
  price_per_unit: string;
  unit: string;
  quantity_available: string;
  min_order_quantity: string;
  is_organic: boolean;
  availability_status: "available" | "low_stock" | "sold_out" | "paused";
  availability_status_label: string;
  available_from: string | null;
  location_name: string;
  district: string;
  state: string;
  country?: string;
  postal_code?: string;
  latitude: number | null;
  longitude: number | null;
  distance_km: number | null;
  has_photo: boolean;
  created_at: string;
}

interface CartItem {
  listing: ListingRecord;
  quantity: number;
}

interface SellerContact {
  seller_name: string;
  email: string;
  mobile_number: string;
  location_name: string;
  district: string;
  state: string;
}

const categoryFilters: { value: ProduceCategory | "all"; label: string }[] = [
  { value: "all", label: "All produce" },
  { value: "vegetable", label: "Vegetables" },
  { value: "fruit", label: "Fruits" },
  { value: "flower", label: "Flowers" },
  { value: "grain", label: "Grains" },
  { value: "pulse", label: "Pulses" },
  { value: "seed", label: "Seeds" },
  { value: "plant", label: "Plants" },
  { value: "other", label: "Other" },
];

const currency = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 2,
});

function CategoryIcon({ category }: { category: ProduceCategory }) {
  if (category === "flower") return <Flower2 size={38} strokeWidth={1.3} />;
  if (category === "grain") return <Wheat size={38} strokeWidth={1.3} />;
  if (category === "vegetable" || category === "herb") return <Leaf size={38} strokeWidth={1.3} />;
  return <Sprout size={38} strokeWidth={1.3} />;
}

export default function MarketplaceHome() {
  const { user } = useAuth();
  const dashboardHref = user ? roleDashboard(user.role) : "/dashboard";
  const [listings, setListings] = useState<ListingRecord[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [category, setCategory] = useState<ProduceCategory | "all">("all");
  const [organicOnly, setOrganicOnly] = useState(false);
  const [savedOnly, setSavedOnly] = useState(false);
  const [searchText, setSearchText] = useState("");
  const [locationText, setLocationText] = useState("");
  const [radiusKm, setRadiusKm] = useState("50");
  const [ordering, setOrdering] = useState("distance");
  const [minPrice, setMinPrice] = useState("");
  const [maxPrice, setMaxPrice] = useState("");
  const [availabilityFilter, setAvailabilityFilter] = useState("all");
  const [viewMode, setViewMode] = useState<"list" | "map">("list");
  const [cart, setCart] = useState<CartItem[]>([]);
  const [cartOpen, setCartOpen] = useState(false);
  const [cartBusy, setCartBusy] = useState(false);
  const [cartMsg, setCartMsg] = useState("");
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [locStatus, setLocStatus] = useState("");
  const [locBusy, setLocBusy] = useState(false);

  const [selected, setSelected] = useState<ListingRecord | null>(null);
  const [mapSelectedId, setMapSelectedId] = useState<string | null>(null);
  const [contact, setContact] = useState<SellerContact | null>(null);
  const [contactError, setContactError] = useState("");
  const [contactLoading, setContactLoading] = useState(false);
  const [orderQty, setOrderQty] = useState("");
  const [deliveryLocation, setDeliveryLocation] = useState("");
  const [contactPhone, setContactPhone] = useState("");
  const [orderNotes, setOrderNotes] = useState("");
  const [pickupDate, setPickupDate] = useState("");
  const [pickupTimeSlot, setPickupTimeSlot] = useState("09:00 AM - 12:00 PM");
  const [paymentMethod, setPaymentMethod] = useState<"online_upi" | "pay_at_pickup">("online_upi");
  const [orderBusy, setOrderBusy] = useState(false);
  const [orderSuccess, setOrderSuccess] = useState("");
  const [orderError, setOrderError] = useState("");
  const [dark, setDark] = useState(false);

  useEffect(() => {
    const sync = () => {
      const isDark = window.localStorage.getItem("agrinest-theme") === "dark";
      setDark(isDark);
      document.documentElement.classList.toggle("theme-dark", isDark);
    };
    sync();
    window.addEventListener("storage", sync);
    window.addEventListener("agrinest-theme-change", sync);
    return () => {
      window.removeEventListener("storage", sync);
      window.removeEventListener("agrinest-theme-change", sync);
    };
  }, []);

  function toggleTheme() {
    const nextDark = !dark;
    window.localStorage.setItem("agrinest-theme", nextDark ? "dark" : "light");
    document.documentElement.classList.toggle("theme-dark", nextDark);
    setDark(nextDark);
    window.dispatchEvent(new Event("agrinest-theme-change"));
  }

  const fetchListings = useCallback(async () => {
    setLoading(true);
    setError("");
    const params = new URLSearchParams();
    if (category !== "all") params.set("category", category);
    if (organicOnly) params.set("organic", "true");
    if (searchText.trim()) params.set("search", searchText.trim());
    if (locationText.trim()) params.set("location", locationText.trim());
    if (minPrice.trim()) params.set("min_price", minPrice.trim());
    if (maxPrice.trim()) params.set("max_price", maxPrice.trim());
    if (availabilityFilter !== "all") params.set("availability", availabilityFilter);
    if (coords) {
      params.set("lat", String(coords.lat));
      params.set("lng", String(coords.lng));
      if (radiusKm !== "any") params.set("radius_km", radiusKm);
    }
    if (ordering && (ordering !== "distance" || coords)) {
      params.set("ordering", ordering);
    }
    const qs = params.toString();
    const basePath = savedOnly && user ? "/api/v1/marketplace/listings/saved/" : "/api/v1/marketplace/listings/";
    try {
      const data = await authRequest<ApiPage<ListingRecord>>(
        qs ? `${basePath}?${qs}` : basePath,
      );
      setListings(data.results);
      setTotal(data.count);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not load nearby produce.");
    } finally {
      setLoading(false);
    }
  }, [availabilityFilter, category, coords, locationText, maxPrice, minPrice, ordering, organicOnly, radiusKm, savedOnly, searchText, user]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void fetchListings();
    }, 200);
    return () => window.clearTimeout(timer);
  }, [fetchListings]);

  async function geocodeLocation(query: string): Promise<{ lat: number; lng: number } | null> {
    const trimmed = query.trim();
    if (!trimmed) return null;
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 3500);
    try {
      const res = await fetch(
        `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(trimmed)}`,
        { signal: controller.signal, headers: { Accept: "application/json" } },
      );
      if (!res.ok) return null;
      const rows = (await res.json()) as { lat?: string; lon?: string }[];
      const first = rows?.[0];
      if (!first?.lat || !first?.lon) return null;
      const lat = Number(first.lat);
      const lng = Number(first.lon);
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
      return { lat: Number(lat.toFixed(5)), lng: Number(lng.toFixed(5)) };
    } catch {
      return null;
    } finally {
      window.clearTimeout(timer);
    }
  }

  async function handleLocationSearch(event: FormEvent) {
    event.preventDefault();
    const place = locationText.trim();
    if (place && !coords) {
      setLocBusy(true);
      const resolved = await geocodeLocation(place);
      setLocBusy(false);
      if (resolved) {
        setCoords(resolved);
        setLocStatus(
          radiusKm === "any"
            ? `Showing produce in ${place}`
            : `Showing produce in ${place} and within ${radiusKm} km`,
        );
        return;
      }
      setLocStatus(`Showing produce matching "${place}"`);
    }
    void fetchListings();
  }

  function detectLocation() {
    if (!navigator.geolocation) {
      setLocStatus("Location detection is not supported in this browser. Search your village or city manually.");
      return;
    }
    setLocBusy(true);
    setLocStatus("Detecting your current location…");
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setCoords({
          lat: Number(position.coords.latitude.toFixed(5)),
          lng: Number(position.coords.longitude.toFixed(5)),
        });
        setLocationText("");
        setOrdering("distance");
        setLocStatus(`Showing produce near ${position.coords.latitude.toFixed(3)}, ${position.coords.longitude.toFixed(3)}.`);
        setLocBusy(false);
      },
      () => {
        setLocStatus("Location permission denied. Enter your village, town, or city manually.");
        setLocBusy(false);
      },
      { timeout: 10000, maximumAge: 60000 },
    );
  }

  function openListing(item: ListingRecord) {
    setSelected(item);
    setContact(null);
    setContactError("");
    setOrderSuccess("");
    setOrderError("");
    setOrderQty(item.min_order_quantity);
    setContactPhone(user?.mobile_number ?? "");
    setDeliveryLocation(locationText || "");
    setOrderNotes("");
  }

  async function revealContact() {
    if (!selected) return;
    setContactLoading(true);
    setContactError("");
    try {
      const info = await authRequest<SellerContact>(`/api/v1/marketplace/listings/${selected.id}/contact/`);
      setContact(info);
    } catch (reason) {
      setContactError(reason instanceof Error ? reason.message : "Sign in to view seller contact details.");
    } finally {
      setContactLoading(false);
    }
  }

  async function submitOrder(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected) return;
    setOrderBusy(true);
    setOrderError("");
    setOrderSuccess("");
    try {
      const created = await authRequest<{ total_price: string; status_label: string }>(
        "/api/v1/marketplace/orders/",
        {
          method: "POST",
          body: JSON.stringify({
            listing: selected.id,
            quantity: orderQty,
            delivery_location: deliveryLocation.trim(),
            contact_phone: contactPhone.trim(),
            notes: orderNotes.trim(),
            payment_method: paymentMethod,
            ...(pickupDate ? { pickup_date: pickupDate } : {}),
            ...(pickupDate && pickupTimeSlot ? { pickup_time_slot: pickupTimeSlot } : {}),
          }),
        },
      );
      setOrderSuccess(
        `Order request sent (${currency.format(Number(created.total_price))}) · Status: ${created.status_label}. Awaiting seller approval — track updates in Dashboard → Marketplace.`,
      );
      void fetchListings();
    } catch (reason) {
      setOrderError(reason instanceof Error ? reason.message : "Could not place order.");
    } finally {
      setOrderBusy(false);
    }
  }

  function addToCart(item: ListingRecord, qty?: number) {
    const amount = Math.max(Number(item.min_order_quantity) || 1, qty ?? (Number(item.min_order_quantity) || 1));
    setCart((prev) => {
      const existing = prev.find((c) => c.listing.id === item.id);
      if (existing) {
        return prev.map((c) => c.listing.id === item.id ? { ...c, quantity: c.quantity + amount } : c);
      }
      return [...prev, { listing: item, quantity: amount }];
    });
    setCartMsg("");
  }

  async function checkoutCart(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!cart.length || !user) return;
    setCartBusy(true);
    setCartMsg("");
    const data = new FormData(event.currentTarget);
    const deliv = String(data.get("delivery_location") ?? "").trim();
    const phone = String(data.get("contact_phone") ?? "").trim();
    const method = String(data.get("payment_method") ?? "online_upi");
    const pDate = String(data.get("pickup_date") ?? "").trim();
    const pSlot = String(data.get("pickup_time_slot") ?? "").trim();
    try {
      for (const entry of cart) {
        await authRequest("/api/v1/marketplace/orders/", {
          method: "POST",
          body: JSON.stringify({
            listing: entry.listing.id,
            quantity: String(entry.quantity),
            delivery_location: deliv,
            contact_phone: phone,
            payment_method: method,
            ...(pDate ? { pickup_date: pDate } : {}),
            ...(pDate && pSlot ? { pickup_time_slot: pSlot } : {}),
          }),
        });
      }
      setCart([]);
      setCartMsg("Order requests sent (Pending seller approval). Track approvals and updates in Dashboard → Marketplace.");
      void fetchListings();
    } catch (reason) {
      setCartMsg(reason instanceof Error ? reason.message : "Could not complete checkout.");
    } finally {
      setCartBusy(false);
    }
  }

  async function toggleSaveListing(item: ListingRecord) {
    if (!user) return;
    try {
      const res = await authRequest<{ saved: boolean }>(`/api/v1/marketplace/listings/${item.id}/save/`, {
        method: "POST",
      });
      setListings((prev) => prev.map((l) => l.id === item.id ? { ...l, is_saved: res.saved } : l));
    } catch {
      // Ignore transient error.
    }
  }

  const mappable = useMemo(
    () => listings.filter((item) => item.latitude !== null && item.longitude !== null),
    [listings],
  );

  const mapBounds = useMemo(() => {
    const lats = mappable.map((i) => i.latitude as number);
    const lngs = mappable.map((i) => i.longitude as number);
    if (coords) {
      lats.push(coords.lat);
      lngs.push(coords.lng);
    }
    if (!lats.length) return null;
    const minLat = Math.min(...lats);
    const maxLat = Math.max(...lats);
    const minLng = Math.min(...lngs);
    const maxLng = Math.max(...lngs);
    const latSpan = Math.max(0.05, maxLat - minLat);
    const lngSpan = Math.max(0.05, maxLng - minLng);
    return { minLat: minLat - latSpan * 0.15, latSpan: latSpan * 1.3, minLng: minLng - lngSpan * 0.15, lngSpan: lngSpan * 1.3 };
  }, [coords, mappable]);

  const pinPos = (lat: number, lng: number) => {
    if (!mapBounds) return { left: "50%", top: "50%" };
    const x = ((lng - mapBounds.minLng) / mapBounds.lngSpan) * 100;
    const y = (1 - (lat - mapBounds.minLat) / mapBounds.latSpan) * 100;
    return { left: `${Math.max(8, Math.min(92, x))}%`, top: `${Math.max(12, Math.min(90, y))}%` };
  };

  const mapSelected = mappable.find((i) => i.id === mapSelectedId) ?? mappable[0] ?? null;

  return (
    <>
      <section className="market-hero" id="marketplace">
        <div className="market-hero-card">
          <div className="market-hero-top">
            <div>
              <div className="eyebrow"><span className="eyebrow-dot" /> LOCATION-BASED FARM MARKETPLACE</div>
              <h1>Fresh produce, <span>direct from farms near you.</span></h1>
              <p className="market-hero-sub">
                Discover nearby crops, fruits, vegetables, and flowers straight from verified local growers — compare prices, distance, and order directly.
              </p>
            </div>
            <div className="market-cta-group">
              <button
                type="button"
                className="market-loc-btn"
                onClick={() => setCartOpen(true)}
                aria-label="Open shopping cart"
              >
                <ShoppingCart size={15} /> Cart ({cart.length})
              </button>
              <button
                type="button"
                className="market-theme-btn"
                onClick={toggleTheme}
                aria-label={`Switch to ${dark ? "light" : "dark"} theme`}
                title={`Switch to ${dark ? "light" : "dark"} theme`}
              >
                {dark ? <Sun size={17} /> : <Moon size={17} />}
              </button>
              <Link className="button button-green button-small" href={dashboardHref}>
                <Sprout size={15} /> Sell your produce
              </Link>
              {!user && (
                <Link className="button button-dark button-small" href="/register">
                  Join AgriNest <ArrowRight size={14} />
                </Link>
              )}
            </div>
          </div>

          <form
            className="market-location-bar"
            onSubmit={handleLocationSearch}
          >
            <button type="button" className="market-loc-btn" onClick={detectLocation} disabled={locBusy}>
              {locBusy ? <LoaderCircle className="farms-spinner" size={15} /> : <LocateFixed size={15} />}
              Near me
            </button>
            <label className="market-input-wrap">
              <MapPin size={15} aria-hidden="true" />
              <input
                type="text"
                value={locationText}
                onChange={(e) => {
                  setLocationText(e.target.value);
                  if (e.target.value.trim()) setCoords(null);
                }}
                placeholder="Village, town, district, city, or PIN code"
                aria-label="Search by village, city, or PIN code"
              />
            </label>
            <label className="market-input-wrap">
              <Search size={15} aria-hidden="true" />
              <input
                type="search"
                value={searchText}
                onChange={(e) => setSearchText(e.target.value)}
                placeholder="Search tomatoes, mangoes, roses, paddy…"
                aria-label="Search produce"
              />
            </label>
            <select
              className="market-select"
              aria-label="Search radius"
              value={radiusKm}
              onChange={(e) => setRadiusKm(e.target.value)}
              disabled={!coords && !locationText.trim()}
            >
              <option value="10">Within 10 km</option>
              <option value="25">Within 25 km</option>
              <option value="50">Within 50 km</option>
              <option value="100">Within 100 km</option>
              <option value="any">Any distance</option>
            </select>
            <button type="submit" className="market-search-btn">
              <Search size={14} /> Find produce
            </button>
          </form>

          {(locStatus || coords) && (
            <div className="market-loc-status" role="status">
              <MapPin size={13} />
              <span>{locStatus}</span>
              {coords && (
                <button type="button" onClick={() => { setCoords(null); setLocStatus(""); }}>
                  Clear GPS
                </button>
              )}
            </div>
          )}
        </div>
      </section>

      <section className="market-section" aria-label="Nearby produce listings">
        <div className="market-controls">
          <div className="market-chips" role="tablist" aria-label="Produce categories">
            {categoryFilters.map((cat) => (
              <button
                key={cat.value}
                type="button"
                className={`market-chip ${category === cat.value ? "is-active" : ""}`}
                onClick={() => setCategory(cat.value)}
              >
                {cat.label}
              </button>
            ))}
            <button
              type="button"
              className={`market-chip ${organicOnly ? "is-active" : ""}`}
              onClick={() => setOrganicOnly((v) => !v)}
            >
              <Leaf size={13} /> Organic only
            </button>
            {user && (
              <button
                type="button"
                className={`market-chip ${savedOnly ? "is-active" : ""}`}
                onClick={() => setSavedOnly((v) => !v)}
              >
                <Heart size={13} /> Saved
              </button>
            )}
          </div>
          <div className="market-view-tools">
            <input
              type="number"
              className="market-select"
              style={{ width: 88 }}
              placeholder="Min ₹"
              value={minPrice}
              onChange={(e) => setMinPrice(e.target.value)}
              aria-label="Minimum price"
            />
            <input
              type="number"
              className="market-select"
              style={{ width: 88 }}
              placeholder="Max ₹"
              value={maxPrice}
              onChange={(e) => setMaxPrice(e.target.value)}
              aria-label="Maximum price"
            />
            <select
              className="market-select"
              aria-label="Filter by availability"
              value={availabilityFilter}
              onChange={(e) => setAvailabilityFilter(e.target.value)}
            >
              <option value="all">All available</option>
              <option value="available">In stock</option>
              <option value="low_stock">Low stock</option>
            </select>
            <select
              className="market-select"
              aria-label="Sort listings"
              value={ordering}
              onChange={(e) => setOrdering(e.target.value)}
            >
              <option value="distance">Nearest first</option>
              <option value="-created_at">Newest first</option>
              <option value="price_per_unit">Price: Low to High</option>
              <option value="-price_per_unit">Price: High to Low</option>
            </select>
            <div className="market-toggle" role="group" aria-label="View mode">
              <button type="button" className={viewMode === "list" ? "is-active" : ""} onClick={() => setViewMode("list")}>
                <List size={14} /> List
              </button>
              <button type="button" className={viewMode === "map" ? "is-active" : ""} onClick={() => setViewMode("map")}>
                <MapIcon size={14} /> Map
              </button>
            </div>
          </div>
        </div>

        {error && (
          <div className="market-empty" role="alert">
            <AlertCircle size={24} />
            <p>{error}</p>
          </div>
        )}

        {loading ? (
          <div className="market-empty" role="status">
            <LoaderCircle className="farms-spinner" size={26} />
            <p>Finding fresh produce near you…</p>
          </div>
        ) : listings.length === 0 ? (
          <div className="market-empty">
            <Package size={32} />
            <h2>{locationText.trim() || coords ? "No products available in this location" : "No produce listings found here yet"}</h2>
            <p>
              Try expanding your radius, clearing filters, or searching another village, city, district, state, or PIN code. Farmers can publish fresh harvests directly from their AgriNest dashboard.
            </p>
            <div className="market-cta-group">
              {(category !== "all" || organicOnly || searchText || locationText || coords) && (
                <button
                  type="button"
                  className="market-loc-btn"
                  onClick={() => {
                    setCategory("all");
                    setOrganicOnly(false);
                    setSearchText("");
                    setLocationText("");
                    setCoords(null);
                    setLocStatus("");
                  }}
                >
                  Clear filters
                </button>
              )}
              <Link className="button button-green button-small" href={dashboardHref}>
                List your produce <ArrowRight size={14} />
              </Link>
            </div>
          </div>
        ) : viewMode === "list" ? (
          <>
            <p style={{ margin: "0 0 12px", fontSize: 12, color: "#5c7063" }}>
              Showing <strong>{listings.length}</strong> of <strong>{total}</strong> available {total === 1 ? "listing" : "listings"}
            </p>
            <div className="market-grid">
              {listings.map((item) => (
                <button type="button" className="listing-card" key={item.id} onClick={() => openListing(item)}>
                  <div className="listing-media">
                    {item.has_photo ? (
                      <PrivateImage
                        path={`/api/v1/marketplace/listings/${item.id}/photo/`}
                        alt={item.title}
                        fallback={<CategoryIcon category={item.category} />}
                      />
                    ) : (
                      <CategoryIcon category={item.category} />
                    )}
                    <div className="listing-badges">
                      <span className={`listing-pill ${item.is_organic ? "listing-pill-organic" : ""}`}>
                        {item.is_organic ? "Organic" : item.category_label}
                      </span>
                      <span className="listing-pill">{item.availability_status_label}</span>
                      {item.distance_km !== null && (
                        <span className="listing-pill listing-pill-distance">{item.distance_km} km away</span>
                      )}
                    </div>
                  </div>
                  <div className="listing-body">
                    <div className="listing-title-row">
                      <h3>{item.title}</h3>
                      <span className="listing-price">
                        {currency.format(Number(item.price_per_unit))}<small>/{item.unit}</small>
                      </span>
                    </div>
                    <div className="listing-meta">
                      <span>
                        <MapPin size={13} />{" "}
                        {[item.location_name, item.district, item.state, item.country].filter(Boolean).join(", ")}
                      </span>
                      <span><Package size={13} /> {item.quantity_available} {item.unit} available</span>
                    </div>
                    <div className="listing-footer">
                      <span>Seller: <strong>{item.seller_name}</strong></span>
                      <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
                        <Link href={`/marketplace/${item.id}`} onClick={(e) => e.stopPropagation()} style={{ color: "var(--emerald)", fontWeight: 700 }}>
                          Details
                        </Link>
                        {user && (
                          <span
                            role="button"
                            tabIndex={0}
                            aria-label="Save listing"
                            onClick={(e) => { e.stopPropagation(); void toggleSaveListing(item); }}
                            onKeyDown={(e) => { if (e.key === "Enter") { e.stopPropagation(); void toggleSaveListing(item); } }}
                          >
                            <Heart size={13} fill={item.is_saved ? "#1f6b41" : "none"} />
                          </span>
                        )}
                        {!item.is_owner && (
                          <span
                            role="button"
                            tabIndex={0}
                            aria-label="Add to cart"
                            onClick={(e) => { e.stopPropagation(); addToCart(item); }}
                            onKeyDown={(e) => { if (e.key === "Enter") { e.stopPropagation(); addToCart(item); } }}
                          >
                            <ShoppingCart size={13} />
                          </span>
                        )}
                      </span>
                    </div>
                  </div>
                </button>
              ))}
            </div>
          </>
        ) : (
          <div className="market-map-layout">
            <div className="market-map-canvas" aria-label="Map view of nearby produce listings">
              {coords && mapBounds && (
                <div className="map-user-pin" style={pinPos(coords.lat, coords.lng)} title="Your location" />
              )}
              {mappable.map((item) => (
                <button
                  type="button"
                  key={item.id}
                  className={`map-pin map-pin-${item.category} ${mapSelected?.id === item.id ? "is-selected" : ""}`}
                  style={pinPos(item.latitude as number, item.longitude as number)}
                  onClick={() => setMapSelectedId(item.id)}
                  title={`${item.title} (${item.category_label})`}
                >
                  <MapPin size={12} /> ₹{Number(item.price_per_unit).toFixed(0)}/{item.unit}
                </button>
              ))}
              {mappable.length === 0 && (
                <div className="market-empty" style={{ border: 0, height: "100%", alignContent: "center" }}>
                  <MapIcon size={28} />
                  <p>No listings in this result have GPS coordinates yet. Switch to List view to browse all {total} listings.</p>
                </div>
              )}
              <div className="map-legend">
                <span><strong>{mappable.length}</strong> mapped</span>
                {coords && <span>● Your GPS</span>}
              </div>
            </div>
            <div>
              {mapSelected ? (
                <div className="listing-card" style={{ cursor: "default" }}>
                  <div className="listing-media">
                    {mapSelected.has_photo ? (
                      <PrivateImage
                        path={`/api/v1/marketplace/listings/${mapSelected.id}/photo/`}
                        alt={mapSelected.title}
                        fallback={<CategoryIcon category={mapSelected.category} />}
                      />
                    ) : (
                      <CategoryIcon category={mapSelected.category} />
                    )}
                  </div>
                  <div className="listing-body">
                    <div className="listing-title-row">
                      <h3>{mapSelected.title}</h3>
                      <span className="listing-price">
                        {currency.format(Number(mapSelected.price_per_unit))}<small>/{mapSelected.unit}</small>
                      </span>
                    </div>
                    <div className="listing-meta">
                      <span><MapPin size={13} /> {mapSelected.location_name}{mapSelected.state ? `, ${mapSelected.state}` : ""}</span>
                      {mapSelected.distance_km !== null && <span>{mapSelected.distance_km} km away</span>}
                    </div>
                    <p style={{ margin: 0, fontSize: 12, color: "#556a5d" }}>
                      {mapSelected.quantity_available} {mapSelected.unit} available · Min order {mapSelected.min_order_quantity} {mapSelected.unit}
                    </p>
                    <div className="market-cta-group" style={{ marginTop: 6 }}>
                      <button type="button" className="market-search-btn" onClick={() => openListing(mapSelected)}>
                        View &amp; Order
                      </button>
                      <a
                        className="market-loc-btn"
                        href={`https://www.google.com/maps?q=${mapSelected.latitude},${mapSelected.longitude}`}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        Google Maps <ExternalLink size={13} />
                      </a>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="market-empty"><p>Select a pin on the map to preview the produce listing.</p></div>
              )}
            </div>
          </div>
        )}
      </section>

      {selected && (
        <div className="market-modal-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) setSelected(null); }}>
          <div className="market-modal" role="dialog" aria-modal="true" aria-labelledby="listing-modal-title">
            <div className="market-modal-head">
              <div>
                <span className="section-kicker">{selected.category_label.toUpperCase()} {selected.is_organic ? "· ORGANIC" : ""}</span>
                <h2 id="listing-modal-title">{selected.title}</h2>
              </div>
              <button type="button" className="market-loc-btn" onClick={() => setSelected(null)} aria-label="Close listing details">
                <X size={16} />
              </button>
            </div>
            {selected.has_photo && (
              <div style={{ width: "100%", height: 210, overflow: "hidden", borderRadius: 14, marginBottom: 12 }}>
                <PrivateImage
                  path={`/api/v1/marketplace/listings/${selected.id}/photo/`}
                  alt={selected.title}
                  className="listing-modal-photo"
                  fallback={<div className="listing-media" style={{ height: 210 }}><CategoryIcon category={selected.category} /></div>}
                />
              </div>
            )}
            <div className="listing-meta" style={{ marginBottom: 10 }}>
              <span className="listing-price">
                {currency.format(Number(selected.price_per_unit))}<small>/{selected.unit}</small>
              </span>
              <span><Package size={14} /> {selected.quantity_available} {selected.unit} available</span>
              <span><MapPin size={14} /> {selected.location_name}{selected.district ? `, ${selected.district}` : ""}{selected.state ? `, ${selected.state}` : ""}</span>
              {selected.distance_km !== null && <span><strong>{selected.distance_km} km</strong> away</span>}
            </div>
            {selected.description && (
              <p style={{ margin: "0 0 12px", color: "#4a6152", fontSize: 13, lineHeight: 1.6 }}>{selected.description}</p>
            )}

            {contact ? (
              <div className="market-contact-card">
                <strong>Seller: {contact.seller_name}</strong>
                <span><Phone size={13} /> {contact.mobile_number || "Not provided"}</span>
                <span><Mail size={13} /> {contact.email}</span>
              </div>
            ) : (
              <div className="market-cta-group">
                {user ? (
                  <button type="button" className="market-loc-btn" onClick={() => void revealContact()} disabled={contactLoading}>
                    {contactLoading ? <LoaderCircle className="farms-spinner" size={14} /> : <Phone size={14} />}
                    Show seller contact
                  </button>
                ) : (
                  <Link className="market-loc-btn" href="/login">
                    Sign in to contact seller &amp; order
                  </Link>
                )}
                {selected.latitude !== null && selected.longitude !== null && (
                  <a
                    className="market-chip"
                    href={`https://www.google.com/maps?q=${selected.latitude},${selected.longitude}`}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    Open in Google Maps <ExternalLink size={13} />
                  </a>
                )}
              </div>
            )}
            {contactError && <p className="farms-error" role="alert" style={{ marginTop: 8 }}>{contactError}</p>}

            {user && !selected.is_owner && (
              <form className="market-order-form" onSubmit={(e) => void submitOrder(e)}>
                <strong style={{ fontSize: 14, color: "#183126", display: "flex", alignItems: "center", gap: 6 }}>
                  <ShoppingBag size={16} /> Place an order
                </strong>
                <div className="market-order-row">
                  <label>
                    Quantity ({selected.unit}, min {selected.min_order_quantity})
                    <input
                      type="number"
                      min={selected.min_order_quantity}
                      max={selected.quantity_available}
                      step="0.01"
                      value={orderQty}
                      onChange={(e) => setOrderQty(e.target.value)}
                      required
                    />
                  </label>
                  <label>
                    Your phone number
                    <input
                      type="tel"
                      value={contactPhone}
                      onChange={(e) => setContactPhone(e.target.value)}
                      placeholder="+91 98765 43210"
                      required
                    />
                  </label>
                </div>
                <label>
                  Delivery / pickup location
                  <input
                    type="text"
                    value={deliveryLocation}
                    onChange={(e) => setDeliveryLocation(e.target.value)}
                    placeholder="Village, street, or market point"
                    required
                  />
                </label>
                <label>
                  Payment method
                  <select
                    value={paymentMethod}
                    onChange={(e) => setPaymentMethod(e.target.value as "online_upi" | "pay_at_pickup")}
                  >
                    <option value="online_upi">Online / UPI (Google Pay, PhonePe, Paytm, QR)</option>
                    <option value="pay_at_pickup">Pay at Pickup</option>
                  </select>
                </label>
                <div className="market-order-row">
                  <label>
                    Pickup date (optional)
                    <input
                      type="date"
                      value={pickupDate}
                      min={new Date().toISOString().slice(0, 10)}
                      onChange={(e) => setPickupDate(e.target.value)}
                    />
                  </label>
                  <label>
                    Pickup time slot
                    <select value={pickupTimeSlot} onChange={(e) => setPickupTimeSlot(e.target.value)}>
                      <option value="09:00 AM - 12:00 PM">09:00 AM - 12:00 PM</option>
                      <option value="12:00 PM - 04:00 PM">12:00 PM - 04:00 PM</option>
                      <option value="04:00 PM - 07:00 PM">04:00 PM - 07:00 PM</option>
                    </select>
                  </label>
                </div>
                <label>
                  Notes for seller (optional)
                  <textarea rows={2} value={orderNotes} onChange={(e) => setOrderNotes(e.target.value)} maxLength={500} />
                </label>
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
                  <span style={{ fontSize: 13, color: "#365242" }}>
                    Estimated total: <strong>{currency.format((Number(orderQty) || 0) * Number(selected.price_per_unit))}</strong>
                  </span>
                  <button type="submit" className="market-search-btn" disabled={orderBusy}>
                    {orderBusy ? <LoaderCircle className="farms-spinner" size={14} /> : <ShoppingBag size={14} />}
                    Request order
                  </button>
                </div>
                {orderError && <p className="farms-error" role="alert">{orderError}</p>}
                {orderSuccess && (
                  <p className="farms-notice" role="status" style={{ display: "flex", alignItems: "center", gap: 6 }}>
                    <CheckCircle2 size={15} /> {orderSuccess}
                  </p>
                )}
              </form>
            )}
            {selected.is_owner && (
              <p style={{ marginTop: 12, fontSize: 12, color: "#5c7063" }}>
                This is your listing. Manage availability and incoming orders in <Link href={dashboardHref} style={{ color: "#1f6b41", fontWeight: 700 }}>Dashboard → Marketplace</Link>.
              </p>
            )}
          </div>
        </div>
      )}

      {cartOpen && (
        <div className="market-modal-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) setCartOpen(false); }}>
          <div className="market-modal" role="dialog" aria-modal="true" aria-labelledby="cart-modal-title">
            <div className="market-modal-head">
              <div>
                <span className="section-kicker">YOUR BASKET</span>
                <h2 id="cart-modal-title">Produce Cart ({cart.length})</h2>
              </div>
              <button type="button" className="market-loc-btn" onClick={() => setCartOpen(false)} aria-label="Close cart">
                <X size={16} />
              </button>
            </div>
            {cart.length === 0 ? (
              <p style={{ fontSize: 13, color: "var(--muted)" }}>{cartMsg || "Your cart is empty. Add fresh produce from the marketplace."}</p>
            ) : (
              <>
                <div style={{ display: "grid", gap: 10, marginBottom: 14 }}>
                  {cart.map((entry) => (
                    <div key={entry.listing.id} className="market-contact-card" style={{ margin: 0, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                      <div>
                        <strong>{entry.listing.title}</strong>
                        <div style={{ fontSize: 12 }}>
                          {entry.quantity} {entry.listing.unit} × {currency.format(Number(entry.listing.price_per_unit))} ={" "}
                          <strong>{currency.format(entry.quantity * Number(entry.listing.price_per_unit))}</strong>
                        </div>
                      </div>
                      <button
                        type="button"
                        className="market-theme-btn"
                        aria-label={`Remove ${entry.listing.title}`}
                        onClick={() => setCart((p) => p.filter((c) => c.listing.id !== entry.listing.id))}
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  ))}
                </div>
                {user ? (
                  <form className="market-order-form" onSubmit={(e) => void checkoutCart(e)}>
                    <div className="market-order-row">
                      <label>
                        Delivery / pickup location
                        <input name="delivery_location" defaultValue={locationText} required placeholder="Village, street, or market" />
                      </label>
                      <label>
                        Contact phone
                        <input name="contact_phone" defaultValue={user.mobile_number ?? ""} required />
                      </label>
                    </div>
                    <label>
                      Payment method
                      <select name="payment_method" defaultValue="online_upi">
                        <option value="online_upi">Online / UPI (Google Pay, PhonePe, Paytm, QR)</option>
                        <option value="pay_at_pickup">Pay at Pickup</option>
                      </select>
                    </label>
                    <div className="market-order-row">
                      <label>
                        Pickup date (optional)
                        <input name="pickup_date" type="date" min={new Date().toISOString().slice(0, 10)} />
                      </label>
                      <label>
                        Pickup time slot
                        <select name="pickup_time_slot" defaultValue="09:00 AM - 12:00 PM">
                          <option value="09:00 AM - 12:00 PM">09:00 AM - 12:00 PM</option>
                          <option value="12:00 PM - 04:00 PM">12:00 PM - 04:00 PM</option>
                          <option value="04:00 PM - 07:00 PM">04:00 PM - 07:00 PM</option>
                        </select>
                      </label>
                    </div>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                      <strong>
                        Total: {currency.format(cart.reduce((s, c) => s + c.quantity * Number(c.listing.price_per_unit), 0))}
                      </strong>
                      <button type="submit" className="market-search-btn" disabled={cartBusy}>
                        {cartBusy ? "Sending requests…" : "Send order requests"}
                      </button>
                    </div>
                    {cartMsg && <p style={{ fontSize: 12, margin: 0 }}>{cartMsg}</p>}
                  </form>
                ) : (
                  <Link href="/login" className="market-search-btn">Sign in to checkout</Link>
                )}
              </>
            )}
          </div>
        </div>
      )}
    </>
  );
}
