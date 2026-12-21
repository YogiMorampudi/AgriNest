"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import {
  AlertCircle,
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  BarChart3,
  CalendarClock,
  Download,
  LoaderCircle,
  MapPin,
  Package,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { authFetchBlob, authRequest } from "@/lib/auth-client";
import { apiPagePath, type ApiPage } from "@/lib/api-pagination";
import { GlassButton, GlassCard, GlassModal } from "./glass";

export type InventoryCategory =
  | "seed"
  | "fertilizer"
  | "pesticide"
  | "herbicide"
  | "tool"
  | "equipment"
  | "fuel"
  | "packaging"
  | "other";

type TxType = "purchase" | "usage" | "return" | "waste";
type AlertFilter = "all" | "low_stock" | "soon" | "expired";

interface InventoryItemRecord {
  id: string;
  farm: string;
  farm_name: string;
  name: string;
  category: InventoryCategory;
  category_label: string;
  sku: string;
  quantity: string;
  unit: string;
  reorder_level: string;
  purchase_price: string | null;
  total_value: string;
  supplier: string;
  expiry_date: string | null;
  expiry_status: "none" | "ok" | "expiring_soon" | "expired";
  is_low_stock: boolean;
  storage_location: string;
  notes: string;
  can_manage: boolean;
  can_delete: boolean;
  transaction_count: number;
}

interface StockTxRecord {
  id: string;
  item_name: string;
  unit: string;
  farm_name: string;
  crop: string | null;
  crop_name: string;
  transaction_type: TxType;
  transaction_type_label: string;
  quantity: string;
  unit_price: string | null;
  supplier: string;
  performed_on: string;
  notes: string;
  recorded_by_name: string;
}

interface InventoryReport {
  total_items: number;
  total_value: string;
  low_stock_count: number;
  expired_count: number;
  expiring_soon_count: number;
  purchase_spend_30d: string;
  usage_count_30d: number;
  by_category: { key: string; name: string; count: number; value: string }[];
  recent_transactions: StockTxRecord[];
}

interface FarmOption {
  id: string;
  name: string;
  can_manage: boolean;
}

interface CropOption {
  id: string;
  farm: string;
  name: string;
}

const categories: { value: InventoryCategory; label: string }[] = [
  { value: "seed", label: "Seeds" },
  { value: "fertilizer", label: "Fertilizers" },
  { value: "pesticide", label: "Pesticides" },
  { value: "herbicide", label: "Herbicides" },
  { value: "tool", label: "Tools" },
  { value: "equipment", label: "Equipment" },
  { value: "fuel", label: "Fuel & Lubricants" },
  { value: "packaging", label: "Packaging" },
  { value: "other", label: "Other" },
];

const txTypes: { value: TxType; label: string }[] = [
  { value: "purchase", label: "Purchase (Stock In)" },
  { value: "usage", label: "Usage (Stock Out)" },
  { value: "return", label: "Return (Stock In)" },
  { value: "waste", label: "Waste / Expired (Stock Out)" },
];

const unitPresets = ["kg", "g", "L", "mL", "bags", "packs", "bottles", "boxes", "units"];

const currency = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 2,
});

function dateLabel(date: string | null) {
  if (!date) return "No expiry";
  return new Intl.DateTimeFormat("en-IN", {
    dateStyle: "medium",
    timeZone: "UTC",
  }).format(new Date(`${date}T00:00:00Z`));
}

async function fetchAll<T>(endpoint: string): Promise<T[]> {
  const items: T[] = [];
  let nextUrl: string | null = null;
  do {
    const page: ApiPage<T> = await authRequest<ApiPage<T>>(apiPagePath(endpoint, nextUrl));
    items.push(...page.results);
    nextUrl = page.next;
  } while (nextUrl && items.length < 200);
  return items;
}

