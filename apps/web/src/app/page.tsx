import {
  ArrowDownRight,
  ArrowRight,
  BarChart3,
  CalendarDays,
  Check,
  ChevronDown,
  CloudSun,
  Droplets,
  Leaf,
  Menu,
  Package,
  Sprout,
  TrendingUp,
  Wallet,
} from "lucide-react";

const features = [
  {
    icon: Sprout,
    title: "Know every crop",
    description:
      "Keep planting dates, growth stages, and field notes together, from the first seed to harvest.",
    tone: "mint",
  },
  {
    icon: Wallet,
    title: "See the full picture",
    description:
      "Bring farm expenses, sales, and income into one clear view. Make decisions with your numbers.",
    tone: "sun",
  },
  {
    icon: CalendarDays,
    title: "Stay a step ahead",
    description:
      "Plan irrigation, field work, and seasonal tasks so the right work happens at the right time.",
    tone: "blue",
  },
];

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

function FieldIllustration() {
  return (
    <div className="field-art" aria-label="Illustration of a flourishing farm">
      <div className="art-sun" />
      <div className="art-cloud cloud-one" />
      <div className="art-cloud cloud-two" />
      <svg
        className="field-landscape"
        viewBox="0 0 760 470"
        fill="none"
        role="img"
        aria-label="Green fields at sunrise"
        preserveAspectRatio="xMidYMid slice"
      >
        <path d="M0 204C125 154 228 179 345 143C485 101 603 120 760 70V470H0V204Z" fill="#C5DDA8" />
        <path d="M0 249C116 195 230 229 349 183C501 125 624 148 760 104V470H0V249Z" fill="#83B36F" />
        <path d="M0 299C136 231 270 284 389 225C518 161 636 190 760 140V470H0V299Z" fill="#4F8B58" />
        <path d="M0 350C153 279 272 332 417 271C542 218 665 235 760 201V470H0V350Z" fill="#276846" />
        <path d="M0 405C168 324 313 375 449 326C578 280 690 285 760 260V470H0V405Z" fill="#174F39" />
        <path d="M-25 473C145 382 284 441 425 386C561 333 671 341 795 295" stroke="#E8EDCF" strokeWidth="7" strokeLinecap="round" />
        <path d="M-30 444C128 359 274 414 413 362C548 312 670 320 790 276" stroke="#D3E5B4" strokeWidth="3" strokeLinecap="round" />
        <path d="M127 470C237 399 351 425 467 366C568 315 642 311 706 299" stroke="#A8CC8B" strokeWidth="5" strokeLinecap="round" />
        <path d="M363 470C431 419 481 399 544 373C611 345 665 337 729 330" stroke="#C9DEA8" strokeWidth="4" strokeLinecap="round" />
        <g fill="#F5F1D8">
          <circle cx="112" cy="215" r="3" /><circle cx="159" cy="197" r="2" />
          <circle cx="208" cy="222" r="3" /><circle cx="581" cy="170" r="3" />
          <circle cx="633" cy="159" r="2" /><circle cx="690" cy="180" r="3" />
        </g>
      </svg>
      <div className="art-caption">
        <span className="caption-icon"><Leaf size={17} /></span>
        <span><strong>Rooted in better growing</strong><small>One farm, one clear view</small></span>
        <ArrowDownRight className="caption-arrow" size={18} />
      </div>
      <div className="art-sprig sprig-one"><Sprout size={44} /></div>
      <div className="art-sprig sprig-two"><Sprout size={30} /></div>
    </div>
  );
}

