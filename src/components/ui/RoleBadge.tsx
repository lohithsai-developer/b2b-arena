import React from 'react';
import { ROLE_LABELS } from '../../data/seed';
import type { EventStatus, Role } from '../../types';

export const RoleBadge: React.FC<{ role: Role; compact?: boolean }> = ({ role, compact }) => {
  const styles: Record<Role, string> = {
    admin: 'bg-canvas-dark text-white',
    team_lead: 'bg-brand-orange-soft text-brand-orange-ink border border-brand-orange/20',
    co_lead: 'bg-brand-teal-soft text-brand-teal border border-brand-teal/20',
    volunteer: 'bg-brand-amber-light text-ink border border-brand-amber/30',
    partner: 'bg-canvas-subtle text-ink-secondary border border-border-strong',
  };

  return (
    <span
      className={`inline-flex items-center rounded-full font-semibold tracking-wide ${
        compact ? 'px-2 py-0.5 text-[10px] uppercase' : 'px-2.5 py-1 text-[11px] uppercase'
      } ${styles[role]}`}
    >
      {ROLE_LABELS[role]}
    </span>
  );
};

export const EventStatusBadge: React.FC<{ status: EventStatus }> = ({ status }) => {
  const config: Record<EventStatus, { label: string; cls: string; dot: string }> = {
    draft: {
      label: 'Local Only',
      cls: 'bg-canvas-subtle text-ink-muted border border-border-strong',
      dot: 'bg-ink-subtle',
    },
    published: {
      label: 'Team Informed',
      cls: 'bg-brand-teal-soft text-brand-teal border border-brand-teal/20',
      dot: 'bg-brand-teal',
    },
    live: {
      label: 'Live Check-in',
      cls: 'bg-brand-orange-soft text-brand-orange-ink border border-brand-orange/25',
      dot: 'bg-brand-orange animate-pulse',
    },
    completed: {
      label: 'Completed',
      cls: 'bg-emerald-50 text-emerald-800 border border-emerald-200',
      dot: 'bg-emerald-600',
    },
    archived: {
      label: 'Archived',
      cls: 'bg-canvas-subtle text-ink-subtle border border-border-subtle',
      dot: 'bg-ink-subtle/60',
    },
  };

  const c = config[status];
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide ${c.cls}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${c.dot}`} />
      {c.label}
    </span>
  );
};
