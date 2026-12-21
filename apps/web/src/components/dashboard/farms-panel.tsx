"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import {
  AlertCircle,
  ClipboardList,
  Droplets,
  LoaderCircle,
  MapPin,
  Pencil,
  Plus,
  RefreshCw,
  Ruler,
  Search,
  Sprout,
  Trash2,
  UserMinus,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import { authRequest } from "@/lib/auth-client";
import { apiPagePath, type ApiPage } from "@/lib/api-pagination";
import { useAuth } from "@/components/auth/auth-provider";
import { GlassButton, GlassCard, GlassModal } from "./glass";
import { PrivateImage } from "./activities-panel";

interface FarmRecord {
  id: string;
  name: string;
  location: string;
  land_area_acres: string;
  soil_type: string;
  water_source: string;
  irrigation_type: string;
  has_cover_image: boolean;
  crop_count: number;
  member_count: number;
  can_manage: boolean;
}

type FarmRole = "farm_admin" | "farmer" | "farm_manager" | "farm_worker";

interface FarmMemberRecord {
  id: number;
  farm: string;
  user_email: string;
  full_name: string;
  role: FarmRole;
  is_owner: boolean;
}

const farmRoleOptions: { value: FarmRole; label: string }[] = [
  { value: "farm_admin", label: "Farm Admin" },
  { value: "farm_manager", label: "Farm Manager" },
  { value: "farmer", label: "Farmer" },
  { value: "farm_worker", label: "Farm Worker" },
];

type FarmPage = ApiPage<FarmRecord>;

type FarmForm = Pick<FarmRecord, "name" | "location" | "land_area_acres" | "soil_type" | "water_source" | "irrigation_type">;

const emptyFarm: FarmForm = {
  name: "",
  location: "",
  land_area_acres: "",
  soil_type: "",
  water_source: "",
  irrigation_type: "",
};

function formPayload(form: HTMLFormElement): FormData {
  const data = new FormData(form);
  const payload = new FormData();
  payload.set("name", String(data.get("name") ?? "").trim());
  payload.set("location", String(data.get("location") ?? "").trim());
  payload.set("land_area_acres", String(data.get("land_area_acres") ?? ""));
  payload.set("soil_type", String(data.get("soil_type") ?? "").trim());
  payload.set("water_source", String(data.get("water_source") ?? "").trim());
  payload.set("irrigation_type", String(data.get("irrigation_type") ?? "").trim());
  const file = data.get("cover_image");
  if (file instanceof File && file.size > 0) {
    payload.set("cover_image", file);
  }
  return payload;
}

