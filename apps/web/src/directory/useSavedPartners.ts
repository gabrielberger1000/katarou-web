import { useCallback, useLayoutEffect, useMemo, useRef, useState } from "react";
import { listSavedPartners, setSavedPartner } from "../lib/saved";

// ViewerDirectory remounts on account changes. Keep the list only in memory.
export function useSavedPartners(member: boolean, onSavedPage: boolean) {
  const [ids, setIds] = useState<string[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [writeError, setWriteError] = useState<string | null>(null);
  const [pending, setPending] = useState<string | null>(null);
  const active = useRef(false);
  const generation = useRef(0);
  const saved = useMemo(() => new Set(ids), [ids]);

  const refresh = useCallback((clear = false) => {
    if (!active.current) return;
    const current = ++generation.current;
    setFailed(false);
    if (clear) setIds(null);
    void listSavedPartners().then(next => {
      if (current === generation.current) setIds(next);
    }).catch(() => {
      if (current !== generation.current) return;
      setIds(null);
      setFailed(true);
    });
  }, []);

  useLayoutEffect(() => {
    if (!member) return;
    active.current = true;
    refresh(onSavedPage);
    const restore = () => { if (document.visibilityState === "visible") refresh(); };
    if (typeof document !== "undefined") document.addEventListener?.("visibilitychange", restore);
    return () => {
      active.current = false;
      generation.current++;
      if (typeof document !== "undefined") document.removeEventListener?.("visibilitychange", restore);
    };
  }, [member, refresh, onSavedPage]);

  async function toggle(id: string) {
    if (!member || pending || !ids) return;
    setPending(id);
    setWriteError(null);
    const started = generation.current;
    const adding = !saved.has(id);
    try {
      await setSavedPartner(id, adding);
      // A read begun before this acknowledgement must not overwrite it.
      if (started !== generation.current) { refresh(); return; }
      setIds(prev => {
        if (!prev) return prev;
        const rest = prev.filter(other => other !== id);
        return adding ? [id, ...rest] : rest;
      });
    } catch {
      setWriteError(id);
    } finally {
      setPending(null);
    }
  }

  function forget(id: string) {
    setWriteError(null);
    refresh();
    setIds(prev => prev?.filter(other => other !== id) ?? null);
  }

  return { ids, saved, pending, failed, writeError, toggle, refresh, forget };
}
