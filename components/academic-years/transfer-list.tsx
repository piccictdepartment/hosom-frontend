'use client';

import { useState, type ReactNode } from 'react';

/**
 * Two lists side by side, "available" and "assigned", with Assign / Revoke between them
 * (the dual-list pattern used for access rights). Tick items and move them across, or double-click one.
 * The component only stages the change: the parent decides what was added and removed, and saves it.
 */

export interface TransferItem {
  id: string;
  title: string;
  /** Second line: credits, lecturer, student count… */
  detail?: string;
  /** Small label on the right, e.g. "3 cr". */
  badge?: string;
  /** Shown but cannot be moved (e.g. already taken in another semester). */
  locked?: string;
  /** Group heading in the available list. */
  group?: string;
  /** Text matched by the search box, beyond title and detail. */
  keywords?: string;
}

export type ItemChange = 'added' | 'removed' | null;

function Pane({
  title,
  items,
  checked,
  onToggle,
  onToggleAll,
  onMove,
  change,
  empty,
  footer,
  tone,
}: {
  title: string;
  items: TransferItem[];
  checked: Set<string>;
  onToggle: (id: string) => void;
  onToggleAll: (ids: string[], on: boolean) => void;
  onMove: (id: string) => void;
  change: (id: string) => ItemChange;
  empty: ReactNode;
  footer?: ReactNode;
  tone: 'available' | 'assigned';
}) {
  const [query, setQuery] = useState('');
  const q = query.trim().toLowerCase();
  const shown = q ? items.filter((item) => `${item.title} ${item.detail ?? ''} ${item.keywords ?? ''}`.toLowerCase().includes(q)) : items;
  const movable = shown.filter((item) => !item.locked).map((item) => item.id);
  const allOn = movable.length > 0 && movable.every((id) => checked.has(id));
  const grouped = new Map<string, TransferItem[]>();
  for (const item of shown) grouped.set(item.group ?? '', [...(grouped.get(item.group ?? '') ?? []), item]);
  const groups = [...grouped.entries()];

  return (
    <section className={`tl-pane tl-${tone}`} aria-label={title}>
      <header>
        <label className="tl-all">
          <input type="checkbox" checked={allOn} disabled={!movable.length} onChange={(event) => onToggleAll(movable, event.target.checked)} />
          <strong>{title}</strong>
        </label>
        <span className="tl-count">{items.length}</span>
      </header>
      {items.length > 5 && (
        <input className="tl-search" type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search…" aria-label={`Search ${title}`} />
      )}
      <div className="tl-list" role="listbox" aria-multiselectable="true">
        {shown.length ? (
          groups.map(([group, rows]) => (
            <div key={group || 'all'} className="tl-group">
              {group && <p className="tl-group-name">{group}</p>}
              {rows.map((item) => {
                const state = change(item.id);
                return (
                  <label
                    key={item.id}
                    className={`tl-item${checked.has(item.id) ? ' checked' : ''}${item.locked ? ' locked' : ''}${state ? ` ${state}` : ''}`}
                    onDoubleClick={(event) => {
                      event.preventDefault();
                      if (!item.locked) onMove(item.id);
                    }}
                    title={item.locked ?? 'Double-click to move'}
                  >
                    <input type="checkbox" checked={checked.has(item.id)} disabled={Boolean(item.locked)} onChange={() => onToggle(item.id)} />
                    <span className="tl-text">
                      <span className="tl-title">{item.title}</span>
                      {(item.detail || item.locked) && <small>{item.locked ?? item.detail}</small>}
                    </span>
                    {state === 'added' && <span className="tl-flag added">New</span>}
                    {state === 'removed' && <span className="tl-flag removed">Removing</span>}
                    {!state && item.badge && <span className="tl-badge">{item.badge}</span>}
                  </label>
                );
              })}
            </div>
          ))
        ) : (
          <div className="tl-empty">{q ? 'Nothing matches your search.' : empty}</div>
        )}
      </div>
      {footer && <footer>{footer}</footer>}
    </section>
  );
}

