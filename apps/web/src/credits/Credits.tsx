import { useEffect, useRef, useState } from "react";
import { useI18n, type MessageKey } from "../i18n";
import { REQUEST_PACK } from "../legal/legal";
import { loadCreditStatus, loadPackBlocker, loadPurchaseStatus, startCheckout, type PurchaseStatus } from "../lib/credits";
import {
  ARRIVAL_POLL_MS,
  ARRIVAL_POLL_TRIES,
  balanceCopy,
  blockerKey,
  checkoutErrorKey,
  offerPack,
  shownBalance,
  type CheckoutReturn,
  type CreditStatus,
} from "../lib/creditsView";

// Request-credit pieces (TASK-10). Each draws nothing unless the database says
// credits are required (get_request_credit_status / request_pack_blocker), so
// while require_request_credits is off no counter or button appears anywhere.

/** The member's own credit status; null until read, or if it can't be. */
function useCreditStatus(enabled: boolean): CreditStatus | null {
  const [status, setStatus] = useState<CreditStatus | null>(null);
  useEffect(() => {
    let live = true;
    if (enabled) void loadCreditStatus().catch(() => null).then((s) => { if (live) setStatus(s); });
    return () => { live = false; };
  }, [enabled]);
  return status;
}

/** "18 requests left", in mono; nothing while credits are off. */
export function CreditCount({ status, updating }: { status: CreditStatus | null; updating?: boolean }) {
  const { t } = useI18n();
  const n = shownBalance(status);
  if (n === null) return null;
  if (updating) return <span className="credit-count">{t("cr.updating")}</span>;
  const copy = balanceCopy(n);
  return <span className="credit-count">{t(copy.key, copy.params)}</span>;
}

/**
 * The one-time pack: a button that opens Stripe Checkout, with the words that
 * it never renews and (unless the copy beside it already says so) that
 * accepting and chatting stay free. The database decides whether the member
 * may buy; a hidden or paused account gets the reason instead of a button.
 */
export function BuyPack({ sayFree = true }: { sayFree?: boolean }) {
  const { t, locale } = useI18n();
  // undefined: not read yet. null: may buy. A string: request_pack_blocker's code.
  const [blocker, setBlocker] = useState<string | null | undefined>(undefined);
  const pending = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<MessageKey | null>(null);

  useEffect(() => {
    let live = true;
    void loadPackBlocker().catch(() => undefined).then((b) => {
      if (live) setBlocker(b);
    });
    return () => {
      live = false;
    };
  }, []);

  if (blocker === undefined || blocker === "credits_not_required") return null;
  const reason = blockerKey(blocker);
  if (reason) return <p className="pack-note reason">{t(reason)}</p>;

  async function buy() {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setError(null);
    try {
      const answer = await startCheckout();
      if ("url" in answer) {
        window.location.assign(answer.url);
        return; // stay busy while the browser leaves
      }
      setError(checkoutErrorKey(answer.error));
    } catch {
      setError("cr.err.failed");
    }
    pending.current = false;
    setBusy(false);
  }

  return (
    <div className="pack-offer">
      <button type="button" className="btn-quiet sm34" disabled={busy} onClick={() => void buy()}>
        {busy ? t("cr.opening") : t("cr.buy", { requests: REQUEST_PACK.requests, usd: REQUEST_PACK.usd })}
      </button>
      <p className="pack-note">
        {t("cr.buyOnce")}
        {/* Japanese runs sentences together without a space. */}
        {sayFree && (locale === "ja" ? t("cr.buyFree") : ` ${t("cr.buyFree")}`)}
      </p>
      {error && (
        <p className="row-err" role="alert">
          {t(error)}
        </p>
      )}
    </div>
  );
}

/** The profile page's quiet line: the count, and the pack at 0. */
export function CreditSection() {
  const { t } = useI18n();
  const status = useCreditStatus(true);
  if (shownBalance(status) === null) return null;
  return (
    <div className="credit-zone">
      <div className="cz-head">
        <h2 className="cz-title">{t("cr.title")}</h2>
        <CreditCount status={status} />
      </div>
      <p className="cz-blurb">{t("cr.blurb")}</p>
      <PackOption status={status} sayFree={false} />
    </div>
  );
}

export function PackOption({ status, sayFree }: { status: CreditStatus | null; sayFree?: boolean }) {
  const { t } = useI18n();
  if (status?.required && status.balance < 0) return <p className="pack-note reason">{t("cr.err.offset")}</p>;
  return offerPack(status) ? <BuyPack sayFree={sayFree} /> : null;
}

// RequestsPage keys this subtree by viewer and URL. On success there is no
// independent balance fetch that could race with the checkout result.
export function RequestCreditHeader({ ret, onClose }: { ret: CheckoutReturn; onClose: () => void }) {
  const { t } = useI18n();
  const sessionId = ret?.kind === "success" ? ret.sessionId : null;
  const regular = useCreditStatus(!sessionId);
  const [purchase, setPurchase] = useState<PurchaseStatus | null>(null);
  const [late, setLate] = useState(false);
  const [round, setRound] = useState(0);

  useEffect(() => {
    if (!sessionId) return;
    let live = true;
    let tries = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    async function check(id: string) {
      const result = await loadPurchaseStatus(id).catch(() => null);
      if (!live) return;
      if (!result) {
        setLate(true);
        return;
      }
      setPurchase(result);
      if (!result.required || result.state !== "pending") return;
      if (++tries >= ARRIVAL_POLL_TRIES) setLate(true);
      else timer = setTimeout(() => void check(id), ARRIVAL_POLL_MS);
    }
    void check(sessionId);
    return () => {
      live = false;
      if (timer !== undefined) clearTimeout(timer);
    };
  }, [sessionId, round]);

  const status = sessionId ? purchase : regular;
  const waiting = !!sessionId && !late && (!purchase || purchase.state === "pending");
  // A failed lookup has no status. Keep its banner mounted during a retry
  // until the server answers whether credits are enabled.
  const showBanner = ret && (status?.required ?? (late || round > 0));
  let text = "";
  if (ret?.kind === "cancel") text = t("cr.ret.cancel");
  else if (late) text = t("cr.ret.late");
  else if (purchase?.state === "credited") {
    text = purchase.added === 1 ? t("cr.ret.arrivedOne") : t("cr.ret.arrived", { requests: purchase.added });
  } else if (purchase?.state === "refunded") text = t("cr.ret.refunded");
  else if (purchase?.state === "reversed") text = t("cr.ret.reversed");
  else text = t("cr.ret.waiting");

  return (
    <>
      {showBanner && (
        <div className={`review-note checkout${purchase?.state === "credited" ? " approved" : ""}`} role="status">
          <span>
            {text}
            {late && (
              <>{" "}<button type="button" className="link-inline" onClick={() => {
                setLate(false);
                setRound((r) => r + 1);
              }}>{t("cr.ret.checkAgain")}</button></>
            )}
          </span>
          {!waiting && (
            <button type="button" className="nx" aria-label={t("cr.ret.close")} onClick={onClose}>✕</button>
          )}
        </div>
      )}
      <div className="req-head">
        <h3>{t("mg.requestsTitle")}</h3>
        {!late && <CreditCount status={status} updating={waiting} />}
      </div>
      {!sessionId && <PackOption status={status} />}
    </>
  );
}
