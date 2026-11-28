'use client';

import { useEffect, useSyncExternalStore } from 'react';
import { getUploads, subscribeUploads } from '@/lib/api';
import styles from './UploadProgress.module.css';

const LEAVE_PROMPT = 'Загрузка ещё не закончилась. Уйти со страницы и прервать её?';

export default function UploadProgress() {
  const up = useSyncExternalStore(subscribeUploads, getUploads, () => null);
  const busy = up !== null;

  useEffect(() => {
    if (!busy) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.('a[href]') as HTMLAnchorElement | null;
      if (!a || (a.target && a.target !== '_self') || a.hasAttribute('download')) return;
      const url = new URL(a.href, location.href);
      if (url.origin === location.origin && url.pathname === location.pathname) return;
      if (!window.confirm(LEAVE_PROMPT)) {
        e.preventDefault();
        e.stopImmediatePropagation();
      }
    };
    window.addEventListener('beforeunload', warn);
    document.addEventListener('click', onClick, true);
    return () => {
      window.removeEventListener('beforeunload', warn);
      document.removeEventListener('click', onClick, true);
    };
  }, [busy]);

  if (!up) return null;
  const frac = up.total > 0 ? up.loaded / up.total : 0;
  const pct = Math.min(100, Math.round(frac * 100));
  const processing = frac >= 1;
  const files = up.count > 1 ? ` · ${up.finished}/${up.count}` : '';
  return (
    <div className={styles.wrap} role="status" aria-live="polite">
      <div className={styles.track}>
        <div className={`${styles.bar} ${processing ? styles.pulse : ''}`} style={{ width: `${pct}%` }} />
      </div>
      <div className={styles.pill}>{(processing ? 'Обработка…' : `Загрузка ${pct}%`) + files}</div>
    </div>
  );
}
