"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import {
  AlertCircle,
  CalendarDays,
  Leaf,
  LoaderCircle,
  MapPin,
  Pencil,
  Plus,
  RefreshCw,
  Ruler,
  Search,
  Sprout,
  Trash2,
  X,
} from "lucide-react";
import { authRequest } from "@/lib/auth-client";
import { apiPagePath, type ApiPage } from "@/lib/api-pagination";
import { GlassButton, GlassCard, GlassModal } from "./glass";
import { PrivateImage } from "./activities-panel";

type CropStatus = "planned" | "active" | "harvested";
type CropCategory =
  | "vegetable"
  | "fruit"
  | "grain"
  | "legume"
  | "oilseed"
  | "spice"
  | "cash_crop"
  | "plantation"
  | "herb"
  | "flower"
  | "fodder"
  | "other";
type GrowthStage =
  | "seed_prep"
  | "germination"
  | "seedling"
  | "vegetative"
  | "flowering"
  | "fruiting"
  | "maturity"
  | "harvested";
type HealthStatus = "healthy" | "watch" | "stressed" | "diseased";

interface CropRecord {
  id: string;
  farm: string;
  farm_name: string;
  can_manage: boolean;
  name: string;
  category: CropCategory;
  category_label: string;
  variety: string;
  area_acres: string;
  plant_count: number | null;
  planted_on: string | null;
  expected_harvest_on: string | null;
  status: CropStatus;
  growth_stage: GrowthStage;
  growth_stage_label: string;
  has_photo: boolean;
  stage_log_count: number;
  notes: string;
}

interface StageLogRecord {
  id: string;
  crop: string;
  stage: GrowthStage;
  stage_label: string;
  observed_on: string;
  plant_count: number | null;
  health_status: HealthStatus;
  health_status_label: string;
  notes: string;
  has_photo: boolean;
  recorded_by_name: string;
}

interface FarmRecord {
  id: string;
  name: string;
  can_manage: boolean;
}

type CropPage = ApiPage<CropRecord>;
type FarmPage = ApiPage<FarmRecord>;

const cropStatuses: { value: CropStatus; label: string }[] = [
  { value: "planned", label: "Planned" },
  { value: "active", label: "Growing" },
  { value: "harvested", label: "Harvested" },
];

const cropCategories: { value: CropCategory; label: string }[] = [
  { value: "vegetable", label: "Vegetable" },
  { value: "fruit", label: "Fruit / Orchard" },
  { value: "grain", label: "Grain / Cereal" },
  { value: "legume", label: "Legume / Pulse" },
  { value: "oilseed", label: "Oilseed" },
  { value: "spice", label: "Spice" },
  { value: "cash_crop", label: "Cash Crop" },
  { value: "plantation", label: "Plantation / Tree Crop" },
  { value: "herb", label: "Herb" },
  { value: "flower", label: "Flower / Floriculture" },
  { value: "fodder", label: "Fodder" },
  { value: "other", label: "Other" },
];

const growthStages: { value: GrowthStage; label: string }[] = [
  { value: "seed_prep", label: "Seed Preparation" },
  { value: "germination", label: "Germination" },
  { value: "seedling", label: "Seedling / Nursery" },
  { value: "vegetative", label: "Vegetative Growth" },
  { value: "flowering", label: "Flowering" },
  { value: "fruiting", label: "Fruiting / Grain Fill" },
  { value: "maturity", label: "Maturity / Ripening" },
  { value: "harvested", label: "Harvested" },
];

const healthOptions: { value: HealthStatus; label: string }[] = [
  { value: "healthy", label: "Healthy" },
  { value: "watch", label: "Needs Watch" },
  { value: "stressed", label: "Stressed" },
  { value: "diseased", label: "Pest / Disease" },
];

function dateLabel(date: string | null) {
  if (!date) return "Not set";
  return new Intl.DateTimeFormat("en-IN", {
    dateStyle: "medium",
    timeZone: "UTC",
  }).format(new Date(`${date}T00:00:00Z`));
}

