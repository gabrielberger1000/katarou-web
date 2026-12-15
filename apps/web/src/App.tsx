import { lazy, Suspense, useEffect, useRef, useState, type ReactNode } from "react";
import { BrowserRouter, Link, Route, Routes, useLocation } from "react-router-dom";
import { AuthProvider, useAuth } from "./auth/AuthProvider";
import { DirectoryPage } from "./directory/DirectoryPage";
import { CLIENT_SOURCE_URL } from "./legal/legal";
import { LocaleProvider, useI18n, type MessageKey } from "./i18n";
import { supabase } from "./lib/supabase";
import { resetMessaging } from "./lib/mclient";
import { useReturnNotice } from "./lib/activity";
import { MissingPage, PageBoundary } from "./ui/PageState";
import { SiteHeader } from "./ui/SiteHeader";

// Keep Discover ready on arrival. Other routes load on demand, including
// their styles, without suspending the navigation or the recovery controls.
const SignInPage = lazy(() => import("./auth/SignInPage").then(m => ({ default: m.SignInPage })));
const ProfileEditorPage = lazy(() => import("./profile/ProfileEditorPage").then(m => ({ default: m.ProfileEditorPage })));
const MessagesPage = lazy(() => import("./messages/MessagesPage").then(m => ({ default: m.MessagesPage })));
const RequestsPage = lazy(() => import("./messages/RequestsPage").then(m => ({ default: m.RequestsPage })));
const ThreadPage = lazy(() => import("./messages/ThreadPage").then(m => ({ default: m.ThreadPage })));
const AdminPage = lazy(() => import("./admin/AdminPage").then(m => ({ default: m.AdminPage })));
const LegalPage = lazy(() => import("./legal/LegalPage").then(m => ({ default: m.LegalPage })));

function Page({ title, children }: { title: MessageKey; children: ReactNode }) {
  const { t } = useI18n();
  const label = t(title);
  useEffect(() => {
    if (typeof document !== "undefined") document.title = label + " · Katarou";
  }, [label]);
  return <Suspense fallback={<p className="page-loading" role="status">{t("mg.loading")}</p>}>
    {children}
  </Suspense>;
}

/**
 * Shown once, on whichever page a member opens first, when that visit brought
 * their profile back into the directory after 30 days away (TASK-16, 0020).
 */
function ReturnNotice() {
  const { t } = useI18n();
  const [shown, close] = useReturnNotice();
  if (!shown) return null;
  return (
    <div className="strip notice return" role="status">
      <span>{t("st.returned")}</span>
      <button type="button" className="nx" aria-label={t("st.returnedClose")} onClick={close}>
        ✕
      </button>
    </div>
  );
}

/** On every page, signed in or not (TASK-20). */
export function SiteFooter() {
  const { t } = useI18n();
  return (
    <footer className="site-foot">
      <Link to="/privacy">{t("ft.privacy")}</Link>
      <a href={CLIENT_SOURCE_URL} target="_blank" rel="noopener noreferrer">{t("ft.source")}</a>
    </footer>
  );
}

export function AppLayout() {
  const { session, loading, failed } = useAuth();
  const [exit, setExit] = useState<"idle" | "pending" | "error">("idle");
  const exiting = useRef(false);
  const uid = session?.user.id;
  useEffect(() => { setExit("idle"); }, [uid]);
  async function signOut() {
    if (exiting.current) return;
    exiting.current = true;
    setExit("pending");
    try {
      const { error } = await supabase.auth.signOut();
      if (error) throw error;
      resetMessaging();
      setExit("idle");
    } catch {
      setExit("error");
    } finally {
      exiting.current = false;
    }
  }
  const { t } = useI18n();
  const { pathname, hash, search, key } = useLocation();
  const expired = !session && !loading && [search, hash].some(value =>
    new URLSearchParams(value.slice(1)).get("error_code") === "otp_expired");
  const main = useRef<HTMLElement>(null);
  const previous = useRef(pathname);

  useEffect(() => {
    if (previous.current !== pathname && !hash) {
      main.current?.focus({ preventScroll: true });
      window.scrollTo(0, 0);
    }
    previous.current = pathname;
  }, [pathname, hash]);

  return (
    <div className="site">
      <a className="skip-link" href="#main">{t("nav.skip")}</a>
      <SiteHeader signedIn={!!session} onSignOut={signOut} signingOut={exit === "pending"} />
      {session && exit === "error" && <div className="strip notice" role="alert">
        {t("si.exitFailed")} <button type="button" className="link-inline" onClick={signOut}>{t("dir.retry")}</button>
      </div>}
      {failed && <div className="strip notice" role="alert">
        {t("si.sessionError")} <button className="link-inline" onClick={() => window.location.reload()}>{t("support.reload")}</button>
      </div>}
      {expired && <div className="strip notice" role="alert">
        {t("si.expired")} {pathname !== "/signin" && <Link to="/signin">{t("nav.signin")}</Link>}
      </div>}
      <ReturnNotice />
      <main ref={main} tabIndex={-1} id="main">
        <PageBoundary entry={key}>
          <Routes>
            <Route path="/" element={<Page title="dir.title"><DirectoryPage /></Page>} />
            <Route path="/matches" element={<Page title="nav.matches"><DirectoryPage /></Page>} />
            <Route path="/saved" element={<Page title="saved.title"><DirectoryPage /></Page>} />
            <Route path="/signin" element={<Page title="si.title"><SignInPage /></Page>} />
            <Route path="/me" element={<Page title="pr.title"><ProfileEditorPage /></Page>} />
            <Route path="/messages" element={<Page title="nav.messages"><MessagesPage /></Page>} />
            <Route path="/messages/requests" element={<Page title="mg.requestsTitle"><RequestsPage /></Page>} />
            <Route path="/messages/:peerId" element={<Page title="nav.messages"><ThreadPage /></Page>} />
            <Route path="/privacy" element={<Page title="lg.title"><LegalPage /></Page>} />
            {/* Operator only (TASK-7); deliberately not in the nav. */}
            <Route path="/admin" element={<Page title="adm.title"><AdminPage /></Page>} />
            <Route path="*" element={<Page title="support.missing"><MissingPage /></Page>} />
          </Routes>
        </PageBoundary>
      </main>
      <SiteFooter />
    </div>
  );
}

export default function App() {
  return (
    <LocaleProvider>
      <AuthProvider>
        <BrowserRouter>
          <AppLayout />
        </BrowserRouter>
      </AuthProvider>
    </LocaleProvider>
  );
}
