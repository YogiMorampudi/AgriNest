"use client";

import {
  useEffect,
  type ButtonHTMLAttributes,
  type FormEvent,
  type InputHTMLAttributes,
  type ReactNode,
} from "react";
import {
  Bell,
  ChartNoAxesColumn,
  CircleDollarSign,
  ChevronDown,
  ClipboardList,
  CloudSun,
  Command,
  Droplets,
  FlaskConical,
  Leaf,
  LoaderCircle,
  Menu,
  Package,
  Receipt,
  Search,
  Settings,
  ShieldCheck,
  ShoppingBag,
  ShoppingCart,
  Sprout,
  Store,
  Users,
  Wheat,
  X,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";

export type DashboardSection =
  | "dashboard"
  | "farms"
  | "crops"
  | "activities"
  | "inventory"
  | "fertilizers"
  | "pesticides"
  | "irrigation"
  | "workers"
  | "harvest"
  | "sales"
  | "marketplace"
  | "orders"
  | "admin"
  | "expenses"
  | "income"
  | "analytics"
  | "settings";

type NavigationItem = {
  id: DashboardSection;
  label: string;
  icon: LucideIcon;
};

const navigationGroups: { label: string; items: NavigationItem[] }[] = [
  {
    label: "WORKSPACE",
    items: [
      { id: "dashboard", label: "Dashboard", icon: Command },
      { id: "farms", label: "My farms", icon: Sprout },
      { id: "crops", label: "Crops", icon: Leaf },
      { id: "inventory", label: "Inventory", icon: Package },
    ],
  },
  {
    label: "OPERATIONS",
    items: [
      { id: "activities", label: "Activity log", icon: ClipboardList },
      { id: "fertilizers", label: "Fertilizers", icon: FlaskConical },
      { id: "pesticides", label: "Pesticides", icon: ShieldCheck },
      { id: "irrigation", label: "Irrigation", icon: Droplets },
      { id: "workers", label: "Workers", icon: Users },
      { id: "harvest", label: "Harvest", icon: Wheat },
    ],
  },
  {
    label: "BUSINESS",
    items: [
      { id: "marketplace", label: "Marketplace", icon: Store },
      { id: "orders", label: "My orders", icon: ShoppingBag },
      { id: "sales", label: "Sales", icon: ShoppingCart },
      { id: "expenses", label: "Expenses", icon: Receipt },
      { id: "income", label: "Income", icon: CircleDollarSign },
      { id: "analytics", label: "Analytics", icon: ChartNoAxesColumn },
    ],
  },
];

export function GlassCard({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return <section className={`glass-card ${className}`}>{children}</section>;
}

export function GlassChartContainer({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return <GlassCard className={`chart-container ${className}`}>{children}</GlassCard>;
}

export function GlassButton({
  children,
  className = "",
  variant = "primary",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "quiet" | "icon";
}) {
  return (
    <button className={`glass-button glass-button-${variant} ${className}`} {...props}>
      {children}
    </button>
  );
}

export function GlassStatCard({
  label,
  value,
  change,
  icon: Icon,
  tone,
  footnote = "illustrative preview",
}: {
  label: string;
  value: string;
  change: string;
  icon: LucideIcon;
  tone: "green" | "mint" | "gold" | "blue";
  footnote?: string;
}) {
  return (
    <GlassCard className="stat-card">
      <div className={`stat-icon stat-icon-${tone}`}><Icon size={19} strokeWidth={1.8} /></div>
      <span className="stat-change">{change}</span>
      <p className="stat-label">{label}</p>
      <p className="stat-value">{value}</p>
      <span className="stat-footnote">{footnote}</span>
    </GlassCard>
  );
}

export function GlassDropdown({
  value,
  onChange,
  options,
  label,
}: {
  value: string;
  onChange: (value: string) => void;
  options: { value: string; label: string }[];
  label: string;
}) {
  return (
    <label className="glass-dropdown">
      <span className="sr-only">{label}</span>
      <select value={value} onChange={(event) => onChange(event.target.value)}>
        {options.map((option) => (
          <option value={option.value} key={option.value}>{option.label}</option>
        ))}
      </select>
      <ChevronDown size={14} aria-hidden="true" />
    </label>
  );
}

export function GlassSearch(props: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label className="glass-search">
      <Search size={16} aria-hidden="true" />
      <input {...props} type="search" />
      <kbd>⌘ K</kbd>
    </label>
  );
}

export interface NotificationItem {
  id: string;
  order: string | null;
  notification_type: string;
  title: string;
  message: string;
  is_read: boolean;
  created_at: string;
}

export function GlassNotification({
  open,
  onClick,
  notifications = [],
  unreadCount = 0,
  onMarkRead,
  onMarkAllRead,
}: {
  open: boolean;
  onClick: () => void;
  notifications?: NotificationItem[];
  unreadCount?: number;
  onMarkRead?: (item: NotificationItem) => void;
  onMarkAllRead?: () => void;
}) {
  return (
    <div className="notification-wrap">
      <GlassButton
        className="notification-button"
        variant="icon"
        onClick={onClick}
        aria-label={open ? "Close notifications" : "Open notifications"}
        aria-expanded={open}
      >
        <Bell size={18} />
        {unreadCount > 0 && (
          <span className="notification-badge" aria-label={`${unreadCount} unread notifications`}>
            {unreadCount > 9 ? "9+" : unreadCount}
          </span>
        )}
      </GlassButton>
      {open && (
        <div className="notification-popover glass-card" role="region" aria-label="Notifications">
          <div className="notification-popover-head">
            <strong>Notifications {unreadCount > 0 ? `(${unreadCount})` : ""}</strong>
            {unreadCount > 0 && onMarkAllRead && (
              <button type="button" className="notification-read-all" onClick={onMarkAllRead}>
                Mark all read
              </button>
            )}
          </div>
          {notifications.length === 0 ? (
            <div className="notification-empty">
              <strong>You&apos;re all caught up</strong>
              <span>Order approvals, rejections, and delivery updates will show here.</span>
            </div>
          ) : (
            <div className="notification-list">
              {notifications.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className={`notification-item ${item.is_read ? "" : "is-unread"}`}
                  onClick={() => onMarkRead?.(item)}
                >
                  <strong>{item.title}</strong>
                  <span>{item.message}</span>
                  <small>{new Date(item.created_at).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}</small>
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export function GlassModal({
  open,
  title,
  onClose,
  onSubmit,
  children,
  submitLabel,
  eyebrow = "PREVIEW WORKSPACE",
  submitting = false,
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  children: ReactNode;
  submitLabel: string;
  eyebrow?: string;
  submitting?: boolean;
}) {
  useEffect(() => {
    if (!open) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div className="modal-backdrop" onMouseDown={(event) => {
      if (event.target === event.currentTarget) onClose();
    }}>
      <form
        className="glass-modal glass-card"
        onSubmit={onSubmit}
        onKeyDown={(event) => {
          if (event.key !== "Tab") return;
          const focusable = event.currentTarget.querySelectorAll<HTMLElement>(
            'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
          );
          const first = focusable[0];
          const last = focusable[focusable.length - 1];
          if (event.shiftKey && document.activeElement === first) {
            event.preventDefault();
            last?.focus();
          } else if (!event.shiftKey && document.activeElement === last) {
            event.preventDefault();
            first?.focus();
          }
        }}
        role="dialog"
        aria-modal="true"
        aria-labelledby="modal-title"
      >
        <div className="modal-heading">
          <div>
            <span className="section-eyebrow">{eyebrow}</span>
            <h2 id="modal-title">{title}</h2>
          </div>
          <GlassButton variant="icon" type="button" aria-label="Close dialog" onClick={onClose}><X size={18} /></GlassButton>
        </div>
        <div className="modal-body">{children}</div>
        <div className="modal-actions">
          <GlassButton type="button" variant="quiet" onClick={onClose} disabled={submitting}>Cancel</GlassButton>
          <GlassButton type="submit" disabled={submitting}>
            {submitting ? <LoaderCircle className="farm-modal-spinner" size={14} /> : null}
            {submitLabel}
          </GlassButton>
        </div>
      </form>
    </div>
  );
}

export function GlassSidebar({
  active,
  onSelect,
  collapsed,
  mobileOpen,
  onToggle,
  onClose,
  userName,
  userRole,
  workspaceName = "AgriNest workspace",
  workspaceSubtitle = "Farm operations",
}: {
  active: DashboardSection;
  onSelect: (section: DashboardSection) => void;
  collapsed: boolean;
  mobileOpen: boolean;
  onToggle: () => void;
  onClose: () => void;
  userName: string;
  userRole: string;
  workspaceName?: string;
  workspaceSubtitle?: string;
}) {
  return (
    <>
      {mobileOpen && <button className="sidebar-backdrop" aria-label="Close navigation" onClick={onClose} />}
      <aside className={`glass-sidebar ${collapsed ? "is-collapsed" : ""} ${mobileOpen ? "is-mobile-open" : ""}`}>
        <div className="sidebar-brand-row">
          <Link className="dashboard-brand" href="/" aria-label="AgriNest home">
            <span className="dashboard-brand-mark"><Sprout size={19} /></span>
            {!collapsed && <span>agri<span>nest</span></span>}
          </Link>
          <GlassButton variant="icon" className="sidebar-collapse" onClick={onToggle} aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}>
            <Menu size={18} />
          </GlassButton>
          <GlassButton variant="icon" className="sidebar-mobile-close" onClick={onClose} aria-label="Close navigation">
            <X size={18} />
          </GlassButton>
        </div>

        <div className="workspace-switcher">
          <span className="workspace-avatar">{workspaceName.slice(0, 1).toUpperCase()}</span>
          {!collapsed && <span><strong>{workspaceName}</strong><small>{workspaceSubtitle}</small></span>}
        </div>

        <nav className="sidebar-navigation" aria-label="Dashboard navigation">
          {navigationGroups.map((group) => (
            <div className="nav-group" key={group.label}>
              {!collapsed && <span className="nav-group-label">{group.label}</span>}
              {group.items.map(({ id, label, icon: Icon }) => (
                <button
                  type="button"
                  className={`nav-item ${active === id ? "is-active" : ""}`}
                  key={id}
                  onClick={() => { onSelect(id); onClose(); }}
                  title={collapsed ? label : undefined}
                  aria-label={label}
                  aria-current={active === id ? "page" : undefined}
                >
                  <Icon size={18} strokeWidth={active === id ? 2 : 1.8} />
                  {!collapsed && <span>{label}</span>}
                </button>
              ))}
            </div>
          ))}
        </nav>

        <div className="sidebar-bottom">
          <button type="button" className={`nav-item ${active === "settings" ? "is-active" : ""}`} onClick={() => { onSelect("settings"); onClose(); }} title={collapsed ? "Settings" : undefined} aria-label="Settings" aria-current={active === "settings" ? "page" : undefined}>
            <Settings size={18} />
            {!collapsed && <span>Settings</span>}
          </button>
          {userRole === "super_admin" && (
            <button type="button" className={`nav-item ${active === "admin" ? "is-active" : ""}`} onClick={() => { onSelect("admin"); onClose(); }} title={collapsed ? "Admin" : undefined} aria-label="Admin" aria-current={active === "admin" ? "page" : undefined}>
              <ShieldCheck size={18} />
              {!collapsed && <span>Admin panel</span>}
            </button>
          )}
          <div className="sidebar-help">
            <div className="help-mark"><CloudSun size={18} /></div>
            {!collapsed && <span><strong>Growing, together</strong><small>Your farm, in clearer view.</small></span>}
          </div>
          <Link className="sidebar-profile" href="/profile" aria-label="Open account profile">
            <div className="profile-avatar">{userName.slice(0, 1).toUpperCase()}</div>
            {!collapsed && <span><strong>{userName}</strong><small>{userRole.replaceAll("_", " ")}</small></span>}
          </Link>
        </div>
      </aside>
    </>
  );
}

export function GlassNavbar({
  onMenu,
  themeToggle,
  dark,
  searchProps,
  notificationOpen,
  onNotification,
  notifications,
  unreadCount,
  onMarkRead,
  onMarkAllRead,
  pageTitle,
}: {
  onMenu: () => void;
  themeToggle: ReactNode;
  dark: boolean;
  searchProps: InputHTMLAttributes<HTMLInputElement>;
  notificationOpen: boolean;
  onNotification: () => void;
  notifications?: NotificationItem[];
  unreadCount?: number;
  onMarkRead?: (item: NotificationItem) => void;
  onMarkAllRead?: () => void;
  pageTitle: string;
}) {
  return (
    <header className="glass-navbar">
      <GlassButton variant="icon" className="mobile-nav-trigger" onClick={onMenu} aria-label="Open navigation"><Menu size={19} /></GlassButton>
      <div className="navbar-breadcrumb"><span>Workspace</span><span className="breadcrumb-divider">/</span><strong>{pageTitle}</strong></div>
      <div className="navbar-tools">
        <GlassSearch {...searchProps} placeholder="Search your workspace" aria-label="Search dashboard navigation" />
        {themeToggle}
        <GlassNotification
          open={notificationOpen}
          onClick={onNotification}
          notifications={notifications}
          unreadCount={unreadCount}
          onMarkRead={onMarkRead}
          onMarkAllRead={onMarkAllRead}
        />
        <span className="navbar-weather"><CloudSun size={17} /><strong>24°</strong><span>Clear skies</span></span>
        <span className={`theme-label ${dark ? "theme-label-dark" : ""}`}>{dark ? "Night" : "Day"} view</span>
      </div>
    </header>
  );
}

export function ThemeToggle({
  dark,
  onClick,
}: {
  dark: boolean;
  onClick: () => void;
}) {
  return (
    <GlassButton
      variant="icon"
      className="theme-toggle"
      onClick={onClick}
      aria-label={`Switch to ${dark ? "light" : "dark"} theme`}
      title={`Switch to ${dark ? "light" : "dark"} theme`}
    >
      <span className="theme-toggle-track"><span className={`theme-toggle-thumb ${dark ? "is-dark" : ""}`}>{dark ? "☾" : "☀"}</span></span>
    </GlassButton>
  );
}
