import {
  ArrowRight,
  MapPin,
  Package,
  ShieldCheck,
  Sprout,
  Store,
} from "lucide-react";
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

export default function Home() {
  return (
    <main id="home">
      <header className="site-header">
        <div className="header-inner">
          <Brand />
          <nav className="desktop-nav" aria-label="Main navigation">
            <a href="#marketplace">Marketplace</a>
            <a href="#how-it-works">How it works</a>
            <a href="/dashboard">Farm Dashboard</a>
          </nav>
          <div className="header-actions">
            <a className="login-link" href="/login">Sign in</a>
            <a className="button button-dark button-small" href="/register">
              Create an account <ArrowRight size={15} />
            </a>
          </div>
          <a className="dashboard-mobile-link" href="/dashboard">Dashboard <ArrowRight size={14} /></a>
          <a className="dashboard-mobile-link" href="/login">Sign in <ArrowRight size={14} /></a>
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
        <a className="button button-light" href="/dashboard">Open Farm Dashboard <ArrowRight size={16} /></a>
      </section>

      <footer className="site-footer">
        <Brand />
        <span>Location-based agriculture discovery &amp; marketplace.</span>
        <span className="footer-note"><Package size={14} /> Smart Farming. Better Living.</span>
      </footer>
    </main>
  );
}
