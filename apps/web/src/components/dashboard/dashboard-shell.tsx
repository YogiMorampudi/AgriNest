"use client";

import { useCallback, useEffect, useMemo, useState, useSyncExternalStore, type FormEvent } from "react";
import {
  Activity,
  ArrowDownRight,
  ArrowRight,
  CalendarDays,
  Check,
  CircleDollarSign,
  ClipboardList,
  CloudSun,
  Droplets,
  Leaf,
  Plus,
  Search,
  Sprout,
  Sun,
  Wallet,
  Wheat,
} from "lucide-react";
import { useAuth } from "@/components/auth/auth-provider";
import { authRequest } from "@/lib/auth-client";
import {
  Area,
  AreaChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  GlassButton,
  GlassCard,
  GlassChartContainer,
  GlassModal,
  GlassNavbar,
  GlassSidebar,
  GlassStatCard,
  ThemeToggle,
  type DashboardSection,
  type NotificationItem,
} from "./glass";
import FarmsPanel from "./farms-panel";
import CropsPanel from "./crops-panel";
import ActivitiesPanel from "./activities-panel";
import InventoryPanel from "./inventory-panel";
import MarketplacePanel from "./marketplace-panel";
import AdminPanel from "./admin-panel";
import "./dashboard.css";

type PreviewTask = {
  id: number;
  title: string;
  detail: string;
  done: boolean;
};

type FarmSummaryResponse = {
  farm_count: number;
  total_acres: string;
  allocated_acres: string;
  unallocated_acres: string;
  primary_farm_name: string;
  crop_count: number;
  active_crop_count: number;
  total_plants: number;
  status_counts: { planned: number; active: number; harvested: number };
  category_distribution: { key: string; name: string; value: number; acres: string }[];
  growth_stage_counts: { key: string; name: string; value: number }[];
  activity_count: number;
  total_activity_cost: string;
  monthly_activity_trend: { label: string; activities: number; cost: number }[];
  recent_activities: {
    id: string;
    title: string;
    farm_name: string;
    crop_name: string;
    activity_type: string;
    activity_type_label: string;
    performed_on: string;
    cost: string | null;
  }[];
  upcoming_harvests: {
    id: string;
    name: string;
    variety: string;
    farm_name: string;
    growth_stage_label: string;
    expected_harvest_on: string;
    area_acres: string;
  }[];
};

type LiveOverviewStats = {
  loaded: boolean;
  farmCount: number;
  primaryFarmName: string;
  totalAcres: number;
  allocatedAcres: number;
  cropCount: number;
  activeCropCount: number;
  totalPlants: number;
  activityCount: number;
  totalActivityCost: number;
  statusCounts: { planned: number; active: number; harvested: number };
  categoryDistribution: { key: string; name: string; value: number; acres: string }[];
  monthlyActivityTrend: { label: string; activities: number; cost: number }[];
  recentActivities: FarmSummaryResponse["recent_activities"];
  upcomingHarvests: FarmSummaryResponse["upcoming_harvests"];
};

const emptyLiveStats: LiveOverviewStats = {
  loaded: false,
  farmCount: 0,
  primaryFarmName: "",
  totalAcres: 0,
  allocatedAcres: 0,
  cropCount: 0,
  activeCropCount: 0,
  totalPlants: 0,
  activityCount: 0,
  totalActivityCost: 0,
  statusCounts: { planned: 0, active: 0, harvested: 0 },
  categoryDistribution: [],
  monthlyActivityTrend: [],
  recentActivities: [],
  upcomingHarvests: [],
};

function mapSummary(summary: FarmSummaryResponse): LiveOverviewStats {
  return {
    loaded: true,
    farmCount: summary.farm_count,
    primaryFarmName: summary.primary_farm_name,
    totalAcres: Number(summary.total_acres) || 0,
    allocatedAcres: Number(summary.allocated_acres) || 0,
    cropCount: summary.crop_count,
    activeCropCount: summary.active_crop_count,
    totalPlants: summary.total_plants ?? 0,
    activityCount: summary.activity_count ?? 0,
    totalActivityCost: Number(summary.total_activity_cost) || 0,
    statusCounts: {
      planned: summary.status_counts?.planned ?? 0,
      active: summary.status_counts?.active ?? 0,
      harvested: summary.status_counts?.harvested ?? 0,
    },
    categoryDistribution: summary.category_distribution ?? [],
    monthlyActivityTrend: summary.monthly_activity_trend ?? [],
    recentActivities: summary.recent_activities ?? [],
    upcomingHarvests: summary.upcoming_harvests ?? [],
  };
}