function cropPayload(form: HTMLFormElement): FormData {
  const data = new FormData(form);
  const payload = new FormData();
  payload.set("farm", String(data.get("farm") ?? ""));
  payload.set("name", String(data.get("name") ?? "").trim());
  payload.set("category", String(data.get("category") ?? "other"));
  payload.set("variety", String(data.get("variety") ?? "").trim());
  payload.set("area_acres", String(data.get("area_acres") ?? ""));
  const plantCount = String(data.get("plant_count") ?? "").trim();
  if (plantCount) payload.set("plant_count", plantCount);
  const planted = String(data.get("planted_on") ?? "");
  if (planted) payload.set("planted_on", planted);
  const harvest = String(data.get("expected_harvest_on") ?? "");
  if (harvest) payload.set("expected_harvest_on", harvest);
  payload.set("status", String(data.get("status") ?? "planned"));
  payload.set("growth_stage", String(data.get("growth_stage") ?? "seed_prep"));
  payload.set("notes", String(data.get("notes") ?? "").trim());
  const file = data.get("photo");
  if (file instanceof File && file.size > 0) {
    payload.set("photo", file);
  }
  return payload;
}

async function loadFarmOptions() {
  const farms: FarmRecord[] = [];
  let nextUrl: string | null = null;
  do {
    const page: FarmPage = await authRequest<FarmPage>(apiPagePath("/api/v1/farms/", nextUrl));
    farms.push(...page.results);
    nextUrl = page.next;
  } while (nextUrl);
  return farms;
}

