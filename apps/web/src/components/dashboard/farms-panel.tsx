"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import {
  AlertCircle,
  LoaderCircle,
  MapPin,
  Pencil,
  Plus,
  RefreshCw,
  Ruler,
  Sprout,
  Trash2,
} from "lucide-react";
import { authRequest } from "@/lib/auth-client";
import { apiPagePath, type ApiPage } from "@/lib/api-pagination";
import { useAuth } from "@/components/auth/auth-provider";
import { GlassButton, GlassCard, GlassModal } from "./glass";

interface FarmRecord {
  id: string;
  name: string;
  location: string;
  land_area_acres: string;
  soil_type: string;
  irrigation_type: string;
  can_manage: boolean;
}

type FarmPage = ApiPage<FarmRecord>;

type FarmForm = Pick<FarmRecord, "name" | "location" | "land_area_acres" | "soil_type" | "irrigation_type">;

const emptyFarm: FarmForm = {
  name: "",
  location: "",
  land_area_acres: "",
  soil_type: "",
  irrigation_type: "",
};

function formValues(form: HTMLFormElement): FarmForm {
  const data = new FormData(form);
  return {
    name: String(data.get("name") ?? "").trim(),
    location: String(data.get("location") ?? "").trim(),
    land_area_acres: String(data.get("land_area_acres") ?? ""),
    soil_type: String(data.get("soil_type") ?? "").trim(),
    irrigation_type: String(data.get("irrigation_type") ?? "").trim(),
  };
}

