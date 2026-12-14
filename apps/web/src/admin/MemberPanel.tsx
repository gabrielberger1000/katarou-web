import { useState } from "react";
import { AUDIT_NOTE_MAX, TRIAGE_REJECT_REASONS, type TriageReason } from "@exchange/shared";
import type { MessageKey } from "../i18n";
import { useI18n } from "../i18n";
import {
  AdminActionError,
  dismissReport,
  releaseIdentity,
  setHidden,
  setPaused,
  setReview,
  type AdminMember,
  type AdminReport,
  type BanResult,
  type DeletedIdentity,
} from "../lib/admin";
import { BanDialog } from "./BanDialog";
import { ReportView } from "./ReportView";
import { formatWhen } from "./format";

/**
 * One member (or deleted account) with what the admin needs to decide:
 * their profile text and note to moderators, why they are here, the reports
 * about them, and the actions. Each action is a database function that writes
 * its own audit row; the optional note goes into that row.
 */
export function MemberPanel({
  id,
  member,
  deleted,
  reports,
  people,
  showStatus,
  onChanged,
  onOpenRecord,
  onNotice,
  reportsTitle,
  bannedAt,
}: {
  id: string;
  member: AdminMember | null;
  deleted: DeletedIdentity | null;
  reports: AdminReport[];
  people: Map<string, AdminMember>;
  showStatus: boolean;
  onChanged: () => Promise<void> | void;
  onOpenRecord?: () => void;
  /** Shown by the parent, since a ban usually takes this card off the page. */
  onNotice: (key: MessageKey) => void;
  /** A heading over the reports, shown even when there are none. */
  reportsTitle?: string;
  /** When the latest ban of this account was recorded, if the caller knows. */
  bannedAt?: string | null;
}) {
  const { t, locale } = useI18n();
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [banOpen, setBanOpen] = useState(false);

  async function run(action: () => Promise<unknown>) {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await action();
      setNote("");
      await onChanged();
    } catch (e) {
      setError(e instanceof AdminActionError ? e.code : "failed");
    } finally {
      setBusy(false);
    }
  }

  function banned(result: BanResult) {
    setBanOpen(false);
    if (!result.deleted) onNotice("adm.banDeleteFailed");
    else if (!result.identityBanned) onNotice("adm.banNoHash");
    void onChanged();
  }

  const why = (reason: TriageReason | null) => t(`adm.why.${reason ?? "none"}` as MessageKey);
  const who = member ? `@${member.handle}` : id.slice(0, 8);

  const badges: Array<[string, string]> = [];
  const open = reports.filter((r) => r.status === "open").length;
  // A ban deletes the account, so a deleted account with a ban on file is done.
  const canBan = member !== null || !bannedAt;
  const hasActions = member !== null || canBan || open > 0;
  if (open > 0) badges.push(["reports", t("adm.badgeReports", { n: open })]);
  if (member) {
    if (member.reviewStatus === "flagged") badges.push(["review", t("adm.badgeFlagged", { reason: why(member.reviewReason) })]);
    if (member.reviewStatus === "rejected")
      badges.push(["review", t("adm.badgeRejected", { reason: why(member.reviewReason) })]);
    if (member.reviewStatus === "pending") badges.push(["quiet", t("adm.badgePending")]);
    if (member.hidden) badges.push(["hold", member.autoHidden ? t("adm.badgeAutoHidden") : t("adm.badgeHidden")]);
    if (member.paused) badges.push(["hold", member.autoPaused ? t("adm.badgeAutoPaused") : t("adm.badgePaused")]);
  }

  return (
    <article className="adm-card">
      <header className="adm-head">
        <div className="adm-who">
          {member ? (
            <>
              <span className="mono adm-handle">@{member.handle}</span>
              <span className="adm-name">{member.displayName}</span>
            </>
          ) : (
            <span className="adm-name">{t("adm.deletedAccount")}</span>
          )}
          <span className="mono adm-id">{id}</span>
        </div>
        <div className="adm-badges">
          {badges.map(([kind, label]) => (
            <span key={label} className={`adm-badge ${kind}`}>
              {label}
            </span>
          ))}
        </div>
      </header>

      {member ? (
        <>
          <p className="adm-meta">
            {t("adm.joined", { date: formatWhen(member.accountCreatedAt, locale) })} ·{" "}
            {t("adm.lastActive", { date: formatWhen(member.lastActiveAt, locale) })} ·{" "}
            {t(`adm.vis.${member.visibility}` as MessageKey)}
          </p>
          <dl className="adm-text">
            <dt>{t("adm.displayName")}</dt>
            <dd>{member.displayName}</dd>
            <dt>{t("adm.bio")}</dt>
            <dd>{member.bio || <span className="muted">{t("adm.empty")}</span>}</dd>
            <dt>{t("adm.intakeNote")}</dt>
            <dd>{member.intakeNote || <span className="muted">{t("adm.empty")}</span>}</dd>
          </dl>
        </>
      ) : (
        <p className="adm-meta">
          {bannedAt
            ? t("adm.bannedOn", { date: formatWhen(bannedAt, locale) })
            : deleted
              ? t(`adm.deletedKept.${deleted.reason}`, { date: formatWhen(deleted.deletedAt, locale) })
              : t("adm.deletedNoHash")}
        </p>
      )}

      {(reports.length > 0 || reportsTitle) && (
        <div className="adm-reports">
          {reportsTitle && <h4 className="adm-sub">{reportsTitle}</h4>}
          {reports.length === 0 && <p className="muted">{t("adm.none")}</p>}
          {reports.map((r) => (
            <ReportView
              key={r.id}
              report={r}
              people={people}
              showStatus={showStatus}
              busy={busy}
              onDismiss={() => void run(() => dismissReport(r.id, note))}
            />
          ))}
        </div>
      )}

      {hasActions && (
        <label className="field mt16">
          <span className="lab">{t("adm.noteLabel")}</span>
          <input
            className="input"
            maxLength={AUDIT_NOTE_MAX}
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
        </label>
      )}

      <div className="adm-actions">
        {member && member.reviewStatus !== "approved" && (
          <button
            type="button"
            className="btn-quiet sm34"
            disabled={busy}
            onClick={() => void run(() => setReview(member, "approved", null, note))}
          >
            {t("adm.approve")}
          </button>
        )}
        {member && (member.reviewStatus !== "rejected" || member.needsReview) && (
          <span className="sel">
            <select
              aria-label={t("adm.rejectAs")}
              disabled={busy}
              value=""
              onChange={(e) => {
                const reason = e.target.value as TriageReason;
                if (reason) void run(() => setReview(member, "rejected", reason, note));
              }}
            >
              <option value="">{t("adm.rejectAs")}</option>
              {TRIAGE_REJECT_REASONS.map((r) => (
                <option key={r} value={r}>
                  {why(r)}
                </option>
              ))}
            </select>
          </span>
        )}
        {member &&
          (member.hidden ? (
            <>
              {member.autoHidden && (
                <button
                  type="button"
                  className="btn-quiet sm34"
                  disabled={busy}
                  onClick={() => void run(() => setHidden(member.id, true, note))}
                >
                  {t("adm.keepHidden")}
                </button>
              )}
              <button
                type="button"
                className="btn-quiet sm34"
                disabled={busy}
                onClick={() => void run(() => setHidden(member.id, false, note))}
              >
                {t("adm.unhide")}
              </button>
            </>
          ) : (
            <button
              type="button"
              className="btn-quiet sm34"
              disabled={busy}
              onClick={() => void run(() => setHidden(member.id, true, note))}
            >
              {t("adm.hide")}
            </button>
          ))}
        {member &&
          (member.paused ? (
            <>
              {member.autoPaused && (
                <button
                  type="button"
                  className="btn-quiet sm34"
                  disabled={busy}
                  onClick={() => void run(() => setPaused(member.id, true, note))}
                >
                  {t("adm.keepPaused")}
                </button>
              )}
              <button
                type="button"
                className="btn-quiet sm34"
                disabled={busy}
                onClick={() => void run(() => setPaused(member.id, false, note))}
              >
                {t("adm.unpause")}
              </button>
            </>
          ) : (
            <button
              type="button"
              className="btn-quiet sm34"
              disabled={busy}
              onClick={() => void run(() => setPaused(member.id, true, note))}
            >
              {t("adm.pause")}
            </button>
          ))}
        {canBan && (
          <button type="button" className="btn-quiet sm34 danger" disabled={busy} onClick={() => setBanOpen(true)}>
            {t("adm.ban")}
          </button>
        )}
        {member === null && deleted && (
          <button
            type="button"
            className="btn-quiet sm34"
            disabled={busy}
            onClick={() => void run(() => releaseIdentity(id, note))}
          >
            {t("adm.release")}
          </button>
        )}
        {onOpenRecord && (
          <button type="button" className="adm-link" onClick={onOpenRecord}>
            {t("adm.record")}
          </button>
        )}
      </div>

      {error && (
        <p className="field-err mt16" role="alert">
          {t(`adm.err.${error}` as MessageKey)}
        </p>
      )}
      {banOpen && <BanDialog memberId={id} who={who} onClose={() => setBanOpen(false)} onBanned={banned} />}
    </article>
  );
}
