import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Download,
  ExternalLink,
  Search,
  Sparkles,
  Users,
} from 'lucide-react';
import { useArena } from '../context/ArenaContext';
import { buildMasterAttendees, downloadCSV, formatDate } from '../utils/helpers';

export const AttendeesView: React.FC = () => {
  const { state, recordAudit } = useArena();
  const [search, setSearch] = useState('');

  const { attendees, totalRegistrations, duplicatesSkipped } = useMemo(
    () => buildMasterAttendees(state.participants, state.events),
    [state.participants, state.events]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return attendees;
    return attendees.filter(
      (a) =>
        a.name.toLowerCase().includes(q) ||
        a.email.toLowerCase().includes(q) ||
        a.mobile.toLowerCase().includes(q) ||
        a.eventNames.some((n) => n.toLowerCase().includes(q))
    );
  }, [attendees, search]);

  const handleExport = () => {
    downloadCSV(
      'b2b-arena-master-attendees.csv',
      ['Name', 'Email', 'Mobile Number', 'LinkedIn Link', 'Events Attended', 'Total Check-ins'],
      filtered.map((a) => [
        a.name,
        a.email,
        a.mobile,
        a.linkedin,
        a.eventNames.join(' | '),
        String(a.totalCheckIns),
      ])
    );
    recordAudit(
      'export',
      'attendees.export_csv',
      `Exported ${filtered.length} unique attendee profile${filtered.length === 1 ? '' : 's'} to CSV.`
    );
  };

  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-4 border-b border-border-subtle pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="label-kicker">Master Directory · Auto-Deduplicated</p>
          <h1 className="mt-1 font-display text-2xl font-semibold tracking-tight text-ink sm:mt-1.5 sm:text-3xl">
            Attendees
          </h1>
          <p className="mt-1 hidden max-w-2xl text-sm text-ink-muted sm:block">
            Every participant uploaded across all events is automatically synced here — one
            profile per normalized email address.
          </p>
        </div>

        <button type="button" onClick={handleExport} className="btn-secondary">
          <Download className="h-4 w-4" />
          Export CSV
        </button>
      </header>

      {/* Deduplication summary strip: compact 3-col on mobile */}
      <section className="grid grid-cols-3 gap-2 sm:gap-3.5">
        <div className="card-surface p-3 sm:p-4 flex items-center gap-3">
          <span className="hidden sm:inline-flex h-10 w-10 items-center justify-center rounded-xl bg-brand-teal-soft text-brand-teal">
            <Users className="h-5 w-5" />
          </span>
          <div>
            <p className="font-display text-xl font-semibold text-ink sm:text-2xl">{attendees.length}</p>
            <p className="text-[10px] text-ink-subtle sm:text-xs">Unique</p>
          </div>
        </div>
        <div className="card-surface p-3 sm:p-4 flex items-center gap-3">
          <span className="hidden sm:inline-flex h-10 w-10 items-center justify-center rounded-xl bg-canvas-subtle text-ink-secondary">
            <CheckCircle2 className="h-5 w-5" />
          </span>
          <div>
            <p className="font-display text-xl font-semibold text-ink sm:text-2xl">{totalRegistrations}</p>
            <p className="text-[10px] text-ink-subtle sm:text-xs">Registrations</p>
          </div>
        </div>
        <div className="card-surface p-3 sm:p-4 flex items-center gap-3">
          <span className="hidden sm:inline-flex h-10 w-10 items-center justify-center rounded-xl bg-brand-amber-light text-brand-orange-ink">
            <Sparkles className="h-5 w-5" />
          </span>
          <div>
            <p className="font-display text-xl font-semibold text-ink sm:text-2xl">{duplicatesSkipped}</p>
            <p className="text-[10px] text-ink-subtle sm:text-xs">Skipped</p>
          </div>
        </div>
      </section>

      {/* Search */}
      <div className="relative max-w-md">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-subtle" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search attendee name, email, mobile, or event…"
          className="input-field pl-9"
        />
      </div>

      {/* Mobile Card List (no horizontal table squeeze) */}
      <div className="space-y-2.5 sm:hidden">
        {filtered.map((a) => (
          <div key={`mob-${a.key}`} className="card-surface p-3.5 space-y-2">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-ink">{a.name}</p>
                <p className="truncate text-xs text-ink-secondary">{a.email}</p>
                {a.mobile && (
                  <p className="mt-0.5 font-mono text-[11px] text-ink-subtle">{a.mobile}</p>
                )}
              </div>
              {a.linkedin && (
                <a
                  href={a.linkedin}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex shrink-0 items-center gap-1 rounded-full bg-brand-teal-soft px-2.5 py-1 text-[11px] font-semibold text-brand-teal"
                >
                  LinkedIn <ExternalLink className="h-3 w-3" />
                </a>
              )}
            </div>
          </div>
        ))}
        {filtered.length === 0 && (
          <div className="card-surface p-8 text-center text-sm text-ink-subtle">
            No matching attendees found.
          </div>
        )}
      </div>

      {/* Desktop Table */}
      <div className="hidden sm:block card-surface overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-border-subtle bg-canvas-subtle/70">
              <tr>
                <th className="label-kicker px-4 py-3">Name</th>
                <th className="label-kicker px-4 py-3">Email</th>
                <th className="label-kicker px-4 py-3">Mobile Number</th>
                <th className="label-kicker px-4 py-3">LinkedIn Link</th>
                <th className="label-kicker px-4 py-3 text-right">First Seen</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-subtle">
              {filtered.map((a) => (
                <tr key={a.key} className="hover:bg-canvas-subtle/40 transition-colors">
                  <td className="px-3.5 py-3 max-w-[180px] font-semibold text-ink">
                    <p className="truncate" title={a.name}>{a.name}</p>
                  </td>
                  <td className="px-3.5 py-3 max-w-[200px] text-xs text-ink-secondary">
                    <p className="truncate" title={a.email}>{a.email}</p>
                  </td>
                  <td className="px-4 py-3.5 whitespace-nowrap text-xs text-ink-secondary font-mono">
                    {a.mobile || '—'}
                  </td>
                  <td className="px-4 py-3.5 whitespace-nowrap">
                    {a.linkedin ? (
                      <a
                        href={a.linkedin}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 whitespace-nowrap text-xs font-medium text-brand-teal hover:underline"
                      >
                        LinkedIn Profile
                        <ExternalLink className="h-3 w-3 shrink-0" />
                      </a>
                    ) : (
                      <span className="text-xs text-ink-subtle">—</span>
                    )}
                  </td>
                  <td className="px-4 py-3.5 whitespace-nowrap text-right text-xs text-ink-subtle">
                    {formatDate(a.firstSeenAt)}
                  </td>
                </tr>
              ))}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-4 py-10 text-center text-sm text-ink-subtle">
                    No matching attendees found.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
