"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, LogOut, Sprout, UserCircle2 } from "lucide-react";
import { roleDashboard, useAuth } from "@/components/auth/auth-provider";
import { AuthGuard } from "@/components/auth/auth-ui";
import MarketplacePanel from "@/components/dashboard/marketplace-panel";
import "@/components/dashboard/dashboard.css";

function MyOrdersView() {
  const { user, logout } = useAuth();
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

  if (!user) return null;
  const dashboardHref = roleDashboard(user.role);
  const displayName = user.full_name || user.email;

  return (
    <div className={`dashboard-app ${dark ? "theme-dark" : ""}`}>
      <div className="dashboard-ambient ambient-one" />
      <div className="dashboard-ambient ambient-two" />
      <header className="site-header">
        <div className="header-inner">
          <Link className="brand" href="/" aria-label="AgriNest Marketplace">
            <span className="brand-mark" aria-hidden="true">
              <Sprout size={19} strokeWidth={2.2} />
            </span>
            <span>agri<span className="brand-light">nest</span></span>
          </Link>
          <nav className="desktop-nav" aria-label="Main navigation">
            <Link href="/">Marketplace</Link>
            <Link href="/orders" style={{ color: "var(--emerald)", fontWeight: 700 }}>My orders</Link>
            <Link href={dashboardHref}>Dashboard</Link>
          </nav>
          <div className="header-actions">
            <Link className="login-link" href="/profile" style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
              <UserCircle2 size={16} />
              <span>{displayName}</span>
            </Link>
            <button
              type="button"
              className="button button-dark button-small"
              onClick={() => void logout()}
              style={{ border: 0, cursor: "pointer" }}
            >
              <LogOut size={15} /> Sign out
            </button>
          </div>
          <Link className="dashboard-mobile-link" href="/">
            <ArrowLeft size={14} /> Marketplace
          </Link>
        </div>
      </header>
      <main className="dashboard-content" style={{ maxWidth: 1120, margin: "0 auto", width: "100%", paddingTop: 24 }}>
        <div style={{ marginBottom: 14 }}>
          <Link href="/" className="market-loc-btn" style={{ display: "inline-flex" }}>
            <ArrowLeft size={15} /> Back to Marketplace
          </Link>
        </div>
        <MarketplacePanel initialTab="my_orders" ordersOnly />
      </main>
    </div>
  );
}

export default function MyOrdersPage() {
  return (
    <AuthGuard>
      <MyOrdersView />
    </AuthGuard>
  );
}