const CHART_COLORS = ["#328357", "#80B982", "#C7D98E", "#5A9B8E", "#D0B879", "#98B8D0"];

const initialTasks: PreviewTask[] = [
  { id: 1, title: "Check north field irrigation", detail: "Today · Orchard", done: false },
  { id: 2, title: "Review tomato crop notes", detail: "Today · Greenhouse", done: false },
  { id: 3, title: "Prepare harvest crates", detail: "Tomorrow · Storage", done: false },
];

const modules: Record<Exclude<DashboardSection, "dashboard">, { title: string; description: string; icon: typeof Sprout }> = {
  farms: { title: "My farms", description: "Bring your farm locations, land details, and team access together.", icon: Sprout },
  crops: { title: "Crops", description: "Keep planting dates, growth stages, and crop health in view.", icon: Leaf },
  activities: { title: "Activity log", description: "Track every operation, observation, and cost across your farms.", icon: ClipboardList },
  inventory: { title: "Inventory", description: "Track the supplies and equipment your season depends on.", icon: Wallet },
  fertilizers: { title: "Fertilizers", description: "Organize fertilizer stock and application records.", icon: Wheat },
  pesticides: { title: "Pesticides", description: "Keep treatment products and application details together.", icon: Leaf },
  irrigation: { title: "Irrigation", description: "Plan watering schedules and review irrigation activity.", icon: Droplets },
  workers: { title: "Workers", description: "Coordinate farm teams, attendance, and wage records.", icon: Activity },
  harvest: { title: "Harvest", description: "Record crop yields, quality grades, and storage.", icon: Wheat },
  marketplace: { title: "Marketplace", description: "List produce for nearby buyers and manage orders.", icon: CircleDollarSign },
  orders: { title: "My orders", description: "Track order requests, seller approvals, rejections, and delivery status.", icon: ClipboardList },
  admin: { title: "Admin panel", description: "Manage users, listings, orders, and reports.", icon: Activity },
  sales: { title: "Sales", description: "Organize customers, sales, and payment status.", icon: CircleDollarSign },
  expenses: { title: "Expenses", description: "Understand where your farm costs are going.", icon: Wallet },
  income: { title: "Income", description: "Keep farm income records in one easy-to-review place.", icon: CircleDollarSign },
  analytics: { title: "Analytics", description: "Explore farm performance and seasonal trends.", icon: Activity },
  settings: { title: "Settings", description: "Manage your workspace preferences and account details.", icon: Sun },
};

const navItems: { id: DashboardSection; label: string }[] = [
  { id: "dashboard", label: "Dashboard" },
  { id: "farms", label: "My farms" },
  { id: "crops", label: "Crops" },
  { id: "activities", label: "Activity log" },
  { id: "inventory", label: "Inventory" },
  { id: "fertilizers", label: "Fertilizers" },
  { id: "pesticides", label: "Pesticides" },
  { id: "irrigation", label: "Irrigation" },
  { id: "workers", label: "Workers" },
  { id: "harvest", label: "Harvest" },
  { id: "marketplace", label: "Marketplace" },
  { id: "orders", label: "My orders" },
  { id: "admin", label: "Admin panel" },
  { id: "sales", label: "Sales" },
  { id: "expenses", label: "Expenses" },
  { id: "income", label: "Income" },
  { id: "analytics", label: "Analytics" },
  { id: "settings", label: "Settings" },
];

const currency = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 0,
});

function subscribeToTheme(callback: () => void) {
  window.addEventListener("storage", callback);
  window.addEventListener("agrinest-theme-change", callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener("agrinest-theme-change", callback);
  };
}

function getThemeSnapshot() {
  return window.localStorage.getItem("agrinest-theme") === "dark";
}

function getServerThemeSnapshot() {
  return false;
}

