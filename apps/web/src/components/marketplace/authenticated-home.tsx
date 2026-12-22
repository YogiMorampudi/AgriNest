"use client";

import Link from "next/link";
import {
  ArrowRight,
  LogOut,
  MapPin,
  Package,
  ShieldCheck,
  Sprout,
  Store,
  UserCircle2,
} from "lucide-react";
import { roleDashboard, useAuth } from "@/components/auth/auth-provider";
import MarketplaceHome from "@/components/marketplace/marketplace-home";

function Brand() {
  return (
    <a className="brand" href="#home" aria-label="AgriNest home">
      <span className="brand-mark" aria-hidden="true">
        <Sprout size={19} strokeWidth={2.2} />
      </span>
      <span>agri<span className="brand-light">nest</span></span>
    </a>
  );
}

export default function AuthenticatedHome() {
  const { user, logout } = useAuth();
  if (!user) return null;

  const dashboardHref = roleDashboard(user.role);
  const displayName = user.full_name || user.email;

  return (
    <main id="home">
      <header className="site-header">
        <div className="header-inner">
          <Brand />
          <nav className="desktop-nav" aria-label="Main navigation">
            <a href="#marketplace">Marketplace</a>
            <Link href="/orders">My orders</Link>
            <a href="#how-it-works">How it works</a>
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
          <Link className="dashboard-mobile-link" href="/orders">
            My orders <ArrowRight size={14} />
          </Link>
          <Link className="dashboard-mobile-link" href={dashboardHref}>
            Dashboard <ArrowRight size={14} />
          </Link>
          <button
            type="button"
            className="dashboard-mobile-link"
            onClick={() => void logout()}
            style={{ background: "none", border: 0, cursor: "pointer", font: "inherit" }}
          >
            Sign out <LogOut size={14} />
          </button>
        </div>
      </header>

      <MarketplaceHome />

      <section className="platform-strip" id="how-it-works" aria-label="How AgriNest works">
        <div className="strip-intro">
          <span className="section-kicker">FARM TO BUYER</span>
          <p>Local discovery.<br /><strong>Fair direct trade.</strong></p>
        </div>
        <div className="strip-item">
          <span className="strip-icon strip-icon-leaf"><MapPin size={19} /></span>
          <span><strong>Detect your area</strong><small>GPS or village/city search</small></span>
        </div>
        <div className="strip-item">
          <span className="strip-icon strip-icon-water"><Store size={18} /></span>
          <span><strong>Direct from growers</strong><small>Crops, fruits, veg &amp; flowers</small></span>
        </div>
        <div className="strip-item">
          <span className="strip-icon strip-icon-money"><ShieldCheck size={18} /></span>
          <span><strong>Manage your farm too</strong><small>Crops, inventory &amp; activity logs</small></span>
        </div>
      </section>

      <section className="closing-banner" style={{ marginTop: 44 }}>
        <div className="closing-icon"><Sprout size={21} /></div>
        <div>
          <span className="section-kicker">FOR FARMERS &amp; GROWERS</span>
          <h2>List your harvest and manage your entire farm in one place.</h2>
        </div>
        <Link className="button button-light" href={dashboardHref}>
          Open Dashboard <ArrowRight size={16} />
        </Link>
      </section>

      <footer className="site-footer">
        <Brand />
        <span>Location-based agriculture discovery &amp; marketplace.</span>
        <span className="footer-note"><Package size={14} /> Smart Farming. Better Living.</span>
      </footer>
    </main>
  );
}
