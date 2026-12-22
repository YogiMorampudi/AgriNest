"use client";

import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from "react";
import {
  AlertCircle,
  CalendarDays,
  ClipboardList,
  LoaderCircle,
  MapPin,
  Paperclip,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Sprout,
  Trash2,
} from "lucide-react";
import { authFetchBlob, authRequest } from "@/lib/auth-client";
import { apiPagePath, type ApiPage } from "@/lib/api-pagination";
import { GlassButton, GlassCard, GlassModal } from "./glass";

export type ActivityType =
  | "planting"
  | "irrigation"
  | "fertilization"
  | "pest_control"
  | "pruning"
  | "weeding"
  | "scouting"
  | "harvest"
  | "soil_test"
  | "maintenance"
  | "note"
  | "other";

export interface ActivityRecord {
  id: string;
  farm: string;
  farm_name: string;
  crop: string | null;
  crop_name: string;
  activity_type: ActivityType;
  activity_type_label: string;
  title: string;
  description: string;
  performed_on: string;
  quantity: string | null;
  unit: string;
  cost: string | null;
  has_attachment: boolean;
  created_by_name: string;
  can_edit: boolean;
  can_delete: boolean;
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

export const activityTypes: { value: ActivityType; label: string }[] = [
  { value: "planting", label: "Planting" },
  { value: "irrigation", label: "Irrigation" },
  { value: "fertilization", label: "Fertilization" },
  { value: "pest_control", label: "Pest Control" },
  { value: "pruning", label: "Pruning" },
  { value: "weeding", label: "Weeding" },
  { value: "scouting", label: "Field Scouting" },
  { value: "harvest", label: "Harvest" },
  { value: "soil_test", label: "Soil Test" },
  { value: "maintenance", label: "Maintenance" },
  { value: "note", label: "Observation / Note" },
  { value: "other", label: "Other" },
];

const currency = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 2,
});

function dateLabel(date: string) {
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

export function PrivateImage({
  path,
  alt,
  className = "",
  fallback = null,
}: {
  path: string;
  alt: string;
  className?: string;
  fallback?: ReactNode;
}) {
  const [src, setSrc] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    let objectUrl: string | null = null;
    void authFetchBlob(path)
      .then((blob) => {
        if (!active) return;
        objectUrl = URL.createObjectURL(blob);
        setSrc(objectUrl);
      })
      .catch(() => {
        if (active) setSrc(null);
      });
    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [path]);

  if (!src) return <>{fallback}</>;
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={src} alt={alt} className={className} />;
}