export default function DashboardShell() {
  const { user } = useAuth();
  const [activeSection, setActiveSection] = useState<DashboardSection>("dashboard");
  const dark = useSyncExternalStore(subscribeToTheme, getThemeSnapshot, getServerThemeSnapshot);
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [notificationOpen, setNotificationOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [dateRange, setDateRange] = useState("year");
  const [modalOpen, setModalOpen] = useState(false);
  const [tasks, setTasks] = useState(initialTasks);
  const [liveStats, setLiveStats] = useState<LiveOverviewStats>(emptyLiveStats);
  const [activityFarmFilter, setActivityFarmFilter] = useState("all");
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);

  const loadNotifications = useCallback(async () => {
    if (!user) return;
    try {
      const data = await authRequest<{ results: NotificationItem[]; unread_count: number }>(
        "/api/v1/marketplace/notifications/",
      );
      setNotifications(data.results ?? []);
      setUnreadCount(data.unread_count ?? 0);
    } catch {
      // Keep previous notifications on transient error.
    }
  }, [user]);

  useEffect(() => {
    if (!user) return;
    let active = true;
    const fetchLatest = () => {
      void authRequest<{ results: NotificationItem[]; unread_count: number }>(
        "/api/v1/marketplace/notifications/",
      )
        .then((data) => {
          if (!active) return;
          setNotifications(data.results ?? []);
          setUnreadCount(data.unread_count ?? 0);
        })
        .catch(() => {
          // Keep previous notifications on transient error.
        });
    };
    fetchLatest();
    const timer = window.setInterval(fetchLatest, 30000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [user]);

  async function markNotificationRead(item: NotificationItem) {
    if (!item.is_read) {
      try {
        const res = await authRequest<{ unread_count: number }>(
          `/api/v1/marketplace/notifications/${item.id}/read/`,
          { method: "POST" },
        );
        setNotifications((prev) => prev.map((n) => n.id === item.id ? { ...n, is_read: true } : n));
        setUnreadCount(res.unread_count);
      } catch {
        // Ignore transient error.
      }
    }
    if (item.order) {
      setNotificationOpen(false);
      setActiveSection("marketplace");
    }
  }

  async function markAllNotificationsRead() {
    try {
      await authRequest("/api/v1/marketplace/notifications/read-all/", { method: "POST" });
      setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
      setUnreadCount(0);
    } catch {
      // Ignore transient error.
    }
  }

  const refreshSummary = useCallback(async () => {
    if (!user) return;
    try {
      const summary = await authRequest<FarmSummaryResponse>("/api/v1/farms/summary/");
      setLiveStats(mapSummary(summary));
    } catch {
      // Leave current state intact on transient error.
    }
  }, [user]);

  useEffect(() => {
    if (!user) return;
    let active = true;
    void authRequest<FarmSummaryResponse>("/api/v1/farms/summary/")
      .then((summary) => {
        if (active) setLiveStats(mapSummary(summary));
      })
      .catch(() => {
        // Leave current state intact on transient error.
      });
    return () => {
      active = false;
    };
  }, [user]);

  useEffect(() => {
    const handleShortcut = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        document.querySelector<HTMLInputElement>(".glass-search input")?.focus();
      } else if (event.key === "Escape") {
        setNotificationOpen(false);
      }
    };
    window.addEventListener("keydown", handleShortcut);
    return () => window.removeEventListener("keydown", handleShortcut);
  }, []);

  const filteredNav = useMemo(
    () => navItems.filter((item) => item.label.toLowerCase().includes(search.trim().toLowerCase())),
    [search],
  );
  const currentLabel = navItems.find((item) => item.id === activeSection)?.label ?? "Dashboard";
  const selectSection = useCallback((section: DashboardSection) => {
    setActiveSection(section);
    setSearch("");
  }, []);

  function toggleTheme() {
    window.localStorage.setItem("agrinest-theme", dark ? "light" : "dark");
    window.dispatchEvent(new Event("agrinest-theme-change"));
  }

  function toggleTask(id: number) {
    setTasks((current) => current.map((task) => task.id === id ? { ...task, done: !task.done } : task));
  }

  function addTask(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    const title = String(formData.get("title") ?? "").trim();
    const due = String(formData.get("due") ?? "");
    if (!title) return;
    setTasks((current) => [
      { id: Date.now(), title, detail: `${due ? new Date(`${due}T00:00:00`).toLocaleDateString("en", { month: "short", day: "numeric" }) : "No date"} · Preview task`, done: false },
      ...current,
    ]);
    setModalOpen(false);
  }

  return (
    <div className={`dashboard-app ${dark ? "theme-dark" : ""}`}>
      <div className="dashboard-ambient ambient-one" />
      <div className="dashboard-ambient ambient-two" />
      <GlassSidebar
        active={activeSection}
        onSelect={selectSection}
        collapsed={collapsed}
        mobileOpen={mobileOpen}
        onToggle={() => setCollapsed((value) => !value)}
        onClose={() => setMobileOpen(false)}
        userName={user?.full_name ?? "AgriNest member"}
        userRole={user?.role ?? "farmer"}
        workspaceName={liveStats.primaryFarmName || "AgriNest workspace"}
        workspaceSubtitle={liveStats.loaded ? `${liveStats.farmCount} ${liveStats.farmCount === 1 ? "farm" : "farms"} connected` : "Loading workspace…"}
      />

      <div className={`dashboard-main ${collapsed ? "sidebar-collapsed" : ""}`}>
        <GlassNavbar
          onMenu={() => setMobileOpen(true)}
          themeToggle={<ThemeToggle dark={dark} onClick={toggleTheme} />}
          dark={dark}
          searchProps={{ value: search, onChange: (event) => setSearch(event.target.value) }}
          notificationOpen={notificationOpen}
          onNotification={() => {
            setNotificationOpen((value) => {
              const next = !value;
              if (next) void loadNotifications();
              return next;
            });
          }}
          notifications={notifications}
          unreadCount={unreadCount}
          onMarkRead={(item) => void markNotificationRead(item)}
          onMarkAllRead={() => void markAllNotificationsRead()}
          pageTitle={currentLabel}
        />
        <main className="dashboard-content">
          {search.trim() && (
            <div className="search-results glass-card" role="region" aria-label="Dashboard navigation results">
              <span className="search-results-label">NAVIGATION</span>
              {filteredNav.length ? filteredNav.map(({ id, label }) => (
                <button key={id} type="button" onClick={() => selectSection(id)}>
                  <Search size={14} /> {label}<ArrowRight size={14} />
                </button>
              )) : <span className="search-no-results">No matching sections found.</span>}
            </div>
          )}

          {activeSection === "dashboard" || activeSection === "farms" || activeSection === "crops" || activeSection === "activities" || activeSection === "inventory" || activeSection === "marketplace" || activeSection === "orders" ? (
            <div className="preview-banner farms-live-banner">
              <span className="preview-dot" />
              <span>
                <strong>Live AgriNest workspace</strong>
                <span className="preview-separator">·</span> Connected to your authenticated farm, crop, inventory &amp; activity records
              </span>
            </div>
          ) : (
            <div className="preview-banner">
              <span className="preview-dot" />
              <span><strong>Preview workspace</strong><span className="preview-separator">·</span> This module isn&apos;t connected to farm records yet</span>
              <button type="button" onClick={() => selectSection("settings")}>About this preview <ArrowRight size={13} /></button>
            </div>
          )}

          {activeSection === "dashboard" ? (
            <DashboardOverview
              tasks={tasks}
              onToggleTask={toggleTask}
              onAddTask={() => setModalOpen(true)}
              dateRange={dateRange}
              onDateRangeChange={setDateRange}
              onNavigate={selectSection}
              displayName={user?.full_name ?? "grower"}
              liveStats={liveStats}
            />
          ) : activeSection === "farms" ? (
            <FarmsPanel
              onDataChanged={() => void refreshSummary()}
              onOpenActivities={(farmId) => {
                setActivityFarmFilter(farmId);
                selectSection("activities");
              }}
            />
          ) : activeSection === "crops" ? (
            <CropsPanel
              onOpenFarms={() => selectSection("farms")}
              onDataChanged={() => void refreshSummary()}
            />
          ) : activeSection === "activities" ? (
            <ActivitiesPanel
              key={activityFarmFilter}
              onOpenFarms={() => selectSection("farms")}
              onDataChanged={() => void refreshSummary()}
              initialFarmId={activityFarmFilter}
            />
          ) : activeSection === "inventory" ? (
            <InventoryPanel
              onOpenFarms={() => selectSection("farms")}
              onDataChanged={() => void refreshSummary()}
            />
          ) : activeSection === "marketplace" ? (
            <MarketplacePanel key="marketplace" />
          ) : activeSection === "orders" ? (
            <MarketplacePanel key="orders" initialTab="my_orders" ordersOnly />
          ) : activeSection === "admin" && user?.role === "super_admin" ? (
            <AdminPanel />
          ) : (
            <ModulePreview section={activeSection} onBack={() => selectSection("dashboard")} />
          )}
        </main>
      </div>

      <GlassModal
        open={modalOpen}
        title="Add a farm task"
        onClose={() => setModalOpen(false)}
        onSubmit={addTask}
        submitLabel="Add task"
      >
        <label className="modal-field">
          <span>Task name</span>
          <input name="title" placeholder="e.g. Inspect the east field" required maxLength={100} autoFocus />
        </label>
        <label className="modal-field">
          <span>Due date <small>Optional</small></span>
          <input name="due" type="date" />
        </label>
        <p className="modal-preview-note">Tasks are temporary in this preview and reset when you refresh.</p>
      </GlassModal>
    </div>
  );
}

