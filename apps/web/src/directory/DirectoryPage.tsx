import { useEffect, useMemo, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import {
  CEFR_LEVELS,
  LANGUAGES,
  languageName,
  type CefrLevel,
  type Exchange,
  type SnapshotManifest,
} from "@exchange/shared";
import { awaitingMe } from "../lib/exchange";
import { loadSnapshot } from "../lib/snapshot";
import { rankPartners, type DirectoryFilters, type ViewerLangs } from "../lib/search";
import { supabase } from "../lib/supabase";
import { touchLastActive } from "../lib/activity";
import { useAuth } from "../auth/AuthProvider";
import { useI18n, type MessageKey } from "../i18n";
import {
  listBlocks,
  listContactRequests,
  respondContactRequest,
  sendContactRequest,
} from "../lib/contacts";
import { acceptRequestErrorKey, sendRequestErrorKey } from "../lib/accountState";
import { PracticeFilters } from "./PracticeFilters";
import { loadCreditStatus, type CreditStatus } from "../lib/credits";
import { BuyPack, CreditCount } from "../credits/Credits";
import { ProfileCard, type Relation } from "./ProfileCard";

const SKELETONS = [
  { a: 116, b: "78%" },
  { a: 138, b: "64%" },
  { a: 102, b: "82%" },
  { a: 124, b: "58%" },
  { a: 110, b: "72%" },
];

export function DirectoryPage() {
  const { session, loading } = useAuth();
  const { t } = useI18n();
  const state = useLocation().state as { accountDeleted?: boolean; cleanupPending?: boolean } | null;
  if (state?.accountDeleted && state.cleanupPending) {
    return <div className="strip notice" role="status">{t("dir.cleanupPending")}</div>;
  }
  if (loading) return null;
  // A change of viewer must discard the whole previous directory (including
  // dialogs, errors and relationships) before rendering even one guest frame.
  return <>
    {state?.accountDeleted && <div className="strip notice" role="status">{t("dir.accountDeleted")}</div>}
    <ViewerDirectory key={session?.user.id ?? "guest"} />
  </>;
}

function ViewerDirectory() {
  const { t, locale } = useI18n();
  const { session } = useAuth();
  const [manifest, setManifest] = useState<SnapshotManifest | null>(null);
  const [stale, setStale] = useState(false);
  const [viewer, setViewer] = useState<ViewerLangs | null>(null);
  const [paused, setPaused] = useState(false);
  const [credits, setCredits] = useState<CreditStatus | null>(null);
  const [sending, setSending] = useState(false);
  const [requestFailed, setRequestFailed] = useState(false);
  const [reload, setReload] = useState(0);
  const [filters, setFilters] = useState<DirectoryFilters>({});
  const [error, setError] = useState<string | null>(null);
  const [relations, setRelations] = useState<Map<string, Relation> | null>(null);
  const [blocked, setBlocked] = useState<Set<string>>(new Set());
  const [requestIds, setRequestIds] = useState<Map<string, string>>(new Map());
  // Why a request or an accept on that row was refused (TASK-16).
  const [rowErrors, setRowErrors] = useState<Map<string, MessageKey>>(new Map());

  // Members see the members-tier snapshot; everyone else the public tier.
  // The tier choice is a request, not enforcement — storage RLS decides.
  useEffect(() => {
    let live = true;
    const tier = session ? "members" : "public";
    // A member opening the directory counts as activity (0012; server-throttled).
    if (session) touchLastActive();
    loadSnapshot(tier)
      .then((r) => {
        if (!live) return;
        if (r.manifest.tier !== tier) throw new Error("Unexpected directory tier");
        setError(null);
        setManifest(r.manifest);
        setStale(r.stale);
      })
      .catch((e) => { if (live) setError(String(e.message ?? e)); });
    return () => { live = false; };
  }, [session]);

  // Never offer a new introduction until its price and relationship are known.
  useEffect(() => {
    if (!session) return;
    let live = true;
    const uid = session.user.id;
    setRequestFailed(false);
    setCredits(null);
    setRelations(null);
    void Promise.all([
      supabase.from("profiles").select("id,native_langs,learning_langs,timezone,visibility").eq("id", uid).maybeSingle(),
      supabase.from("partner_settings").select("practice,looking").eq("profile_id", uid).maybeSingle(),
      listContactRequests(), listBlocks(),
    ]).then(async ([profile, settings, requests, blocks]) => {
      if (!live) return;
      if (profile.error || settings.error) throw new Error();
      setViewer(profile.data ? { ...profile.data, practice: settings.data?.practice } : null);
      setPaused(settings.data?.looking === false || profile.data?.visibility === "hidden");
      setBlocked(blocks);
      const map = new Map<string, Relation>();
      const ids = new Map<string, string>();
      for (const r of requests) {
        const other = r.from_user === uid ? r.to_user : r.from_user;
        if (r.status === "accepted") map.set(other, "contact");
        else if (r.status === "pending" && map.get(other) !== "contact") {
          map.set(other, awaitingMe(r, uid) ? (r.proposal ? "review" : "incoming") : "outgoing");
          ids.set(other, r.id);
        } else if (r.status === "declined" && !map.has(other)) {
          // A declined exchange closes both directions (0033). Plain requests
          // keep the original one-request-per-sender rule.
          if (r.proposal) map.set(other, "exchangeClosed");
          else if (r.from_user === uid) map.set(other, "closed");
        }
      }
      setRelations(map);
      setRequestIds(ids);
      if (profile.data) {
        const status = await loadCreditStatus();
        if (!live) return;
        setCredits(status);
        if (!status) setRequestFailed(true);
      }
    }).catch(() => { if (live) setRequestFailed(true); });
    return () => { live = false; };
  }, [session, reload]);

  function setRowError(userId: string, key: MessageKey | null) {
    setRowErrors((m) => {
      const next = new Map(m);
      if (key) next.set(userId, key);
      else next.delete(userId);
      return next;
    });
  }

  async function requestContact(userId: string, proposal?: Exchange) {
    if (sending || !credits) return;
    setSending(true);
    setRowError(userId, null);
    try {
      if (proposal) await sendContactRequest(userId, credits.required, proposal);
      else await sendContactRequest(userId, credits.required);
      setRelations((m) => new Map(m).set(userId, "outgoing"));
    } catch (e) {
      const key = sendRequestErrorKey(e);
      setRowError(userId, key);
      if (key === "match.unavailable" || key === "ct.err.alreadySent") {
        setReload(n => n + 1);
      }
    } finally {
      const status = await loadCreditStatus().catch(() => null);
      setCredits(status);
      if (!status) setRequestFailed(true);
      setSending(false);
    }
  }

  async function acceptRequest(userId: string) {
    const id = requestIds.get(userId);
    if (!id || sending) return;
    setSending(true);
    setRowError(userId, null);
    try {
      await respondContactRequest(id, "accepted");
      setRelations((m) => new Map(m).set(userId, "contact"));
    } catch (e) {
      setRowError(userId, acceptRequestErrorKey(e));
    } finally {
      setSending(false);
    }
  }

  const results = useMemo(
    () => (manifest ? rankPartners(manifest.profiles, viewer, filters) : []),
    [manifest, viewer, filters],
  );

  if (error)
    return (
      <div className="dir-pad">
        <div className="empty-card">
          <span className="eb">{t("dir.loadError", { error })}</span>
        </div>
      </div>
    );

  const guest = !session;
  const loading = !manifest;
  const updatedMin = manifest
    ? Math.round((Date.now() - Date.parse(manifest.generated_at)) / 60000)
    : 0;
  const visible = results.filter((r) => !blocked.has(r.profile.id));
  // Mutual matches are against the viewer's own languages, so the toggle
  // exists only once there is a viewer (signed in, with a profile).
  const mutualOnly = !!viewer && !!filters.mutualOnly;

  const metaLine = manifest
    ? [
        mutualOnly
          ? t("dir.metaMutual", { count: visible.length })
          : t("dir.metaProfiles", { count: visible.length }),
        stale
          ? t("dir.metaUpdatedOffline", { min: updatedMin })
          : updatedMin < 1
            ? t("dir.metaUpdatedNow")
            : t("dir.metaUpdated", { min: updatedMin }),
        t("dir.metaDevice"),
      ].join(" · ")
    : "…";

  const hasFilters = Object.values(filters).some(Boolean);

  return (
    <div style={{ flex: 1, display: "flex", flexDirection: "column" }}>
      {stale && <div className="strip offline">{t("dir.offlineBanner", { min: updatedMin })}</div>}
      {session && relations && !viewer && !loading && (
        <div className="strip notice">
          {t("dir.createProfile.pre")}
          <Link to="/me">{t("dir.createProfile.link")}</Link>
          {t("dir.createProfile.post")}
        </div>
      )}

      <div className="dir-pad">
        <div className="filters">
          <label className="field">
            <span className="lab">{t("dir.filterSpeak")}</span>
            <span className="sel h38">
              <select
                value={filters.theySpeak ?? ""}
                onChange={(e) => setFilters({ ...filters, theySpeak: e.target.value || undefined })}
              >
                <option value="">{t("dir.filterAny")}</option>
                {LANGUAGES.map((l) => (
                  <option key={l.code} value={l.code}>
                    {languageName(l.code, locale)}
                  </option>
                ))}
              </select>
            </span>
          </label>
          <label className="field">
            <span className="lab">{t("dir.filterLearn")}</span>
            <span className="sel h38">
              <select
                value={filters.theyWant ?? ""}
                onChange={(e) => setFilters({ ...filters, theyWant: e.target.value || undefined })}
              >
                <option value="">{t("dir.filterAny")}</option>
                {LANGUAGES.map((l) => (
                  <option key={l.code} value={l.code}>
                    {languageName(l.code, locale)}
                  </option>
                ))}
              </select>
            </span>
          </label>
          <label className="field">
            <span className="lab">{t("dir.filterLevel")}</span>
            <span className="sel h38 mono">
              <select
                value={filters.minLevel ?? ""}
                onChange={(e) =>
                  setFilters({ ...filters, minLevel: (e.target.value || undefined) as CefrLevel })
                }
              >
                <option value="">—</option>
                {CEFR_LEVELS.map((l) => (
                  <option key={l} value={l}>
                    {l}+
                  </option>
                ))}
              </select>
            </span>
          </label>
          <label className="field grow">
            <span className="lab">{t("dir.filterSearch")}</span>
            <input
              type="text"
              className="input"
              placeholder={t("dir.searchPlaceholder")}
              value={filters.text ?? ""}
              onChange={(e) => setFilters({ ...filters, text: e.target.value || undefined })}
            />
          </label>
          {viewer && (
            <button
              type="button"
              className={`toggle${mutualOnly ? " on" : ""}`}
              onClick={() => setFilters({ ...filters, mutualOnly: !mutualOnly })}
              aria-pressed={mutualOnly}
            >
              <span className="track">
                <span className="knob" />
              </span>
              <span className="tlabel">{t("dir.mutualOnly")}</span>
            </button>
          )}
        </div>

        <PracticeFilters filters={filters} change={setFilters} members={!guest}
          hasHours={!!viewer?.practice?.slots.length && !!viewer.timezone} />
        {paused && <div className="strip notice">{t("match.paused")} <Link to="/me">{t("match.manage")}</Link></div>}
        {requestFailed && <div className="strip notice" role="alert">
          {t("match.loadError")} <button className="link-inline" onClick={() => setReload(n => n + 1)}>{t("match.again")}</button>
        </div>}
        <div className="dir-meta">
          <span>{metaLine}</span>
          {credits?.required && <CreditCount status={credits} updating={sending} />}
        </div>
        {credits?.required && credits.balance <= 0 && <BuyPack />}

        {loading ? (
          <div className="list-card">
            {SKELETONS.map((s, i) => (
              <div className="skel-row" key={i}>
                <div style={{ display: "flex", gap: 10 }}>
                  <span className="skel" style={{ width: s.a }} />
                  <span className="skel soft" style={{ width: 72 }} />
                </div>
                <span className="skel soft h12" style={{ width: s.b }} />
                <div style={{ display: "flex", gap: 8 }}>
                  <span className="skel h24" style={{ width: 104 }} />
                  <span className="skel soft h24" style={{ width: 128 }} />
                </div>
              </div>
            ))}
          </div>
        ) : visible.length === 0 ? (
          <div className="empty-card">
            <span className="et">{t("dir.emptyTitle")}</span>
            <span className="eb">{t("dir.emptyBody")}</span>
            {hasFilters && (
              <button className="btn-quiet" style={{ marginTop: 10 }} onClick={() => setFilters({})}>
                {t("dir.clearFilters")}
              </button>
            )}
          </div>
        ) : (
          <div className="list-card">
            {visible.map((r) => (
              <ProfileCard
                key={r.profile.id}
                ranked={r}
                guest={guest}
                relation={viewer && relations ? (relations.get(r.profile.id) ?? "none") : undefined}
                viewer={viewer}
                credits={credits}
                sending={sending}
                canReport={!!session && r.profile.id !== session.user.id}
                actionError={rowErrors.get(r.profile.id)}
                onRequest={(id, proposal) => void requestContact(id, proposal)}
                onAccept={(id) => void acceptRequest(id)}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
