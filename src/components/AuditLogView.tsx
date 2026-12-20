import React, { useMemo, useState } from 'react';
import { ClipboardList, Search } from 'lucide-react';
import { useArena } from '../context/ArenaContext';
import type { AuditLogEntry } from '../types';
import { formatTimestamp } from '../utils/helpers';
import { RoleBadge } from './ui/RoleBadge';

const CATEGORY_STYLES: Record<AuditLogEntry['category'], string> = {
  event: 'bg-brand-orange-soft text-brand-orange-ink border-brand-orange/20',
  import: 'bg-brand-teal-soft text-brand-teal border-brand-teal/20',
  export: 'bg-canvas-subtle text-ink-secondary border-border-strong',
  ticket: 'bg-brand-amber-light text-ink border-brand-amber/30',
  attendance: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  user: 'bg-canvas-dark text-white border-canvas-dark',
  email: 'bg-brand-teal-soft text-brand-teal border-brand-teal/20',
};

export const AuditLogView: React.FC = () => {
  const { state } = useArena();
  const [category, setCategory] = useState<'all' | AuditLogEntry['category']>('all');
  const [search, setSearch] = useState('');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return state.auditLogs.filter((entry) => {
      if (category !== 'all' && entry.category !== category) return false;
      if (!q) return true;
      return (
        entry.summary.toLowerCase().includes(q) ||
        entry.actorName.toLowerCase().includes(q) ||
        entry.action.toLowerCase().includes(q)
      );
    });
  }, [state.auditLogs, category, search]);

  return (
    <div className="space-y-6">
      <header className="border-b border-border-subtle pb-4 sm:pb-5">
        <p className="label-kicker">Governance & Accountability</p>
        <h1 className="mt-1 font-display text-2xl font-semibold tracking-tight text-ink sm:mt-1.5 sm:text-3xl">
          Audit Log
        </h1>
        <p className="mt-1 hidden max-w-2xl text-sm text-ink-muted sm:block">
          Local record of event changes, one-active-event switches, CSV imports/exports, ticket
          revocations & reissues, attendance updates, role changes, and email dispatches.
        </p>
      </header>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-nowrap gap-1.5 overflow-x-auto pb-1 sm:flex-wrap sm:overflow-visible sm:pb-0">
          {(['all', 'event', 'import', 'export', 'ticket', 'attendance', 'user', 'email'] as const).map(
            (cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategory(cat)}
                className={`min-h-[38px] shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold capitalize transition-colors ${
                  category === cat
                    ? 'bg-canvas-dark text-white'
                    : 'border border-border-subtle bg-canvas-card text-ink-muted hover:text-ink'
                }`}
              >
                {cat}
              </button>
            )
          )}
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-subtle" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter actions or actor…"
            className="input-field pl-9"
          />
        </div>
      </div>

      <div className="card-surface overflow-hidden">
        <div className="divide-y divide-border-subtle">
          {filtered.map((entry) => (
            <div
              key={entry.id}
              className="flex flex-col gap-2 px-5 py-4 hover:bg-canvas-subtle/40 transition-colors sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${CATEGORY_STYLES[entry.category]}`}
                  >
                    {entry.category}
                  </span>
                  <span className="font-mono text-[11px] text-ink-subtle">{entry.action}</span>
                </div>
                <p className="text-sm text-ink">{entry.summary}</p>
              </div>
              <div className="flex shrink-0 items-center gap-2.5 sm:flex-col sm:items-end sm:gap-1">
                <div className="flex items-center gap-1.5">
                  <span className="text-xs font-semibold text-ink-secondary">
                    {entry.actorName}
                  </span>
                  <RoleBadge role={entry.actorRole} compact />
                </div>
                <span className="text-[11px] text-ink-subtle">
                  {formatTimestamp(entry.createdAt)}
                </span>
              </div>
            </div>
          ))}
          {filtered.length === 0 && (
            <div className="flex flex-col items-center justify-center py-12 text-center text-sm text-ink-subtle">
              <ClipboardList className="mb-2 h-6 w-6 text-border-strong" />
              No audit events match your filter.
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
