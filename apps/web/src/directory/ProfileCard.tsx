import { useState } from "react";
import { Link } from "react-router-dom";
import { languageAutonym, type Exchange } from "@exchange/shared";
import { ProposalEditor } from "../exchange/ProposalEditor";
import { languagePairs } from "../lib/exchange";
import type { RankedProfile, ViewerLangs } from "../lib/search";
import { useI18n, type MessageKey } from "../i18n";
import { ReportDialog } from "../report/ReportDialog";
import { CreditCount } from "../credits/Credits";
import type { CreditStatus } from "../lib/credits";

/** Relationship between the signed-in viewer and this profile. */
export type Relation = "none" | "outgoing" | "incoming" | "contact" | "closed" | "review" | "exchangeClosed";

/**
 * One directory row (per the design prototype). Signature element: the
 * reciprocity split-chip — their language (coral) ⇄ yours (amber), autonyms,
 * never translated. The public snapshot omits detailed practice
 * preferences. Members see shared times in their own profile time zone.
 *
 * Signed-in viewers also get a ⋯ menu with "Report profile" (TASK-6; no
 * prototype screen, so it reuses the thread header's menu).
 */
export function ProfileCard({
  ranked, viewer, credits, sending,
  guest,
  relation,
  canReport,
  onRequest,
  onAccept,
  actionError,
}: {
  ranked: RankedProfile;
  viewer: ViewerLangs | null;
  credits: CreditStatus | null;
  sending: boolean;
  guest: boolean;
  /** undefined = viewer has no profile yet: no contact actions */
  relation?: Relation;
  /** Signed in, and not the viewer's own profile. */
  canReport?: boolean;
  onRequest?: (userId: string, proposal?: Exchange) => void;
  onAccept?: (userId: string) => void;
  /** Why the last request or accept on this row was refused (TASK-16). */
  actionError?: MessageKey;
}) {
  const { t, locale } = useI18n();
  const { profile: p, pair, windows } = ranked;
  const [editing, setEditing] = useState(false);
  const zone = viewer?.timezone;
  const canPropose = viewer && relation === "none" && languagePairs(ranked, viewer).length > 0;
  const disabled = sending || !credits || (credits.required && credits.balance <= 0) || actionError === "match.unavailable";
  const pref = p.practice;
  const summary = pref && [
    ...pref.formats.map(f => t(`practice.${f}`)),
    pref.frequency !== "any" && t(`practice.${pref.frequency}`),
    pref.duration > 0 && t("practice.minutes", { n: pref.duration }),
  ].filter(Boolean).join(" · ");
  const clock = zone && windows?.length ? new Intl.DateTimeFormat(locale, {
    timeZone: zone, weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit",
  }) : null;
  const [menuOpen, setMenuOpen] = useState(false);
  const [reporting, setReporting] = useState(false);

  const loc = [p.country, p.timezone].filter(Boolean).join(" · ");
  const handle = `@${p.handle}`;

  return (
    <article className="person">
      <div className="head">
        <span className="name">{p.display_name}</span>
        <span className="handle">{handle}</span>
        {p.activity && <span className="recent">{t(`match.${p.activity}`)}</span>}
        {loc && <span className="loc">{loc}</span>}
      </div>
      {p.bio && <p className="bio">{p.bio}</p>}
      {summary && <div className="practice-summary">{summary}</div>}
      {windows && zone && (clock ? (
        <div className="shared-hours">
          <strong>{t("match.shared", { zone })}</strong>
          {windows.slice(0, 3).map(w => <span key={w.start}>{clock.formatRange(w.start, w.end)}</span>)}
        </div>
      ) : <div className="practice-summary">{t("match.noOverlap")}</div>)}
      <div className="chips">
        {pair && (
          <span className="pair-chip" title={t("dir.mutual")}>
            <span className="they">{languageAutonym(pair.they)}</span>
            <span className="swap" aria-hidden="true">
              ⇄
            </span>
            <span className="you">{languageAutonym(pair.you)}</span>
          </span>
        )}
        {p.native_langs.map((c) => (
          <span className="chip-speaks" key={`s-${c}`}>
            {t("card.speaks", { lang: languageAutonym(c) })}
          </span>
        ))}
        {p.learning_langs.map((l) => (
          <span className="chip-learn" key={`l-${l.code}`}>
            {t("card.learning", { lang: languageAutonym(l.code) })}
            <span className="cefr">{l.level}</span>
          </span>
        ))}
        {guest ? (
          <span className="action">
            <Link to="/signin" className="btn-quiet sm">
              {t("dir.requestContact")}
            </Link>
          </span>
        ) : relation ? (
          <span className="action">
            {relation === "contact" && (
              <Link to={`/messages/${p.id}`} className="btn-quiet sm">
                {t("card.message")}
              </Link>
            )}
            {relation === "review" && <Link className="btn-primary sm" to="/messages/requests">
              {t("ex.review")}
            </Link>}
            {relation === "incoming" && (
              <button className="btn-primary sm" disabled={sending} onClick={() => onAccept?.(p.id)}>
                {t("card.acceptRequest")}
              </button>
            )}
            {relation === "outgoing" && (
              <button className="btn-quiet sm" disabled>
                {t("card.requested")}
              </button>
            )}
            {relation === "closed" && <span className="recent">{t("match.closed")}</span>}
            {relation === "exchangeClosed" && <span className="recent">{t("ex.closed")}</span>}
            {relation === "none" && credits && <>
              {credits.required && <CreditCount status={credits} updating={sending} />}
              {canPropose ? (
                <button className="btn-quiet sm" aria-expanded={editing}
                  onClick={() => setEditing(!editing)} disabled={editing ? sending : disabled}>
                  {t("ex.propose")}{credits.required && t("ex.paid")}
                </button>
              ) : (
                <button className="btn-quiet sm" onClick={() => onRequest?.(p.id)} disabled={disabled}>
                  {t(credits.required ? "match.cost" : "dir.requestContact")}
                </button>
              )}
            </>}
          </span>
        ) : null}
        {canReport && (
          <span className="menu-wrap">
            <button
              className="menu-btn sm"
              aria-label="menu"
              aria-expanded={menuOpen}
              onClick={() => setMenuOpen((o) => !o)}
            >
              ⋯
            </button>
            {menuOpen && (
              <div className="menu-pop">
                <button
                  onClick={() => {
                    setMenuOpen(false);
                    setReporting(true);
                  }}
                >
                  {t("rp.menuProfile")}
                </button>
              </div>
            )}
          </span>
        )}
      </div>
      {editing && canPropose && viewer && credits && (
        <ProposalEditor ranked={ranked} viewer={viewer} paid={credits.required} busy={sending} sendDisabled={disabled}
          onSend={proposal => onRequest?.(p.id, proposal)} close={() => setEditing(false)} />
      )}
      {actionError && (
        <p className="row-err" role="alert">
          {t(actionError)}
        </p>
      )}

      {reporting && (
        <ReportDialog
          target={{ kind: "profile", userId: p.id, name: p.display_name }}
          onClose={() => setReporting(false)}
        />
      )}
    </article>
  );
}