export default function FarmsPanel() {
  const { user } = useAuth();
  const [farms, setFarms] = useState<FarmRecord[]>([]);
  const [total, setTotal] = useState(0);
  const [next, setNext] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [editingFarm, setEditingFarm] = useState<FarmRecord | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const canCreate = user?.role === "farmer"
    || user?.role === "farm_admin"
    || user?.role === "super_admin";

  const loadFarms = useCallback(async (nextUrl: string | null = null, append = false) => {
    try {
      const page = await authRequest<FarmPage>(apiPagePath("/api/v1/farms/", nextUrl));
      setFarms((current) => append ? [...current, ...page.results] : page.results);
      setTotal(page.count);
      setNext(page.next);
      setError("");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not load your farms.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const page = await authRequest<FarmPage>(apiPagePath("/api/v1/farms/", null));
        if (!active) return;
        setFarms(page.results);
        setTotal(page.count);
        setNext(page.next);
      } catch (reason) {
        if (active) {
          setError(reason instanceof Error ? reason.message : "Could not load your farms.");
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
    setEditingFarm(null);
    setError("");
    setNotice("");
    setModalOpen(true);
  }

  function openEdit(farm: FarmRecord) {
    setEditingFarm(farm);
    setError("");
    setNotice("");
    setModalOpen(true);
  }

  async function saveFarm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError("");
    setNotice("");
    const values = formValues(event.currentTarget);
    const editing = editingFarm !== null;
    try {
      await authRequest<FarmRecord>(
        editing ? `/api/v1/farms/${editingFarm.id}/` : "/api/v1/farms/",
        {
          method: editing ? "PATCH" : "POST",
          body: JSON.stringify(values),
        },
      );
      setModalOpen(false);
      setEditingFarm(null);
      setNotice(editing ? "Farm details updated." : "Farm added to your workspace.");
      setLoading(true);
      await loadFarms();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not save this farm.");
    } finally {
      setSaving(false);
    }
  }

  async function deleteFarm(farm: FarmRecord) {
    setSaving(true);
    setError("");
    setNotice("");
    try {
      await authRequest<null>(`/api/v1/farms/${farm.id}/`, { method: "DELETE" });
      setDeletingId(null);
      setNotice(`${farm.name} was removed.`);
      setLoading(true);
      await loadFarms();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not delete this farm.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="farms-panel" aria-labelledby="farms-heading">
      <header className="farms-heading">
        <div>
          <span className="section-eyebrow">YOUR AUTHORIZED FARM RECORDS</span>
          <h1 id="farms-heading">My farms</h1>
          <p>Farm records are loaded from your secure AgriNest workspace.</p>
        </div>
        <div className="farms-heading-actions">
          <GlassButton variant="quiet" onClick={() => {
            setError("");
            setLoading(true);
            void loadFarms();
          }}>
            <RefreshCw size={14} /> Refresh
          </GlassButton>
          {canCreate && <GlassButton onClick={openCreate}><Plus size={15} /> Add farm</GlassButton>}
        </div>
      </header>

      <div className="farms-summary glass-card">
        <span className="farms-summary-icon"><Sprout size={18} /></span>
        <span><strong>{total}</strong><small>{total === 1 ? "farm in your workspace" : "farms in your workspace"}</small></span>
        <span className="farms-security-note">Access is scoped to your account and memberships.</span>
      </div>

      {notice && <p className="farms-notice" role="status">{notice}</p>}
      {error && !modalOpen && <p className="farms-error" role="alert"><AlertCircle size={15} />{error}</p>}

      {loading && farms.length === 0 ? (
        <div className="farms-loading glass-card" role="status"><LoaderCircle className="farms-spinner" size={21} /> Loading your farms…</div>
      ) : farms.length > 0 ? (
        <div className="farms-grid">
          {farms.map((farm) => (
            <GlassCard className="farm-record" key={farm.id}>
              <div className="farm-record-heading">
                <span className="farm-record-icon"><Sprout size={18} /></span>
                <div>
                  <h2>{farm.name}</h2>
                  <p><MapPin size={13} />{farm.location}</p>
                </div>
                {farm.can_manage && (
                  <div className="farm-record-actions">
                    <GlassButton
                      variant="icon"
                      aria-label={`Edit ${farm.name}`}
                      onClick={() => openEdit(farm)}
                      disabled={saving}
                    >
                      <Pencil size={14} />
                    </GlassButton>
                    <GlassButton
                      variant="icon"
                      aria-label={deletingId === farm.id ? `Confirm delete ${farm.name}` : `Delete ${farm.name}`}
                      onClick={() => setDeletingId((current) => current === farm.id ? null : farm.id)}
                      disabled={saving}
                    >
                      <Trash2 size={14} />
                    </GlassButton>
                  </div>
                )}
              </div>
              <div className="farm-record-details">
                <span><Ruler size={14} /> Land area <strong>{farm.land_area_acres} acres</strong></span>
                <span><Sprout size={14} /> Soil type <strong>{farm.soil_type || "Not specified"}</strong></span>
                <span><RefreshCw size={14} /> Irrigation <strong>{farm.irrigation_type || "Not specified"}</strong></span>
              </div>
              {deletingId === farm.id && (
                <div className="farm-delete-confirm" role="group" aria-label={`Confirm deleting ${farm.name}`}>
                  <span>Delete this farm and its membership records?</span>
                  <button type="button" onClick={() => void deleteFarm(farm)} disabled={saving}>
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
          <span className="farms-empty-icon"><Sprout size={25} /></span>
          <h2>No farms yet</h2>
          <p>{canCreate ? "Add your first farm to begin building your workspace." : "A farm admin can add you to a farm workspace."}</p>
          {canCreate && <GlassButton onClick={openCreate}><Plus size={15} /> Add your first farm</GlassButton>}
        </div>
      ) : null}

      {next && (
        <div className="farms-load-more">
          <GlassButton variant="quiet" onClick={() => {
            setError("");
            setLoading(true);
            void loadFarms(next, true);
          }} disabled={loading}>
            {loading ? <LoaderCircle className="farms-spinner" size={14} /> : null}
            Load more farms
          </GlassButton>
        </div>
      )}

      <GlassModal
        open={modalOpen}
        title={editingFarm ? "Edit farm details" : "Add a farm"}
        eyebrow="FARM RECORDS"
        onClose={() => {
          if (!saving) {
            setModalOpen(false);
            setEditingFarm(null);
            setError("");
          }
        }}
        onSubmit={saveFarm}
        submitLabel={editingFarm ? "Save changes" : "Create farm"}
        submitting={saving}
      >
        {error && <p className="farms-error modal-farm-error" role="alert"><AlertCircle size={15} />{error}</p>}
        <label className="modal-field">
          <span>Farm name</span>
          <input name="name" defaultValue={editingFarm?.name ?? emptyFarm.name} required maxLength={150} autoFocus />
        </label>
        <label className="modal-field">
          <span>Location</span>
          <input name="location" defaultValue={editingFarm?.location ?? emptyFarm.location} required maxLength={255} />
        </label>
        <label className="modal-field">
          <span>Land area <small>Acres</small></span>
          <input
            name="land_area_acres"
            type="number"
            defaultValue={editingFarm?.land_area_acres ?? emptyFarm.land_area_acres}
            min="0.01"
            step="0.01"
            required
          />
        </label>
        <div className="farm-form-row">
          <label className="modal-field">
            <span>Soil type <small>Optional</small></span>
            <input name="soil_type" defaultValue={editingFarm?.soil_type ?? emptyFarm.soil_type} maxLength={80} />
          </label>
          <label className="modal-field">
            <span>Irrigation <small>Optional</small></span>
            <input name="irrigation_type" defaultValue={editingFarm?.irrigation_type ?? emptyFarm.irrigation_type} maxLength={80} />
          </label>
        </div>
      </GlassModal>
    </section>
  );
}
