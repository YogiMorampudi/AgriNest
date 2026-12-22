"use client";

import { useCallback, useEffect, useState } from "react";
import {
  AlertCircle,
  Flag,
  LoaderCircle,
  RefreshCw,
  ShieldCheck,
  ShoppingBag,
  Store,
  Users,
} from "lucide-react";
import { authRequest } from "@/lib/auth-client";
import { GlassButton, GlassCard } from "./glass";

interface AdminOverview {
  stats: {
    total_users: number;
    total_listings: number;
    active_listings: number;
    total_orders: number;
    gross_order_volume: string;
    open_reports: number;
  };
  categories: { key: string; name: string; count: number }[];
  reports: {
    id: string;
    listing_title: string;
    reporter_name: string;
    reason: string;
    details: string;
    status: string;
    status_label: string;
  }[];
  users: {
    id: number;
    email: string;
    full_name: string;
    role: string;
    email_verified: boolean;
    is_active: boolean;
    date_joined: string;
  }[];
  recent_orders: {
    id: string;
    listing_title: string;
    buyer_name: string;
    seller_name: string;
    total_price: string;
    status_label: string;
  }[];
}

const currency = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 2,
});

export default function AdminPanel() {
  const [data, setData] = useState<AdminOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [tab, setTab] = useState<"reports" | "users" | "orders" | "categories">("reports");

  const loadOverview = useCallback(async () => {
    setLoading(true);
    try {
      const res = await authRequest<AdminOverview>("/api/v1/marketplace/admin/overview/");
      setData(res);
      setError("");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not load admin overview.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    void authRequest<AdminOverview>("/api/v1/marketplace/admin/overview/")
      .then((res) => {
        if (active) setData(res);
      })
      .catch((reason: unknown) => {
        if (active) setError(reason instanceof Error ? reason.message : "Could not load admin overview.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  async function moderateReport(reportId: string, action: "dismiss" | "pause_listing") {
    setBusy(true);
    setNotice("");
    try {
      await authRequest(`/api/v1/marketplace/admin/reports/${reportId}/`, {
        method: "PATCH",
        body: JSON.stringify({ action }),
      });
      setNotice(action === "pause_listing" ? "Listing paused & report resolved." : "Report dismissed.");
      await loadOverview();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Moderation action failed.");
    } finally {
      setBusy(false);
    }
  }

  async function toggleUser(userId: number, currentActive: boolean) {
    setBusy(true);
    setNotice("");
    try {
      await authRequest(`/api/v1/marketplace/admin/users/${userId}/`, {
        method: "PATCH",
        body: JSON.stringify({ is_active: !currentActive }),
      });
      setNotice(`User account ${!currentActive ? "activated" : "deactivated"}.`);
      await loadOverview();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not update user.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="farms-panel" aria-labelledby="admin-heading">
      <header className="farms-heading">
        <div>
          <span className="section-eyebrow">PLATFORM ADMINISTRATION</span>
          <h1 id="admin-heading">Admin &amp; Moderation</h1>
          <p>Monitor users, marketplace listings, orders, categories, and reported items.</p>
        </div>
        <GlassButton variant="quiet" onClick={() => void loadOverview()} disabled={loading}>
          <RefreshCw size={14} /> Refresh
        </GlassButton>
      </header>

      {notice && <p className="farms-notice" role="status">{notice}</p>}
      {error && <p className="farms-error" role="alert"><AlertCircle size={15} />{error}</p>}

      {loading && !data ? (
        <div className="farms-loading glass-card" role="status"><LoaderCircle className="farms-spinner" size={21} /> Loading platform metrics…</div>
      ) : data ? (
        <>
          <div className="inventory-kpi-row">
            <GlassCard className="inv-kpi"><span>Total users</span><strong>{data.stats.total_users}</strong></GlassCard>
            <GlassCard className="inv-kpi"><span>Active / Total listings</span><strong>{data.stats.active_listings} / {data.stats.total_listings}</strong></GlassCard>
            <GlassCard className="inv-kpi"><span>Orders &amp; GMV</span><strong>{data.stats.total_orders} · {currency.format(Number(data.stats.gross_order_volume))}</strong></GlassCard>
            <GlassCard className="inv-kpi"><span>Open reports</span><strong className={data.stats.open_reports > 0 ? "kpi-danger" : ""}>{data.stats.open_reports}</strong></GlassCard>
          </div>

          <div className="market-tabs" role="tablist">
            <button type="button" className={`market-tab ${tab === "reports" ? "is-active" : ""}`} onClick={() => setTab("reports")}>
              Reports ({data.reports.length})
            </button>
            <button type="button" className={`market-tab ${tab === "users" ? "is-active" : ""}`} onClick={() => setTab("users")}>
              Users ({data.users.length})
            </button>
            <button type="button" className={`market-tab ${tab === "orders" ? "is-active" : ""}`} onClick={() => setTab("orders")}>
              Orders ({data.recent_orders.length})
            </button>
            <button type="button" className={`market-tab ${tab === "categories" ? "is-active" : ""}`} onClick={() => setTab("categories")}>
              Categories ({data.categories.length})
            </button>
          </div>

          {tab === "reports" ? (
            data.reports.length ? (
              <div className="activities-timeline">
                {data.reports.map((rep) => (
                  <GlassCard className="activity-entry" key={rep.id}>
                    <div className="farm-record-heading">
                      <span className="farm-record-icon"><Flag size={16} /></span>
                      <div className="activity-entry-title">
                        <h2>{rep.listing_title} — {rep.reason}</h2>
                        <p>Reported by {rep.reporter_name}{rep.details ? ` · ${rep.details}` : ""}</p>
                      </div>
                      <span className="record-badge">{rep.status_label}</span>
                    </div>
                    {rep.status === "open" && (
                      <div className="activity-entry-meta">
                        <GlassButton onClick={() => void moderateReport(rep.id, "pause_listing")} disabled={busy}>Pause listing</GlassButton>
                        <GlassButton variant="quiet" onClick={() => void moderateReport(rep.id, "dismiss")} disabled={busy}>Dismiss</GlassButton>
                      </div>
                    )}
                  </GlassCard>
                ))}
              </div>
            ) : <div className="farms-empty glass-card"><ShieldCheck size={24} /><h2>No reported listings</h2></div>
          ) : tab === "users" ? (
            <div className="activities-timeline">
              {data.users.map((u) => (
                <GlassCard className="activity-entry" key={u.id}>
                  <div className="farm-record-heading">
                    <span className="farm-record-icon"><Users size={16} /></span>
                    <div className="activity-entry-title">
                      <h2>{u.full_name}</h2>
                      <p>{u.email} · {u.role.replaceAll("_", " ")} · {u.email_verified ? "Verified" : "Unverified"}</p>
                    </div>
                    <GlassButton variant="quiet" onClick={() => void toggleUser(u.id, u.is_active)} disabled={busy}>
                      {u.is_active ? "Active (Disable)" : "Disabled (Enable)"}
                    </GlassButton>
                  </div>
                </GlassCard>
              ))}
            </div>
          ) : tab === "orders" ? (
            <div className="activities-timeline">
              {data.recent_orders.map((o) => (
                <GlassCard className="activity-entry" key={o.id}>
                  <div className="farm-record-heading">
                    <span className="farm-record-icon"><ShoppingBag size={16} /></span>
                    <div className="activity-entry-title">
                      <h2>{o.listing_title}</h2>
                      <p>Buyer: {o.buyer_name} → Seller: {o.seller_name} · {currency.format(Number(o.total_price))}</p>
                    </div>
                    <span className="record-badge">{o.status_label}</span>
                  </div>
                </GlassCard>
              ))}
            </div>
          ) : (
            <div className="report-grid">
              {data.categories.map((c) => (
                <GlassCard className="report-cat-item" key={c.key}>
                  <strong style={{ display: "inline-flex", alignItems: "center", gap: 6 }}><Store size={14} /> {c.name}</strong>
                  <span>{c.count} {c.count === 1 ? "listing" : "listings"}</span>
                </GlassCard>
              ))}
            </div>
          )}
        </>
      ) : null}
    </section>
  );
}
