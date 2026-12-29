'use client';

import { useEffect, useRef, type ReactNode } from 'react';
import { X } from 'lucide-react';

type Props = {
  title: string;
  children: ReactNode;
  busy: boolean;
  onDismiss: () => void;
  error?: string;
  enabled?: boolean;
  wide?: boolean;
};

export function WorkDialog({ title, children, busy, onDismiss, error, enabled = true, wide }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog || !enabled) return;
    dialog.showModal();
    return () => dialog.close();
  }, [enabled]);
  if (!enabled) return <>{children}</>;
  return (
    <dialog ref={ref} className={wide ? 'sw-dialog sw-wide' : 'sw-dialog'}
      aria-label={title} aria-busy={busy}
      onKeyDown={e => { if (e.key === 'Escape') e.stopPropagation(); }}
      onCancel={e => { e.preventDefault(); if (!busy) onDismiss(); }}>
      <header>
        <div><small>Secretariat workspace</small><h2>{title}</h2></div>
        <button type="button" disabled={busy} aria-label="Close dialog" onClick={onDismiss}><X size={20}/></button>
      </header>
      {error && <div role="alert" className="connected-error">{error}</div>}
      <div className="sw-dialog-content">{children}</div>
    </dialog>
  );
}