export default function InventoryPanel({
  onOpenFarms,
  onDataChanged,
  initialCategory = "all",
}: {
  onOpenFarms: () => void;
  onDataChanged?: () => void;
  initialCategory?: InventoryCategory | "all";
}) {
  const [items, setItems] = useState<InventoryItemRecord[]>([]);
  const [farms, setFarms] = useState<FarmOption[]>([]);
  const [crops, setCrops] = useState<CropOption[]>([]);
  const [report, setReport] = useState<InventoryReport | null>(null);
  const [showReport, setShowReport] = useState(false);
  const [total, setTotal] = useState(0);
  const [next, setNext] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<InventoryItemRecord | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<InventoryCategory | "all">(initialCategory);
  const [farmFilter, setFarmFilter] = useState("all");
  const [alertFilter, setAlertFilter] = useState<AlertFilter>("all");
  const [ordering, setOrdering] = useState("name");

  const [txItem, setTxItem] = useState<InventoryItemRecord | null>(null);
  const [txList, setTxList] = useState<StockTxRecord[]>([]);
  const [txLoading, setTxLoading] = useState(false);
  const [txSaving, setTxSaving] = useState(false);
  const [txError, setTxError] = useState("");

  const endpointFor = useCallback((
    query: string,
    cat: InventoryCategory | "all",
    farm: string,
    alert: AlertFilter,
    order: string,
  ) => {
    const params = new URLSearchParams();
    if (query.trim()) params.set("search", query.trim());
    if (cat !== "all") params.set("category", cat);
    if (farm !== "all") params.set("farm", farm);
    if (alert === "low_stock") params.set("low_stock", "true");
    if (alert === "soon" || alert === "expired") params.set("expiry", alert);
    if (order) params.set("ordering", order);
    const qs = params.toString();
    return qs ? `/api/v1/inventory/?${qs}` : "/api/v1/inventory/";
  }, []);

  const loadReport = useCallback(async (farm = farmFilter) => {
    try {
      const qs = farm !== "all" ? `?farm=${encodeURIComponent(farm)}` : "";
      const data = await authRequest<InventoryReport>(`/api/v1/inventory/report/${qs}`);
      setReport(data);
    } catch {
      // List displays primary error.
    }
  }, [farmFilter]);

  const loadItems = useCallback(async (nextUrl: string | null = null, append = false) => {
    try {
      const page = await authRequest<ApiPage<InventoryItemRecord>>(
        apiPagePath(endpointFor(searchQuery, categoryFilter, farmFilter, alertFilter, ordering), nextUrl),
      );
      setItems((current) => append ? [...current, ...page.results] : page.results);
      setTotal(page.count);
      setNext(page.next);
      setError("");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not load inventory.");
    } finally {
      setLoading(false);
    }
  }, [alertFilter, categoryFilter, endpointFor, farmFilter, ordering, searchQuery]);

  useEffect(() => {
    let active = true;
    void Promise.all([
      fetchAll<FarmOption>("/api/v1/farms/"),
      fetchAll<CropOption>("/api/v1/crops/"),
    ])
      .then(([farmList, cropList]) => {
        if (!active) return;
        setFarms(farmList);
        setCrops(cropList);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    const timer = window.setTimeout(() => {
      setLoading(true);
      void authRequest<ApiPage<InventoryItemRecord>>(
        endpointFor(searchQuery, categoryFilter, farmFilter, alertFilter, ordering),
      )
        .then((page) => {
          if (!active) return;
          setItems(page.results);
          setTotal(page.count);
          setNext(page.next);
          setError("");
        })
        .catch((reason: unknown) => {
          if (active) setError(reason instanceof Error ? reason.message : "Could not load inventory.");
        })
        .finally(() => {
          if (active) setLoading(false);
        });
      void loadReport(farmFilter);
    }, searchQuery.trim() ? 250 : 0);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [alertFilter, categoryFilter, endpointFor, farmFilter, loadReport, ordering, searchQuery]);

  function openCreate() {
    setEditing(null);
    setError("");
    setNotice("");
    setModalOpen(true);
  }

  function openEdit(item: InventoryItemRecord) {
    setEditing(item);
    setError("");
    setNotice("");
    setModalOpen(true);
  }

  async function saveItem(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError("");
    setNotice("");
    const data = new FormData(event.currentTarget);
    const payload = {
      farm: String(data.get("farm") ?? ""),
      name: String(data.get("name") ?? "").trim(),
      category: String(data.get("category") ?? "other"),
      sku: String(data.get("sku") ?? "").trim(),
      quantity: String(data.get("quantity") ?? "0"),
      unit: String(data.get("unit") ?? "kg").trim() || "kg",
      reorder_level: String(data.get("reorder_level") ?? "0"),
      purchase_price: String(data.get("purchase_price") ?? "").trim() || null,
      supplier: String(data.get("supplier") ?? "").trim(),
      expiry_date: String(data.get("expiry_date") ?? "") || null,
      storage_location: String(data.get("storage_location") ?? "").trim(),
      notes: String(data.get("notes") ?? "").trim(),
    };
    try {
      await authRequest<InventoryItemRecord>(
        editing ? `/api/v1/inventory/${editing.id}/` : "/api/v1/inventory/",
        { method: editing ? "PATCH" : "POST", body: JSON.stringify(payload) },
      );
      setModalOpen(false);
      setEditing(null);
      setNotice(editing ? "Inventory item updated." : "Inventory item added.");
      setLoading(true);
      await Promise.all([loadItems(), loadReport()]);
      onDataChanged?.();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not save item.");
    } finally {
      setSaving(false);
    }
  }

  async function deleteItem(item: InventoryItemRecord) {
    setSaving(true);
    setError("");
    setNotice("");
    try {
      await authRequest<null>(`/api/v1/inventory/${item.id}/`, { method: "DELETE" });
      setDeletingId(null);
      setNotice(`${item.name} was removed.`);
      setLoading(true);
      await Promise.all([loadItems(), loadReport()]);
      onDataChanged?.();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not delete item.");
    } finally {
      setSaving(false);
    }
  }

  const loadTransactions = useCallback(async (item: InventoryItemRecord) => {
    setTxLoading(true);
    setTxError("");
    try {
      const data = await authRequest<StockTxRecord[]>(`/api/v1/inventory/${item.id}/transactions/`);
      setTxList(data);
    } catch (reason) {
      setTxError(reason instanceof Error ? reason.message : "Could not load transactions.");
    } finally {
      setTxLoading(false);
    }
  }, []);

  function openTransactions(item: InventoryItemRecord) {
    setTxItem(item);
    setTxList([]);
    setTxError("");
    void loadTransactions(item);
  }

  async function recordTransaction(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!txItem) return;
    setTxSaving(true);
    setTxError("");
    const form = event.currentTarget;
    const data = new FormData(form);
    const body = {
      transaction_type: String(data.get("transaction_type") ?? "usage"),
      quantity: String(data.get("quantity") ?? ""),
      crop: String(data.get("crop") ?? "") || null,
      unit_price: String(data.get("unit_price") ?? "").trim() || null,
      supplier: String(data.get("supplier") ?? "").trim(),
      performed_on: String(data.get("performed_on") ?? ""),
      notes: String(data.get("notes") ?? "").trim(),
    };
    try {
      await authRequest<StockTxRecord>(`/api/v1/inventory/${txItem.id}/transactions/`, {
        method: "POST",
        body: JSON.stringify(body),
      });
      form.reset();
      const updated = await authRequest<InventoryItemRecord>(`/api/v1/inventory/${txItem.id}/`);
      setTxItem(updated);
      await Promise.all([loadTransactions(updated), loadItems(), loadReport()]);
      onDataChanged?.();
    } catch (reason) {
      setTxError(reason instanceof Error ? reason.message : "Could not record transaction.");
    } finally {
      setTxSaving(false);
    }
  }

  async function exportCsv() {
    try {
      const params = new URLSearchParams();
      if (searchQuery.trim()) params.set("search", searchQuery.trim());
      if (categoryFilter !== "all") params.set("category", categoryFilter);
      if (farmFilter !== "all") params.set("farm", farmFilter);
      if (alertFilter === "low_stock") params.set("low_stock", "true");
      if (alertFilter === "soon" || alertFilter === "expired") params.set("expiry", alertFilter);
      const qs = params.toString();
      const blob = await authFetchBlob(qs ? `/api/v1/inventory/report/export/?${qs}` : "/api/v1/inventory/report/export/");
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "agrinest-inventory-report.csv";
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not export report.");
    }
  }

  const hasFilters = Boolean(searchQuery.trim() || categoryFilter !== "all" || farmFilter !== "all" || alertFilter !== "all");
  const totalAlerts = (report?.low_stock_count ?? 0) + (report?.expired_count ?? 0) + (report?.expiring_soon_count ?? 0);
  const todayIso = new Date().toISOString().slice(0, 10);
  const cropsForTxItem = txItem ? crops.filter((c) => c.farm === txItem.farm) : [];

  return (
    <section className="farms-panel" aria-labelledby="inventory-heading">
      <header className="farms-heading">
        <div>
          <span className="section-eyebrow">SUPPLIES, TOOLS &amp; EQUIPMENT</span>
          <h1 id="inventory-heading">Inventory</h1>
          <p>Track seeds, fertilizers, pesticides, tools, equipment, stock movements, and alerts.</p>
        </div>
        <div className="farms-heading-actions">
          <GlassButton variant="quiet" onClick={() => setShowReport((v) => !v)}>
            <BarChart3 size={14} /> {showReport ? "Hide report" : "Report"}
          </GlassButton>
          <GlassButton variant="quiet" onClick={() => void exportCsv()}>
            <Download size={14} /> CSV
          </GlassButton>
          <GlassButton variant="quiet" onClick={() => { setLoading(true); void Promise.all([loadItems(), loadReport()]); }}>
            <RefreshCw size={14} /> Refresh
          </GlassButton>
          {farms.length > 0 && (
            <GlassButton onClick={openCreate}><Plus size={15} /> Add item</GlassButton>
          )}
        </div>
      </header>

      <div className="inventory-kpi-row">
        <GlassCard className="inv-kpi">
          <span>Total items</span>
          <strong>{report?.total_items ?? total}</strong>
        </GlassCard>
        <GlassCard className="inv-kpi">
          <span>Stock value</span>
          <strong>{currency.format(Number(report?.total_value ?? 0))}</strong>
        </GlassCard>
        <GlassCard className="inv-kpi">
          <span>Low stock</span>
          <strong className={(report?.low_stock_count ?? 0) > 0 ? "kpi-warn" : ""}>{report?.low_stock_count ?? 0}</strong>
        </GlassCard>
        <GlassCard className="inv-kpi">
          <span>Expiring / Expired</span>
          <strong className={((report?.expired_count ?? 0) + (report?.expiring_soon_count ?? 0)) > 0 ? "kpi-danger" : ""}>
            {report?.expiring_soon_count ?? 0} / {report?.expired_count ?? 0}
          </strong>
        </GlassCard>
      </div>

      {totalAlerts > 0 && (
        <div className="inventory-alert-bar" role="status">
          <AlertTriangle size={16} />
          <span>
            <strong>{totalAlerts} inventory {totalAlerts === 1 ? "alert" : "alerts"}:</strong>{" "}
            {report?.low_stock_count ? `${report.low_stock_count} low stock` : ""}
            {report?.low_stock_count && (report.expiring_soon_count || report.expired_count) ? " · " : ""}
            {report?.expiring_soon_count ? `${report.expiring_soon_count} expiring within 30 days` : ""}
            {report?.expiring_soon_count && report.expired_count ? " · " : ""}
            {report?.expired_count ? `${report.expired_count} expired` : ""}
          </span>
          <button type="button" onClick={() => setAlertFilter(report?.expired_count ? "expired" : report?.low_stock_count ? "low_stock" : "soon")}>
            Filter alerts
          </button>
        </div>
      )}

      {showReport && report && (
        <GlassCard className="inventory-report-card">
          <div className="card-heading">
            <div>
              <span className="section-eyebrow">LIVE INVENTORY REPORT</span>
              <h2>Category breakdown &amp; 30-day activity</h2>
            </div>
            <span className="record-badge">
              30d spend: {currency.format(Number(report.purchase_spend_30d))} · {report.usage_count_30d} usages
            </span>
          </div>
          {report.by_category.length > 0 ? (
            <div className="report-grid">
              {report.by_category.map((row) => (
                <div className="report-cat-item" key={row.key}>
                  <strong>{row.name}</strong>
                  <span>{row.count} {row.count === 1 ? "item" : "items"} · {currency.format(Number(row.value))}</span>
                </div>
              ))}
            </div>
          ) : (
            <p className="empty-task">No inventory records to summarize yet.</p>
          )}
        </GlassCard>
      )}

      {notice && <p className="farms-notice" role="status">{notice}</p>}
      {error && !modalOpen && <p className="farms-error" role="alert"><AlertCircle size={15} />{error}</p>}

      {(items.length > 0 || hasFilters) && (
        <div className="records-toolbar">
          <label className="records-search">
            <Search size={14} aria-hidden="true" />
            <input
              type="search"
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
              placeholder="Search name, SKU, supplier, location, or farm"
              aria-label="Search inventory"
            />
          </label>
          <select className="records-filter" aria-label="Filter by farm" value={farmFilter} onChange={(e) => setFarmFilter(e.target.value)}>
            <option value="all">All farms</option>
            {farms.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
          </select>
          <select className="records-filter" aria-label="Filter by category" value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value as InventoryCategory | "all")}>
            <option value="all">All categories</option>
            {categories.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
          </select>
          <select className="records-filter" aria-label="Filter by alert" value={alertFilter} onChange={(e) => setAlertFilter(e.target.value as AlertFilter)}>
            <option value="all">All stock states</option>
            <option value="low_stock">Low stock</option>
            <option value="soon">Expiring (30d)</option>
            <option value="expired">Expired</option>
          </select>
          <select className="records-filter" aria-label="Sort inventory" value={ordering} onChange={(e) => setOrdering(e.target.value)}>
            <option value="name">Name (A–Z)</option>
            <option value="quantity">Lowest quantity</option>
            <option value="expiry_date">Soonest expiry</option>
            <option value="-purchase_price">Highest unit price</option>
          </select>
        </div>
      )}

      {loading && items.length === 0 ? (
        <div className="farms-loading glass-card" role="status"><LoaderCircle className="farms-spinner" size={21} /> Loading inventory…</div>
      ) : items.length > 0 ? (
        <div className="crops-grid">
          {items.map((item) => (
            <GlassCard className="crop-record" key={item.id}>
              <div className="crop-record-heading">
                <span className="crop-record-icon"><Package size={18} /></span>
                <div className="crop-record-title">
                  <h2>{item.name}</h2>
                  <p>{item.sku ? `SKU: ${item.sku}` : item.supplier || "Supplier not set"}</p>
                </div>
                <div className="farm-record-actions">
                  <GlassButton variant="icon" aria-label={`Stock transactions for ${item.name}`} onClick={() => openTransactions(item)}>
                    <ArrowUpRight size={14} />
                  </GlassButton>
                  {item.can_manage && (
                    <GlassButton variant="icon" aria-label={`Edit ${item.name}`} onClick={() => openEdit(item)} disabled={saving}>
                      <Pencil size={14} />
                    </GlassButton>
                  )}
                  {item.can_delete && (
                    <GlassButton
                      variant="icon"
                      aria-label={deletingId === item.id ? `Confirm delete ${item.name}` : `Delete ${item.name}`}
                      onClick={() => setDeletingId((c) => c === item.id ? null : item.id)}
                      disabled={saving}
                    >
                      <Trash2 size={14} />
                    </GlassButton>
                  )}
                </div>
              </div>
              <div className="record-badges">
                <span className="record-badge">{item.category_label}</span>
                {item.is_low_stock && <span className="record-badge health-watch">Low stock</span>}
                {item.expiry_status === "expired" && <span className="record-badge health-diseased">Expired</span>}
                {item.expiry_status === "expiring_soon" && <span className="record-badge health-stressed">Expiring soon</span>}
              </div>
              <div className="crop-record-farm"><MapPin size={13} />{item.farm_name}{item.storage_location ? ` · ${item.storage_location}` : ""}</div>
              <div className="crop-record-details">
                <span><Package size={14} /> Stock <strong>{item.quantity} {item.unit}</strong></span>
                <span><AlertTriangle size={14} /> Reorder at <strong>{item.reorder_level} {item.unit}</strong></span>
                <span><BarChart3 size={14} /> Value <strong>{currency.format(Number(item.total_value))}</strong></span>
                <span><CalendarClock size={14} /> Expiry <strong>{dateLabel(item.expiry_date)}</strong></span>
              </div>
              {deletingId === item.id && (
                <div className="farm-delete-confirm" role="group" aria-label={`Confirm deleting ${item.name}`}>
                  <span>Delete this item and its stock history?</span>
                  <button type="button" onClick={() => void deleteItem(item)} disabled={saving}>
                    {saving ? "Deleting…" : "Confirm delete"}
                  </button>
                  <button type="button" onClick={() => setDeletingId(null)} disabled={saving}>Cancel</button>
                </div>
              )}
            </GlassCard>
          ))}
        </div>
      ) : hasFilters ? (
        <div className="farms-empty glass-card">
          <span className="farms-empty-icon"><Search size={23} /></span>
          <h2>No matching inventory items</h2>
          <p>Try clearing your search or selecting another category or alert filter.</p>
          <GlassButton variant="quiet" onClick={() => { setSearchQuery(""); setCategoryFilter("all"); setFarmFilter("all"); setAlertFilter("all"); }}>
            Clear filters
          </GlassButton>
        </div>
      ) : !loading && !error ? (
        <div className="farms-empty glass-card">
          <span className="farms-empty-icon"><Package size={25} /></span>
          <h2>No inventory items yet</h2>
          {farms.length === 0 ? (
            <>
              <p>Create a farm first to start tracking seeds, fertilizers, pesticides, and tools.</p>
              <GlassButton onClick={onOpenFarms}><Plus size={15} /> Open My farms</GlassButton>
            </>
          ) : (
            <>
              <p>Add your first supply or piece of equipment to track stock and alerts.</p>
              <GlassButton onClick={openCreate}><Plus size={15} /> Add first item</GlassButton>
            </>
          )}
        </div>
      ) : null}

      {next && (
        <div className="farms-load-more">
          <GlassButton variant="quiet" onClick={() => { setLoading(true); void loadItems(next, true); }} disabled={loading}>
            {loading ? <LoaderCircle className="farms-spinner" size={14} /> : null}
            Load more items
          </GlassButton>
        </div>
      )}

      <GlassModal
        open={modalOpen}
        title={editing ? "Edit inventory item" : "Add inventory item"}
        eyebrow="INVENTORY MANAGEMENT"
        onClose={() => { if (!saving) { setModalOpen(false); setEditing(null); setError(""); } }}
        onSubmit={saveItem}
        submitLabel={editing ? "Save changes" : "Add item"}
        submitting={saving}
      >
        {error && <p className="farms-error modal-farm-error" role="alert"><AlertCircle size={15} />{error}</p>}
        <div className="farm-form-row">
          <label className="modal-field">
            <span>Farm</span>
            <select name="farm" defaultValue={editing?.farm ?? farms[0]?.id ?? ""} required>
              {farms.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
            </select>
          </label>
          <label className="modal-field">
            <span>Category</span>
            <select name="category" defaultValue={editing?.category ?? "seed"} required>
              {categories.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
            </select>
          </label>
        </div>
        <div className="farm-form-row">
          <label className="modal-field">
            <span>Item name</span>
            <input name="name" defaultValue={editing?.name ?? ""} required maxLength={150} autoFocus placeholder="e.g. NPK 19-19-19" />
          </label>
          <label className="modal-field">
            <span>SKU / Batch <small>Optional</small></span>
            <input name="sku" defaultValue={editing?.sku ?? ""} maxLength={64} />
          </label>
        </div>
        <div className="farm-form-row">
          <label className="modal-field">
            <span>Quantity</span>
            <input name="quantity" type="number" min="0" step="0.01" defaultValue={editing?.quantity ?? "0"} required />
          </label>
          <label className="modal-field">
            <span>Unit</span>
            <input name="unit" list="inv-unit-list" defaultValue={editing?.unit ?? "kg"} required maxLength={32} />
            <datalist id="inv-unit-list">
              {unitPresets.map((u) => <option key={u} value={u} />)}
            </datalist>
          </label>
        </div>
        <div className="farm-form-row">
          <label className="modal-field">
            <span>Reorder alert level</span>
            <input name="reorder_level" type="number" min="0" step="0.01" defaultValue={editing?.reorder_level ?? "0"} />
          </label>
          <label className="modal-field">
            <span>Unit purchase price (INR)</span>
            <input name="purchase_price" type="number" min="0" step="0.01" defaultValue={editing?.purchase_price ?? ""} placeholder="Optional" />
          </label>
        </div>
        <div className="farm-form-row">
          <label className="modal-field">
            <span>Supplier <small>Optional</small></span>
            <input name="supplier" defaultValue={editing?.supplier ?? ""} maxLength={150} />
          </label>
          <label className="modal-field">
            <span>Expiry date <small>Optional</small></span>
            <input name="expiry_date" type="date" defaultValue={editing?.expiry_date ?? ""} />
          </label>
        </div>
        <label className="modal-field">
          <span>Storage location <small>Optional</small></span>
          <input name="storage_location" defaultValue={editing?.storage_location ?? ""} maxLength={120} placeholder="e.g. Main Shed — Rack B" />
        </label>
        <label className="modal-field">
          <span>Notes <small>Optional</small></span>
          <textarea name="notes" defaultValue={editing?.notes ?? ""} maxLength={2000} rows={2} />
        </label>
      </GlassModal>

      {txItem && (
        <div
          className="modal-backdrop"
          onMouseDown={(event) => { if (event.target === event.currentTarget && !txSaving) setTxItem(null); }}
        >
          <div className="glass-modal glass-card" role="dialog" aria-modal="true" aria-labelledby="tx-modal-title">
            <div className="modal-heading">
              <div>
                <span className="section-eyebrow">STOCK LEDGER · {txItem.quantity} {txItem.unit} ON HAND</span>
                <h2 id="tx-modal-title">{txItem.name}</h2>
              </div>
              <GlassButton variant="icon" type="button" aria-label="Close stock ledger" onClick={() => setTxItem(null)} disabled={txSaving}>
                <X size={18} />
              </GlassButton>
            </div>
            {txError && <p className="farms-error modal-farm-error" role="alert"><AlertCircle size={15} />{txError}</p>}
            {txItem.can_manage && (
              <form className="auth-form" onSubmit={(e) => void recordTransaction(e)}>
                <div className="farm-form-row">
                  <label className="modal-field">
                    <span>Transaction</span>
                    <select name="transaction_type" defaultValue="usage" required>
                      {txTypes.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
                    </select>
                  </label>
                  <label className="modal-field">
                    <span>Quantity ({txItem.unit})</span>
                    <input name="quantity" type="number" min="0.01" step="0.01" required />
                  </label>
                </div>
                <div className="farm-form-row">
                  <label className="modal-field">
                    <span>Date</span>
                    <input name="performed_on" type="date" defaultValue={todayIso} required />
                  </label>
                  <label className="modal-field">
                    <span>Crop <small>Optional usage link</small></span>
                    <select name="crop" defaultValue="">
                      <option value="">None / General</option>
                      {cropsForTxItem.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                    </select>
                  </label>
                </div>
                <div className="farm-form-row">
                  <label className="modal-field">
                    <span>Unit price (INR) <small>For purchase</small></span>
                    <input name="unit_price" type="number" min="0" step="0.01" placeholder={txItem.purchase_price ?? ""} />
                  </label>
                  <label className="modal-field">
                    <span>Supplier <small>Optional</small></span>
                    <input name="supplier" maxLength={150} placeholder={txItem.supplier || "Supplier"} />
                  </label>
                </div>
                <label className="modal-field">
                  <span>Notes <small>Optional</small></span>
                  <input name="notes" maxLength={500} placeholder="e.g. Applied to north rows" />
                </label>
                <GlassButton type="submit" disabled={txSaving}>
                  {txSaving ? <LoaderCircle className="farms-spinner" size={14} /> : <Plus size={14} />}
                  Record movement
                </GlassButton>
              </form>
            )}
            <div className="stage-log-list">
              {txLoading ? (
                <div className="farms-loading" role="status"><LoaderCircle className="farms-spinner" size={18} /> Loading movements…</div>
              ) : txList.length ? txList.map((tx) => {
                const isIn = tx.transaction_type === "purchase" || tx.transaction_type === "return";
                return (
                  <div className="stage-log-row" key={tx.id}>
                    <div className="stage-log-head">
                      <strong style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>
                        {isIn ? <ArrowDownLeft size={13} /> : <ArrowUpRight size={13} />}
                        {tx.transaction_type_label}: {tx.quantity} {tx.unit}
                      </strong>
                      <span className={`record-badge ${isIn ? "health-healthy" : "health-watch"}`}>
                        {isIn ? "+" : "−"}{tx.quantity}
                      </span>
                    </div>
                    <div className="stage-log-meta">
                      {dateLabel(tx.performed_on)}
                      {tx.crop_name ? ` · ${tx.crop_name}` : ""}
                      {tx.unit_price !== null ? ` · ${currency.format(Number(tx.unit_price))}/${tx.unit}` : ""}
                      {` · ${tx.recorded_by_name}`}
                    </div>
                    {tx.notes && <p className="crop-record-notes">{tx.notes}</p>}
                  </div>
                );
              }) : <p className="empty-task">No stock movements recorded yet.</p>}
            </div>
            <div className="modal-actions">
              <GlassButton type="button" variant="quiet" onClick={() => setTxItem(null)} disabled={txSaving}>Done</GlassButton>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
