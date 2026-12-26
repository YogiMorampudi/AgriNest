"use client";

import { Suspense, useCallback, useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Clock,
  ExternalLink,
  Flag,
  Heart,
  LoaderCircle,
  Mail,
  MapPin,
  MessageSquare,
  Package,
  Phone,
  ShoppingBag,
  Sprout,
} from "lucide-react";
import { authRequest } from "@/lib/auth-client";
import { useAuth } from "@/components/auth/auth-provider";
import { AuthGuard } from "@/components/auth/auth-ui";
import { PrivateImage } from "@/components/dashboard/activities-panel";
import type { ListingRecord } from "@/components/marketplace/marketplace-home";
import "@/components/marketplace/marketplace.css";

interface SellerContact {
  seller_name: string;
  email: string;
  mobile_number: string;
  location_name: string;
  district: string;
  state: string;
  postal_code: string;
}

const currency = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 2,
});

function ListingDetailContent() {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const [item, setItem] = useState<ListingRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [contact, setContact] = useState<SellerContact | null>(null);
  const [contactLoading, setContactLoading] = useState(false);
  const [saved, setSaved] = useState(false);

  const [orderQty, setOrderQty] = useState("1");
  const [deliveryLocation, setDeliveryLocation] = useState("");
  const [contactPhone, setContactPhone] = useState("");
  const [orderNotes, setOrderNotes] = useState("");
  const [pickupDate, setPickupDate] = useState("");
  const [pickupTimeSlot, setPickupTimeSlot] = useState("09:00 AM - 12:00 PM");
  const [paymentMethod, setPaymentMethod] = useState<"online_upi" | "pay_at_pickup">("online_upi");
  const [orderBusy, setOrderBusy] = useState(false);
  const [orderMsg, setOrderMsg] = useState("");
  const [orderErr, setOrderErr] = useState("");

  const [enquiryMsg, setEnquiryMsg] = useState("");
  const [enquiryBusy, setEnquiryBusy] = useState(false);
  const [enquiryStatus, setEnquiryStatus] = useState("");

  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState("Inaccurate information");
  const [reportDetails, setReportDetails] = useState("");
  const [reportStatus, setReportStatus] = useState("");

  const loadItem = useCallback(async () => {
    setLoading(true);
    try {
      const data = await authRequest<ListingRecord & { is_saved?: boolean }>(`/api/v1/marketplace/listings/${id}/`);
      setItem(data);
      setSaved(Boolean(data.is_saved));
      setOrderQty(data.min_order_quantity);
      setError("");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Listing not found.");
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    let active = true;
    void authRequest<ListingRecord & { is_saved?: boolean }>(`/api/v1/marketplace/listings/${id}/`)
      .then((data) => {
        if (!active) return;
        setItem(data);
        setSaved(Boolean(data.is_saved));
        setOrderQty(data.min_order_quantity);
        setError("");
      })
      .catch((reason: unknown) => {
        if (active) setError(reason instanceof Error ? reason.message : "Listing not found.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [id]);

  async function revealContact() {
    if (!item) return;
    setContactLoading(true);
    try {
      const info = await authRequest<SellerContact>(`/api/v1/marketplace/listings/${item.id}/contact/`);
      setContact(info);
    } catch {
      setOrderErr("Sign in to view seller contact details.");
    } finally {
      setContactLoading(false);
    }
  }

  async function toggleSave() {
    if (!item || !user) return;
    try {
      const res = await authRequest<{ saved: boolean }>(`/api/v1/marketplace/listings/${item.id}/save/`, {
        method: "POST",
      });
      setSaved(res.saved);
    } catch {
      // Ignore transient error.
    }
  }

  async function placeOrder(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!item) return;
    setOrderBusy(true);
    setOrderErr("");
    setOrderMsg("");
    try {
      const res = await authRequest<{ total_price: string; status_label: string }>("/api/v1/marketplace/orders/", {
        method: "POST",
        body: JSON.stringify({
          listing: item.id,
          quantity: orderQty,
          delivery_location: deliveryLocation.trim(),
          contact_phone: (contactPhone || user?.mobile_number || "").trim(),
          notes: orderNotes.trim(),
          payment_method: paymentMethod,
          ...(pickupDate ? { pickup_date: pickupDate } : {}),
          ...(pickupDate && pickupTimeSlot ? { pickup_time_slot: pickupTimeSlot } : {}),
        }),
      });
      setOrderMsg(
        `Order request sent (${currency.format(Number(res.total_price))}) · ${res.status_label} (awaiting seller approval)`,
      );
      void loadItem();
    } catch (reason) {
      setOrderErr(reason instanceof Error ? reason.message : "Could not place order.");
    } finally {
      setOrderBusy(false);
    }
  }

  async function sendEnquiry(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!item || !enquiryMsg.trim()) return;
    setEnquiryBusy(true);
    setEnquiryStatus("");
    try {
      await authRequest("/api/v1/marketplace/enquiries/", {
        method: "POST",
        body: JSON.stringify({ listing: item.id, message: enquiryMsg.trim() }),
      });
      setEnquiryMsg("");
      setEnquiryStatus("Enquiry sent to seller. Track replies in Dashboard → Marketplace.");
    } catch (reason) {
      setEnquiryStatus(reason instanceof Error ? reason.message : "Could not send enquiry.");
    } finally {
      setEnquiryBusy(false);
    }
  }

  async function submitReport(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!item) return;
    try {
      await authRequest(`/api/v1/marketplace/listings/${item.id}/report/`, {
        method: "POST",
        body: JSON.stringify({ reason: reportReason, details: reportDetails.trim() }),
      });
      setReportStatus("Report submitted for admin review.");
      setReportOpen(false);
    } catch (reason) {
      setReportStatus(reason instanceof Error ? reason.message : "Could not submit report.");
    }
  }

  return (
    <main className="market-section" style={{ paddingTop: 28 }}>
      <div style={{ marginBottom: 18, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <Link href="/" className="market-loc-btn">
          <ArrowLeft size={15} /> Back to Marketplace
        </Link>
        {user && item && (
          <div className="market-cta-group">
            <button type="button" className="market-chip" onClick={() => void toggleSave()}>
              <Heart size={14} fill={saved ? "#1f6b41" : "none"} /> {saved ? "Saved" : "Save"}
            </button>
            {!item.is_owner && (
              <button type="button" className="market-chip" onClick={() => setReportOpen((v) => !v)}>
                <Flag size={14} /> Report
              </button>
            )}
          </div>
        )}
      </div>

      {loading ? (
        <div className="market-empty"><LoaderCircle className="farms-spinner" size={26} /><p>Loading produce details…</p></div>
      ) : error || !item ? (
        <div className="market-empty"><AlertCircle size={26} /><h2>Listing unavailable</h2><p>{error}</p></div>
      ) : (
        <div className="market-map-layout">
          <div className="market-hero-card" style={{ padding: 26 }}>
            {item.has_photo ? (
              <div style={{ width: "100%", maxHeight: 360, overflow: "hidden", borderRadius: 16, marginBottom: 18 }}>
                <PrivateImage
                  path={`/api/v1/marketplace/listings/${item.id}/photo/`}
                  alt={item.title}
                  className="listing-detail-photo"
                  fallback={<div className="listing-media" style={{ borderRadius: 16 }}><Sprout size={54} strokeWidth={1.3} /></div>}
                />
              </div>
            ) : (
              <div className="listing-media" style={{ borderRadius: 16, marginBottom: 18 }}>
                <Sprout size={54} strokeWidth={1.3} />
              </div>
            )}
            <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginBottom: 10 }}>
              <span className="listing-pill">{item.category_label}</span>
              {item.is_organic && <span className="listing-pill listing-pill-organic">Organic</span>}
              <span className="listing-pill">{item.availability_status_label}</span>
            </div>
            <h1 style={{ fontSize: "clamp(24px, 3vw, 34px)", margin: "0 0 8px" }}>{item.title}</h1>
            {item.variety && <p style={{ margin: "0 0 12px", color: "var(--muted)", fontSize: 13 }}>Variety: {item.variety}</p>}
            <p className="listing-price" style={{ fontSize: 24, marginBottom: 12 }}>
              {currency.format(Number(item.price_per_unit))}<small> / {item.unit}</small>
            </p>
            <div className="listing-meta" style={{ marginBottom: 14 }}>
              <span><Package size={14} /> {item.quantity_available} {item.unit} available (Min {item.min_order_quantity})</span>
              <span><MapPin size={14} /> {item.location_name}{item.district ? `, ${item.district}` : ""}{item.state ? `, ${item.state}` : ""}</span>
              <span><Clock size={14} /> Updated {new Date(item.created_at).toLocaleDateString()}</span>
            </div>
            {item.description && <p style={{ fontSize: 14, lineHeight: 1.7, color: "var(--foreground)" }}>{item.description}</p>}
          </div>

          <div style={{ display: "grid", gap: 16, alignContent: "start" }}>
            <div className="market-hero-card" style={{ padding: 22 }}>
              <span className="section-kicker">SELLER DETAILS</span>
              <h2 style={{ margin: "6px 0 10px", fontSize: 18 }}>{item.seller_name}</h2>
              {contact ? (
                <div className="market-contact-card">
                  <span><Phone size={13} /> {contact.mobile_number || "Not provided"}</span>
                  <span><Mail size={13} /> {contact.email}</span>
                </div>
              ) : user ? (
                <button type="button" className="market-loc-btn" onClick={() => void revealContact()} disabled={contactLoading}>
                  {contactLoading ? <LoaderCircle className="farms-spinner" size={14} /> : <Phone size={14} />}
                  Show seller contact
                </button>
              ) : (
                <Link href="/login" className="market-loc-btn">Sign in to contact &amp; order</Link>
              )}
              {item.latitude !== null && item.longitude !== null && (
                <a
                  className="market-chip"
                  style={{ marginTop: 10 }}
                  href={`https://www.google.com/maps?q=${item.latitude},${item.longitude}`}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Open location in Maps <ExternalLink size={13} />
                </a>
              )}
            </div>

            {user && !item.is_owner && (
              <>
                <form className="market-hero-card market-order-form" style={{ padding: 22, marginTop: 0 }} onSubmit={(e) => void placeOrder(e)}>
                  <strong style={{ fontSize: 15 }}><ShoppingBag size={15} /> Place order</strong>
                  <div className="market-order-row">
                    <label>
                      Quantity ({item.unit})
                      <input type="number" min={item.min_order_quantity} max={item.quantity_available} step="0.01" value={orderQty} onChange={(e) => setOrderQty(e.target.value)} required />
                    </label>
                    <label>
                      Phone
                      <input type="tel" value={contactPhone || user?.mobile_number || ""} onChange={(e) => setContactPhone(e.target.value)} required />
                    </label>
                  </div>
                  <label>
                    Delivery / pickup location
                    <input type="text" value={deliveryLocation} onChange={(e) => setDeliveryLocation(e.target.value)} required />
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
                    Notes
                    <textarea rows={2} value={orderNotes} onChange={(e) => setOrderNotes(e.target.value)} />
                  </label>
                  <button type="submit" className="market-search-btn" disabled={orderBusy}>
                    {orderBusy ? "Sending…" : `Request order · ${currency.format((Number(orderQty) || 0) * Number(item.price_per_unit))}`}
                  </button>
                  {orderErr && <p className="farms-error">{orderErr}</p>}
                  {orderMsg && <p className="farms-notice"><CheckCircle2 size={14} /> {orderMsg}</p>}
                </form>

                <form className="market-hero-card market-order-form" style={{ padding: 22, marginTop: 0 }} onSubmit={(e) => void sendEnquiry(e)}>
                  <strong style={{ fontSize: 15 }}><MessageSquare size={15} /> Ask seller</strong>
                  <textarea rows={2} value={enquiryMsg} onChange={(e) => setEnquiryMsg(e.target.value)} placeholder="Ask about freshness, bulk pricing, or pickup timing…" required />
                  <button type="submit" className="market-loc-btn" disabled={enquiryBusy}>Send enquiry</button>
                  {enquiryStatus && <p style={{ fontSize: 12, margin: 0 }}>{enquiryStatus}</p>}
                </form>
              </>
            )}

            {reportOpen && (
              <form className="market-hero-card market-order-form" style={{ padding: 22, marginTop: 0 }} onSubmit={(e) => void submitReport(e)}>
                <strong style={{ fontSize: 14 }}>Report listing</strong>
                <select className="market-select" value={reportReason} onChange={(e) => setReportReason(e.target.value)}>
                  <option value="Inaccurate information">Inaccurate information</option>
                  <option value="Misleading price">Misleading price</option>
                  <option value="Out of stock / Unavailable">Out of stock / Unavailable</option>
                  <option value="Spam or duplicate">Spam or duplicate</option>
                </select>
                <textarea rows={2} value={reportDetails} onChange={(e) => setReportDetails(e.target.value)} placeholder="Details (optional)" />
                <button type="submit" className="market-loc-btn">Submit report</button>
              </form>
            )}
            {reportStatus && <p className="farms-notice">{reportStatus}</p>}
          </div>
        </div>
      )}
    </main>
  );
}

export default function ListingDetailPage() {
  return (
    <AuthGuard>
      <Suspense fallback={<main className="market-section" style={{ paddingTop: 28 }}><div className="market-empty"><LoaderCircle className="farms-spinner" size={26} /><p>Loading produce details…</p></div></main>}>
        <ListingDetailContent />
      </Suspense>
    </AuthGuard>
  );
}
