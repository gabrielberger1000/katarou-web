import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import type { SnapshotManifest } from "@exchange/shared";
import { awaitingMe } from "../lib/exchange";
import { loadSnapshot } from "../lib/snapshot";
import { initialLanguages, rankPartners, searchKey, type DirectoryFilters, type ViewerLangs } from "../lib/search";
import { supabase } from "../lib/supabase";
import { touchLastActive } from "../lib/activity";
import { useAuth } from "../auth/AuthProvider";
import { useI18n, type MessageKey } from "../i18n";
import {
  blockUser,
  unblockUser,
  listBlocks,
  listContactRequests,
  respondContactRequest,
  sendContactRequest,
} from "../lib/contacts";
import { acceptRequestErrorKey, sendRequestErrorKey } from "../lib/accountState";
import { DirectoryTools } from "./DirectoryTools";
import { criteria, matchLanguages, matchPartners, savedPartners, type PartnerRow, type Preferences } from "../lib/matches";
import { MatchTools } from "./MatchTools";
import { useSavedPartners } from "./useSavedPartners";
import { PageState } from "../ui/PageState";
import { PageHeading, SignInPrompt } from "../ui/Editorial";
import { loadCreditStatus, type CreditStatus } from "../lib/credits";
import { CreditCount, PackOption } from "../credits/Credits";
import { ProfileCard, type Relation } from "./ProfileCard";
import { countryName } from "../profile/location";
import "./directory.css";

const PAGE_SIZE = 50;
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
  const location = useLocation();
  const state = location.state as { accountDeleted?: boolean; cleanupPending?: boolean } | null;
  if (state?.accountDeleted && state.cleanupPending) {
    return <div className="strip notice" role="status">{t("dir.cleanupPending")}</div>;
  }
  if (loading) return <p className="page-loading" role="status">{t("mg.loading")}</p>;
  const path = location.pathname.toLowerCase().replace(/\/+$/, "");
  const mode = path === "/matches" ? "matches" : path === "/saved" ? "saved" : "directory";
  if (mode === "saved" && !session) {
    return <SignInPrompt title={t("saved.title")} description={t("saved.intro")} />;
  }
  // A change of viewer must discard the whole previous directory (including
  // dialogs, errors and relationships) before rendering even one guest frame.
  return <>
    {state?.accountDeleted && <div className="strip notice" role="status">{t("dir.accountDeleted")}</div>}
    <ViewerDirectory mode={mode} key={session?.user.id ?? "guest"} />
  </>;
}