export default function ActivitiesPanel({
  onOpenFarms,
  onDataChanged,
  initialFarmId = "all",
}: {
  onOpenFarms: () => void;
  onDataChanged?: () => void;
  initialFarmId?: string;
}) {
  const [activities, setActivities] = useState<ActivityRecord[]>([]);
  const [farms, setFarms] = useState<FarmOption[]>([]);
  const [crops, setCrops] = useState<CropOption[]>([]);
  const [total, setTotal] = useState(0);
  const [next, setNext] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<ActivityRecord | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [typeFilter, setTypeFilter] = useState<ActivityType | "all">("all");
  const [farmFilter, setFarmFilter] = useState<string>(initialFarmId);
  const [ordering, setOrdering] = useState("-performed_on");
  const [selectedFormFarm, setSelectedFormFarm] = useState("");

  const manageableFarms = farms;

  const endpointFor = useCallback((query: string, type: ActivityType | "all", farm: string, order: string) => {
    const params = new URLSearchParams();
    if (query.trim()) params.set("search", query.trim());
    if (type !== "all") params.set("activity_type", type);
    if (farm !== "all") params.set("farm", farm);
    if (order) params.set("ordering", order);
    const qs = params.toString();
    return qs ? `/api/v1/farms/activities/?${qs}` : "/api/v1/farms/activities/";
  }, []);

  const loadActivities = useCallback(async (nextUrl: string | null = null, append = false) => {
    try {
      const page = await authRequest<ApiPage<ActivityRecord>>(
        apiPagePath(endpointFor(searchQuery, typeFilter, farmFilter, ordering), nextUrl),
      );
      setActivities((current) => append ? [...current, ...page.results] : page.results);
      setTotal(page.count);
      setNext(page.next);
      setError("");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not load farm activities.");
    } finally {
      setLoading(false);
    }
  }, [endpointFor, farmFilter, ordering, searchQuery, typeFilter]);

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
      .catch(() => {
        // Primary activity list shows any fetch error.
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    const timer = window.setTimeout(() => {
      setLoading(true);
      void authRequest<ApiPage<ActivityRecord>>(endpointFor(searchQuery, typeFilter, farmFilter, ordering))
        .then((page) => {
          if (!active) return;
          setActivities(page.results);
          setTotal(page.count);
          setNext(page.next);
          setError("");
        })
        .catch((reason: unknown) => {
          if (active) setError(reason instanceof Error ? reason.message : "Could not load farm activities.");
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    }, searchQuery.trim() ? 250 : 0);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [endpointFor, farmFilter, ordering, searchQuery, typeFilter]);

  function openCreate() {
    setEditing(null);
    setSelectedFormFarm(farmFilter !== "all" ? farmFilter : manageableFarms[0]?.id ?? "");
    setError("");
    setNotice("");
    setModalOpen(true);
  }

  function openEdit(record: ActivityRecord) {
    setEditing(record);
    setSelectedFormFarm(record.farm);
    setError("");
    setNotice("");
    setModalOpen(true);
  }

  async function saveActivity(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError("");
    setNotice("");
    const raw = new FormData(event.currentTarget);
    const payload = new FormData();
    payload.set("farm", String(raw.get("farm") ?? ""));
    const cropVal = String(raw.get("crop") ?? "");
    if (cropVal) payload.set("crop", cropVal);
    payload.set("activity_type", String(raw.get("activity_type") ?? "note"));
    payload.set("title", String(raw.get("title") ?? "").trim());
    payload.set("description", String(raw.get("description") ?? "").trim());
    payload.set("performed_on", String(raw.get("performed_on") ?? ""));
    const qty = String(raw.get("quantity") ?? "").trim();
    if (qty) payload.set("quantity", qty);
    payload.set("unit", String(raw.get("unit") ?? "").trim());
    const cost = String(raw.get("cost") ?? "").trim();
    if (cost) payload.set("cost", cost);
    const file = raw.get("attachment");
    if (file instanceof File && file.size > 0) {
      payload.set("attachment", file);
    }

    try {
      await authRequest<ActivityRecord>(
        editing ? `/api/v1/farms/activities/${editing.id}/` : "/api/v1/farms/activities/",
        {
          method: editing ? "PATCH" : "POST",
          body: payload,
        },
      );
      setModalOpen(false);
      setEditing(null);
      setNotice(editing ? "Activity updated." : "Activity logged.");
      setLoading(true);
      await loadActivities();
      onDataChanged?.();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not save this activity.");
    } finally {
      setSaving(false);
    }
  }

  async function deleteActivity(record: ActivityRecord) {
    setSaving(true);
    setError("");
    setNotice("");
    try {
      await authRequest<null>(`/api/v1/farms/activities/${record.id}/`, { method: "DELETE" });
      setDeletingId(null);
      setNotice(`Removed "${record.title}".`);
      setLoading(true);
      await loadActivities();
      onDataChanged?.();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not delete this activity.");
    } finally {
      setSaving(false);
    }
  }

  async function openAttachment(record: ActivityRecord) {
    try {
      const blob = await authFetchBlob(`/api/v1/farms/activities/${record.id}/attachment/`);
      const url = URL.createObjectURL(blob);
      window.open(url, "_blank", "noopener,noreferrer");
      window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not open attachment.");
    }
  }

  const cropsForSelectedFarm = crops.filter((crop) => !selectedFormFarm || crop.farm === selectedFormFarm);
  const todayIso = new Date().toISOString().slice(0, 10);

  return (
    <section className="farms-panel" aria-labelledby="activities-heading">
      <header className="farms-heading">
        <div>
          <span className="section-eyebrow">OPERATIONS &amp; AUDIT TRAIL</span>
          <h1 id="activities-heading">Activity log</h1>
          <p>Record irrigation, fertilization, pest control, pruning, scouting, harvests, and farm history.</p>
        </div>
        <div className="farms-heading-actions">
          <GlassButton
            variant="quiet"
            onClick={() => {
              setError("");
              setLoading(true);
              void loadActivities();
            }}
          >
            <RefreshCw size={14} /> Refresh
          </GlassButton>
          {farms.length > 0 && (
            <GlassButton onClick={openCreate}><Plus size={15} /> Log activity</GlassButton>
          )}
        </div>
      </header>

      <div className="farms-summary glass-card">
        <span className="farms-summary-icon"><ClipboardList size={18} /></span>
        <span>
          <strong>{total}</strong>
          <small>{total === 1 ? "activity recorded" : "activities recorded"}</small>
        </span>
        <span className="farms-security-note">Scoped to your farm memberships. Supports JPG, PNG, WebP, or PDF (max 5 MB).</span>
      </div>

      {notice && <p className="farms-notice" role="status">{notice}</p>}
      {error && !modalOpen && <p className="farms-error" role="alert"><AlertCircle size={15} />{error}</p>}

      {(activities.length > 0 || searchQuery.trim() || typeFilter !== "all" || farmFilter !== "all") && (
        <div className="records-toolbar">
          <label className="records-search">
            <Search size={14} aria-hidden="true" />
            <input
              type="search"
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
              placeholder="Search activity title, notes, farm, or crop"
              aria-label="Search activities"
            />
          </label>
          <select
            className="records-filter"
            aria-label="Filter by farm"
            value={farmFilter}
            onChange={(event) => setFarmFilter(event.target.value)}
          >
            <option value="all">All farms</option>
            {farms.map((farm) => <option key={farm.id} value={farm.id}>{farm.name}</option>)}
          </select>
          <select
            className="records-filter"
            aria-label="Filter by activity type"
            value={typeFilter}
            onChange={(event) => setTypeFilter(event.target.value as ActivityType | "all")}
          >
            <option value="all">All types</option>
            {activityTypes.map((type) => <option key={type.value} value={type.value}>{type.label}</option>)}
          </select>
          <select
            className="records-filter"
            aria-label="Sort activities"
            value={ordering}
            onChange={(event) => setOrdering(event.target.value)}
          >
            <option value="-performed_on">Newest date</option>
            <option value="performed_on">Oldest date</option>
            <option value="-cost">Highest cost</option>
          </select>
        </div>
      )}

      {loading && activities.length === 0 ? (
        <div className="farms-loading glass-card" role="status">
          <LoaderCircle className="farms-spinner" size={21} /> Loading farm activity history…
        </div>
      ) : activities.length > 0 ? (
        <div className="activities-timeline">
          {activities.map((item) => (
            <GlassCard className="activity-entry" key={item.id}>
              <div className="farm-record-heading">
                <span className="farm-record-icon"><ClipboardList size={17} /></span>
                <div className="activity-entry-title">
                  <h2>{item.title}</h2>
                  <p>
                    <MapPin size={12} /> {item.farm_name}
                    {item.crop_name ? <> · <Sprout size={12} /> {item.crop_name}</> : null}
                  </p>
                </div>
                <span className="crop-status crop-status-active">{item.activity_type_label}</span>
                {(item.can_edit || item.can_delete) && (
                  <div className="farm-record-actions">
                    {item.can_edit && (
                      <GlassButton
                        variant="icon"
                        aria-label={`Edit ${item.title}`}
                        onClick={() => openEdit(item)}
                        disabled={saving}
                      >
                        <Pencil size={14} />
                      </GlassButton>
                    )}
                    {item.can_delete && (
                      <GlassButton
                        variant="icon"
                        aria-label={deletingId === item.id ? `Confirm delete ${item.title}` : `Delete ${item.title}`}
                        onClick={() => setDeletingId((curr) => curr === item.id ? null : item.id)}
                        disabled={saving}
                      >
                        <Trash2 size={14} />
                      </GlassButton>
                    )}
                  </div>
                )}
              </div>
              <div className="activity-entry-meta">
                <span><CalendarDays size={13} /> {dateLabel(item.performed_on)}</span>
                {item.quantity ? <span>Qty: <strong>{item.quantity} {item.unit}</strong></span> : null}
                {item.cost !== null ? <span>Cost: <strong>{currency.format(Number(item.cost))}</strong></span> : null}
                <span>By <strong>{item.created_by_name}</strong></span>
                {item.has_attachment && (
                  <button type="button" className="attachment-link" onClick={() => void openAttachment(item)}>
                    <Paperclip size={13} /> View attachment
                  </button>
                )}
              </div>
              {item.description && <p className="crop-record-notes">{item.description}</p>}
              {deletingId === item.id && (
                <div className="farm-delete-confirm" role="group" aria-label={`Confirm deleting ${item.title}`}>
                  <span>Delete this activity entry?</span>
                  <button type="button" onClick={() => void deleteActivity(item)} disabled={saving}>
                    {saving ? "Deleting…" : "Confirm delete"}
                  </button>
                  <button type="button" onClick={() => setDeletingId(null)} disabled={saving}>Cancel</button>
                </div>
              )}
            </GlassCard>
          ))}
        </div>
      ) : (searchQuery.trim() || typeFilter !== "all" || farmFilter !== "all") ? (
        <div className="farms-empty glass-card">
          <span className="farms-empty-icon"><Search size={23} /></span>
          <h2>No matching activities</h2>
          <p>Try clearing your search or selecting different filters.</p>
          <GlassButton variant="quiet" onClick={() => { setSearchQuery(""); setTypeFilter("all"); setFarmFilter("all"); }}>
            Clear filters
          </GlassButton>
        </div>
      ) : !loading && !error ? (
        <div className="farms-empty glass-card">
          <span className="farms-empty-icon"><ClipboardList size={25} /></span>
          <h2>No activities logged yet</h2>
          {farms.length === 0 ? (
            <>
              <p>Create a farm first to start logging your operations history.</p>
              <GlassButton onClick={onOpenFarms}><Plus size={15} /> Open My farms</GlassButton>
            </>
          ) : (
            <>
              <p>Log watering, fertilizer applications, scouting, pruning, or harvest events.</p>
              <GlassButton onClick={openCreate}><Plus size={15} /> Log first activity</GlassButton>
            </>
          )}
        </div>
      ) : null}

      {next && (
        <div className="farms-load-more">
          <GlassButton variant="quiet" onClick={() => { setLoading(true); void loadActivities(next, true); }} disabled={loading}>
            {loading ? <LoaderCircle className="farms-spinner" size={14} /> : null}
            Load more activities
          </GlassButton>
        </div>
      )}

      <GlassModal
        open={modalOpen}
        title={editing ? "Edit activity" : "Log farm activity"}
        eyebrow="OPERATIONS HISTORY"
        onClose={() => { if (!saving) { setModalOpen(false); setEditing(null); setError(""); } }}
        onSubmit={saveActivity}
        submitLabel={editing ? "Save changes" : "Save activity"}
        submitting={saving}
      >
        {error && <p className="farms-error modal-farm-error" role="alert"><AlertCircle size={15} />{error}</p>}
        <div className="farm-form-row">
          <label className="modal-field">
            <span>Farm</span>
            <select
              name="farm"
              value={selectedFormFarm}
              onChange={(event) => setSelectedFormFarm(event.target.value)}
              required
            >
              {manageableFarms.map((farm) => <option key={farm.id} value={farm.id}>{farm.name}</option>)}
            </select>
          </label>
          <label className="modal-field">
            <span>Crop <small>Optional</small></span>
            <select name="crop" defaultValue={editing?.crop ?? ""}>
              <option value="">Whole farm</option>
              {cropsForSelectedFarm.map((crop) => <option key={crop.id} value={crop.id}>{crop.name}</option>)}
            </select>
          </label>
        </div>
        <div className="farm-form-row">
          <label className="modal-field">
            <span>Activity type</span>
            <select name="activity_type" defaultValue={editing?.activity_type ?? "irrigation"} required>
              {activityTypes.map((type) => <option key={type.value} value={type.value}>{type.label}</option>)}
            </select>
          </label>
          <label className="modal-field">
            <span>Date</span>
            <input name="performed_on" type="date" defaultValue={editing?.performed_on ?? todayIso} required />
          </label>
        </div>
        <label className="modal-field">
          <span>Title</span>
          <input name="title" defaultValue={editing?.title ?? ""} placeholder="e.g. Drip irrigation cycle — Block A" required maxLength={150} autoFocus />
        </label>
        <div className="farm-form-row">
          <label className="modal-field">
            <span>Quantity <small>Optional</small></span>
            <input name="quantity" type="number" min="0.01" step="0.01" defaultValue={editing?.quantity ?? ""} placeholder="e.g. 50" />
          </label>
          <label className="modal-field">
            <span>Unit <small>Optional</small></span>
            <input name="unit" maxLength={32} defaultValue={editing?.unit ?? ""} placeholder="kg, L, hours" />
          </label>
        </div>
        <div className="farm-form-row">
          <label className="modal-field">
            <span>Cost (INR) <small>Optional</small></span>
            <input name="cost" type="number" min="0" step="0.01" defaultValue={editing?.cost ?? ""} placeholder="0.00" />
          </label>
          <label className="modal-field">
            <span>Attachment <small>JPG/PNG/WebP/PDF, max 5 MB</small></span>
            <input name="attachment" type="file" accept=".jpg,.jpeg,.png,.webp,.pdf" />
          </label>
        </div>
        <label className="modal-field">
          <span>Notes <small>Optional</small></span>
          <textarea name="description" defaultValue={editing?.description ?? ""} maxLength={2000} rows={3} />
        </label>
      </GlassModal>
    </section>
  );
}
