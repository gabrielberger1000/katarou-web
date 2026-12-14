import { BrowserRouter, Link, NavLink, Route, Routes, useLocation } from "react-router-dom";
import { AuthProvider, useAuth } from "./auth/AuthProvider";
import { SignInPage } from "./auth/SignInPage";
import { ProfileEditorPage } from "./profile/ProfileEditorPage";
import { DirectoryPage } from "./directory/DirectoryPage";
import { MessagesPage } from "./messages/MessagesPage";
import { RequestsPage } from "./messages/RequestsPage";
import { ThreadPage } from "./messages/ThreadPage";
import { AdminPage } from "./admin/AdminPage";
import { LegalPage } from "./legal/LegalPage";
import { CLIENT_SOURCE_URL } from "./legal/legal";
import { LocaleProvider, useI18n } from "./i18n";
import { supabase } from "./lib/supabase";
import { resetMessaging } from "./lib/mclient";
import { useReturnNotice } from "./lib/activity";

function LangToggle() {
  const { locale, setLocale } = useI18n();
  return (
    <span className="lang-toggle" role="group" aria-label="Language">
      <button className={locale === "ja" ? "on" : ""} onClick={() => setLocale("ja")} lang="ja">
        日本語
      </button>
      <button className={locale === "en" ? "on" : ""} onClick={() => setLocale("en")} lang="en">
        English
      </button>
    </span>
  );
}

function TopBar() {
  const { session } = useAuth();
  const { t } = useI18n();
  const onSignin = useLocation().pathname === "/signin";
  return (
    <header className="topbar">
      <Link to="/" className="wordmark" aria-label="Katarou">
        <span className="jp" lang="ja">
          語ろう
        </span>
        <span className="kicker">KATAROU</span>
      </Link>
      {!onSignin && (
        <nav>
          <NavLink to="/" end>
            {t("nav.directory")}
          </NavLink>
          {session && <NavLink to="/me">{t("nav.profile")}</NavLink>}
          {session && <NavLink to="/messages">{t("nav.messages")}</NavLink>}
        </nav>
      )}
      <div className="right">
        <LangToggle />
        {session && !onSignin && (
          <button
            className="signout"
            onClick={() => {
              resetMessaging();
              void supabase.auth.signOut();
            }}
          >
            {t("nav.signout")}
          </button>
        )}
        {!session && !onSignin && (
          <Link to="/signin" className="bar-signin">
            {t("nav.signin")}
          </Link>
        )}
      </div>
    </header>
  );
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

export default function App() {
  return (
    <LocaleProvider>
      <AuthProvider>
        <BrowserRouter>
          <div className="desk">
            {import.meta.env.DEV && (
              // Dev-only build stamp (never in prod builds): proves which
              // server instance rendered this page. Temporary instrument.
              <div
                style={{
                  position: "fixed",
                  right: 10,
                  bottom: 8,
                  zIndex: 9999,
                  fontFamily: "'IBM Plex Mono', monospace",
                  fontSize: 10,
                  color: "#8F7360",
                  background: "rgba(255,255,255,.85)",
                  border: "1px solid #DAD3C9",
                  borderRadius: 6,
                  padding: "2px 7px",
                }}
              >
                dev server {__DEV_SERVER_STARTED_AT__}
              </div>
            )}
            <div className="frame">
              <TopBar />
              <ReturnNotice />
              <div className="frame-body">
                <Routes>
                  <Route path="/" element={<DirectoryPage />} />
                  <Route path="/signin" element={<SignInPage />} />
                  <Route path="/me" element={<ProfileEditorPage />} />
                  <Route path="/messages" element={<MessagesPage />} />
                  <Route path="/messages/requests" element={<RequestsPage />} />
                  <Route path="/messages/:peerId" element={<ThreadPage />} />
                  <Route path="/privacy" element={<LegalPage />} />
                  {/* Operator only (TASK-7); deliberately not in the nav. */}
                  <Route path="/admin" element={<AdminPage />} />
                </Routes>
              </div>
              <SiteFooter />
            </div>
          </div>
        </BrowserRouter>
      </AuthProvider>
    </LocaleProvider>
  );
}
