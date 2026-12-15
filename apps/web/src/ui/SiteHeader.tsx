import { Link, NavLink, useLocation } from "react-router-dom";
import { useI18n } from "../i18n";
import { Icon } from "./Editorial";

// Keep destinations in one place. Nested routes belong to the same navigation item.
const destinations = [
  { to: "/", label: "nav.directory", icon: "compass" },
  { to: "/matches", label: "nav.matches", icon: "matches" },
  { to: "/saved", label: "nav.saved", icon: "bookmark" },
  { to: "/messages", label: "nav.messages", icon: "messages" },
  { to: "/me", label: "nav.profile", icon: "profile" },
] as const;

function LanguagePicker() {
  const { t, locale, setLocale } = useI18n();
  return (
    <label className="language-picker">
      <Icon name="globe" size={18} />
      <select aria-label={t("nav.language")} value={locale}
        onChange={e => setLocale(e.target.value === "ja" ? "ja" : "en")}>
        <option value="en" lang="en">English</option>
        <option value="ja" lang="ja">日本語</option>
      </select>
    </label>
  );
}

export function SiteHeader({ signedIn, onSignOut, signingOut }: { signedIn: boolean; onSignOut: () => void; signingOut?: boolean }) {
  const { t } = useI18n();
  const { pathname } = useLocation();
  return (
    <header className="site-header">
      <Link to="/" className="wordmark" lang="en">Katarou<span aria-hidden="true">.</span></Link>
      <nav aria-label={t("nav.main")}>
        {destinations.map(({ to, label, icon }) => (
          <NavLink key={to} to={to} end={to === "/"}>
            <Icon name={icon} />
            {t(label)}
          </NavLink>
        ))}
      </nav>
      <div className="site-actions">
        <LanguagePicker />
        {signedIn ? (
          <button type="button" className="signout" disabled={signingOut} aria-busy={signingOut} onClick={onSignOut}>{t("nav.signout")}</button>
        ) : pathname !== "/signin" && (
          <Link to="/signin" className="btn-quiet signin">
            {t("nav.signin")} <Icon name="arrow" size={16} />
          </Link>
        )}
      </div>
    </header>
  );
}
