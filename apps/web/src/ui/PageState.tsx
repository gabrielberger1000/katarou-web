import { Component, type ReactNode } from "react";
import { Link, useLocation } from "react-router-dom";
import { useI18n } from "../i18n";
import { PageHeading } from "./Editorial";

export function PageState({ title, message, retry, code }: {
  title: string;
  message: string;
  retry?: () => void;
  code?: string;
}) {
  const { t } = useI18n();
  const { pathname } = useLocation();
  return <section className="page-state">
    {code && <p className="state-code">{code}</p>}
    <PageHeading title={title} />
    <p role={retry ? "alert" : undefined}>{message}</p>
    <div className="state-actions">
      {retry && <button className="btn-primary" onClick={retry}>{t("dir.retry")}</button>}
      {pathname !== "/" && <Link to="/" className={retry ? "link-inline" : "btn-primary"}>{t("mg.viewDir")}</Link>}
    </div>
  </section>;
}

export function MissingPage() {
  const { t } = useI18n();
  return <PageState code="404" title={t("support.missing")} message={t("support.missingHint")} />;
}

function PageFailure() {
  const { t } = useI18n();
  return <PageState title={t("support.problem")} message={t("support.try")} retry={() => window.location.reload()} />;
}

// Keep navigation available after a render or lazy import fails. Recover on
// navigation without remounting healthy pages and discarding search state.
export class PageBoundary extends Component<{ children: ReactNode; entry: string }> {
  state = { failed: false, entry: this.props.entry };

  static getDerivedStateFromProps({ entry }: { entry: string }, state: { entry: string }) {
    return entry !== state.entry ? { entry, failed: false } : null;
  }

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    return this.state.failed ? <PageFailure /> : this.props.children;
  }
}
