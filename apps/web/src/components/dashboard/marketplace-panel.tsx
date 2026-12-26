"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import {
  AlertCircle,
  CheckCircle2,
  CreditCard,
  LoaderCircle,
  LocateFixed,
  MapPin,
  Package,
  Pencil,
  Plus,
  RefreshCw,
  ShoppingBag,
  Smartphone,
  Store,
  Trash2,
} from "lucide-react";
import { authRequest } from "@/lib/auth-client";
import type { ApiPage } from "@/lib/api-pagination";
import { GlassButton, GlassCard, GlassModal } from "./glass";
import type { ListingRecord, ProduceCategory } from "@/components/marketplace/marketplace-home";
import "@/components/marketplace/marketplace.css";

interface OrderStatusHistoryItem {
  id: string;
  from_status: string;
  to_status: string;
  to_status_label: string;
  changed_by_name: string;
  note: string;
  created_at: string;
}

type OrderStatus =
  | "pending"
  | "accepted"
  | "rejected"
  | "processing"
  | "ready"
  | "shipped"
  | "delivered"
  | "cancelled";

interface OrderRecord {
  id: string;
  listing_title: string;
  listing_unit: string;
  listing_location: string;
  listing_available_quantity?: string;
  buyer_name: string;
  buyer_email?: string;
  seller_name: string;
  seller_email?: string;
  seller_phone?: string;
  user_role: "buyer" | "seller";
  quantity: string;
  unit_price: string;
  total_price: string;
  discount_amount?: string;
  final_payable_amount?: string;
  payment_method?: "online_upi" | "pay_at_pickup";
  payment_method_label?: string;
  payment_status?: "pending" | "paid" | "failed" | "refunded";
  payment_status_label?: string;
  razorpay_order_id?: string;
  razorpay_payment_id?: string;
  payment_failure_reason?: string;
  paid_at?: string | null;
  pickup_date?: string | null;
  pickup_time_slot?: string;
  pickup_otp?: string;
  has_pickup_otp?: boolean;
  pickup_verified_at?: string | null;
  refund_id?: string;
  refund_amount?: string;
  refund_reason?: string;
  refunded_at?: string | null;
  status: OrderStatus;
  status_label: string;
  rejection_reason?: string;
  status_note?: string;
  delivery_location: string;
  contact_phone: string;
  notes: string;
  allowed_next_statuses?: OrderStatus[];
  status_history?: OrderStatusHistoryItem[];
  created_at: string;
  updated_at?: string;
}