export default function Home() {
  return (
    <main id="home">
      <header className="site-header">
        <div className="header-inner">
          <Brand />
          <nav className="desktop-nav" aria-label="Main navigation">
            <a href="#platform">Platform <ChevronDown size={14} /></a>
            <a href="#why-agrinest">Why AgriNest</a>
            <a href="#features">Features</a>
            <a href="/dashboard">Dashboard</a>
          </nav>
          <div className="header-actions">
            <a className="login-link" href="/login">Sign in</a>
            <a className="button button-dark button-small" href="/register">
              Create an account <ArrowRight size={15} />
            </a>
          </div>
          <a className="mobile-menu" href="#features" aria-label="Go to features"><Menu size={23} /></a>
          <a className="dashboard-mobile-link" href="/dashboard">Dashboard <ArrowRight size={14} /></a>
          <a className="dashboard-mobile-link" href="/login">Sign in <ArrowRight size={14} /></a>
        </div>
      </header>

      <section className="hero">
        <div className="hero-copy">
          <div className="eyebrow"><span className="eyebrow-dot" /> FARMING, IN BETTER BALANCE</div>
          <h1>Good things grow<br />when you <span>know your farm.</span></h1>
          <p className="hero-description">
            From your first planting to the season&apos;s last sale, AgriNest brings the moving parts of your farm into one calm, clear place.
          </p>
          <div className="hero-actions">
            <a className="button button-green" href="#platform">
              See what&apos;s possible <ArrowRight size={17} />
            </a>
            <a className="text-link" href="#features">Get to know AgriNest <ArrowRight size={15} /></a>
          </div>
          <div className="hero-note">
            <span className="note-icon"><Check size={14} /></span>
            <span>Made for the people who make every season count.</span>
          </div>
        </div>
        <FieldIllustration />
        <div className="hero-index"><span>01</span><i /> A clearer way to grow</div>
      </section>

      <section className="platform-strip" id="platform" aria-label="AgriNest platform overview">
        <div className="strip-intro">
          <span className="section-kicker">YOUR FARM, CONNECTED</span>
          <p>Less juggling.<br /><strong>More growing.</strong></p>
        </div>
        <div className="strip-item">
          <span className="strip-icon strip-icon-leaf"><Sprout size={19} /></span>
          <span><strong>Field to harvest</strong><small>Keep crop plans in step</small></span>
        </div>
        <div className="strip-item">
          <span className="strip-icon strip-icon-water"><Droplets size={18} /></span>
          <span><strong>Work to water</strong><small>Bring daily tasks together</small></span>
        </div>
        <div className="strip-item">
          <span className="strip-icon strip-icon-money"><BarChart3 size={18} /></span>
          <span><strong>Cost to return</strong><small>Understand the season</small></span>
        </div>
      </section>

      <section className="features-section" id="features">
        <div className="features-heading" id="why-agrinest">
          <div>
            <span className="section-kicker">A LITTLE MORE GROUNDED</span>
            <h2>Farming is complex.<br /><span>Your tools don&apos;t have to be.</span></h2>
          </div>
          <p>AgriNest helps bring the day-to-day together, so you can spend less time piecing things together and more time tending to what matters.</p>
        </div>
        <div className="feature-grid">
          {features.map(({ icon: Icon, title, description, tone }, index) => (
            <article className="feature-card" key={title}>
              <div className={`feature-icon ${tone}`}><Icon size={21} strokeWidth={1.8} /></div>
              <span className="feature-number">0{index + 1}</span>
              <h3>{title}</h3>
              <p>{description}</p>
              <span className="feature-rule" />
            </article>
          ))}
        </div>
      </section>

      <section className="closing-banner">
        <div className="closing-icon"><CloudSun size={21} /></div>
        <div><span className="section-kicker">A FRESH SEASON STARTS HERE</span><h2>Make room for better growing.</h2></div>
        <a className="button button-light" href="#home">Back to the beginning <ArrowRight size={16} /></a>
        <div className="banner-decoration"><TrendingUp size={78} strokeWidth={0.8} /></div>
      </section>

      <footer className="site-footer">
        <Brand />
        <span>Thoughtful tools for the work that feeds us.</span>
        <span className="footer-note"><Package size={14} /> Smart Farming. Better Living.</span>
      </footer>
    </main>
  );
}
