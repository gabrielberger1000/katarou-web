import { useLayoutEffect, useId, useRef, type ReactNode } from "react";
import { useI18n } from "../i18n";

export function DirectoryDialog({ title, close, children }: {
  title: string;
  close: () => void;
  children: ReactNode;
}) {
  const { t } = useI18n();
  const ref = useRef<HTMLDialogElement>(null);
  const heading = useId();
  useLayoutEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);
  return <dialog className="directory-dialog" ref={ref} aria-labelledby={heading}
    onCancel={e => { e.preventDefault(); close(); }}>
    <div className="directory-dialog-head">
      <h2 id={heading}>{title}</h2>
      <button type="button" aria-label={t("pr.close")} onClick={close}>×</button>
    </div>
    {children}
  </dialog>;
}