export function TransferList({
  items,
  assigned,
  original,
  onChange,
  availableTitle,
  assignedTitle,
  availableEmpty,
  assignedEmpty,
  availableFooter,
  assignedFooter,
}: {
  /** Every item that can appear on either side. */
  items: TransferItem[];
  /** Ids currently on the assigned side (staged). */
  assigned: Set<string>;
  /** Ids that were assigned when the dialog opened, to mark what is new or being removed. */
  original: Set<string>;
  onChange: (assigned: Set<string>) => void;
  availableTitle: string;
  assignedTitle: string;
  availableEmpty: ReactNode;
  assignedEmpty: ReactNode;
  availableFooter?: ReactNode;
  assignedFooter?: ReactNode;
}) {
  const [left, setLeft] = useState<Set<string>>(new Set());
  const [right, setRight] = useState<Set<string>>(new Set());
  const available = items.filter((item) => !assigned.has(item.id));
  const chosen = items.filter((item) => assigned.has(item.id));
  const change = (id: string): ItemChange => (assigned.has(id) && !original.has(id) ? 'added' : !assigned.has(id) && original.has(id) ? 'removed' : null);

  function toggle(set: Set<string>, update: (next: Set<string>) => void, id: string) {
    const next = new Set(set);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    update(next);
  }
  function toggleAll(set: Set<string>, update: (next: Set<string>) => void, ids: string[], on: boolean) {
    const next = new Set(set);
    for (const id of ids) {
      if (on) next.add(id);
      else next.delete(id);
    }
    update(next);
  }
  function assign(ids: Iterable<string>) {
    const next = new Set(assigned);
    for (const id of ids) next.add(id);
    onChange(next);
    setLeft(new Set());
  }
  function revoke(ids: Iterable<string>) {
    const next = new Set(assigned);
    for (const id of ids) next.delete(id);
    onChange(next);
    setRight(new Set());
  }

  const toAssign = [...left].filter((id) => !assigned.has(id));
  const toRevoke = [...right].filter((id) => assigned.has(id));

  return (
    <div className="tl">
      <Pane
        title={availableTitle}
        tone="available"
        items={available}
        checked={left}
        onToggle={(id) => toggle(left, setLeft, id)}
        onToggleAll={(ids, on) => toggleAll(left, setLeft, ids, on)}
        onMove={(id) => assign([id])}
        change={change}
        empty={availableEmpty}
        footer={availableFooter}
      />
      <div className="tl-actions">
        <button type="button" className="tl-assign" disabled={!toAssign.length} onClick={() => assign(toAssign)}>
          Assign{toAssign.length ? ` (${toAssign.length})` : ''} <span aria-hidden="true">→</span>
        </button>
        <button type="button" className="tl-revoke" disabled={!toRevoke.length} onClick={() => revoke(toRevoke)}>
          <span aria-hidden="true">←</span> Revoke{toRevoke.length ? ` (${toRevoke.length})` : ''}
        </button>
        <small>or double-click an item</small>
      </div>
      <Pane
        title={assignedTitle}
        tone="assigned"
        items={chosen}
        checked={right}
        onToggle={(id) => toggle(right, setRight, id)}
        onToggleAll={(ids, on) => toggleAll(right, setRight, ids, on)}
        onMove={(id) => revoke([id])}
        change={change}
        empty={assignedEmpty}
        footer={assignedFooter}
      />
    </div>
  );
}

/** "+2 to add · 1 to remove" bar with Reset and Save. */
export function TransferSaveBar({
  added,
  removed,
  warning,
  saving,
  saveLabel,
  onReset,
  onSave,
  onCancel,
}: {
  added: number;
  removed: number;
  warning?: string;
  saving: boolean;
  saveLabel: string;
  onReset: () => void;
  onSave: () => void;
  onCancel: () => void;
}) {
  const dirty = added + removed > 0;
  return (
    <div className="tl-savebar">
      <div>
        {dirty ? (
          <span className="tl-summary">
            {added > 0 && <b className="add">+{added} to add</b>}
            {added > 0 && removed > 0 && ' · '}
            {removed > 0 && <b className="remove">−{removed} to remove</b>}
          </span>
        ) : (
          <span className="tl-summary muted">No changes yet</span>
        )}
        {warning && <small className="tl-warning">{warning}</small>}
      </div>
      <div className="tl-savebar-actions">
        {dirty && (
          <button type="button" className="lp-link" onClick={onReset} disabled={saving}>
            Reset
          </button>
        )}
        <button type="button" className="lp-outline" onClick={onCancel} disabled={saving}>
          Cancel
        </button>
        <button type="button" className="lp-primary" onClick={onSave} disabled={!dirty || saving}>
          {saving ? 'Saving…' : saveLabel}
        </button>
      </div>
    </div>
  );
}