interface RazorpayCheckoutInit {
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

interface RazorpaySuccessResponse {
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
}

interface RazorpayFailureResponse {
  error?: { description?: string; reason?: string };
}

interface RazorpayInstance {
  open: () => void;
  on: (event: string, cb: (resp: RazorpayFailureResponse) => void) => void;
}

type RazorpayConstructor = new (options: Record<string, unknown>) => RazorpayInstance;

type UpiAppKey = "gpay" | "phonepe" | "paytm" | "other";

const UPI_APPS: {
  key: UpiAppKey;
  label: string;
  badge: string;
  blockName: string;
  appPackage: string;
  className: string;
}[] = [
  {
    key: "gpay",
    label: "Google Pay",
    badge: "G",
    blockName: "Pay with Google Pay (UPI)",
    appPackage: "com.google.android.apps.nbu.paisa.user",
    className: "upi-app-gpay",
  },
  {
    key: "phonepe",
    label: "PhonePe",
    badge: "Pe",
    blockName: "Pay with PhonePe (UPI)",
    appPackage: "com.phonepe.app",
    className: "upi-app-phonepe",
  },
  {
    key: "paytm",
    label: "Paytm",
    badge: "P",
    blockName: "Pay with Paytm (UPI)",
    appPackage: "net.one97.paytm",
    className: "upi-app-paytm",
  },
  {
    key: "other",
    label: "BHIM / Other UPI",
    badge: "UPI",
    blockName: "Pay via UPI QR or UPI ID",
    appPackage: "",
    className: "upi-app-other",
  },
];

function loadRazorpayScript(): Promise<boolean> {
  return new Promise((resolve) => {
    if (typeof window === "undefined") {
      resolve(false);
      return;
    }
    if ((window as unknown as { Razorpay?: RazorpayConstructor }).Razorpay) {
      resolve(true);
      return;
    }
    const existing = document.querySelector<HTMLScriptElement>('script[src="https://checkout.razorpay.com/v1/checkout.js"]');
    if (existing) {
      existing.addEventListener("load", () => resolve(true));
      existing.addEventListener("error", () => resolve(false));
      return;
    }
    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.async = true;
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

function isMobileDevice() {
  return typeof navigator !== "undefined" && /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
}

function payableAmount(order: OrderRecord) {
  const val = Number(order.final_payable_amount);
  return Number.isFinite(val) && val > 0 ? val : Number(order.total_price);
}

function formatDateTime(value: string) {
  return new Date(value).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" });
}

const categories: { value: ProduceCategory; label: string }[] = [
  { value: "vegetable", label: "Vegetables" },
  { value: "fruit", label: "Fruits" },
  { value: "flower", label: "Flowers" },
  { value: "grain", label: "Grains" },
  { value: "pulse", label: "Pulses" },
  { value: "seed", label: "Seeds" },
  { value: "plant", label: "Plants" },
  { value: "crop", label: "Crops" },
  { value: "spice", label: "Spices" },
  { value: "herb", label: "Herbs" },
  { value: "other", label: "Other" },
];

interface FarmOption {
  id: string;
  name: string;
  location: string;
}

const currency = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 2,
});

export default function MarketplacePanel({
  initialTab = "listings",
  ordersOnly = false,
}: {
  initialTab?: "listings" | "incoming" | "my_orders";
  ordersOnly?: boolean;
}) {
  const [tab, setTab] = useState<"listings" | "incoming" | "my_orders">(
    ordersOnly ? "my_orders" : initialTab,
  );
  const [listings, setListings] = useState<ListingRecord[]>([]);
  const [farms, setFarms] = useState<FarmOption[]>([]);
  const [incomingOrders, setIncomingOrders] = useState<OrderRecord[]>([]);
  const [myOrders, setMyOrders] = useState<OrderRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<ListingRecord | null>(null);
  const [latVal, setLatVal] = useState("");
  const [lngVal, setLngVal] = useState("");
  const [locationInput, setLocationInput] = useState("");
  const [rejectOrder, setRejectOrder] = useState<OrderRecord | null>(null);
  const [rejectionReason, setRejectionReason] = useState("");
  const [rejectError, setRejectError] = useState("");
  const [expandedHistory, setExpandedHistory] = useState<Record<string, boolean>>({});
  const [payOrder, setPayOrder] = useState<OrderRecord | null>(null);
  const [payBusy, setPayBusy] = useState(false);
  const [payError, setPayError] = useState("");
  const [selectedUpiApp, setSelectedUpiApp] = useState<UpiAppKey>("gpay");
  const [otpInputs, setOtpInputs] = useState<Record<string, string>>({});

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      if (ordersOnly) {
        const buyer = await authRequest<ApiPage<OrderRecord>>("/api/v1/marketplace/orders/?role=buyer");
        setMyOrders(buyer.results);
      } else {
        const [mine, incoming, buyer] = await Promise.all([
          authRequest<ApiPage<ListingRecord>>("/api/v1/marketplace/listings/mine/"),
          authRequest<ApiPage<OrderRecord>>("/api/v1/marketplace/orders/?role=seller"),
          authRequest<ApiPage<OrderRecord>>("/api/v1/marketplace/orders/?role=buyer"),
        ]);
        setListings(mine.results);
        setIncomingOrders(incoming.results);
        setMyOrders(buyer.results);
      }
      setError("");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not load marketplace data.");
    } finally {
      setLoading(false);
    }
  }, [ordersOnly]);

  useEffect(() => {
    let active = true;
    void Promise.all([
      authRequest<ApiPage<ListingRecord>>("/api/v1/marketplace/listings/mine/"),
      authRequest<ApiPage<OrderRecord>>("/api/v1/marketplace/orders/?role=seller"),
      authRequest<ApiPage<OrderRecord>>("/api/v1/marketplace/orders/?role=buyer"),
      authRequest<ApiPage<FarmOption>>("/api/v1/farms/"),
    ])
      .then(([mine, incoming, buyer, farmPage]) => {
        if (!active) return;
        setListings(mine.results);
        setIncomingOrders(incoming.results);
        setMyOrders(buyer.results);
        setFarms(farmPage.results);
        setError("");
      })
      .catch((reason: unknown) => {
        if (active) setError(reason instanceof Error ? reason.message : "Could not load marketplace data.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  function openCreate() {
    setEditing(null);
    setLatVal("");
    setLngVal("");
    setLocationInput("");
    setError("");
    setNotice("");
    setModalOpen(true);
  }

  function openEdit(item: ListingRecord) {
    setEditing(item);
    setLatVal(item.latitude !== null ? String(item.latitude) : "");
    setLngVal(item.longitude !== null ? String(item.longitude) : "");
    setLocationInput(item.location_name);
    setError("");
    setNotice("");
    setModalOpen(true);
  }

  function useCurrentGps() {
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition((pos) => {
      setLatVal(pos.coords.latitude.toFixed(5));
      setLngVal(pos.coords.longitude.toFixed(5));
    });
  }

  async function saveListing(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError("");
    setNotice("");
    const raw = new FormData(event.currentTarget);
    const payload = new FormData();
    payload.set("title", String(raw.get("title") ?? "").trim());
    payload.set("category", String(raw.get("category") ?? "vegetable"));
    payload.set("variety", String(raw.get("variety") ?? "").trim());
    payload.set("description", String(raw.get("description") ?? "").trim());
    payload.set("price_per_unit", String(raw.get("price_per_unit") ?? ""));
    payload.set("unit", String(raw.get("unit") ?? "kg").trim());
    payload.set("quantity_available", String(raw.get("quantity_available") ?? "0"));
    payload.set("min_order_quantity", String(raw.get("min_order_quantity") ?? "1"));
    payload.set("is_organic", raw.get("is_organic") === "on" ? "true" : "false");
    payload.set("availability_status", String(raw.get("availability_status") ?? "available"));
    payload.set("location_name", locationInput.trim() || String(raw.get("location_name") ?? "").trim());
    payload.set("district", String(raw.get("district") ?? "").trim());
    payload.set("state", String(raw.get("state") ?? "").trim());
    payload.set("country", String(raw.get("country") ?? "").trim());
    payload.set("postal_code", String(raw.get("postal_code") ?? "").trim());
    const farmId = String(raw.get("farm") ?? "");
    if (farmId) payload.set("farm", farmId);
    if (latVal.trim() && lngVal.trim()) {
      payload.set("latitude", latVal.trim());
      payload.set("longitude", lngVal.trim());
    }
    const file = raw.get("photo");
    if (file instanceof File && file.size > 0) payload.set("photo", file);

    try {
      await authRequest<ListingRecord>(
        editing ? `/api/v1/marketplace/listings/${editing.id}/` : "/api/v1/marketplace/listings/",
        { method: editing ? "PATCH" : "POST", body: payload },
      );
      setModalOpen(false);
      setEditing(null);
      setNotice(editing ? "Listing updated." : "Produce listing published to marketplace!");
      await loadAll();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not save listing.");
    } finally {
      setSaving(false);
    }
  }

  async function deleteListing(item: ListingRecord) {
    setSaving(true);
    setError("");
    try {
      await authRequest<null>(`/api/v1/marketplace/listings/${item.id}/`, { method: "DELETE" });
      setNotice(`Removed "${item.title}".`);
      await loadAll();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not delete listing.");
    } finally {
      setSaving(false);
    }
  }

  async function updateOrderStatus(
    orderId: string,
    status: OrderStatus,
    extra: { rejection_reason?: string; note?: string } = {},
  ) {
    setSaving(true);
    setError("");
    setNotice("");
    try {
      const updated = await authRequest<OrderRecord>(`/api/v1/marketplace/orders/${orderId}/`, {
        method: "PATCH",
        body: JSON.stringify({ status, ...extra }),
      });
      setNotice(`Order updated to ${updated.status_label}. Buyer has been notified.`);
      setRejectOrder(null);
      setRejectionReason("");
      setRejectError("");
      await loadAll();
    } catch (reason) {
      const message = reason instanceof Error ? reason.message : "Could not update order.";
      if (status === "rejected") setRejectError(message);
      else setError(message);
    } finally {
      setSaving(false);
    }
  }

  async function submitRejection(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!rejectOrder) return;
    const reason = rejectionReason.trim();
    if (!reason) {
      setRejectError("Rejection reason is required.");
      return;
    }
    await updateOrderStatus(rejectOrder.id, "rejected", { rejection_reason: reason });
  }

  async function confirmPickupPayment(orderId: string) {
    setSaving(true);
    setError("");
    setNotice("");
    try {
      await authRequest<OrderRecord>(`/api/v1/marketplace/orders/${orderId}/confirm-pickup-payment/`, {
        method: "POST",
      });
      setNotice("Pay at Pickup payment confirmed as Paid. Buyer has been notified.");
      await loadAll();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not confirm payment received.");
    } finally {
      setSaving(false);
    }
  }

  async function verifyPickupOtp(orderId: string) {
    const otp = (otpInputs[orderId] ?? "").trim();
    if (!/^\d{6}$/.test(otp)) {
      setError("Enter the 6-digit pickup OTP provided by the buyer.");
      return;
    }
    setSaving(true);
    setError("");
    setNotice("");
    try {
      await authRequest<OrderRecord>(`/api/v1/marketplace/orders/${orderId}/verify-pickup-otp/`, {
        method: "POST",
        body: JSON.stringify({ otp }),
      });
      setOtpInputs((prev) => ({ ...prev, [orderId]: "" }));
      setNotice("Pickup OTP verified! Order marked as Delivered / Collected.");
      await loadAll();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not verify pickup OTP.");
    } finally {
      setSaving(false);
    }
  }

  async function regeneratePickupOtp(orderId: string) {
    setSaving(true);
    setError("");
    setNotice("");
    try {
      await authRequest<OrderRecord>(`/api/v1/marketplace/orders/${orderId}/regenerate-pickup-otp/`, {
        method: "POST",
      });
      setNotice("New pickup OTP issued to the buyer.");
      await loadAll();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not regenerate pickup OTP.");
    } finally {
      setSaving(false);
    }
  }

  async function issueRefund(orderId: string) {
    if (!window.confirm("Issue a full Razorpay refund for this paid online order?")) return;
    setSaving(true);
    setError("");
    setNotice("");
    try {
      await authRequest<OrderRecord>(`/api/v1/marketplace/orders/${orderId}/refund/`, {
        method: "POST",
        body: JSON.stringify({ reason: "Seller issued refund." }),
      });
      setNotice("Refund initiated via Razorpay. Buyer has been notified.");
      await loadAll();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not process refund.");
    } finally {
      setSaving(false);
    }
  }

  async function startRazorpayPayment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!payOrder) return;
    setPayBusy(true);
    setPayError("");
    setError("");
    setNotice("");
    const currentOrderId = payOrder.id;
    try {
      const scriptLoaded = await loadRazorpayScript();
      if (!scriptLoaded) {
        setPayError("Could not load Razorpay checkout. Check your internet connection and try again.");
        setPayBusy(false);
        return;
      }
      const init = await authRequest<RazorpayCheckoutInit>(
        `/api/v1/marketplace/orders/${currentOrderId}/create-payment/`,
        { method: "POST" },
      );
      const RazorpayCtor = (window as unknown as { Razorpay?: RazorpayConstructor }).Razorpay;
      if (!RazorpayCtor) {
        setPayError("Razorpay checkout is unavailable right now.");
        setPayBusy(false);
        return;
      }
      const mobile = isMobileDevice();
      const chosenApp = UPI_APPS.find((a) => a.key === selectedUpiApp) ?? UPI_APPS[0];
      const upiInstrument: Record<string, unknown> = {
        method: "upi",
        flows: mobile ? ["intent", "collect", "qr"] : ["qr", "collect"],
      };
      if (mobile && chosenApp.appPackage) {
        upiInstrument.apps = [chosenApp.appPackage];
      }
      const rzp = new RazorpayCtor({
        key: init.key_id,
        amount: init.amount_paise,
        currency: init.currency,
        name: "AgriNest",
        description: `${init.listing_title} order`,
        order_id: init.razorpay_order_id,
        prefill: {
          name: init.buyer_name,
          email: init.buyer_email,
          contact: init.contact_phone,
          method: "upi",
        },
        method: {
          upi: true,
          card: true,
          netbanking: true,
          wallet: true,
        },
        config: {
          display: {
            blocks: {
              upi: {
                name: mobile ? chosenApp.blockName : `Pay via ${chosenApp.label} / UPI QR`,
                instruments: [upiInstrument],
              },
            },
            sequence: ["block.upi"],
            preferences: { show_default_blocks: true },
          },
        },
        theme: { color: "#1f6b41" },
        modal: {
          ondismiss: () => {
            setPayBusy(false);
          },
        },
        handler: (response: RazorpaySuccessResponse) => {
          void (async () => {
            try {
              await authRequest<OrderRecord>(
                `/api/v1/marketplace/orders/${currentOrderId}/verify-payment/`,
                {
                  method: "POST",
                  body: JSON.stringify({
                    razorpay_order_id: response.razorpay_order_id,
                    razorpay_payment_id: response.razorpay_payment_id,
                    razorpay_signature: response.razorpay_signature,
                  }),
                },
              );
              setPayOrder(null);
              setNotice("Payment verified securely and marked as Paid!");
              await loadAll();
            } catch (verifyErr) {
              setPayError(
                verifyErr instanceof Error
                  ? verifyErr.message
                  : "Payment could not be verified. Contact support if money was debited.",
              );
              await loadAll();
            } finally {
              setPayBusy(false);
            }
          })();
        },
      });
      rzp.on("payment.failed", (resp: RazorpayFailureResponse) => {
        const failReason = resp?.error?.description || resp?.error?.reason || "Payment failed or was cancelled.";
        void authRequest(`/api/v1/marketplace/orders/${currentOrderId}/payment-failed/`, {
          method: "POST",
          body: JSON.stringify({ reason: failReason }),
        }).catch(() => {});
        setPayError(`Payment failed: ${failReason}`);
        setPayBusy(false);
        void loadAll();
      });
      rzp.open();
    } catch (reason) {
      setPayError(reason instanceof Error ? reason.message : "Could not start payment checkout.");
      setPayBusy(false);
    }
  }

  function toggleHistory(orderId: string) {
    setExpandedHistory((prev) => ({ ...prev, [orderId]: !prev[orderId] }));
  }

  function renderOrderHistory(order: OrderRecord) {
    const history = order.status_history ?? [];
    if (!history.length) return null;
    const isOpen = Boolean(expandedHistory[order.id]);
    return (
      <div className="order-history">
        <button type="button" className="order-history-toggle" onClick={() => toggleHistory(order.id)}>
          {isOpen ? "Hide order history" : `View order history (${history.length})`}
        </button>
        {isOpen && history.map((entry) => (
          <div className="order-history-item" key={entry.id}>
            <div>
              <strong>{entry.to_status_label}</strong>
              {entry.changed_by_name ? ` · ${entry.changed_by_name}` : ""}
              {entry.note ? ` — ${entry.note}` : ""}
            </div>
            <small>{formatDateTime(entry.created_at)}</small>
          </div>
        ))}
      </div>
    );
  }

  return (
    <section className="farms-panel" aria-labelledby="marketplace-panel-heading">
      <header className="farms-heading">
        <div>
          <span className="section-eyebrow">{ordersOnly ? "ORDER TRACKING" : "BUY & SELL DIRECT"}</span>
          <h1 id="marketplace-panel-heading">{ordersOnly ? "My orders" : "Marketplace"}</h1>
          <p>
            {ordersOnly
              ? "Track your order requests, seller approvals, rejection reasons, delivery status, and full history."
              : "Publish produce listings with location and manage incoming & placed orders."}
          </p>
        </div>
        <div className="farms-heading-actions">
          <GlassButton variant="quiet" onClick={() => void loadAll()} disabled={loading}>
            <RefreshCw size={14} /> Refresh
          </GlassButton>
          {!ordersOnly && <GlassButton onClick={openCreate}><Plus size={15} /> Add listing</GlassButton>}
        </div>
      </header>

      {!ordersOnly && (
        <div className="market-tabs" role="tablist">
          <button type="button" className={`market-tab ${tab === "listings" ? "is-active" : ""}`} onClick={() => setTab("listings")}>
            My listings ({listings.length})
          </button>
          <button type="button" className={`market-tab ${tab === "incoming" ? "is-active" : ""}`} onClick={() => setTab("incoming")}>
            Incoming orders ({incomingOrders.length})
          </button>
          <button type="button" className={`market-tab ${tab === "my_orders" ? "is-active" : ""}`} onClick={() => setTab("my_orders")}>
            My orders ({myOrders.length})
          </button>
        </div>
      )}

      {notice && <p className="farms-notice" role="status">{notice}</p>}
      {error && !modalOpen && <p className="farms-error" role="alert"><AlertCircle size={15} />{error}</p>}

      {loading ? (
        <div className="farms-loading glass-card" role="status"><LoaderCircle className="farms-spinner" size={21} /> Loading marketplace…</div>
      ) : tab === "listings" ? (
        listings.length > 0 ? (
          <div className="crops-grid">
            {listings.map((item) => (
              <GlassCard className="crop-record" key={item.id}>
                <div className="crop-record-heading">
                  <span className="crop-record-icon"><Store size={18} /></span>
                  <div className="crop-record-title">
                    <h2>{item.title}</h2>
                    <p>{currency.format(Number(item.price_per_unit))} / {item.unit}</p>
                  </div>
                  <div className="farm-record-actions">
                    <GlassButton variant="icon" aria-label={`Edit ${item.title}`} onClick={() => openEdit(item)} disabled={saving}>
                      <Pencil size={14} />
                    </GlassButton>
                    <GlassButton variant="icon" aria-label={`Delete ${item.title}`} onClick={() => void deleteListing(item)} disabled={saving}>
                      <Trash2 size={14} />
                    </GlassButton>
                  </div>
                </div>
                <div className="record-badges">
                  <span className="record-badge">{item.category_label}</span>
                  <span className="record-badge record-badge-muted">{item.availability_status_label}</span>
                  {item.is_organic && <span className="record-badge health-healthy">Organic</span>}
                </div>
                <div className="crop-record-details">
                  <span><Package size={14} /> Available <strong>{item.quantity_available} {item.unit}</strong></span>
                  <span><MapPin size={14} /> Location <strong>{item.location_name}</strong></span>
                </div>
              </GlassCard>
            ))}
          </div>
        ) : (
          <div className="farms-empty glass-card">
            <span className="farms-empty-icon"><Store size={24} /></span>
            <h2>No produce listings yet</h2>
            <p>Publish crops, fruits, vegetables, or flowers so nearby buyers can discover and order directly.</p>
            <GlassButton onClick={openCreate}><Plus size={15} /> Publish first listing</GlassButton>
          </div>
        )
      ) : tab === "incoming" ? (
        incomingOrders.length > 0 ? (
          <div className="activities-timeline">
            {incomingOrders.map((order) => (
              <GlassCard className="activity-entry" key={order.id}>
                <div className="farm-record-heading">
                  <span className="farm-record-icon"><ShoppingBag size={17} /></span>
                  <div className="activity-entry-title">
                    <h2>{order.listing_title} — {order.quantity} {order.listing_unit}</h2>
                    <p>
                      Buyer: <strong>{order.buyer_name}</strong>
                      {order.buyer_email ? ` · ${order.buyer_email}` : ""}
                      {order.contact_phone ? ` · ${order.contact_phone}` : ""}
                      {order.delivery_location ? ` · ${order.delivery_location}` : ""}
                    </p>
                  </div>
                  <span className={`record-badge order-status-${order.status}`}>{order.status_label}</span>
                </div>
                <div className="activity-entry-meta">
                  <span>Requested price: <strong>{currency.format(Number(order.unit_price))}/{order.listing_unit}</strong></span>
                  <span>Total: <strong>{currency.format(Number(order.total_price))}</strong></span>
                  <span>Placed: <strong>{formatDateTime(order.created_at)}</strong></span>
                  {order.status === "pending" && (
                    <>
                      <GlassButton onClick={() => void updateOrderStatus(order.id, "accepted")} disabled={saving}>
                        Approve
                      </GlassButton>
                      <GlassButton
                        variant="quiet"
                        onClick={() => {
                          setRejectOrder(order);
                          setRejectionReason("");
                          setRejectError("");
                        }}
                        disabled={saving}
                      >
                        Reject
                      </GlassButton>
                    </>
                  )}
                  {(order.status === "accepted") && (
                    <GlassButton onClick={() => void updateOrderStatus(order.id, "processing")} disabled={saving}>
                      Start Processing
                    </GlassButton>
                  )}
                  {(order.status === "accepted" || order.status === "processing") && (
                    <GlassButton variant="quiet" onClick={() => void updateOrderStatus(order.id, "ready")} disabled={saving}>
                      Mark Ready
                    </GlassButton>
                  )}
                  {(order.status === "processing" || order.status === "ready") && (
                    <GlassButton onClick={() => void updateOrderStatus(order.id, "shipped")} disabled={saving}>
                      Mark Shipped
                    </GlassButton>
                  )}
                  {(order.status === "ready" || order.status === "shipped") && (
                    <GlassButton onClick={() => void updateOrderStatus(order.id, "delivered")} disabled={saving}>
                      Mark Delivered
                    </GlassButton>
                  )}
                  {(order.status === "accepted" || order.status === "processing" || order.status === "ready") && (
                    <GlassButton variant="quiet" onClick={() => void updateOrderStatus(order.id, "cancelled")} disabled={saving}>
                      Cancel
                    </GlassButton>
                  )}
                </div>
                <div className="order-payment-row">
                  <span className="record-badge record-badge-muted">
                    {order.payment_method === "pay_at_pickup" ? "Pay at Pickup" : "Online / UPI"}
                  </span>
                  <span className={`record-badge payment-badge-${order.payment_status ?? "pending"}`}>
                    {order.payment_status_label ?? "Payment Pending"}
                  </span>
                  {Number(order.discount_amount ?? 0) > 0 && (
                    <span className="record-badge">
                      Discount: -{currency.format(Number(order.discount_amount))}
                    </span>
                  )}
                  <span style={{ fontSize: 12 }}>
                    Final payable: <strong>{currency.format(payableAmount(order))}</strong>
                  </span>
                  {order.payment_method === "pay_at_pickup"
                    && order.payment_status !== "paid"
                    && !["pending", "rejected", "cancelled"].includes(order.status) && (
                      <GlassButton onClick={() => void confirmPickupPayment(order.id)} disabled={saving}>
                        <CheckCircle2 size={14} /> Confirm Payment Received
                      </GlassButton>
                    )}
                  {order.payment_method === "online_upi" && order.payment_status === "paid" && (
                    <GlassButton variant="quiet" onClick={() => void issueRefund(order.id)} disabled={saving}>
                      Issue Refund
                    </GlassButton>
                  )}
                </div>
                {order.pickup_date && (
                  <p className="order-note-inline">
                    Scheduled pickup: <strong>{order.pickup_date}</strong>
                    {order.pickup_time_slot ? ` · ${order.pickup_time_slot}` : ""}
                  </p>
                )}
                {order.has_pickup_otp && !order.pickup_verified_at && (
                  <div className="order-payment-row">
                    <input
                      type="text"
                      inputMode="numeric"
                      maxLength={6}
                      placeholder="6-digit buyer OTP"
                      value={otpInputs[order.id] ?? ""}
                      onChange={(e) => setOtpInputs((prev) => ({ ...prev, [order.id]: e.target.value }))}
                      style={{ maxWidth: 160, padding: "6px 10px", borderRadius: 8, border: "1px solid var(--glass-border)" }}
                    />
                    <GlassButton onClick={() => void verifyPickupOtp(order.id)} disabled={saving}>
                      Verify Pickup OTP
                    </GlassButton>
                    <GlassButton variant="quiet" onClick={() => void regeneratePickupOtp(order.id)} disabled={saving}>
                      Regenerate OTP
                    </GlassButton>
                  </div>
                )}
                {order.pickup_verified_at && (
                  <p className="order-note-inline">
                    Pickup OTP verified &amp; collected on {formatDateTime(order.pickup_verified_at)}
                  </p>
                )}
                {order.payment_status === "refunded" && order.refund_id && (
                  <p className="order-note-inline">
                    Refunded {currency.format(Number(order.refund_amount ?? 0))} · Ref: {order.refund_id}
                  </p>
                )}
                {order.notes && <p className="order-note-inline">Buyer note: {order.notes}</p>}
                {order.status === "rejected" && order.rejection_reason && (
                  <div className="order-rejection-box">
                    <strong>Rejection reason:</strong> {order.rejection_reason}
                  </div>
                )}
                {renderOrderHistory(order)}
              </GlassCard>
            ))}
          </div>
        ) : (
          <div className="farms-empty glass-card">
            <span className="farms-empty-icon"><ShoppingBag size={24} /></span>
            <h2>No incoming orders yet</h2>
            <p>Order requests placed by buyers on your listings will appear here for approval.</p>
          </div>
        )
      ) : myOrders.length > 0 ? (
        <div className="activities-timeline">
          {myOrders.map((order) => (
            <GlassCard className="activity-entry" key={order.id}>
              <div className="farm-record-heading">
                <span className="farm-record-icon"><ShoppingBag size={17} /></span>
                <div className="activity-entry-title">
                  <h2>{order.listing_title} — {order.quantity} {order.listing_unit}</h2>
                  <p>
                    Seller: <strong>{order.seller_name}</strong> · {order.listing_location}
                    {order.seller_phone ? ` · ${order.seller_phone}` : ""}
                  </p>
                </div>
                <span className={`record-badge order-status-${order.status}`}>{order.status_label}</span>
              </div>
              <div className="activity-entry-meta">
                <span>Requested price: <strong>{currency.format(Number(order.unit_price))}/{order.listing_unit}</strong></span>
                <span>Total: <strong>{currency.format(Number(order.total_price))}</strong></span>
                <span>Placed: <strong>{formatDateTime(order.created_at)}</strong></span>
                {order.status === "pending" && (
                  <GlassButton variant="quiet" onClick={() => void updateOrderStatus(order.id, "cancelled")} disabled={saving}>
                    Cancel request
                  </GlassButton>
                )}
              </div>
              <div className="order-payment-row">
                <span className="record-badge record-badge-muted">
                  {order.payment_method === "pay_at_pickup" ? "Pay at Pickup" : "Online / UPI"}
                </span>
                <span className={`record-badge payment-badge-${order.payment_status ?? "pending"}`}>
                  {order.payment_status_label ?? "Payment Pending"}
                </span>
                {Number(order.discount_amount ?? 0) > 0 && (
                  <span className="record-badge">
                    Discount: -{currency.format(Number(order.discount_amount))}
                  </span>
                )}
                <span style={{ fontSize: 12 }}>
                  Payable: <strong>{currency.format(payableAmount(order))}</strong>
                </span>
                {order.payment_method === "pay_at_pickup" ? (
                  order.payment_status !== "paid" && !["rejected", "cancelled"].includes(order.status) && (
                    <span className="record-badge record-badge-muted">Pay at Pickup</span>
                  )
                ) : (
                  order.payment_status !== "paid"
                  && order.payment_status !== "refunded"
                  && !["rejected", "cancelled"].includes(order.status) && (
                    <>
                      <GlassButton
                        onClick={() => {
                          setPayOrder(order);
                          setSelectedUpiApp("gpay");
                          setPayError("");
                        }}
                        disabled={saving || payBusy}
                      >
                        <CreditCard size={14} />
                        {order.payment_status === "failed" ? "Retry Payment" : "Pay Now"}
                      </GlassButton>
                      <div className="upi-quick-actions" aria-label="Quick UPI apps">
                        <button
                          type="button"
                          className="upi-quick-btn upi-app-gpay"
                          onClick={() => {
                            setPayOrder(order);
                            setSelectedUpiApp("gpay");
                            setPayError("");
                          }}
                          disabled={saving || payBusy}
                        >
                          <span className="upi-app-dot">G</span> Google Pay
                        </button>
                        <button
                          type="button"
                          className="upi-quick-btn upi-app-phonepe"
                          onClick={() => {
                            setPayOrder(order);
                            setSelectedUpiApp("phonepe");
                            setPayError("");
                          }}
                          disabled={saving || payBusy}
                        >
                          <span className="upi-app-dot">Pe</span> PhonePe
                        </button>
                      </div>
                    </>
                  )
                )}
              </div>
              {order.payment_status === "paid" && order.paid_at && (
                <p className="order-note-inline">
                  Paid on {formatDateTime(order.paid_at)}
                  {order.razorpay_payment_id ? ` · Ref: ${order.razorpay_payment_id}` : ""}
                </p>
              )}
              {order.payment_status === "refunded" && order.refund_id && (
                <p className="order-note-inline">
                  Refunded {currency.format(Number(order.refund_amount ?? 0))} on {order.refunded_at ? formatDateTime(order.refunded_at) : "record"} · Ref: {order.refund_id}
                </p>
              )}
              {order.pickup_date && (
                <p className="order-note-inline">
                  Pickup schedule: <strong>{order.pickup_date}</strong>
                  {order.pickup_time_slot ? ` · ${order.pickup_time_slot}` : ""}
                </p>
              )}
              {order.pickup_otp && !order.pickup_verified_at && (
                <p className="order-note-inline">
                  Your Pickup OTP (share with seller on collection): <strong style={{ letterSpacing: 2 }}>{order.pickup_otp}</strong>
                </p>
              )}
              {order.pickup_verified_at && (
                <p className="order-note-inline">
                  Collected &amp; OTP verified on {formatDateTime(order.pickup_verified_at)}
                </p>
              )}
              {order.payment_status === "failed" && order.payment_failure_reason && (
                <div className="order-rejection-box">
                  <strong>Payment failed:</strong> {order.payment_failure_reason}
                </div>
              )}
              {order.status === "pending" && (
                <p className="order-note-inline">Awaiting seller approval. Your order is confirmed only after seller acceptance.</p>
              )}
              {order.status === "rejected" && order.rejection_reason && (
                <div className="order-rejection-box">
                  <strong>Rejection reason:</strong> {order.rejection_reason}
                </div>
              )}
              {renderOrderHistory(order)}
            </GlassCard>
          ))}
        </div>
      ) : (
        <div className="farms-empty glass-card">
          <span className="farms-empty-icon"><ShoppingBag size={24} /></span>
          <h2>No orders placed yet</h2>
          <p>Browse nearby fresh produce on the AgriNest Marketplace to send your first order request.</p>
        </div>
      )}

      <GlassModal
        open={Boolean(payOrder)}
        title="Complete UPI / Online payment"
        eyebrow="SECURE RAZORPAY CHECKOUT"
        onClose={() => { if (!payBusy) { setPayOrder(null); setPayError(""); } }}
        onSubmit={startRazorpayPayment}
        submitLabel={
          payOrder
            ? `Pay ${currency.format(payableAmount(payOrder))} with ${(UPI_APPS.find((a) => a.key === selectedUpiApp) ?? UPI_APPS[0]).label}`
            : "Pay Now"
        }
        submitting={payBusy}
      >
        {payError && <p className="farms-error modal-farm-error" role="alert"><AlertCircle size={15} />{payError}</p>}
        {payOrder && (
          <>
            <div className="payment-summary-box">
              <div className="payment-summary-line">
                <span>Order item</span>
                <strong>{payOrder.listing_title} ({payOrder.quantity} {payOrder.listing_unit})</strong>
              </div>
              <div className="payment-summary-line">
                <span>Order amount</span>
                <span>{currency.format(Number(payOrder.total_price))}</span>
              </div>
              <div className="payment-summary-line">
                <span>Advance-payment discount</span>
                <span>
                  {Number(payOrder.discount_amount ?? 0) > 0
                    ? `-${currency.format(Number(payOrder.discount_amount))}`
                    : "Not applicable (₹0.00)"}
                </span>
              </div>
              <div className="payment-summary-line is-total">
                <strong>Final payable amount</strong>
                <strong>{currency.format(payableAmount(payOrder))}</strong>
              </div>
            </div>
            <p className="upi-picker-label">Choose your UPI app</p>
            <div className="upi-app-grid" role="radiogroup" aria-label="Select UPI app">
              {UPI_APPS.map((app) => {
                const active = selectedUpiApp === app.key;
                return (
                  <button
                    key={app.key}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    className={`upi-app-card ${app.className} ${active ? "is-selected" : ""}`}
                    onClick={() => setSelectedUpiApp(app.key)}
                  >
                    <span className="upi-app-dot">{app.badge}</span>
                    <span>{app.label}</span>
                  </button>
                );
              })}
            </div>
            <p style={{ margin: 0, fontSize: 12, color: "var(--text-muted)", display: "flex", alignItems: "center", gap: 6 }}>
              <Smartphone size={14} />
              On mobile, Razorpay opens your selected UPI app directly; on desktop, scan the UPI QR code with Google Pay, PhonePe, Paytm, or enter your UPI ID. Payment is verified securely on the server before marking Paid.
            </p>
          </>
        )}
      </GlassModal>

      <GlassModal
        open={Boolean(rejectOrder)}
        title="Reject order request"
        eyebrow="SELLER APPROVAL"
        onClose={() => { if (!saving) { setRejectOrder(null); setRejectionReason(""); setRejectError(""); } }}
        onSubmit={submitRejection}
        submitLabel="Confirm rejection"
        submitting={saving}
      >
        {rejectError && <p className="farms-error modal-farm-error" role="alert"><AlertCircle size={15} />{rejectError}</p>}
        <p style={{ margin: "0 0 12px", fontSize: 13 }}>
          Provide a reason for rejecting <strong>{rejectOrder?.listing_title}</strong> ({rejectOrder?.quantity} {rejectOrder?.listing_unit}) requested by <strong>{rejectOrder?.buyer_name}</strong>. The buyer will be notified immediately.
        </p>
        <label className="modal-field">
          <span>Rejection reason</span>
          <textarea
            value={rejectionReason}
            onChange={(e) => setRejectionReason(e.target.value)}
            maxLength={500}
            rows={3}
            required
            placeholder="e.g. Harvest delayed due to rain, insufficient quality stock…"
            autoFocus
          />
        </label>
      </GlassModal>

      <GlassModal
        open={modalOpen}
        title={editing ? "Edit produce listing" : "Publish produce listing"}
        eyebrow="MARKETPLACE"
        onClose={() => { if (!saving) { setModalOpen(false); setEditing(null); setError(""); } }}
        onSubmit={saveListing}
        submitLabel={editing ? "Save changes" : "Publish listing"}
        submitting={saving}
      >
        {error && <p className="farms-error modal-farm-error" role="alert"><AlertCircle size={15} />{error}</p>}
        <div className="farm-form-row">
          <label className="modal-field">
            <span>Produce title</span>
            <input name="title" defaultValue={editing?.title ?? ""} required maxLength={150} placeholder="e.g. Fresh Red Tomatoes" autoFocus />
          </label>
          <label className="modal-field">
            <span>Category</span>
            <select name="category" defaultValue={editing?.category ?? "vegetable"} required>
              {categories.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
            </select>
          </label>
        </div>
        <div className="farm-form-row">
          <label className="modal-field">
            <span>Price per unit (INR)</span>
            <input name="price_per_unit" type="number" min="0.01" step="0.01" defaultValue={editing?.price_per_unit ?? ""} required />
          </label>
          <label className="modal-field">
            <span>Unit</span>
            <input name="unit" defaultValue={editing?.unit ?? "kg"} required maxLength={32} placeholder="kg, dozen, quintal, bunch" />
          </label>
        </div>
        <div className="farm-form-row">
          <label className="modal-field">
            <span>Available quantity</span>
            <input name="quantity_available" type="number" min="0" step="0.01" defaultValue={editing?.quantity_available ?? ""} required />
          </label>
          <label className="modal-field">
            <span>Min order quantity</span>
            <input name="min_order_quantity" type="number" min="0.01" step="0.01" defaultValue={editing?.min_order_quantity ?? "1"} required />
          </label>
        </div>
        <div className="farm-form-row">
          <label className="modal-field">
            <span>Village / City</span>
            <input name="location_name" value={locationInput} onChange={(e) => setLocationInput(e.target.value)} required maxLength={180} placeholder="e.g. Kothagudem" />
          </label>
          <label className="modal-field">
            <span>PIN / Postal code <small>Optional</small></span>
            <input name="postal_code" defaultValue={editing?.postal_code ?? ""} maxLength={16} placeholder="e.g. 507101" />
          </label>
        </div>
        {farms.length > 0 && (
          <label className="modal-field">
            <span>Link to farm <small>Optional — auto-fills location</small></span>
            <select
              name="farm"
              defaultValue=""
              onChange={(e) => {
                const chosen = farms.find((f) => f.id === e.target.value);
                if (chosen && !locationInput.trim()) setLocationInput(chosen.location);
              }}
            >
              <option value="">No farm link</option>
              {farms.map((f) => <option key={f.id} value={f.id}>{f.name} ({f.location})</option>)}
            </select>
          </label>
        )}
        <div className="farm-form-row">
          <label className="modal-field">
            <span>District <small>Optional</small></span>
            <input name="district" defaultValue={editing?.district ?? ""} maxLength={100} />
          </label>
          <label className="modal-field">
            <span>State <small>Optional</small></span>
            <input name="state" defaultValue={editing?.state ?? ""} maxLength={100} />
          </label>
          <label className="modal-field">
            <span>Country <small>Optional</small></span>
            <input name="country" defaultValue={editing?.country ?? ""} maxLength={100} placeholder="e.g. India" />
          </label>
        </div>
        <label className="modal-field">
          <span>Availability</span>
          <select name="availability_status" defaultValue={editing?.availability_status ?? "available"}>
            <option value="available">Available</option>
            <option value="low_stock">Low Stock</option>
            <option value="sold_out">Sold Out</option>
            <option value="paused">Paused</option>
          </select>
        </label>
        <div className="farm-form-row">
          <label className="modal-field">
            <span>Latitude <small>For map &amp; distance</small></span>
            <input type="number" step="0.00001" value={latVal} onChange={(e) => setLatVal(e.target.value)} placeholder="17.55000" />
          </label>
          <label className="modal-field">
            <span>Longitude</span>
            <input type="number" step="0.00001" value={lngVal} onChange={(e) => setLngVal(e.target.value)} placeholder="80.62000" />
          </label>
        </div>
        <button type="button" className="market-loc-btn" onClick={useCurrentGps} style={{ marginBottom: 10 }}>
          <LocateFixed size={14} /> Use current GPS coordinates
        </button>
        <div className="farm-form-row">
          <label className="modal-field">
            <span>Variety <small>Optional</small></span>
            <input name="variety" defaultValue={editing?.variety ?? ""} maxLength={120} />
          </label>
          <label className="modal-field">
            <span>Photo <small>JPG/PNG/WebP, max 5 MB</small></span>
            <input name="photo" type="file" accept=".jpg,.jpeg,.png,.webp" />
          </label>
        </div>
        <label className="auth-checkbox" style={{ marginBottom: 10 }}>
          <input type="checkbox" name="is_organic" defaultChecked={editing?.is_organic ?? false} />
          <span>Organic produce</span>
        </label>
        <label className="modal-field">
          <span>Description <small>Optional</small></span>
          <textarea name="description" defaultValue={editing?.description ?? ""} maxLength={1500} rows={2} />
        </label>
      </GlassModal>
    </section>
  );
}