export default function FarmsPanel({
  onDataChanged,
  onOpenActivities,
}: {
  onDataChanged?: () => void;
  onOpenActivities?: (farmId: string) => void;
}) {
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
  const [searchQuery, setSearchQuery] = useState("");
  const [ordering, setOrdering] = useState("name");
  const [teamFarm, setTeamFarm] = useState<FarmRecord | null>(null);
  const [members, setMembers] = useState<FarmMemberRecord[]>([]);
  const [membersLoading, setMembersLoading] = useState(false);
  const [membersError, setMembersError] = useState("");
  const [memberSaving, setMemberSaving] = useState(false);
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] = useState<FarmRole>("farm_worker");
  const canCreate = user?.role === "farmer"
    || user?.role === "farm_admin"
    || user?.role === "super_admin";

  const farmsEndpoint = useCallback((query: string, order = ordering) => {
    const params = new URLSearchParams();
    if (query.trim()) params.set("search", query.trim());
    if (order) params.set("ordering", order);
    const qs = params.toString();
    return qs ? `/api/v1/farms/?${qs}` : "/api/v1/farms/";
  }, [ordering]);

  const loadFarms = useCallback(async (nextUrl: string | null = null, append = false, query = searchQuery) => {
    try {
      const endpoint = farmsEndpoint(query);
      const page = await authRequest<FarmPage>(apiPagePath(endpoint, nextUrl));
      setFarms((current) => append ? [...current, ...page.results] : page.results);
      setTotal(page.count);
      setNext(page.next);
      setError("");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not load your farms.");
    } finally {
      setLoading(false);
    }
  }, [farmsEndpoint, searchQuery]);

  useEffect(() => {
    let active = true;
    const timer = window.setTimeout(() => {
      setLoading(true);
      void authRequest<FarmPage>(farmsEndpoint(searchQuery))
        .then((page) => {
          if (!active) return;
          setFarms(page.results);
          setTotal(page.count);
          setNext(page.next);
          setError("");
        })
        .catch((reason: unknown) => {
          if (active) {
            setError(reason instanceof Error ? reason.message : "Could not load your farms.");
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
  }, [farmsEndpoint, searchQuery]);

  const loadMembers = useCallback(async (farm: FarmRecord) => {
    setMembersLoading(true);
    setMembersError("");
    try {
      const list = await authRequest<FarmMemberRecord[]>(`/api/v1/farms/${farm.id}/members/`);
      setMembers(list);
    } catch (reason) {
      setMembersError(reason instanceof Error ? reason.message : "Could not load farm team.");
    } finally {
      setMembersLoading(false);
    }
  }, []);

  function openTeam(farm: FarmRecord) {
    setTeamFarm(farm);
    setMembers([]);
    setInviteEmail("");
    setInviteRole("farm_worker");
    setMembersError("");
    void loadMembers(farm);
  }

  async function addMember(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!teamFarm) return;
    setMemberSaving(true);
    setMembersError("");
    try {
      await authRequest<FarmMemberRecord>(`/api/v1/farms/${teamFarm.id}/members/`, {
        method: "POST",
        body: JSON.stringify({ email: inviteEmail.trim(), role: inviteRole }),
      });
      setInviteEmail("");
      await loadMembers(teamFarm);
    } catch (reason) {
      setMembersError(reason instanceof Error ? reason.message : "Could not add member.");
    } finally {
      setMemberSaving(false);
    }
  }

  async function updateMemberRole(member: FarmMemberRecord, role: FarmRole) {
    if (!teamFarm) return;
    setMemberSaving(true);
    setMembersError("");
    try {
      await authRequest<FarmMemberRecord>(`/api/v1/farms/${teamFarm.id}/members/${member.id}/`, {
        method: "PATCH",
        body: JSON.stringify({ role }),
      });
      await loadMembers(teamFarm);
    } catch (reason) {
      setMembersError(reason instanceof Error ? reason.message : "Could not update member role.");
    } finally {
      setMemberSaving(false);
    }
  }

  async function removeMember(member: FarmMemberRecord) {
    if (!teamFarm) return;
    setMemberSaving(true);
    setMembersError("");
    try {
      await authRequest<null>(`/api/v1/farms/${teamFarm.id}/members/${member.id}/`, {
        method: "DELETE",
      });
      await loadMembers(teamFarm);
    } catch (reason) {
      setMembersError(reason instanceof Error ? reason.message : "Could not remove member.");
    } finally {
      setMemberSaving(false);
    }
  }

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
    const values = formPayload(event.currentTarget);
    const editing = editingFarm !== null;
    try {
      await authRequest<FarmRecord>(
        editing ? `/api/v1/farms/${editingFarm.id}/` : "/api/v1/farms/",
        {
          method: editing ? "PATCH" : "POST",
          body: values,
        },
      );
      setModalOpen(false);
      setEditingFarm(null);
      setNotice(editing ? "Farm details updated." : "Farm added to your workspace.");
      setLoading(true);
      await loadFarms();
      onDataChanged?.();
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
      onDataChanged?.();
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

      {(farms.length > 0 || searchQuery.trim()) && (
        <div className="records-toolbar">
          <label className="records-search">
            <Search size={14} aria-hidden="true" />
            <input
              type="search"
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
              placeholder="Search name, location, soil, water source, or irrigation"
              aria-label="Search farms"
            />
          </label>
          <select
            className="records-filter"
            aria-label="Sort farms"
            value={ordering}
            onChange={(event) => setOrdering(event.target.value)}
          >
            <option value="name">Name (A–Z)</option>
            <option value="-land_area_acres">Largest area</option>
            <option value="land_area_acres">Smallest area</option>
            <option value="-created_at">Recently added</option>
          </select>
        </div>
      )}

      {loading && farms.length === 0 ? (
        <div className="farms-loading glass-card" role="status"><LoaderCircle className="farms-spinner" size={21} /> Loading your farms…</div>
      ) : farms.length > 0 ? (
        <div className="farms-grid">
          {farms.map((farm) => (
            <GlassCard className="farm-record" key={farm.id}>
              {farm.has_cover_image && (
                <PrivateImage
                  path={`/api/v1/farms/${farm.id}/cover-image/`}
                  alt={`${farm.name} cover`}
                  className="record-cover-thumb"
                />
              )}
              <div className="farm-record-heading">
                <span className="farm-record-icon"><Sprout size={18} /></span>
                <div>
                  <h2>{farm.name}</h2>
                  <p><MapPin size={13} />{farm.location}</p>
                </div>
                <div className="farm-record-actions">
                  {onOpenActivities && (
                    <GlassButton
                      variant="icon"
                      aria-label={`View activity log for ${farm.name}`}
                      onClick={() => onOpenActivities(farm.id)}
                      disabled={saving}
                    >
                      <ClipboardList size={14} />
                    </GlassButton>
                  )}
                  <GlassButton
                    variant="icon"
                    aria-label={`Manage team for ${farm.name}`}
                    onClick={() => openTeam(farm)}
                    disabled={saving}
                  >
                    <Users size={14} />
                  </GlassButton>
                  {farm.can_manage && (
                    <>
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
                    </>
                  )}
                </div>
              </div>
              <div className="record-badges">
                <span className="record-badge">{farm.crop_count} {farm.crop_count === 1 ? "crop" : "crops"}</span>
                <span className="record-badge record-badge-muted">{farm.member_count} {farm.member_count === 1 ? "member" : "members"}</span>
              </div>
              <div className="farm-record-details">
                <span><Ruler size={14} /> Land area <strong>{farm.land_area_acres} acres</strong></span>
                <span><Sprout size={14} /> Soil type <strong>{farm.soil_type || "Not specified"}</strong></span>
                <span><Droplets size={14} /> Water source <strong>{farm.water_source || "Not specified"}</strong></span>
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
      ) : searchQuery.trim() ? (
        <div className="farms-empty glass-card">
          <span className="farms-empty-icon"><Search size={23} /></span>
          <h2>No matching farms</h2>
          <p>Try a different name, location, soil, or irrigation term.</p>
          <GlassButton variant="quiet" onClick={() => setSearchQuery("")}>Clear search</GlassButton>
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
            <input name="soil_type" defaultValue={editingFarm?.soil_type ?? emptyFarm.soil_type} maxLength={80} placeholder="e.g. Loamy, Clay" />
          </label>
          <label className="modal-field">
            <span>Water source <small>Optional</small></span>
            <input name="water_source" defaultValue={editingFarm?.water_source ?? emptyFarm.water_source} maxLength={100} placeholder="e.g. Borewell, Canal, Rainfed" />
          </label>
        </div>
        <div className="farm-form-row">
          <label className="modal-field">
            <span>Irrigation <small>Optional</small></span>
            <input name="irrigation_type" defaultValue={editingFarm?.irrigation_type ?? emptyFarm.irrigation_type} maxLength={80} placeholder="e.g. Drip, Sprinkler" />
          </label>
          <label className="modal-field">
            <span>Farm photo <small>JPG/PNG/WebP, max 5 MB</small></span>
            <input name="cover_image" type="file" accept=".jpg,.jpeg,.png,.webp" />
          </label>
        </div>
      </GlassModal>

      {teamFarm && (
        <div
          className="modal-backdrop"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !memberSaving) setTeamFarm(null);
          }}
        >
          <div className="glass-modal glass-card" role="dialog" aria-modal="true" aria-labelledby="team-modal-title">
            <div className="modal-heading">
              <div>
                <span className="section-eyebrow">FARM TEAM · {teamFarm.name.toUpperCase()}</span>
                <h2 id="team-modal-title">Team members</h2>
              </div>
              <GlassButton
                variant="icon"
                type="button"
                aria-label="Close team dialog"
                onClick={() => setTeamFarm(null)}
                disabled={memberSaving}
              >
                <X size={18} />
              </GlassButton>
            </div>
            {membersError && <p className="farms-error modal-farm-error" role="alert"><AlertCircle size={15} />{membersError}</p>}
            {teamFarm.can_manage && (
              <form className="member-invite-form" onSubmit={(event) => void addMember(event)}>
                <input
                  type="email"
                  value={inviteEmail}
                  onChange={(event) => setInviteEmail(event.target.value)}
                  placeholder="Verified user email"
                  aria-label="Member email address"
                  required
                  disabled={memberSaving}
                />
                <select
                  value={inviteRole}
                  onChange={(event) => setInviteRole(event.target.value as FarmRole)}
                  aria-label="Member role"
                  disabled={memberSaving}
                >
                  {farmRoleOptions.map((option) => (
                    <option key={option.value} value={option.value}>{option.label}</option>
                  ))}
                </select>
                <GlassButton type="submit" disabled={memberSaving || !inviteEmail.trim()}>
                  <UserPlus size={14} /> Add
                </GlassButton>
              </form>
            )}
            <div className="member-list">
              {membersLoading ? (
                <div className="farms-loading" role="status"><LoaderCircle className="farms-spinner" size={18} /> Loading members…</div>
              ) : members.length ? members.map((member) => (
                <div className="member-row" key={member.id}>
                  <div className="member-info">
                    <strong>{member.full_name} {member.is_owner ? <em className="member-owner-badge">Owner</em> : null}</strong>
                    <small>{member.user_email}</small>
                  </div>
                  {teamFarm.can_manage && !member.is_owner ? (
                    <div className="member-controls">
                      <select
                        className="records-filter"
                        aria-label={`Role for ${member.full_name}`}
                        value={member.role}
                        onChange={(event) => void updateMemberRole(member, event.target.value as FarmRole)}
                        disabled={memberSaving}
                      >
                        {farmRoleOptions.map((option) => (
                          <option key={option.value} value={option.value}>{option.label}</option>
                        ))}
                      </select>
                      <GlassButton
                        variant="icon"
                        aria-label={`Remove ${member.full_name}`}
                        onClick={() => void removeMember(member)}
                        disabled={memberSaving}
                      >
                        <UserMinus size={14} />
                      </GlassButton>
                    </div>
                  ) : (
                    <span className="member-role-label">{member.role.replaceAll("_", " ")}</span>
                  )}
                </div>
              )) : (
                <p className="empty-task">No members found.</p>
              )}
            </div>
            <div className="modal-actions">
              <GlassButton type="button" variant="quiet" onClick={() => setTeamFarm(null)} disabled={memberSaving}>Done</GlassButton>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