export default function CropsPanel({
  onOpenFarms,
  onDataChanged,
}: {
  onOpenFarms: () => void;
  onDataChanged?: () => void;
}) {
  const [crops, setCrops] = useState<CropRecord[]>([]);
  const [farms, setFarms] = useState<FarmRecord[]>([]);
  const [total, setTotal] = useState(0);
  const [next, setNext] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [editingCrop, setEditingCrop] = useState<CropRecord | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<CropStatus | "all">("all");
  const [categoryFilter, setCategoryFilter] = useState<CropCategory | "all">("all");
  const [stageFilter, setStageFilter] = useState<GrowthStage | "all">("all");
  const [farmFilter, setFarmFilter] = useState<string>("all");
  const [ordering, setOrdering] = useState("name");
  const [stageCrop, setStageCrop] = useState<CropRecord | null>(null);
  const [stageLogs, setStageLogs] = useState<StageLogRecord[]>([]);
  const [stageLoading, setStageLoading] = useState(false);
  const [stageSaving, setStageSaving] = useState(false);
  const [stageError, setStageError] = useState("");
  const manageableFarms = farms.filter((farm) => farm.can_manage);

  const cropsEndpoint = useCallback((
    query: string,
    status: CropStatus | "all",
    category = categoryFilter,
    stage = stageFilter,
    farm = farmFilter,
    order = ordering,
  ) => {
    const params = new URLSearchParams();
    if (query.trim()) params.set("search", query.trim());
    if (status !== "all") params.set("status", status);
    if (category !== "all") params.set("category", category);
    if (stage !== "all") params.set("growth_stage", stage);
    if (farm !== "all") params.set("farm", farm);
    if (order) params.set("ordering", order);
    const qs = params.toString();
    return qs ? `/api/v1/crops/?${qs}` : "/api/v1/crops/";
  }, [categoryFilter, farmFilter, ordering, stageFilter]);

  const loadCrops = useCallback(async (
    nextUrl: string | null = null,
    append = false,
    query = searchQuery,
    status = statusFilter,
  ) => {
    try {
      const page = await authRequest<CropPage>(apiPagePath(cropsEndpoint(query, status), nextUrl));
      setCrops((current) => append ? [...current, ...page.results] : page.results);
      setTotal(page.count);
      setNext(page.next);
      setError("");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not load crops.");
    } finally {
      setLoading(false);
    }
  }, [cropsEndpoint, searchQuery, statusFilter]);

  useEffect(() => {
    let active = true;
    void loadFarmOptions()
      .then((farmOptions) => {
        if (active) setFarms(farmOptions);
      })
      .catch((reason: unknown) => {
        if (active) {
          setError(reason instanceof Error ? reason.message : "Could not load your farms.");
        }
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    const timer = window.setTimeout(() => {
      setLoading(true);
      void authRequest<CropPage>(cropsEndpoint(searchQuery, statusFilter))
        .then((cropPage) => {
          if (!active) return;
          setCrops(cropPage.results);
          setTotal(cropPage.count);
          setNext(cropPage.next);
          setError("");
        })
        .catch((reason: unknown) => {
          if (active) {
            setError(reason instanceof Error ? reason.message : "Could not load your crop workspace.");
          }
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    }, searchQuery.trim() ? 250 : 0);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [cropsEndpoint, searchQuery, statusFilter]);

  function openCreate() {
    setEditingCrop(null);
    setError("");
    setNotice("");
    setModalOpen(true);
  }

  function openEdit(crop: CropRecord) {
    setEditingCrop(crop);
    setError("");
    setNotice("");
    setModalOpen(true);
  }

  async function saveCrop(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError("");
    setNotice("");
    const values = cropPayload(event.currentTarget);
    const editing = editingCrop !== null;
    try {
      await authRequest<CropRecord>(
        editing ? `/api/v1/crops/${editingCrop.id}/` : "/api/v1/crops/",
        {
          method: editing ? "PATCH" : "POST",
          body: values,
        },
      );
      setModalOpen(false);
      setEditingCrop(null);
      setNotice(editing ? "Crop details updated." : "Crop added to your farm.");
      setLoading(true);
      await loadCrops();
      onDataChanged?.();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not save this crop.");
    } finally {
      setSaving(false);
    }
  }

  async function deleteCrop(crop: CropRecord) {
    setSaving(true);
    setError("");
    setNotice("");
    try {
      await authRequest<null>(`/api/v1/crops/${crop.id}/`, { method: "DELETE" });
      setDeletingId(null);
      setNotice(`${crop.name} was removed.`);
      setLoading(true);
      await loadCrops();
      onDataChanged?.();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not delete this crop.");
    } finally {
      setSaving(false);
    }
  }

  const loadStageLogs = useCallback(async (crop: CropRecord) => {
    setStageLoading(true);
    setStageError("");
    try {
      const logs = await authRequest<StageLogRecord[]>(`/api/v1/crops/${crop.id}/stages/`);
      setStageLogs(logs);
    } catch (reason) {
      setStageError(reason instanceof Error ? reason.message : "Could not load growth stage logs.");
    } finally {
      setStageLoading(false);
    }
  }, []);

  function openStages(crop: CropRecord) {
    setStageCrop(crop);
    setStageLogs([]);
    setStageError("");
    void loadStageLogs(crop);
  }

  async function addStageLog(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!stageCrop) return;
    setStageSaving(true);
    setStageError("");
    const form = event.currentTarget;
    const raw = new FormData(form);
    const payload = new FormData();
    payload.set("stage", String(raw.get("stage") ?? stageCrop.growth_stage));
    payload.set("observed_on", String(raw.get("observed_on") ?? ""));
    payload.set("health_status", String(raw.get("health_status") ?? "healthy"));
    const countVal = String(raw.get("plant_count") ?? "").trim();
    if (countVal) payload.set("plant_count", countVal);
    payload.set("notes", String(raw.get("notes") ?? "").trim());
    const file = raw.get("photo");
    if (file instanceof File && file.size > 0) payload.set("photo", file);

    try {
      await authRequest<StageLogRecord>(`/api/v1/crops/${stageCrop.id}/stages/`, {
        method: "POST",
        body: payload,
      });
      form.reset();
      await loadStageLogs(stageCrop);
      setLoading(true);
      await loadCrops();
      onDataChanged?.();
    } catch (reason) {
      setStageError(reason instanceof Error ? reason.message : "Could not save stage observation.");
    } finally {
      setStageSaving(false);
    }
  }

  async function deleteStageLog(logId: string) {
    if (!stageCrop) return;
    setStageSaving(true);
    setStageError("");
    try {
      await authRequest<null>(`/api/v1/crops/${stageCrop.id}/stages/${logId}/`, { method: "DELETE" });
      await loadStageLogs(stageCrop);
      await loadCrops();
      onDataChanged?.();
    } catch (reason) {
      setStageError(reason instanceof Error ? reason.message : "Could not delete stage log.");
    } finally {
      setStageSaving(false);
    }
  }

  const hasFilters = Boolean(
    searchQuery.trim() || statusFilter !== "all" || categoryFilter !== "all" || stageFilter !== "all" || farmFilter !== "all",
  );
  const todayIso = new Date().toISOString().slice(0, 10);

  return (
    <section className="crops-panel" aria-labelledby="crops-heading">
      <header className="farms-heading">
        <div>
          <span className="section-eyebrow">YOUR FARMING SEASON</span>
          <h1 id="crops-heading">Crops</h1>
          <p>Track what is planted, growing, and ready for harvest across your farms.</p>
        </div>
        <div className="farms-heading-actions">
          <GlassButton
            variant="quiet"
            onClick={() => {
              setError("");
              setLoading(true);
              void loadCrops();
            }}
          >
            <RefreshCw size={14} /> Refresh
          </GlassButton>
          {manageableFarms.length > 0 && (
            <GlassButton onClick={openCreate}><Plus size={15} /> Add crop</GlassButton>
          )}
        </div>
      </header>

      <div className="farms-summary glass-card">
        <span className="farms-summary-icon"><Leaf size={18} /></span>
        <span>
          <strong>{total}</strong>
          <small>{total === 1 ? "crop record" : "crop records"} in your workspace</small>
        </span>
        <span className="farms-security-note">Crop access follows your farm memberships.</span>
      </div>

      {notice && <p className="farms-notice" role="status">{notice}</p>}
      {error && !modalOpen && <p className="farms-error" role="alert"><AlertCircle size={15} />{error}</p>}

      {(crops.length > 0 || hasFilters) && (
        <div className="records-toolbar">
          <label className="records-search">
            <Search size={14} aria-hidden="true" />
            <input
              type="search"
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
              placeholder="Search crops, variety, farm, or notes"
              aria-label="Search crops"
            />
          </label>
          <select className="records-filter" aria-label="Filter by farm" value={farmFilter} onChange={(event) => setFarmFilter(event.target.value)}>
            <option value="all">All farms</option>
            {farms.map((farm) => <option key={farm.id} value={farm.id}>{farm.name}</option>)}
          </select>
          <select className="records-filter" aria-label="Filter by category" value={categoryFilter} onChange={(event) => setCategoryFilter(event.target.value as CropCategory | "all")}>
            <option value="all">All categories</option>
            {cropCategories.map((cat) => <option key={cat.value} value={cat.value}>{cat.label}</option>)}
          </select>
          <select className="records-filter" aria-label="Filter crops by status" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value as CropStatus | "all")}>
            <option value="all">All statuses</option>
            {cropStatuses.map((status) => <option key={status.value} value={status.value}>{status.label}</option>)}
          </select>
          <select className="records-filter" aria-label="Filter by growth stage" value={stageFilter} onChange={(event) => setStageFilter(event.target.value as GrowthStage | "all")}>
            <option value="all">All stages</option>
            {growthStages.map((stage) => <option key={stage.value} value={stage.value}>{stage.label}</option>)}
          </select>
          <select className="records-filter" aria-label="Sort crops" value={ordering} onChange={(event) => setOrdering(event.target.value)}>
            <option value="name">Name (A–Z)</option>
            <option value="expected_harvest_on">Next harvest</option>
            <option value="-area_acres">Largest area</option>
            <option value="-plant_count">Most plants/trees</option>
          </select>
        </div>
      )}

      {loading && crops.length === 0 ? (
        <div className="farms-loading glass-card" role="status">
          <LoaderCircle className="farms-spinner" size={21} /> Loading your crops…
        </div>
      ) : crops.length > 0 ? (
        <div className="crops-grid">
          {crops.map((crop) => (
            <GlassCard className="crop-record" key={crop.id}>
              {crop.has_photo && (
                <PrivateImage
                  path={`/api/v1/crops/${crop.id}/photo/`}
                  alt={`${crop.name} crop photo`}
                  className="record-cover-thumb"
                />
              )}
              <div className="crop-record-heading">
                <span className="crop-record-icon"><Leaf size={18} /></span>
                <div className="crop-record-title">
                  <h2>{crop.name}</h2>
                  <p>{crop.variety || "Variety not specified"}</p>
                </div>
                <span className={`crop-status crop-status-${crop.status}`}>
                  {cropStatuses.find((status) => status.value === crop.status)?.label ?? crop.status}
                </span>
                <div className="farm-record-actions">
                  <GlassButton
                    variant="icon"
                    aria-label={`Growth & plants for ${crop.name}`}
                    onClick={() => openStages(crop)}
                    disabled={saving}
                  >
                    <Sprout size={14} />
                  </GlassButton>
                  {crop.can_manage && (
                    <>
                      <GlassButton
                        variant="icon"
                        aria-label={`Edit ${crop.name}`}
                        onClick={() => openEdit(crop)}
                        disabled={saving}
                      >
                        <Pencil size={14} />
                      </GlassButton>
                      <GlassButton
                        variant="icon"
                        aria-label={deletingId === crop.id ? `Confirm delete ${crop.name}` : `Delete ${crop.name}`}
                        onClick={() => setDeletingId((current) => current === crop.id ? null : crop.id)}
                        disabled={saving}
                      >
                        <Trash2 size={14} />
                      </GlassButton>
                    </>
                  )}
                </div>
              </div>
              <div className="record-badges">
                <span className="record-badge">{crop.category_label}</span>
                <span className="record-badge record-badge-muted">{crop.growth_stage_label}</span>
                {crop.stage_log_count > 0 && (
                  <span className="record-badge record-badge-muted">{crop.stage_log_count} {crop.stage_log_count === 1 ? "log" : "logs"}</span>
                )}
              </div>
              <div className="crop-record-farm"><MapPin size={13} />{crop.farm_name}</div>
              <div className="crop-record-details">
                <span><Ruler size={14} /> Area <strong>{crop.area_acres} acres</strong></span>
                <span><Sprout size={14} /> Plants / trees <strong>{crop.plant_count !== null ? crop.plant_count.toLocaleString("en-IN") : "Not tracked"}</strong></span>
                <span><CalendarDays size={14} /> Planted <strong>{dateLabel(crop.planted_on)}</strong></span>
                <span><CalendarDays size={14} /> Expected harvest <strong>{dateLabel(crop.expected_harvest_on)}</strong></span>
              </div>
              {crop.notes && <p className="crop-record-notes">{crop.notes}</p>}
              {deletingId === crop.id && (
                <div className="farm-delete-confirm" role="group" aria-label={`Confirm deleting ${crop.name}`}>
                  <span>Delete this crop record?</span>
                  <button type="button" onClick={() => void deleteCrop(crop)} disabled={saving}>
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
          <h2>No matching crops</h2>
          <p>Try clearing your search or selecting different filters.</p>
          <GlassButton variant="quiet" onClick={() => { setSearchQuery(""); setStatusFilter("all"); setCategoryFilter("all"); setStageFilter("all"); setFarmFilter("all"); }}>Clear filters</GlassButton>
        </div>
      ) : !loading && !error ? (
        <div className="farms-empty glass-card">
          <span className="farms-empty-icon"><Leaf size={25} /></span>
          <h2>No crop records yet</h2>
          {farms.length === 0 ? (
            <>
              <p>Add a farm before creating crop records for your growing season.</p>
              <GlassButton onClick={onOpenFarms}><Plus size={15} /> Open My farms</GlassButton>
            </>
          ) : manageableFarms.length > 0 ? (
            <>
              <p>Add your first crop to start tracking planting and harvest dates.</p>
              <GlassButton onClick={openCreate}><Plus size={15} /> Add your first crop</GlassButton>
            </>
          ) : (
            <p>A farm admin can add crop records or grant you management access.</p>
          )}
        </div>
      ) : null}

      {next && (
        <div className="farms-load-more">
          <GlassButton
            variant="quiet"
            onClick={() => {
              setError("");
              setLoading(true);
              void loadCrops(next, true);
            }}
            disabled={loading}
          >
            {loading ? <LoaderCircle className="farms-spinner" size={14} /> : null}
            Load more crops
          </GlassButton>
        </div>
      )}

      <GlassModal
        open={modalOpen}
        title={editingCrop ? "Edit crop details" : "Add a crop"}
        eyebrow="CROP RECORDS"
        onClose={() => {
          if (!saving) {
            setModalOpen(false);
            setEditingCrop(null);
            setError("");
          }
        }}
        onSubmit={saveCrop}
        submitLabel={editingCrop ? "Save changes" : "Add crop"}
        submitting={saving}
      >
        {error && <p className="farms-error modal-farm-error" role="alert"><AlertCircle size={15} />{error}</p>}
        <label className="modal-field">
          <span>Farm</span>
          <select name="farm" defaultValue={editingCrop?.farm ?? manageableFarms[0]?.id ?? ""} required>
            {manageableFarms.map((farm) => (
              <option value={farm.id} key={farm.id}>{farm.name}</option>
            ))}
          </select>
        </label>
        <label className="modal-field">
          <span>Crop name</span>
          <input name="name" defaultValue={editingCrop?.name ?? ""} required maxLength={120} autoFocus />
        </label>
        <div className="farm-form-row">
          <label className="modal-field">
            <span>Category</span>
            <select name="category" defaultValue={editingCrop?.category ?? "vegetable"} required>
              {cropCategories.map((cat) => <option value={cat.value} key={cat.value}>{cat.label}</option>)}
            </select>
          </label>
          <label className="modal-field">
            <span>Variety <small>Optional</small></span>
            <input name="variety" defaultValue={editingCrop?.variety ?? ""} maxLength={120} />
          </label>
        </div>
        <div className="farm-form-row">
          <label className="modal-field">
            <span>Area <small>Acres</small></span>
            <input
              name="area_acres"
              type="number"
              defaultValue={editingCrop?.area_acres ?? ""}
              min="0.01"
              step="0.01"
              required
            />
          </label>
          <label className="modal-field">
            <span>Plant / tree count <small>Optional</small></span>
            <input
              name="plant_count"
              type="number"
              defaultValue={editingCrop?.plant_count ?? ""}
              min="0"
              step="1"
              placeholder="e.g. 250"
            />
          </label>
        </div>
        <div className="farm-form-row">
          <label className="modal-field">
            <span>Growing status</span>
            <select name="status" defaultValue={editingCrop?.status ?? "planned"}>
              {cropStatuses.map((status) => (
                <option value={status.value} key={status.value}>{status.label}</option>
              ))}
            </select>
          </label>
          <label className="modal-field">
            <span>Growth stage</span>
            <select name="growth_stage" defaultValue={editingCrop?.growth_stage ?? "seed_prep"}>
              {growthStages.map((stage) => (
                <option value={stage.value} key={stage.value}>{stage.label}</option>
              ))}
            </select>
          </label>
        </div>
        <div className="farm-form-row">
          <label className="modal-field">
            <span>Planting date <small>Optional</small></span>
            <input name="planted_on" type="date" defaultValue={editingCrop?.planted_on ?? ""} />
          </label>
          <label className="modal-field">
            <span>Expected harvest <small>Optional</small></span>
            <input
              name="expected_harvest_on"
              type="date"
              defaultValue={editingCrop?.expected_harvest_on ?? ""}
            />
          </label>
        </div>
        <label className="modal-field">
          <span>Crop photo <small>JPG/PNG/WebP, max 5 MB</small></span>
          <input name="photo" type="file" accept=".jpg,.jpeg,.png,.webp" />
        </label>
        <label className="modal-field">
          <span>Notes <small>Optional</small></span>
          <textarea name="notes" defaultValue={editingCrop?.notes ?? ""} maxLength={2000} rows={3} />
        </label>
      </GlassModal>

      {stageCrop && (
        <div
          className="modal-backdrop"
          onMouseDown={(event) => { if (event.target === event.currentTarget && !stageSaving) setStageCrop(null); }}
        >
          <div className="glass-modal glass-card" role="dialog" aria-modal="true" aria-labelledby="stage-modal-title">
            <div className="modal-heading">
              <div>
                <span className="section-eyebrow">GROWTH &amp; PLANTS · {stageCrop.farm_name.toUpperCase()}</span>
                <h2 id="stage-modal-title">{stageCrop.name}</h2>
              </div>
              <GlassButton variant="icon" type="button" aria-label="Close growth dialog" onClick={() => setStageCrop(null)} disabled={stageSaving}>
                <X size={18} />
              </GlassButton>
            </div>
            {stageError && <p className="farms-error modal-farm-error" role="alert"><AlertCircle size={15} />{stageError}</p>}
            {stageCrop.can_manage && (
              <form className="auth-form" onSubmit={(event) => void addStageLog(event)}>
                <div className="farm-form-row">
                  <label className="modal-field">
                    <span>Growth stage</span>
                    <select name="stage" defaultValue={stageCrop.growth_stage} required>
                      {growthStages.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
                    </select>
                  </label>
                  <label className="modal-field">
                    <span>Health</span>
                    <select name="health_status" defaultValue="healthy">
                      {healthOptions.map((h) => <option key={h.value} value={h.value}>{h.label}</option>)}
                    </select>
                  </label>
                </div>
                <div className="farm-form-row">
                  <label className="modal-field">
                    <span>Observed date</span>
                    <input name="observed_on" type="date" defaultValue={todayIso} required />
                  </label>
                  <label className="modal-field">
                    <span>Plant / tree count <small>Optional</small></span>
                    <input name="plant_count" type="number" min="0" step="1" defaultValue={stageCrop.plant_count ?? ""} />
                  </label>
                </div>
                <div className="farm-form-row">
                  <label className="modal-field">
                    <span>Notes <small>Optional</small></span>
                    <input name="notes" maxLength={1000} placeholder="Observations, height, pests…" />
                  </label>
                  <label className="modal-field">
                    <span>Photo <small>Optional</small></span>
                    <input name="photo" type="file" accept=".jpg,.jpeg,.png,.webp" />
                  </label>
                </div>
                <GlassButton type="submit" disabled={stageSaving}>
                  {stageSaving ? <LoaderCircle className="farms-spinner" size={14} /> : <Plus size={14} />}
                  Record observation
                </GlassButton>
              </form>
            )}
            <div className="stage-log-list">
              {stageLoading ? (
                <div className="farms-loading" role="status"><LoaderCircle className="farms-spinner" size={18} /> Loading history…</div>
              ) : stageLogs.length ? stageLogs.map((log) => (
                <div className="stage-log-row" key={log.id}>
                  <div className="stage-log-head">
                    <strong>{log.stage_label}</strong>
                    <span className={`record-badge health-${log.health_status}`}>{log.health_status_label}</span>
                  </div>
                  <div className="stage-log-meta">
                    {dateLabel(log.observed_on)}
                    {log.plant_count !== null ? ` · ${log.plant_count.toLocaleString("en-IN")} plants` : ""}
                    {` · ${log.recorded_by_name}`}
                  </div>
                  {log.notes && <p className="crop-record-notes">{log.notes}</p>}
                  {log.has_photo && (
                    <PrivateImage
                      path={`/api/v1/crops/${stageCrop.id}/stages/${log.id}/photo/`}
                      alt={`${stageCrop.name} stage`}
                      className="record-cover-thumb"
                    />
                  )}
                  {stageCrop.can_manage && (
                    <button type="button" className="attachment-link" onClick={() => void deleteStageLog(log.id)} disabled={stageSaving}>
                      <Trash2 size={12} /> Remove
                    </button>
                  )}
                </div>
              )) : <p className="empty-task">No growth stage observations logged yet.</p>}
            </div>
            <div className="modal-actions">
              <GlassButton type="button" variant="quiet" onClick={() => setStageCrop(null)} disabled={stageSaving}>Done</GlassButton>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
