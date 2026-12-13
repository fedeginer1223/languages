import { useCallback, useEffect, useRef, useState } from 'react';
import { trainingProgressApi, type TrainingProgressKind } from '../services/api';

const DEBOUNCE_MS = 1000;

/**
 * Server-side, same-day resumable training state (works across devices).
 * - `saved`: progress found on mount (undefined while loading, null if none).
 * - `save(state)`: debounced (~1s); flushed with keepalive on pagehide / tab hidden / unmount.
 * - `clear()`: cancels pending saves and deletes the server copy.
 */
export function useTrainingProgress<T>(languageId: string | undefined, kind: TrainingProgressKind) {
  const [saved, setSaved] = useState<T | null | undefined>(undefined);
  const pendingRef = useRef<T | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Serialise requests so a late PUT can never resurrect a cleared session.
  const chainRef = useRef<Promise<unknown>>(Promise.resolve());
  const url = languageId ? `/api/v1/languages/${languageId}/training-progress/${kind}` : '';

  useEffect(() => {
    if (!languageId) return;
    let cancelled = false;
    trainingProgressApi
      .get<T>(languageId, kind)
      .then((r) => { if (!cancelled) setSaved(r?.state ?? null); })
      .catch(() => { if (!cancelled) setSaved(null); });
    return () => { cancelled = true; };
  }, [languageId, kind]);

  const sendNow = useCallback(() => {
    if (timerRef.current) { clearTimeout(timerRef.current); timerRef.current = null; }
    const state = pendingRef.current;
    if (state === null || !languageId) return;
    pendingRef.current = null;
    chainRef.current = chainRef.current.then(() =>
      trainingProgressApi.save(languageId, kind, state).catch(() => undefined),
    );
  }, [languageId, kind]);

  // Best-effort flush when the page goes away (fetch keepalive survives unload).
  const flushKeepalive = useCallback(() => {
    const state = pendingRef.current;
    if (state === null || !url) return;
    pendingRef.current = null;
    if (timerRef.current) { clearTimeout(timerRef.current); timerRef.current = null; }
    try {
      fetch(url, {
        method: 'PUT',
        credentials: 'include',
        keepalive: true,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ state }),
      }).catch(() => undefined);
    } catch { /* ignore */ }
  }, [url]);

  const save = useCallback((state: T) => {
    pendingRef.current = state;
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(sendNow, DEBOUNCE_MS);
  }, [sendNow]);

  const clear = useCallback(() => {
    pendingRef.current = null;
    if (timerRef.current) { clearTimeout(timerRef.current); timerRef.current = null; }
    setSaved(null);
    if (!languageId) return;
    chainRef.current = chainRef.current.then(() =>
      trainingProgressApi.clear(languageId, kind).catch(() => undefined),
    );
  }, [languageId, kind]);

  useEffect(() => {
    const onHide = () => { if (document.visibilityState === 'hidden') flushKeepalive(); };
    window.addEventListener('pagehide', flushKeepalive);
    document.addEventListener('visibilitychange', onHide);
    return () => {
      window.removeEventListener('pagehide', flushKeepalive);
      document.removeEventListener('visibilitychange', onHide);
      sendNow(); // unmount (e.g. leaving the page): flush pending state
    };
  }, [flushKeepalive, sendNow]);

  return { saved, save, clear };
}
