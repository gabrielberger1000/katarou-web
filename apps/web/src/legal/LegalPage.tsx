import { useEffect, type ReactNode } from "react";
import { useLocation } from "react-router-dom";
import { useI18n, type MessageKey } from "../i18n";
import { CLIENT_SOURCE_URL, LEGAL_UPDATED, MIN_AGE, OPERATOR, POLICY_LINKS, REQUEST_PACK } from "./legal";

/**
 * Privacy and Terms (TASK-20), at /privacy, for everyone, signed in or not.
 * Linked from the footer and the sign-in page. The words are lg.* in i18n;
 * the facts that are not words are in ./legal.ts. Section ids are stable so
 * other pages can link to them (/privacy#screening).
 */

function Out({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer">
      {children}
    </a>
  );
}

function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section id={id} className="lg-sec">
      <h3>{title}</h3>
      {children}
    </section>
  );
}

export function LegalPage() {
  const { t, locale } = useI18n();
  const { hash } = useLocation();

  // The router keeps the old scroll position: open at the top, or at the
  // section a link named.
  useEffect(() => {
    // Section ids are plain ASCII; a hand-typed hash like #%ZZ must not throw.
    let id = hash.slice(1);
    try {
      id = decodeURIComponent(id);
    } catch {
      /* keep it as typed */
    }
    const target = id ? document.getElementById(id) : null;
    if (target) target.scrollIntoView();
    else window.scrollTo(0, 0);
  }, [hash]);

  const tbd = <span className="tbd">{t("lg.tbd")}</span>;
  const list = (keys: MessageKey[]) => (
    <ul>
      {keys.map((k) => (
        <li key={k}>{t(k)}</li>
      ))}
    </ul>
  );
  const updated = new Date(`${LEGAL_UPDATED}T00:00:00Z`).toLocaleDateString(locale, {
    dateStyle: "long",
    timeZone: "UTC",
  });
  // A sentence with one value that may still be missing: "… {x} …".
  const withValue = (key: MessageKey, param: string, value: string | null) => {
    const [before, after] = t(key, { [param]: "\u0000" }).split("\u0000");
    return (
      <p>
        {before}
        {value ?? tbd}
        {after}
      </p>
    );
  };

  const services: Array<[MessageKey, string | null]> = [
    ["lg.svc.supabase", POLICY_LINKS.supabase],
    ["lg.svc.anthropic", null],
    ["lg.svc.cloudflare", POLICY_LINKS.cloudflareTurnstile],
    ["lg.svc.resend", POLICY_LINKS.resend],
    ["lg.svc.stripe", POLICY_LINKS.stripe],
    ["lg.svc.host", null],
  ];

  return (
    <div className="legal-wrap">
      <article className="legal">
        <h1>{t("lg.title")}</h1>
        <p className="upd mono">{t("lg.updated", { date: updated })}</p>
        <p className="intro">{t("lg.intro")}</p>

        <div className="short">
          <h2>{t("lg.short.title")}</h2>
          {list(["lg.short.1", "lg.short.2", "lg.short.3", "lg.short.4", "lg.short.5"])}
        </div>

        <h2 className="part">{t("lg.part.privacy")}</h2>

        <Section id="data" title={t("lg.keep.title")}>
          <p>{t("lg.keep.intro")}</p>
          {list(["lg.keep.1", "lg.keep.2", "lg.keep.3", "lg.keep.4", "lg.keep.5", "lg.keep.6", "lg.keep.7"])}
          <p>{t("lg.keep.outro")}</p>
        </Section>

        <Section id="visibility" title={t("lg.vis.title")}>
          <p>{t("lg.vis.public")}</p>
          <p>{t("lg.vis.members")}</p>
          <p>{t("lg.vis.hidden")}</p>
          <p>{t("lg.vis.delay")}</p>
        </Section>

        <Section id="messages" title={t("lg.msg.title")}>
          <p>{t("lg.msg.e2ee")}</p>
          <p>{t("lg.msg.meta")}</p>
          <p>{t("lg.msg.device")}</p>
        </Section>

        <Section id="reports" title={t("lg.rep.title")}>
          <p>{t("lg.rep.what")}</p>
          <p>{t("lg.rep.who")}</p>
          <p>{t("lg.rep.keep")}</p>
        </Section>

        <Section id="screening" title={t("lg.scr.title")}>
          <p>{t("lg.scr.what")}</p>
          <p>{t("lg.scr.sent")}</p>
          <p>{t("lg.scr.anthropic")}</p>
          <p className="links">
            <Out href={POLICY_LINKS.anthropicTerms}>{t("lg.scr.terms")}</Out>
            {" · "}
            <Out href={POLICY_LINKS.anthropicRetention}>{t("lg.scr.retention")}</Out>
          </p>
          <p>{t("lg.scr.result")}</p>
          <p>{t("lg.scr.human")}</p>
        </Section>

        <Section id="sign-in" title={t("lg.auth.title")}>
          <p>{t("lg.auth.email")}</p>
          <p>{t("lg.auth.turnstile")}</p>
          <p>{t("lg.auth.refuse")}</p>
        </Section>

        <Section id="blocking" title={t("lg.blk.title")}>
          <p>{t("lg.blk.body")}</p>
        </Section>

        <Section id="browser" title={t("lg.local.title")}>
          <p>{t("lg.local.body")}</p>
        </Section>

        <Section id="delete" title={t("lg.del.title")}>
          <p>{t("lg.del.how")}</p>
          <p>{t("lg.del.removed")}</p>
          <p>{t("lg.del.kept")}</p>
        </Section>

        <Section id="services" title={t("lg.svc.title")}>
          <ul>
            {services.map(([k, href]) => (
              <li key={k}>
                {t(k)}
                {href && (
                  <>
                    {" "}
                    <Out href={href}>{t("lg.svc.policy")}</Out>
                  </>
                )}
              </li>
            ))}
          </ul>
          <p>{t("lg.svc.abroad")}</p>
        </Section>

        <Section id="choices" title={t("lg.rights.title")}>
          <p>{t("lg.rights.body")}</p>
        </Section>

        <h2 className="part">{t("lg.part.terms")}</h2>

        <Section id="age" title={t("lg.age.title")}>
          <p>{t("lg.age.body", { age: MIN_AGE })}</p>
        </Section>

        <Section id="use" title={t("lg.use.title")}>
          <p>{t("lg.use.intro")}</p>
          {list(["lg.use.1", "lg.use.2", "lg.use.3", "lg.use.4", "lg.use.5", "lg.use.6"])}
        </Section>

        <Section id="moderation" title={t("lg.mod.title")}>
          <p>{t("lg.mod.body")}</p>
        </Section>

        <Section id="credits" title={t("lg.cr.title")}>
          <p>{t("lg.cr.now")}</p>
          <ul>
            <li>{t("lg.cr.1", { usd: REQUEST_PACK.usd, requests: REQUEST_PACK.requests })}</li>
            <li>{t("lg.cr.2")}</li>
            <li>{t("lg.cr.3")}</li>
            <li>{t("lg.cr.4")}</li>
            <li>{t("lg.cr.5")}</li>
          </ul>
        </Section>

        <Section id="small-print" title={t("lg.misc.title")}>
          <p>{t("lg.misc.asis")}</p>
          <p>{t("lg.misc.changes")}</p>
          {withValue("lg.misc.law", "law", OPERATOR.governingLaw?.[locale] ?? null)}
        </Section>

        <Section id="source" title={t("lg.source.title")}>
          <p>{t("lg.source.license")}</p>
          <p className="links"><Out href={CLIENT_SOURCE_URL}>{t("lg.source.link")}</Out></p>
        </Section>

        <Section id="contact" title={t("lg.who.title")}>
          {withValue("lg.who.body", "name", OPERATOR.name)}
          <p>
            {t("lg.who.contact.pre")}
            {OPERATOR.contact ? (
              <a href={`mailto:${OPERATOR.contact}`}>{OPERATOR.contact}</a>
            ) : (
              tbd
            )}
            {t("lg.who.contact.post")}
          </p>
        </Section>
      </article>
    </div>
  );
}