function DashboardOverview({
  tasks,
  onToggleTask,
  onAddTask,
  onNavigate,
  displayName,
  liveStats,
}: {
  tasks: PreviewTask[];
  onToggleTask: (id: number) => void;
  onAddTask: () => void;
  dateRange: string;
  onDateRangeChange: (value: string) => void;
  onNavigate: (section: DashboardSection) => void;
  displayName: string;
  liveStats: LiveOverviewStats;
}) {
  const categoryDonut = useMemo(
    () =>
      liveStats.categoryDistribution.map((item, idx) => ({
        name: item.name,
        value: item.value,
        color: CHART_COLORS[idx % CHART_COLORS.length],
      })),
    [liveStats.categoryDistribution],
  );
  const hasActivityTrend = liveStats.monthlyActivityTrend.some((p) => p.activities > 0 || p.cost > 0);
  return (
    <>
      <section className="welcome-row">
        <div>
          <span className="section-eyebrow">SEASON OVERVIEW · {liveStats.loaded ? "LIVE API DATA" : "LOADING"}</span>
          <h1>Welcome, {displayName.split(" ")[0]} <span className="wave-emoji">✳</span></h1>
          <p>Real-time snapshot of your authorized farms, crops, plants, and activities.</p>
        </div>
        <GlassButton onClick={() => onNavigate("activities")}><Plus size={16} /> Log activity</GlassButton>
      </section>

      <section className="stat-grid" aria-label="Farm summary">
        <GlassStatCard
          label="Total farms"
          value={liveStats.loaded ? String(liveStats.farmCount).padStart(2, "0") : "—"}
          change={liveStats.loaded ? "Live workspace" : "Loading"}
          icon={Sprout}
          tone="green"
          footnote="live farm records"
        />
        <GlassStatCard
          label="Active crops"
          value={liveStats.loaded ? String(liveStats.activeCropCount).padStart(2, "0") : "—"}
          change={liveStats.loaded ? `${liveStats.cropCount} total recorded` : "Loading"}
          icon={Leaf}
          tone="mint"
          footnote="live crop records"
        />
        <GlassStatCard
          label="Land area"
          value={liveStats.loaded ? `${liveStats.totalAcres.toFixed(1)} ac` : "—"}
          change={liveStats.loaded ? `${liveStats.allocatedAcres.toFixed(1)} ac planted` : "Loading"}
          icon={Wheat}
          tone="gold"
          footnote="live acreage total"
        />
        <GlassStatCard
          label="Plants / trees"
          value={liveStats.loaded ? liveStats.totalPlants.toLocaleString("en-IN") : "—"}
          change={liveStats.loaded ? "Across all crops" : "Loading"}
          icon={Sprout}
          tone="green"
          footnote="tracked count"
        />
        <GlassStatCard
          label="Activities logged"
          value={liveStats.loaded ? String(liveStats.activityCount) : "—"}
          change={liveStats.loaded ? "Last 6 months trend" : "Loading"}
          icon={ClipboardList}
          tone="blue"
          footnote="live operation logs"
        />
        <GlassStatCard
          label="Recorded costs"
          value={liveStats.loaded ? currency.format(liveStats.totalActivityCost) : "—"}
          change={liveStats.loaded ? "From activity logs" : "Loading"}
          icon={Wallet}
          tone="gold"
          footnote="live recorded spend"
        />
      </section>

      <section className="analytics-grid">
        <GlassChartContainer className="revenue-card">
          <div className="card-heading">
            <div>
              <span className="section-eyebrow">LIVE OPERATIONS TREND</span>
              <h2>Activity &amp; spend (6 months)</h2>
              <p>Recorded farm operations and associated costs from your database</p>
            </div>
            <button type="button" className="more-button" aria-label="Open activity log" onClick={() => onNavigate("activities")}><ArrowRight size={16} /></button>
          </div>
          <div className="chart-legend">
            <span><i className="legend-income" /> Activities</span>
            <span><i className="legend-expenses" /> Cost (₹)</span>
          </div>
          <div className="revenue-chart" aria-label="6-month activity and recorded cost chart">
            {hasActivityTrend ? (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={liveStats.monthlyActivityTrend} margin={{ top: 10, right: 6, left: -12, bottom: 0 }}>
                  <defs>
                    <linearGradient id="activityFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#328357" stopOpacity={0.22} />
                      <stop offset="92%" stopColor="#328357" stopOpacity={0.01} />
                    </linearGradient>
                    <linearGradient id="costFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#D0B879" stopOpacity={0.22} />
                      <stop offset="95%" stopColor="#D0B879" stopOpacity={0.01} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid vertical={false} stroke="var(--chart-grid)" strokeDasharray="3 5" />
                  <XAxis dataKey="label" axisLine={false} tickLine={false} tick={{ fill: "var(--chart-label)", fontSize: 10 }} dy={10} />
                  <YAxis axisLine={false} tickLine={false} tick={{ fill: "var(--chart-label)", fontSize: 10 }} />
                  <Tooltip
                    contentStyle={{ background: "var(--tooltip-bg)", border: "1px solid var(--glass-border)", borderRadius: 12, color: "var(--text-primary)", fontSize: 12 }}
                    labelStyle={{ color: "var(--text-muted)" }}
                  />
                  <Area type="monotone" dataKey="activities" name="Activities" stroke="#328357" strokeWidth={2.5} fill="url(#activityFill)" activeDot={{ r: 5 }} />
                  <Area type="monotone" dataKey="cost" name="Cost (INR)" stroke="#C1A768" strokeWidth={2} fill="url(#costFill)" activeDot={{ r: 4 }} />
                </AreaChart>
              </ResponsiveContainer>
            ) : (
              <div className="chart-empty-state">
                <div>
                  <strong>No activity data yet</strong>
                  <p>Log your first farm operation to see live monthly trends.</p>
                </div>
              </div>
            )}
          </div>
          <div className="chart-footnote"><span><Activity size={13} /> Aggregated directly from live API records</span><button type="button" onClick={() => window.print()}>Print summary <ArrowRight size={13} /></button></div>
        </GlassChartContainer>

        <GlassChartContainer className="crop-card">
          <div className="card-heading">
            <div><span className="section-eyebrow">LIVE CROP BREAKDOWN</span><h2>Crop categories</h2></div>
            <button type="button" className="more-button" aria-label="Open crop section" onClick={() => onNavigate("crops")}><ArrowRight size={16} /></button>
          </div>
          <div className="crop-chart-wrap">
            {categoryDonut.length > 0 ? (
              <>
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={categoryDonut} dataKey="value" nameKey="name" innerRadius="66%" outerRadius="88%" paddingAngle={4} stroke="none" animationDuration={700}>
                      {categoryDonut.map((crop) => <Cell key={crop.name} fill={crop.color} />)}
                    </Pie>
                    <Tooltip
                      contentStyle={{ background: "var(--tooltip-bg)", border: "1px solid var(--glass-border)", borderRadius: 12, color: "var(--text-primary)", fontSize: 12 }}
                    />
                  </PieChart>
                </ResponsiveContainer>
                <div className="crop-chart-center">
                  <strong>{liveStats.cropCount}</strong>
                  <span>live crops</span>
                </div>
              </>
            ) : (
              <div className="chart-empty-state">No crops recorded yet. Add crops to view category analytics.</div>
            )}
          </div>
          <div className="crop-legend">
            {categoryDonut.map((crop) => <span key={crop.name}><i style={{ backgroundColor: crop.color }} />{crop.name}<strong>{crop.value}</strong></span>)}
          </div>
        </GlassChartContainer>
      </section>

      <section className="lower-grid">
        <GlassCard className="activity-card">
          <div className="card-heading compact-heading">
            <div><span className="section-eyebrow">LIVE HISTORY</span><h2>Recent activity</h2></div>
            <button type="button" className="simple-link" onClick={() => onNavigate("activities")}>View all <ArrowRight size={13} /></button>
          </div>
          <div className="activity-list">
            {liveStats.recentActivities.length > 0 ? liveStats.recentActivities.map((act) => (
              <article className="activity-row" key={act.id}>
                <span className="activity-icon activity-icon-green"><ClipboardList size={16} /></span>
                <span className="activity-copy">
                  <strong>{act.title}</strong>
                  <small>{act.farm_name}{act.crop_name ? ` · ${act.crop_name}` : ""} · {act.activity_type_label}</small>
                </span>
                <time>{act.performed_on}</time>
              </article>
            )) : (
              <p className="empty-task">No activity history yet. Create a farm or log an operation.</p>
            )}
          </div>
        </GlassCard>

        <GlassCard className="tasks-card">
          <div className="card-heading compact-heading">
            <div><span className="section-eyebrow">LIVE SCHEDULE</span><h2>Upcoming harvests</h2></div>
            <GlassButton variant="icon" aria-label="Open crops" onClick={() => onNavigate("crops")}><Plus size={17} /></GlassButton>
          </div>
          <div className="task-list">
            {liveStats.upcomingHarvests.length > 0 ? liveStats.upcomingHarvests.map((crop) => (
              <article className="activity-row" key={crop.id}>
                <span className="activity-icon activity-icon-gold"><Wheat size={16} /></span>
                <span className="activity-copy">
                  <strong>{crop.name}{crop.variety ? ` (${crop.variety})` : ""}</strong>
                  <small>{crop.farm_name} · {crop.growth_stage_label} · {crop.area_acres} ac</small>
                </span>
                <time>{crop.expected_harvest_on}</time>
              </article>
            )) : tasks.map((task) => (
              <label className={`task-row ${task.done ? "is-done" : ""}`} key={task.id}>
                <input type="checkbox" checked={task.done} onChange={() => onToggleTask(task.id)} />
                <span className="task-check"><Check size={12} /></span>
                <span><strong>{task.title}</strong><small>{task.detail}</small></span>
              </label>
            ))}
          </div>
          <button type="button" className="add-task-link" onClick={onAddTask}><Plus size={14} /> Quick scratch task</button>
        </GlassCard>

        <GlassCard className="weather-card">
          <span className="section-eyebrow">LOCAL WEATHER · PREVIEW</span>
          <div className="weather-main">
            <div><strong>24°</strong><span>Partly cloudy</span></div>
            <div className="weather-icon"><CloudSun size={33} strokeWidth={1.4} /></div>
          </div>
          <div className="weather-details">
            <span><Droplets size={14} /> Humidity <strong>62%</strong></span>
            <span><Sun size={14} /> UV index <strong>Moderate</strong></span>
          </div>
          <p><CalendarDays size={13} /> External weather feed isn&apos;t connected yet.</p>
        </GlassCard>
      </section>
      <footer className="dashboard-footer">AgriNest <span>·</span> Smart Farming. Better Living.</footer>
    </>
  );
}

function ModulePreview({
  section,
  onBack,
}: {
  section: Exclude<DashboardSection, "dashboard">;
  onBack: () => void;
}) {
  const moduleInfo = modules[section];
  const Icon = moduleInfo.icon;
  return (
    <section className="module-preview glass-card">
      <span className="module-icon"><Icon size={23} /></span>
      <span className="section-eyebrow">AGRINEST WORKSPACE</span>
      <h1>{moduleInfo.title}</h1>
      <p>{moduleInfo.description}</p>
      <div className="module-empty-state">
        <span className="empty-sprout"><Sprout size={24} /></span>
        <strong>No connected records yet</strong>
        <span>This is a preview workspace. This section will show your {moduleInfo.title.toLowerCase()} when connected to your farm data.</span>
      </div>
      <GlassButton onClick={onBack}><ArrowDownRight size={16} /> Return to dashboard</GlassButton>
    </section>
  );
}
