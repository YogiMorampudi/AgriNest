"use client";

import { useCallback, useEffect, useMemo, useState, useSyncExternalStore, type FormEvent } from "react";
import {
  Activity,
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  CalendarDays,
  Check,
  CircleDollarSign,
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
  GlassDropdown,
  GlassModal,
  GlassNavbar,
  GlassSidebar,
  GlassStatCard,
  ThemeToggle,
  type DashboardSection,
} from "./glass";
import FarmsPanel from "./farms-panel";
import CropsPanel from "./crops-panel";
import "./dashboard.css";

type PreviewTask = {
  id: number;
  title: string;
  detail: string;
  done: boolean;
};

const initialTasks: PreviewTask[] = [
  { id: 1, title: "Check north field irrigation", detail: "Today · Orchard", done: false },
  { id: 2, title: "Review tomato crop notes", detail: "Today · Greenhouse", done: false },
  { id: 3, title: "Prepare harvest crates", detail: "Tomorrow · Storage", done: false },
];

const modules: Record<Exclude<DashboardSection, "dashboard">, { title: string; description: string; icon: typeof Sprout }> = {
  farms: { title: "My farms", description: "Bring your farm locations, land details, and team access together.", icon: Sprout },
  crops: { title: "Crops", description: "Keep planting dates, growth stages, and crop health in view.", icon: Leaf },
  inventory: { title: "Inventory", description: "Track the supplies and equipment your season depends on.", icon: Wallet },
  fertilizers: { title: "Fertilizers", description: "Organize fertilizer stock and application records.", icon: Wheat },
  pesticides: { title: "Pesticides", description: "Keep treatment products and application details together.", icon: Leaf },
  irrigation: { title: "Irrigation", description: "Plan watering schedules and review irrigation activity.", icon: Droplets },
  workers: { title: "Workers", description: "Coordinate farm teams, attendance, and wage records.", icon: Activity },
  harvest: { title: "Harvest", description: "Record crop yields, quality grades, and storage.", icon: Wheat },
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
  { id: "inventory", label: "Inventory" },
  { id: "fertilizers", label: "Fertilizers" },
  { id: "pesticides", label: "Pesticides" },
  { id: "irrigation", label: "Irrigation" },
  { id: "workers", label: "Workers" },
  { id: "harvest", label: "Harvest" },
  { id: "sales", label: "Sales" },
  { id: "expenses", label: "Expenses" },
  { id: "income", label: "Income" },
  { id: "analytics", label: "Analytics" },
  { id: "settings", label: "Settings" },
];

const revenueByRange = {
  week: [
    { label: "Mon", revenue: 3.2, expenses: 1.8 },
    { label: "Tue", revenue: 4.1, expenses: 2.3 },
    { label: "Wed", revenue: 3.6, expenses: 2.1 },
    { label: "Thu", revenue: 5.2, expenses: 2.8 },
    { label: "Fri", revenue: 4.7, expenses: 2.5 },
    { label: "Sat", revenue: 6.1, expenses: 3.1 },
    { label: "Sun", revenue: 5.4, expenses: 2.7 },
  ],
  month: [
    { label: "Week 1", revenue: 18.4, expenses: 10.2 },
    { label: "Week 2", revenue: 22.1, expenses: 12.8 },
    { label: "Week 3", revenue: 19.7, expenses: 11.4 },
    { label: "Week 4", revenue: 27.5, expenses: 14.6 },
  ],
  year: [
    { label: "Jan", revenue: 18.4, expenses: 10.2 },
    { label: "Feb", revenue: 22.1, expenses: 12.8 },
    { label: "Mar", revenue: 19.7, expenses: 11.4 },
    { label: "Apr", revenue: 27.5, expenses: 14.6 },
    { label: "May", revenue: 24.9, expenses: 13.1 },
    { label: "Jun", revenue: 31.2, expenses: 16.4 },
    { label: "Jul", revenue: 28.1, expenses: 14.9 },
    { label: "Aug", revenue: 34.8, expenses: 18.2 },
    { label: "Sep", revenue: 29.5, expenses: 15.7 },
    { label: "Oct", revenue: 38.2, expenses: 20.1 },
    { label: "Nov", revenue: 34.1, expenses: 18.7 },
    { label: "Dec", revenue: 42.6, expenses: 21.3 },
  ],
};

const cropDistribution = [
  { name: "Vegetables", value: 38, color: "#328357" },
  { name: "Orchards", value: 27, color: "#80B982" },
  { name: "Grains", value: 21, color: "#C7D98E" },
  { name: "Other", value: 14, color: "#B8D5C2" },
];

