import React, { useMemo } from 'react';
import {
  Activity,
  ArrowUpRight,
  CalendarClock,
  CalendarDays,
  CheckCircle2,
  Mail,
  MessageSquare,
  Plus,
  QrCode,
  Users,
} from 'lucide-react';
import { useArena } from '../context/ArenaContext';
import type { NavSection } from '../types';
import { formatDate, formatTime } from '../utils/helpers';
import { EventStatusBadge, RoleBadge } from './ui/RoleBadge';

interface OverviewViewProps {
  onNavigate: (section: NavSection, eventId?: string) => void;
}

export const OverviewView: React.FC<OverviewViewProps> = ({ onNavigate }) => {
  const { state, currentUser, isManager, isCoLead, updateTaskStatus } = useArena();

  const isPartner = currentUser?.role === 'partner';

  const myOpenTasks = useMemo(() => {
    if (!currentUser || isPartner) return [];
    const tasks = state.tasks || [];
    const mine = tasks.filter((t) => t.assignedToId === currentUser.id && t.status !== 'completed');
    if (mine.length > 0) return mine;
    return isManager ? tasks.filter((t) => t.status !== 'completed') : [];
  }, [state.tasks, currentUser, isManager, isPartner]);

  const stats = useMemo(() => {
    const visibleEvents =
      isManager || !currentUser
        ? state.events
        : isPartner
          ? state.events.filter(
              (e) =>
                e.status !== 'draft' &&
                (currentUser.assignedEventIds || []).includes(e.id)
            )
          : state.events.filter(
              (e) => e.status !== 'draft' && e.assignedVolunteerIds.includes(currentUser.id)
            );
    const totalEvents = visibleEvents.length;
    const ongoingEvents = visibleEvents.filter(
      (e) => e.status === 'live' || e.status === 'published' || e.volunteerScanEnabled
    ).length;
    const localOnlyEvents = visibleEvents.filter((e) => e.status === 'draft').length;
    const activeTeamMembers = state.users.filter((u) => u.active).length;
    const volunteerCount = state.users.filter((u) => u.active && u.role === 'volunteer').length;

    return {
      totalEvents,
      ongoingEvents,
      localOnlyEvents,
      activeTeamMembers,
      volunteerCount,
    };
  }, [state.events, state.users, isManager, currentUser]);

  if (!currentUser) return null;

  return (
    <div className="space-y-5 sm:space-y-8">
      {/* Header */}
      <header className="flex flex-col gap-3 border-b border-border-subtle pb-4 sm:flex-row sm:items-end sm:justify-between sm:gap-4 sm:pb-6">
        <div>
          <div className="flex items-center gap-2.5">
            <p className="label-kicker">b2b arena · Overview</p>
            <span className="hidden sm:inline-flex">
              <RoleBadge role={currentUser.role} compact />
            </span>
          </div>
          <h1 className="mt-1 font-display text-2xl font-semibold tracking-tight text-ink sm:mt-2 sm:text-4xl">
            Good to see you, {currentUser.name.split(' ')[0]}
          </h1>
          <p className="mt-1.5 hidden max-w-2xl text-sm text-ink-muted sm:block">
            {isManager
              ? 'Monitor events, participant uploads, check-in velocity, and live communication across BacktoBase.'
              : isPartner
                ? 'Read-only partner view of your assigned event(s) and live check-in progress.'
                : currentUser.canScanQR
                  ? 'Your check-in desk is active. Open the QR Scanner for events unlocked by your team lead.'
                  : 'Your account can view events, participants, and central chat. Ask an Admin or Lead to unlock QR scan access.'}
          </p>
        </div>

        <div className="hidden lg:flex flex-wrap items-center gap-2.5">
          {isManager ? (
            <>
              <button
                type="button"
                onClick={() => onNavigate('events')}
                className="btn-primary"
              >
                {currentUser.role === 'admin' ? (
                  <>
                    <Plus className="h-4 w-4" />
                    Create Event
                  </>
                ) : (
                  <>
                    <CalendarDays className="h-4 w-4" />
                    Manage Events
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() => onNavigate('scanner')}
                className="btn-secondary"
              >
                <QrCode className="h-4 w-4" />
                Scan QR
              </button>
            </>
          ) : isPartner ? (
            <button
              type="button"
              onClick={() => onNavigate('events')}
              className="btn-primary"
            >
              <CalendarDays className="h-4 w-4" />
              View Assigned Events
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={() => onNavigate('scanner')}
                className="btn-primary"
              >
                <QrCode className="h-4 w-4" />
                Open QR Scanner
              </button>
              <button
                type="button"
                onClick={() => onNavigate('chat')}
                className="btn-secondary"
              >
                <MessageSquare className="h-4 w-4" />
                Central Chat
              </button>
            </>
          )}
        </div>
      </header>

      {/* KPI Strip: visible on tablet/desktop, hidden on mobile for minimal view */}
      <section className="hidden sm:grid grid-cols-3 gap-3.5">
        <div className="card-surface p-3 sm:p-5">
          <div className="flex items-center justify-between gap-1">
            <span className="label-kicker truncate text-[10px] sm:text-[11px]">
              <span className="sm:hidden">Events</span>
              <span className="hidden sm:inline">Total Events</span>
            </span>
            <CalendarDays className="hidden h-4 w-4 text-brand-orange-ink sm:block" />
          </div>
          <p className="mt-1.5 font-display text-2xl font-semibold text-ink sm:mt-3 sm:text-3xl">
            {stats.totalEvents}
          </p>
          <p className="mt-1 hidden text-xs text-ink-subtle sm:block">
            {isManager
              ? `${stats.localOnlyEvents} local only`
              : 'Assigned to you'}
          </p>
        </div>

        <div className="card-surface p-3 sm:p-5">
          <div className="flex items-center justify-between gap-1">
            <span className="label-kicker truncate text-[10px] sm:text-[11px]">
              <span className="sm:hidden">Ongoing</span>
              <span className="hidden sm:inline">Ongoing Events</span>
            </span>
            <Activity className="hidden h-4 w-4 text-brand-teal sm:block" />
          </div>
          <p className="mt-1.5 font-display text-2xl font-semibold text-ink sm:mt-3 sm:text-3xl">
            {stats.ongoingEvents}
          </p>
          <p className="mt-1 hidden text-xs text-ink-subtle sm:block">
            Team informed &amp; active
          </p>
        </div>

        <div className="card-surface p-3 sm:p-5">
          <div className="flex items-center justify-between gap-1">
            <span className="label-kicker truncate text-[10px] sm:text-[11px]">
              <span className="sm:hidden">Team</span>
              <span className="hidden sm:inline">Total Team Members</span>
            </span>
            <Users className="hidden h-4 w-4 text-canvas-dark sm:block" />
          </div>
          <p className="mt-1.5 font-display text-2xl font-semibold text-ink sm:mt-3 sm:text-3xl">
            {stats.activeTeamMembers}
          </p>
          <p className="mt-1 hidden text-xs text-ink-subtle sm:block">
            {stats.volunteerCount} volunteer{stats.volunteerCount === 1 ? '' : 's'} active
          </p>
        </div>
      </section>

      {/* Main asymmetric layout */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Events list */}
        <section className="lg:col-span-7 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="label-kicker">Schedule</p>
              <h2 className="mt-0.5 font-display text-xl font-semibold text-ink">
                Active & Upcoming Events
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('events')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-brand-orange-ink hover:underline"
            >
              View all <ArrowUpRight className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="space-y-3">
            {(isManager
              ? state.events
              : isPartner
                ? state.events.filter(
                    (e) =>
                      e.status !== 'draft' &&
                      (currentUser.assignedEventIds || []).includes(e.id)
                  )
                : state.events.filter(
                    (e) => e.status !== 'draft' && e.assignedVolunteerIds.includes(currentUser.id)
                  )
            ).map((evt) => {
              const evtParts = state.participants.filter((p) => p.eventId === evt.id);
              const evtChecked = evtParts.filter((p) => p.checkedIn).length;
              return (
                <button
                  key={evt.id}
                  type="button"
                  onClick={() => onNavigate('events', evt.id)}
                  className="card-surface group flex w-full items-center justify-between gap-3 p-3.5 text-left transition-all hover:border-border-strong hover:shadow-elevated sm:p-4"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                      <EventStatusBadge status={evt.status} />
                      {evt.volunteerScanEnabled && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-brand-amber-light px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-ink">
                          <QrCode className="h-3 w-3 text-brand-orange-ink" />
                          <span className="hidden sm:inline">Volunteer </span>Scan On
                        </span>
                      )}
                    </div>
                    <h3 className="mt-1.5 truncate font-display text-base font-semibold text-ink group-hover:text-brand-orange-ink sm:mt-2 sm:text-lg">
                      {evt.name}
                    </h3>
                    <p className="mt-0.5 truncate text-xs text-ink-muted">
                      {formatDate(evt.date)} · {formatTime(evt.time)} · {evt.venue}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2.5 text-right sm:gap-4">
                    <div>
                      <p className="font-display text-base font-semibold text-ink sm:text-lg">
                        {evtChecked}/{evtParts.length}
                      </p>
                      <p className="text-[10px] text-ink-subtle sm:text-[11px]">Checked in</p>
                    </div>
                    <ArrowUpRight className="h-4 w-4 text-ink-subtle transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-brand-orange-ink" />
                  </div>
                </button>
              );
            })}
          </div>

          {isCoLead && (
            <div className="rounded-xl border border-brand-teal/25 bg-brand-teal-soft/60 p-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="label-kicker text-brand-teal">Co-Lead Special Access</p>
                <h3 className="mt-0.5 font-display text-base font-semibold text-ink">
                  Email Automation Studio
                </h3>
                <p className="text-xs text-ink-muted">
                  Configure OAuth Client ID/Secret, edit HTML QR templates, and dispatch event emails.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('email_automation')}
                className="btn-teal shrink-0 text-xs"
              >
                <Mail className="h-3.5 w-3.5" />
                Open Studio
              </button>
            </div>
          )}
        </section>

        {/* Right column: Assigned Tasks + Central Chat Preview (hidden from external partners) */}
        {!isPartner && (
          <section className="lg:col-span-5 space-y-6">
            {/* Assigned Tasks Snapshot */}
            <div className="card-surface p-5">
              <div className="flex items-center justify-between">
                <div>
                  <p className="label-kicker">Action Items</p>
                  <h2 className="mt-0.5 font-display text-lg font-semibold text-ink">
                    Assigned Tasks
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('tasks')}
                  className="text-xs font-semibold text-brand-orange-ink hover:underline"
                >
                  View all
                </button>
              </div>
              <div className="mt-4 space-y-2.5">
                {myOpenTasks.slice(0, 3).map((t) => (
                  <div
                    key={t.id}
                    className="flex items-start justify-between gap-3 rounded-lg border border-border-subtle bg-canvas-subtle/60 p-3"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold text-ink">{t.title}</p>
                      <p className="mt-0.5 flex items-center gap-1.5 text-[11px] text-ink-subtle">
                        <CalendarClock className="h-3 w-3 text-brand-teal" />
                        Due {formatDate(t.deadline)} · {t.assignedToName}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => updateTaskStatus(t.id, 'completed')}
                      className="inline-flex shrink-0 items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[10px] font-semibold text-emerald-800 hover:bg-emerald-100"
                      title="Mark completed"
                    >
                      <CheckCircle2 className="h-3 w-3" />
                      Done
                    </button>
                  </div>
                ))}
                {myOpenTasks.length === 0 && (
                  <p className="text-xs text-ink-subtle">All assigned tasks are completed.</p>
                )}
              </div>
            </div>

            <div className="card-surface p-5">
            <div className="flex items-center justify-between">
              <div>
                <p className="label-kicker">Communication Hub</p>
                <h2 className="mt-0.5 font-display text-lg font-semibold text-ink">
                  Central Chat
                </h2>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('chat')}
                className="text-xs font-semibold text-brand-orange-ink hover:underline"
              >
                Open hub
              </button>
            </div>
            <div className="mt-4 space-y-3">
              {state.messages.slice(-3).reverse().map((msg) => (
                <div
                  key={msg.id}
                  className="rounded-lg border border-border-subtle bg-canvas-subtle/60 p-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="truncate text-xs font-semibold text-ink">
                        {msg.senderName}
                      </span>
                      <RoleBadge role={msg.senderRole} compact />
                    </div>
                    <span className="shrink-0 text-[10px] text-ink-subtle">
                      #{msg.channel === 'announcements' ? 'announce' : msg.channel === 'general' ? 'general' : 'event'}
                    </span>
                  </div>
                  <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-ink-secondary">
                    {msg.text}
                  </p>
                </div>
              ))}
            </div>
            </div>
          </section>
        )}
      </div>
    </div>
  );
};
