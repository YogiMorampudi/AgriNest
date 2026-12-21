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
  Trash2,
} from "lucide-react";
import { authRequest } from "@/lib/auth-client";
import { apiPagePath, type ApiPage } from "@/lib/api-pagination";
import { GlassButton, GlassCard, GlassModal } from "./glass";

type CropStatus = "planned" | "active" | "harvested";

interface CropRecord {
  id: string;
  farm: string;
  farm_name: string;
  can_manage: boolean;
  name: string;
  variety: string;
  area_acres: string;
  planted_on: string | null;
  expected_harvest_on: string | null;
  status: CropStatus;
  notes: string;
}

interface FarmRecord {
  id: string;
  name: string;
  can_manage: boolean;
}

type CropPage = ApiPage<CropRecord>;
type FarmPage = ApiPage<FarmRecord>;

interface CropForm {
  farm: string;
  name: string;
  variety: string;
  area_acres: string;
  planted_on: string | null;
  expected_harvest_on: string | null;
  status: CropStatus;
  notes: string;
}

const cropStatuses: { value: CropStatus; label: string }[] = [
  { value: "planned", label: "Planned" },
  { value: "active", label: "Growing" },
  { value: "harvested", label: "Harvested" },
];

function dateLabel(date: string | null) {
  if (!date) return "Not set";
  return new Intl.DateTimeFormat("en-IN", {
    dateStyle: "medium",
    timeZone: "UTC",
  }).format(new Date(`${date}T00:00:00Z`));
}

function cropValues(form: HTMLFormElement): CropForm {
  const data = new FormData(form);
  const statusValue = String(data.get("status") ?? "");
  return {
    farm: String(data.get("farm") ?? ""),
    name: String(data.get("name") ?? "").trim(),
    variety: String(data.get("variety") ?? "").trim(),
    area_acres: String(data.get("area_acres") ?? ""),
    planted_on: String(data.get("planted_on") ?? "") || null,
    expected_harvest_on: String(data.get("expected_harvest_on") ?? "") || null,
    status: cropStatuses.find((status) => status.value === statusValue)?.value ?? "planned",
    notes: String(data.get("notes") ?? "").trim(),
  };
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

export default function CropsPanel({ onOpenFarms }: { onOpenFarms: () => void }) {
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
  const manageableFarms = farms.filter((farm) => farm.can_manage);

  const loadCrops = useCallback(async (nextUrl: string | null = null, append = false) => {
    try {
      const page = await authRequest<CropPage>(apiPagePath("/api/v1/crops/", nextUrl));
      setCrops((current) => append ? [...current, ...page.results] : page.results);
      setTotal(page.count);
      setNext(page.next);
      setError("");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not load crops.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const [cropPage, farmOptions] = await Promise.all([
          authRequest<CropPage>(apiPagePath("/api/v1/crops/", null)),
          loadFarmOptions(),
        ]);
        if (!active) return;
        setCrops(cropPage.results);
        setFarms(farmOptions);
        setTotal(cropPage.count);
        setNext(cropPage.next);
      } catch (reason) {
        if (active) {
          setError(reason instanceof Error ? reason.message : "Could not load your crop workspace.");
        }
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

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
    const values = cropValues(event.currentTarget);
    const editing = editingCrop !== null;
    try {
      await authRequest<CropRecord>(
        editing ? `/api/v1/crops/${editingCrop.id}/` : "/api/v1/crops/",
        {
          method: editing ? "PATCH" : "POST",
          body: JSON.stringify(values),
        },
      );
      setModalOpen(false);
      setEditingCrop(null);
      setNotice(editing ? "Crop details updated." : "Crop added to your farm.");
      setLoading(true);
      await loadCrops();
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
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not delete this crop.");
    } finally {
      setSaving(false);
    }
  }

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

      {loading && crops.length === 0 ? (
        <div className="farms-loading glass-card" role="status">
          <LoaderCircle className="farms-spinner" size={21} /> Loading your crops…
        </div>
      ) : crops.length > 0 ? (
        <div className="crops-grid">
          {crops.map((crop) => (
            <GlassCard className="crop-record" key={crop.id}>
              <div className="crop-record-heading">
                <span className="crop-record-icon"><Leaf size={18} /></span>
                <div className="crop-record-title">
                  <h2>{crop.name}</h2>
                  <p>{crop.variety || "Variety not specified"}</p>
                </div>
                <span className={`crop-status crop-status-${crop.status}`}>
                  {cropStatuses.find((status) => status.value === crop.status)?.label ?? crop.status}
                </span>
                {crop.can_manage && (
                  <div className="farm-record-actions">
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
                  </div>
                )}
              </div>
              <div className="crop-record-farm"><MapPin size={13} />{crop.farm_name}</div>
              <div className="crop-record-details">
                <span><Ruler size={14} /> Area <strong>{crop.area_acres} acres</strong></span>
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
        <label className="modal-field">
          <span>Variety <small>Optional</small></span>
          <input name="variety" defaultValue={editingCrop?.variety ?? ""} maxLength={120} />
        </label>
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
            <span>Growing status</span>
            <select name="status" defaultValue={editingCrop?.status ?? "planned"}>
              {cropStatuses.map((status) => (
                <option value={status.value} key={status.value}>{status.label}</option>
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
          <span>Notes <small>Optional</small></span>
          <textarea name="notes" defaultValue={editingCrop?.notes ?? ""} maxLength={2000} rows={3} />
        </label>
      </GlassModal>
    </section>
  );
}
