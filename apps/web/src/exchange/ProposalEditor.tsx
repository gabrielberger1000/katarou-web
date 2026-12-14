import { useMemo, useState } from "react";
import {
  DURATIONS, EXCHANGE_FREQUENCIES, FORMATS, languageName, type Exchange,
} from "@exchange/shared";
import { useI18n } from "../i18n";
import { defaultTerms, languagePairs, localZone, sharedStarts } from "../lib/exchange";
import type { RankedProfile, ViewerLangs } from "../lib/search";
import { ExchangeSummary, SessionTime } from "./SessionTime";

export function ProposalEditor({ ranked, viewer, paid, busy, sendDisabled = false, onSend, close }: {
  ranked: RankedProfile;
  viewer: ViewerLangs;
  paid: boolean;
  busy: boolean;
  sendDisabled?: boolean;
  onSend: (proposal?: Exchange) => void;
  close: () => void;
}) {
  const { t, locale } = useI18n();
  const pairs = languagePairs(ranked, viewer);
  const zone = localZone(viewer.timezone);
  const [later, setLater] = useState(false);
  const [terms, setTerms] = useState(() => defaultTerms(viewer.practice, ranked.profile.practice));
  const [pairIndex, setPairIndex] = useState(0);
  const pair = pairs[pairIndex] ?? pairs[0];
  const starts = useMemo(() => sharedStarts(ranked.windows, terms.minutes, Date.now()),
    [ranked.windows, terms.minutes]);
  const [chosen, setChosen] = useState<number | null | undefined>();
  const startsAt = chosen === undefined ? starts[0] ?? null : chosen;
  if (!pair) return null;
  const proposal = startsAt ? { ...terms, ...pair, startsAt } : null;
  const first = languageName(pair.first, locale);
  const second = languageName(pair.second, locale);
  const cost = paid ? t("ex.paid") : "";
  return <fieldset className="proposal-editor" disabled={busy}>
    <legend>{t("ex.with", { name: ranked.profile.display_name })}</legend>
    <div className="exchange-mode">
      <button type="button" aria-pressed={!later} onClick={() => setLater(false)}>{t("ex.session")}</button>
      <button type="button" aria-pressed={later} onClick={() => setLater(true)}>{t("ex.later")}</button>
    </div>
    {later ? <p className="pref-hint">{t("ex.plain")}</p> : <>
      {pairs.length > 1 && <label className="field"><span className="lab">{t("ex.languages")}</span>
        <span className="sel h38"><select value={pairIndex} onChange={e => setPairIndex(+e.target.value)}>
          {pairs.map((pair, i) => <option key={i} value={i}>
            {languageName(pair.first, locale)} ⇄ {languageName(pair.second, locale)}
          </option>)}
        </select></span>
      </label>}
      <div className="exchange-fields">
        <label className="field"><span className="lab">{t("practice.duration")}</span>
          <span className="sel h38"><select value={terms.minutes} onChange={e => {
            const minutes = +e.target.value;
            // A different duration must never silently move the session.
            // If the shared slot is now too short, ask for another start.
            if (startsAt && starts.includes(startsAt) &&
                !sharedStarts(ranked.windows, minutes, Date.now()).includes(startsAt)) {
              setChosen(null);
            }
            setTerms({ ...terms, minutes, firstMinutes: Math.floor(minutes / 10) * 5 });
          }}>
            {DURATIONS.slice(1).map(n => <option key={n} value={n}>{t("practice.minutes", { n })}</option>)}
          </select></span>
        </label>
        <label className="field"><span className="lab">{first} / {second}</span>
          <span className="sel h38"><select value={terms.firstMinutes}
            onChange={e => setTerms({ ...terms, firstMinutes: +e.target.value })}>
            {Array.from({ length: terms.minutes / 5 - 1 }, (_, i) => (i + 1) * 5).map(n =>
              <option key={n} value={n}>{n} / {t("practice.minutes", { n: terms.minutes - n })}</option>)}
          </select></span>
        </label>
        <label className="field"><span className="lab">{t("match.format")}</span>
          <span className="sel h38"><select value={terms.format}
            onChange={e => setTerms({ ...terms, format: e.target.value as Exchange["format"] })}>
            {FORMATS.map(f => <option key={f} value={f}>{t(`practice.${f}`)}</option>)}
          </select></span>
        </label>
        <label className="field"><span className="lab">{t("practice.frequency")}</span>
          <span className="sel h38"><select value={terms.frequency}
            onChange={e => setTerms({ ...terms, frequency: e.target.value as Exchange["frequency"] })}>
            {EXCHANGE_FREQUENCIES.map(f => <option key={f} value={f}>
              {f === "once" ? t("ex.once") : t(`practice.${f}`)}
            </option>)}
          </select></span>
        </label>
      </div>
      <SessionTime key={terms.minutes} zone={zone} starts={starts} value={startsAt} change={setChosen} />
      {proposal && <ExchangeSummary zone={zone} proposal={proposal} />}
      <p className="pref-hint">{t("ex.privacy")}</p>
    </>}
    <div className="exchange-actions">
      <button type="button" className="btn-primary sm"
        disabled={sendDisabled || (!later && (!proposal || proposal.startsAt <= Date.now()))}
        onClick={() => onSend(later ? undefined : proposal!)}>
        {t(later ? "dir.requestContact" : "ex.send")}{cost}
      </button>
      <button type="button" className="btn-quiet sm" onClick={close}>{t("req.cancel")}</button>
    </div>
  </fieldset>;
}