function ViewerDirectory({ mode }: { mode: "directory" | "matches" | "saved" }) {
  const { t, locale } = useI18n();
  const { session } = useAuth();
  const uid = session?.user.id;
  const matching = mode === "matches";
  const savedPage = mode === "saved";
  const bookmarks = useSavedPartners(!!uid, savedPage);
  const [prefs, setPrefs] = useState<Preferences>({ required: [] });
  const title = t(matching ? "rec.title" : savedPage ? "saved.title" : "dir.title");
  const navigate = useNavigate();
  const location = useLocation();
  const instance = useId();
  const entry = location.state as { directory?: string; partner?: string } | null;
  const expanded = entry?.directory === instance ? entry.partner : undefined;
  const previousRow = useRef<HTMLButtonElement | null>(null);
  const lastScroll = useRef(0);
  const resultsList = useRef<HTMLDivElement>(null);
  const [limit, setLimit] = useState(PAGE_SIZE);
  useLayoutEffect(() => { setLimit(PAGE_SIZE); }, [mode]);
  const [showBlocked, setShowBlocked] = useState(false);
  const [blockError, setBlockError] = useState(false);
  const [hidden, setHidden] = useState(false);
  const [refresh, setRefresh] = useState(0);
  const [manifest, setManifest] = useState<SnapshotManifest | null>(null);
  const [stale, setStale] = useState(false);
  const [viewer, setViewer] = useState<ViewerLangs | null>(null);
  const [paused, setPaused] = useState(false);
  const [credits, setCredits] = useState<CreditStatus | null>(null);
  const [sending, setSending] = useState(false);
  const [requestFailed, setRequestFailed] = useState(false);
  const [reload, setReload] = useState(0);
  const [chosen, setChosen] = useState<DirectoryFilters | null>(null);
  const filters = useMemo(() => chosen ?? initialLanguages(viewer), [chosen, viewer]);
  const [loadFailed, setLoadFailed] = useState(false);
  const [relations, setRelations] = useState<Map<string, Relation> | null>(null);
  const [blocked, setBlocked] = useState<Set<string> | null>(null);
  const [requestIds, setRequestIds] = useState<Map<string, string>>(new Map());
  // Why a request or an accept on that row was refused (TASK-16).
  const [rowErrors, setRowErrors] = useState<Map<string, MessageKey>>(new Map());

  // Members see the members-tier snapshot; everyone else the public tier.
  // The tier choice is a request, not enforcement — storage RLS decides.
  useEffect(() => {
    let live = true;
    const tier = uid ? "members" : "public";
    // A member opening the directory counts as activity (0012; server-throttled).
    if (uid) touchLastActive();
    setLoadFailed(false);
    loadSnapshot(tier)
      .then((r) => {
        if (!live) return;
        if (r.manifest.tier !== tier) throw new Error("Unexpected directory tier");
        setManifest(r.manifest);
        setStale(r.stale);
      })
      .catch(() => { if (live) setLoadFailed(true); });
    return () => { live = false; };
  }, [uid, refresh]);

  // Never offer a new introduction until its price and relationship are known.
  useEffect(() => {
    if (!uid) return;
    let live = true;
    setRequestFailed(false);
    setCredits(null);
    setRelations(null);
    void Promise.all([
      supabase.from("profiles").select("id,native_langs,learning_langs,visibility").eq("id", uid).maybeSingle(),
      supabase.from("partner_settings").select("looking").eq("profile_id", uid).maybeSingle(),
      listContactRequests(), listBlocks(),
    ]).then(async ([profile, settings, requests, blocks]) => {
      if (!live) return;
      if (profile.error || settings.error) throw new Error();
      setViewer(profile.data ?? null);
      setHidden(profile.data?.visibility === "hidden");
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
  }, [uid, reload]);

  function setRowError(userId: string, key: MessageKey | null) {
    setRowErrors((m) => {
      const next = new Map(m);
      if (key) next.set(userId, key);
      else next.delete(userId);
      return next;
    });
  }

  async function requestContact(userId: string) {
    if (sending || !credits || !relations || relations.has(userId) ||
        blocked?.has(userId) || (credits.required && credits.balance <= 0)) return;
    setSending(true);
    setRowError(userId, null);
    let reloadRelations = false;
    try {
      await sendContactRequest(userId, credits.required);
      setRelations((m) => new Map(m).set(userId, "outgoing"));
    } catch (e) {
      const key = sendRequestErrorKey(e);
      setRowError(userId, key);
      if (key === "match.unavailable" || key === "ct.err.alreadySent") {
        reloadRelations = true;
      }
    } finally {
      if (reloadRelations) {
        setCredits(null);
        setReload(n => n + 1);
      } else {
        const status = await loadCreditStatus().catch(() => null);
        setCredits(status);
        if (!status) setRequestFailed(true);
      }
      setSending(false);
    }
  }

  async function respond(userId: string, answer: "accepted" | "declined") {
    const id = requestIds.get(userId);
    if (!id || sending || relations?.get(userId) !== "incoming") return;
    setSending(true);
    setRowError(userId, null);
    try {
      await respondContactRequest(id, answer);
      setRelations((m) => new Map(m).set(userId, answer === "accepted" ? "contact" : "declined"));
    } catch (e) {
      setRowError(userId, answer === "declined" ? "ex.failed" : acceptRequestErrorKey(e));
    } finally {
      setSending(false);
    }
  }

  async function changeBlock(id: string, block: boolean) {
    if (sending || !blocked) return;
    setSending(true);
    setBlockError(false);
    setRowError(id, null);
    try {
      if (block) await blockUser(id);
      else await unblockUser(id);
      const next = new Set(blocked);
      if (block) {
        bookmarks.forget(id);
        next.add(id);
      } else next.delete(id);
      setBlocked(next);
      if (!block) setReload(n => n + 1);
    } catch {
      if (block) setRowError(id, "dir.blockFailed");
      else setBlockError(true);
    } finally {
      setSending(false);
    }
  }

  // The block list must be known before showing names, results or place
  // suggestions. A failed relationship read must not briefly expose them.
  const pool = useMemo(() => !manifest || (uid && !blocked) ? [] :
    manifest.profiles.filter(p => p.id !== uid && !blocked?.has(p.id)), [manifest, uid, blocked]);
  const places = useMemo(() => {
    const countries = new Set<string>();
    const cities = new Map<string, string>();
    for (const p of pool) {
      if (p.country) countries.add(p.country);
      if (p.city) cities.set(searchKey(p.city), p.city);
    }
    // A block or a snapshot refresh can remove the last result for a place.
    if (filters.country) countries.add(filters.country);
    if (filters.city) cities.set(searchKey(filters.city), filters.city);
    const byName = new Intl.Collator(locale).compare;
    return {
      countries: [...countries].sort((a, b) => byName(countryName(a, locale), countryName(b, locale))),
      cities: [...cities.values()].sort(byName),
    };
  }, [pool, locale, filters.city, filters.country]);
  const visible = useMemo<PartnerRow[]>(() => {
    if (savedPage) return savedPartners(pool, viewer, bookmarks.ids ?? []);
    if (matching) return matchPartners(pool, viewer, filters, prefs);
    return rankPartners(pool, viewer, filters, Date.now(), locale);
  }, [pool, viewer, filters, locale, matching, savedPage, prefs, bookmarks.ids]);
  const showReasons = matching && criteria.some(key => prefs[key]);
  const languages = matchLanguages(viewer, filters);
  const needsPair = !languages.learning.size || !languages.native.size;
  // Offer to relax requirements only when that would actually reveal someone.
  const canRelax = matching && !visible.length && prefs.required.length > 0 && pool.some(p =>
    p.native_langs.some(code => languages.learning.has(code)) &&
    p.learning_langs.some(l => languages.native.has(l.code)));

  // A confirmed removal or block closes only the affected profile.
  useEffect(() => {
    if (expanded && (blocked?.has(expanded) || (savedPage && bookmarks.ids && !bookmarks.saved.has(expanded)))) {
      navigate(-1);
    }
  }, [expanded, blocked, savedPage, bookmarks.ids, bookmarks.saved, navigate]);

  function changeFilters(next: DirectoryFilters) {
    setChosen(next);
    resetResults();
  }

  function apply(next: Preferences) {
    setPrefs(next);
    resetResults();
  }

  function resetResults() {
    setLimit(PAGE_SIZE);
    if (expanded) {
      previousRow.current = null;
      navigate(".", { replace: true, state: null });
    }
  }

  function togglePartner(id: string) {
    if (expanded === id) { navigate(-1); return; }
    if (!expanded && typeof window !== "undefined") lastScroll.current = window.scrollY;
    // Keep the chosen profile out of URLs. A new viewer remounts with a
    // different instance, so Back cannot reopen the previous viewer's details.
    navigate(".", { replace: !!expanded, state: { directory: instance, partner: id } });
  }

  useLayoutEffect(() => {
    const list = resultsList.current;
    if (!list) return;
    const mobile = window.matchMedia("(max-width: 800px)").matches;
    if (expanded) {
      const row = list.querySelector<HTMLButtonElement>(".expanded .partner-row");
      previousRow.current = row;
      if (mobile) {
        window.scrollTo(0, 0);
        list.querySelector<HTMLButtonElement>(".partner-mobile button")?.focus({ preventScroll: true });
      } else if (row) {
        const bounds = row.getBoundingClientRect();
        if (bounds.top < 0 || bounds.bottom + 220 > window.innerHeight) row.scrollIntoView({ block: "start" });
      }
    } else if (previousRow.current) {
      if (mobile) window.scrollTo(0, lastScroll.current);
      previousRow.current.focus({ preventScroll: true });
      previousRow.current = null;
    }
  }, [expanded]);

  if (loadFailed) return <PageState title={title} message={t("support.directory")}
    retry={() => setRefresh(n => n + 1)} />;

  const guest = !session;
  const loading = !manifest || (!!uid && !blocked) || (savedPage && !bookmarks.ids);
  const updatedMin = manifest
    ? Math.round((Date.now() - Date.parse(manifest.generated_at)) / 60000)
    : 0;
  const metaLine = manifest
    ? [
        stale
          ? t("dir.metaUpdatedOffline", { min: updatedMin })
          : updatedMin < 1
            ? t("dir.metaUpdatedNow")
            : t("dir.metaUpdated", { min: updatedMin }),
        ...(savedPage ? [] : [t("dir.metaDevice")]),
      ].join(" · ")
    : "…";

  const currentPage = visible.slice(0, limit);
  const hasFilters = Object.values(filters).some(Boolean);
  const hasRefinements = Object.entries(filters).some(([key, value]) =>
    key !== "theySpeak" && key !== "theyWant" && value);
  const sameLanguage = filters.theySpeak && filters.theySpeak === filters.theyWant;
  const blockedProfiles = blocked?.size && manifest ? manifest.profiles.filter(p => blocked.has(p.id)) : [];

  return (
    <div className="directory">
      {stale && <div className="strip offline">{t("dir.offlineBanner", { min: updatedMin })}</div>}
      {session && relations && !viewer && !loading && (
        <div className="strip notice">
          {t("dir.createProfile.pre")}
          <Link to="/me">{t("dir.createProfile.link")}</Link>
          {t("dir.createProfile.post")}
        </div>
      )}

      {savedPage ? <PageHeading title={title} description={t("saved.intro")} />
        : matching ? <MatchTools filters={filters} change={changeFilters} count={loading ? null : visible.length}
          members={!guest} hasProfile={!!viewer} prefs={prefs} apply={apply} />
        : <DirectoryTools filters={filters} change={changeFilters} count={loading ? null : visible.length}
          members={!guest} hasProfile={!!viewer} {...places} />}
      {bookmarks.failed && <div className="strip notice" role="alert">
        {t("saved.failed")} <button className="link-inline" onClick={() => bookmarks.refresh()}>{t("dir.retry")}</button>
      </div>}
      {paused && <div className="strip notice">{t("match.paused")} <Link to="/me">{t("match.manage")}</Link></div>}
      {requestFailed && <div className="strip notice" role="alert">
        {t("match.loadError")} <button className="link-inline" onClick={() => setReload(n => n + 1)}>{t("match.again")}</button>
      </div>}
      {credits?.required && <CreditCount status={credits} updating={sending} />}
      {!currentPage.some(row => row.profile.id === expanded) && <PackOption status={credits} />}

      {loading && (requestFailed || (savedPage && bookmarks.failed)) ? null : loading ? (
        <div className="list-card" role="status" aria-label={t("mg.loading")}>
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
      ) : !visible.length && savedPage ? (
        <div className="empty-card" role="status">
          <span className="et">{t("saved.empty")}</span>
          <span className="eb">{t("saved.hint")}</span>
          <Link to="/" className="btn-quiet">{t("nav.directory")}</Link>
        </div>
      ) : !visible.length && matching ? (
        <div className="empty-card" role="status">
          <span className="et">{t(sameLanguage ? "dir.same" : needsPair ? "rec.choose"
            : canRelax ? "rec.noResults" : "rec.noPair")}</span>
          {sameLanguage && <span className="eb">{t("dir.different")}</span>}
          {canRelax &&
            <button className="btn-quiet" onClick={() => apply({ ...prefs, required: [] })}>{t("rec.relax")}</button>}
          <Link to="/" className="link-inline">{t("nav.directory")}</Link>
        </div>
      ) : visible.length === 0 ? (
        <div className="empty-card" role="status">
          <span className="et">{t(sameLanguage ? "dir.same" : hasFilters ? "dir.emptyTitle" : "dir.none")}</span>
          {hasFilters && <>
            <span className="eb">{t(sameLanguage ? "dir.different" : hasRefinements ? "dir.emptyBody" : "dir.noPair")}</span>
            <button className="btn-quiet" onClick={() => changeFilters(hasRefinements && !sameLanguage
              ? { theySpeak: filters.theySpeak, theyWant: filters.theyWant } : {})}>
              {t(hasRefinements && !sameLanguage ? "dir.clearFilters" : "dir.all")}
            </button>
          </>}
        </div>
      ) : (
        <div ref={resultsList} className={"partner-list" + (guest ? " guest" : "") + (showReasons ? " with-reasons" : "")}>
          <div className="partner-legend" aria-hidden="true">
            <span>{t("dir.partner")}</span><span>{t("pr.speaks")}</span><span>{t("pr.learning")}</span>
            {showReasons ? <span>{t("rec.why")}</span> : !guest && <span>{t("dir.practice")}</span>}
          </div>
          {currentPage.map(r => (
            <ProfileCard
              key={r.profile.id}
              ranked={r}
              prefs={showReasons ? prefs : undefined}
              backLabel={t(`nav.${mode}`)}
              saved={bookmarks.saved.has(r.profile.id)}
              saveDisabled={!bookmarks.ids || !!bookmarks.pending || sending}
              saveFailed={bookmarks.writeError === r.profile.id}
              onSave={bookmarks.toggle}
              guest={guest}
              needsProfile={!!relations && !viewer}
              hidden={hidden}
              expanded={expanded === r.profile.id}
              toggle={() => togglePartner(r.profile.id)}
              relation={viewer && relations ? (relations.get(r.profile.id) ?? "none") : undefined}
              credits={credits}
              sending={sending || (!!uid && !relations)}
              actionError={rowErrors.get(r.profile.id)}
              onRequest={requestContact}
              onRespond={respond}
              onBlock={id => void changeBlock(id, true)}
            />
          ))}
          {limit < visible.length && <button className="btn-quiet partners-more" onClick={() => setLimit(n => n + PAGE_SIZE)}>
            {t("dir.more")}
          </button>}
        </div>
      )}
      {manifest && <p className="dir-meta">{metaLine}</p>}
      {blockedProfiles.length > 0 && <div className="directory-blocked">
        <button type="button" className="link-inline" aria-expanded={showBlocked}
          onClick={() => setShowBlocked(!showBlocked)}>{t("dir.blocked")}</button>
        {showBlocked && blockedProfiles.map(p => <div className="directory-actions" key={p.id}>
          <span dir="auto">{p.display_name} @{p.handle}</span>
          <button className="btn-quiet sm" disabled={sending} onClick={() => changeBlock(p.id, false)}>{t("mg.unblock")}</button>
        </div>)}
        {blockError && <p className="row-err" role="alert">{t("dir.blockFailed")}</p>}
      </div>}
    </div>
  );
}
