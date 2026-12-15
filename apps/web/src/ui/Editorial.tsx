import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { useI18n } from "../i18n";

// Icons accompany a label or a control with an accessible name.
const paths = {
  matches: "M3 8h18l-4-4M21 16H3l4 4",
  bookmark: "M5 21V5q0-2 2-2h10q2 0 2 2v16l-7-5z",
  check: "m5 12 4 4 10-10",
  info: "M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM12 11v5m0-9v.5",
  calendar: "M4 5h16v16H4zM4 10h16M8 3v4m8-4v4M9 15h6m-3-3v6",
  send: "M3 4l18 8-18 8 3-8zm3 8h15",
  lock: "M5 10h14v11H5zM8 10V7a4 4 0 1 1 8 0v3m-4 4v3",
  chevron: "m9 6 6 6-6 6",
  mail: "M3 5h18v14H3zM3 6l9 7 9-7",
  voice: "M3 10v4m4-7v10M12 3v18M17 6v12m4-9v6",
  video: "M3 6h12v12H3zM15 10l6-3v10l-6-3",
  inPerson: "M15 10a3 3 0 1 1-6 0 3 3 0 0 1 6 0ZM12 22S4 14 4 10a8 8 0 1 1 16 0c0 4-8 12-8 12Z",
  flag: "M5 21V4q4-2 7 0t7 0v10q-4 2-7 0t-7 0",
  block: "M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0ZM6 6l12 12",
  compass: "M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0ZM16.5 7.5l-3 6-6 3 3-6z",
  messages: "M21 11.4a9 9 0 0 1-9 9 10 10 0 0 1-4.2-1L2 21l1.7-5.8A9.2 9.2 0 1 1 21 11.4Z",
  profile: "M16 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0ZM5 21v-1a7 6 0 0 1 14 0v1",
  globe: "M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM2 12h20M12 2c-5 5-5 15 0 20 5-5 5-15 0-20Z",
  arrow: "M5 19 18 6M6 6h12v12",
  search: "M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 1 1 15 0ZM16 16l5 5",
  swap: "M4 8h16l-4-4M20 16H4l4 4",
  filters: "M3 7h5m4 0h9M3 17h10m4 0h4M12 7a2 2 0 1 1-4 0 2 2 0 1 1 4 0Zm5 10a2 2 0 1 1-4 0 2 2 0 1 1 4 0Z",
};

export function Icon({ name, size = 20 }: { name: keyof typeof paths; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={paths[name]} />
    </svg>
  );
}

export function PageHeading({ title, description, children }: {
  title: string;
  description?: string;
  children?: ReactNode;
}) {
  return (
    <div className="page-heading">
      <div>
        <h1>{title}</h1>
        {description && <p>{description}</p>}
      </div>
      {children}
    </div>
  );
}

export function SignInPrompt({ title, description }: { title: string; description: string }) {
  const { t } = useI18n();
  return (
    <section className="signin-prompt">
      <PageHeading title={title} description={description} />
      <Link to="/signin" className="btn-primary">{t("nav.signin")} <Icon name="arrow" size={16} /></Link>
    </section>
  );
}