const recentActivity = [
  { title: "Tomato field irrigated", place: "North field · Irrigation", time: "Today, 9:40 AM", icon: Droplets, tone: "blue" },
  { title: "Seed inventory updated", place: "Supplies · Inventory", time: "Today, 8:15 AM", icon: Sprout, tone: "green" },
  { title: "Harvest notes added", place: "Orchard · Harvest", time: "Yesterday", icon: Wheat, tone: "gold" },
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

  useEffect(() => {
    const handleShortcut = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        document.querySelector<HTMLInputElement>(".glass-search input")?.focus();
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
      />

      <div className={`dashboard-main ${collapsed ? "sidebar-collapsed" : ""}`}>
        <GlassNavbar
          onMenu={() => setMobileOpen(true)}
          themeToggle={<ThemeToggle dark={dark} onClick={toggleTheme} />}
          dark={dark}
          searchProps={{ value: search, onChange: (event) => setSearch(event.target.value) }}
          notificationOpen={notificationOpen}
          onNotification={() => setNotificationOpen((value) => !value)}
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

          {activeSection === "farms" || activeSection === "crops" ? (
            <div className="preview-banner farms-live-banner">
              <span className="preview-dot" />
              <span>
                <strong>{activeSection === "farms" ? "Live farm records" : "Live crop records"}</strong>
                <span className="preview-separator">·</span> Scoped to your account and memberships
              </span>
            </div>
          ) : (
            <div className="preview-banner">
              <span className="preview-dot" />
              <span><strong>Preview workspace</strong><span className="preview-separator">·</span> Illustrative data, not connected to farm records</span>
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
            />
          ) : activeSection === "farms" ? (
            <FarmsPanel />
          ) : activeSection === "crops" ? (
            <CropsPanel onOpenFarms={() => selectSection("farms")} />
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
  dateRange,
  onDateRangeChange,
  onNavigate,
  displayName,
}: {
  tasks: PreviewTask[];
  onToggleTask: (id: number) => void;
  onAddTask: () => void;
  dateRange: string;
  onDateRangeChange: (value: string) => void;
  onNavigate: (section: DashboardSection) => void;
  displayName: string;
}) {
  const chartData = revenueByRange[dateRange as keyof typeof revenueByRange];
  return (
    <>
      <section className="welcome-row">
        <div>
          <span className="section-eyebrow">SEASON OVERVIEW · PREVIEW</span>
          <h1>Welcome, {displayName.split(" ")[0]} <span className="wave-emoji">✳</span></h1>
          <p>Here&apos;s a little snapshot of what&apos;s growing on your farm.</p>
        </div>
        <GlassButton onClick={onAddTask}><Plus size={16} /> Add a task</GlassButton>
      </section>

      <section className="stat-grid" aria-label="Farm summary">
        <GlassStatCard label="Total farms" value="04" change="+1 this season" icon={Sprout} tone="green" />
        <GlassStatCard label="Active crops" value="12" change="Across 4 farms" icon={Leaf} tone="mint" />
        <GlassStatCard label="Land area" value="18.6 ac" change="+2.4 ac this year" icon={Wheat} tone="gold" />
        <GlassStatCard label="Total income" value={currency.format(842_500)} change="+12.8% this season" icon={CircleDollarSign} tone="blue" />
        <GlassStatCard label="Total expenses" value={currency.format(316_800)} change="−4.2% this season" icon={Wallet} tone="gold" />
        <GlassStatCard label="Net profit" value={currency.format(525_700)} change="Preview calculation" icon={Activity} tone="green" />
      </section>

      <section className="analytics-grid">
        <GlassChartContainer className="revenue-card">
          <div className="card-heading">
            <div>
              <span className="section-eyebrow">SEASON AT A GLANCE</span>
              <h2>Revenue analytics</h2>
              <p>Income and expenses over time <span>·</span> sample figures</p>
            </div>
            <GlassDropdown
              label="Revenue chart period"
              value={dateRange}
              onChange={onDateRangeChange}
              options={[
                { value: "week", label: "This week" },
                { value: "month", label: "This month" },
                { value: "year", label: "This year" },
              ]}
            />
          </div>
          <div className="chart-legend">
            <span><i className="legend-income" /> Revenue</span>
            <span><i className="legend-expenses" /> Expenses</span>
            <strong><ArrowUpRight size={14} /> +18.4%</strong>
          </div>
          <div className="revenue-chart" aria-label="Illustrative revenue and expenses chart">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={chartData} margin={{ top: 10, right: 6, left: -18, bottom: 0 }}>
                <defs>
                  <linearGradient id="revenueFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#328357" stopOpacity={0.19} />
                    <stop offset="92%" stopColor="#328357" stopOpacity={0.01} />
                  </linearGradient>
                  <linearGradient id="expenseFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#D0B879" stopOpacity={0.2} />
                    <stop offset="95%" stopColor="#D0B879" stopOpacity={0.01} />
                  </linearGradient>
                </defs>
                <CartesianGrid vertical={false} stroke="var(--chart-grid)" strokeDasharray="3 5" />
                <XAxis dataKey="label" axisLine={false} tickLine={false} tick={{ fill: "var(--chart-label)", fontSize: 10 }} dy={10} />
                <YAxis axisLine={false} tickLine={false} tick={{ fill: "var(--chart-label)", fontSize: 10 }} tickFormatter={(value: number) => `${value}k`} />
                <Tooltip
                  contentStyle={{ background: "var(--tooltip-bg)", border: "1px solid var(--glass-border)", borderRadius: 12, color: "var(--text-primary)", fontSize: 12 }}
                  formatter={(value) => [`₹${Number(value).toFixed(1)}k`]}
                  labelStyle={{ color: "var(--text-muted)" }}
                />
                <Area type="monotone" dataKey="revenue" name="Revenue" stroke="#328357" strokeWidth={2.5} fill="url(#revenueFill)" activeDot={{ r: 5, strokeWidth: 3, stroke: "var(--surface)" }} animationDuration={700} />
                <Area type="monotone" dataKey="expenses" name="Expenses" stroke="#C1A768" strokeWidth={2} fill="url(#expenseFill)" activeDot={{ r: 4, strokeWidth: 2, stroke: "var(--surface)" }} animationDuration={850} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
          <div className="chart-footnote"><span><Activity size={13} /> Numbers shown are for interface preview only</span><button type="button" onClick={() => window.print()}>Print summary <ArrowRight size={13} /></button></div>
        </GlassChartContainer>

        <GlassChartContainer className="crop-card">
          <div className="card-heading">
            <div><span className="section-eyebrow">GROWING IN YOUR FIELDS</span><h2>Crop distribution</h2></div>
            <button type="button" className="more-button" aria-label="Open crop section" onClick={() => onNavigate("crops")}><ArrowRight size={16} /></button>
          </div>
          <div className="crop-chart-wrap">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={cropDistribution} dataKey="value" nameKey="name" innerRadius="66%" outerRadius="88%" paddingAngle={4} stroke="none" animationDuration={700}>
                  {cropDistribution.map((crop) => <Cell key={crop.name} fill={crop.color} />)}
                </Pie>
                <Tooltip
                  formatter={(value) => [`${value}%`]}
                  contentStyle={{ background: "var(--tooltip-bg)", border: "1px solid var(--glass-border)", borderRadius: 12, color: "var(--text-primary)", fontSize: 12 }}
                />
              </PieChart>
            </ResponsiveContainer>
            <div className="crop-chart-center"><strong>12</strong><span>crop types</span></div>
          </div>
          <div className="crop-legend">
            {cropDistribution.map((crop) => <span key={crop.name}><i style={{ backgroundColor: crop.color }} />{crop.name}<strong>{crop.value}%</strong></span>)}
          </div>
        </GlassChartContainer>
      </section>

      <section className="lower-grid">
        <GlassCard className="activity-card">
          <div className="card-heading compact-heading">
            <div><span className="section-eyebrow">THE LATEST</span><h2>Recent activity</h2></div>
            <button type="button" className="simple-link" onClick={() => onNavigate("analytics")}>View analytics <ArrowRight size={13} /></button>
          </div>
          <div className="activity-list">
            {recentActivity.map(({ title, place, time, icon: Icon, tone }) => (
              <article className="activity-row" key={title}>
                <span className={`activity-icon activity-icon-${tone}`}><Icon size={16} /></span>
                <span className="activity-copy"><strong>{title}</strong><small>{place}</small></span>
                <time>{time}</time>
              </article>
            ))}
          </div>
          <span className="list-preview-label">Illustrative activity for preview only</span>
        </GlassCard>

        <GlassCard className="tasks-card">
          <div className="card-heading compact-heading">
            <div><span className="section-eyebrow">AHEAD OF THE SEASON</span><h2>Upcoming tasks</h2></div>
            <GlassButton variant="icon" aria-label="Add task" onClick={onAddTask}><Plus size={17} /></GlassButton>
          </div>
          <div className="task-list">
            {tasks.length ? tasks.map((task) => (
              <label className={`task-row ${task.done ? "is-done" : ""}`} key={task.id}>
                <input type="checkbox" checked={task.done} onChange={() => onToggleTask(task.id)} />
                <span className="task-check"><Check size={12} /></span>
                <span><strong>{task.title}</strong><small>{task.detail}</small></span>
              </label>
            )) : <p className="empty-task">No tasks yet. Add one to get started.</p>}
          </div>
          <button type="button" className="add-task-link" onClick={onAddTask}><Plus size={14} /> Create a task</button>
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
          <p><CalendarDays size={13} /> Weather data isn&apos;t connected in this preview.</p>
        </GlassCard>
      </section>
      <footer className="dashboard-footer">AgriNest Preview <span>·</span> Smart Farming. Better Living.</footer>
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
