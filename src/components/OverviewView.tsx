import React, { useMemo } from "react";
import {
  ArrowUpRight,
  CalendarClock,
  CheckCircle2,
  Mail,
} from "lucide-react";
import { useArena } from "../context/ArenaContext";
import type { NavSection } from "../types";
import { formatDate, formatTime } from "../utils/helpers";
import { EventStatusBadge, RoleBadge } from "./ui/RoleBadge";
import { ArenaIcon } from "./ui/ArenaIcon";

interface OverviewViewProps {
  onNavigate: (section: NavSection, eventId?: string) => void;
}

export const OverviewView: React.FC<OverviewViewProps> = ({ onNavigate }) => {
  const { state, currentUser, isManager, isCoLead, updateTaskStatus } = useArena();

  const isPartner = currentUser?.role === "partner";

  const myOpenTasks = useMemo(() => {
    if (!currentUser || isPartner) return [];
    const tasks = state.tasks || [];
    const mine = tasks.filter((t) => t.assignedToId === currentUser.id && t.status !== "completed");
    if (mine.length > 0) return mine;
    return isManager ? tasks.filter((t) => t.status !== "completed") : [];
  }, [state.tasks, currentUser, isManager, isPartner]);

  const stats = useMemo(() => {
    const visibleEvents =
      isManager || !currentUser
        ? state.events
        : isPartner
          ? state.events.filter(
              (e) => e.status !== "draft" && (currentUser.assignedEventIds || []).includes(e.id),
            )
          : state.events.filter(
              (e) => e.status !== "draft" && e.assignedVolunteerIds.includes(currentUser.id),
            );
    const ids = new Set(visibleEvents.map((e) => e.id));
    const registrations = state.participants.filter((p) => ids.has(p.eventId));
    return {
      events: visibleEvents
        .filter((e) => !["archived", "completed"].includes(e.status))
        .sort(
          (a, b) =>
            Number(b.status === "live") - Number(a.status === "live") ||
            a.date.localeCompare(b.date),
        ),
      totals: [
        {
          label: "Registrations",
          value: registrations.length,
          icon: "registrations" as const,
        },
        {
          label: "Check-ins",
          value: registrations.filter((p) => p.checkedIn).length,
          icon: "checkins" as const,
        },
        {
          label: "Capacity",
          value: visibleEvents.reduce((total, e) => total + e.capacity, 0),
          icon: "capacity" as const,
        },
      ],
    };
  }, [state.events, state.participants, isManager, currentUser, isPartner]);

  if (!currentUser) return null;

  const live = stats.events.find((event) => event.status === "live");
  const now = new Date();
  const today = [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, "0"),
    String(now.getDate()).padStart(2, "0"),
  ].join("-");
  const remaining = stats.events.filter((event) => event !== live);
  const upcoming = remaining.filter((event) => event.status !== "draft" && event.date >= today);
  const other = remaining.filter((event) => !upcoming.includes(event));
  const guests = live ? state.participants.filter((p) => p.eventId === live.id) : [];
  const checked = guests.filter((p) => p.checkedIn).length;
  const percent = guests.length ? Math.round((checked * 100) / guests.length) : 0;
  const canScan =
    isManager ||
    (!isPartner &&
      currentUser.canScanQR &&
      live?.volunteerScanEnabled &&
      live.assignedVolunteerIds.includes(currentUser.id));
  const visibleChannels = new Set([
    "general",
    "announcements",
    ...(state.chatGroups || []).map((group) => group.id),
    ...stats.events.map((event) => event.id),
  ]);

  return (
    <div className="overview-view space-y-5 sm:space-y-6">
      <header className="overview-intro">
        <div className="overview-intro-copy">
          <p className="label-kicker text-brand-teal">
            Overview <span aria-hidden="true">/</span>{" "}
            {new Date().toLocaleDateString("en-GB", {
              weekday: "long",
              day: "numeric",
              month: "long",
            })}
          </p>
          <h1 className="mt-2 text-3xl font-semibold leading-tight sm:text-4xl">
            Welcome back, {currentUser.name.split(" ")[0]}
          </h1>
          <button type="button" className="intro-action" onClick={() => onNavigate("events")}>
            {isManager ? "Manage events" : "My events"} <ArrowUpRight size={16} />
          </button>
        </div>
        <img
          className="overview-pavilion"
          src="/arena-pavilion.png"
          alt=""
          aria-hidden="true"
          width={900}
          height={470}
          decoding="async"
        />
      </header>

      <dl
        aria-label="All visible events"
        className="grid grid-cols-3 gap-2 sm:gap-4"
      >
        {stats.totals.map(({ label, value, icon }) => (
          <div
            key={label}
            className="card-surface stat-card relative flex min-w-0 flex-col-reverse justify-center gap-1 p-3 sm:min-h-[100px] sm:px-5"
          >
            <dt className="text-[11px] font-medium text-ink-muted sm:text-sm">
              {label}
            </dt>
            <dd className="flex flex-col font-display text-2xl font-bold leading-none tabular-nums sm:text-3xl">
              <ArenaIcon name={icon} className="stat-icon" />
              {value.toLocaleString()}
              <button
                type="button"
                className="stat-action"
                aria-label={`View ${label.toLowerCase()}`}
                title={`View ${label.toLowerCase()}`}
                onClick={() => {
                  if (icon === "registrations" && isManager) onNavigate("attendees");
                  else if (icon === "checkins" && canScan) onNavigate("scanner", live?.id);
                  else onNavigate("events");
                }}
              />
            </dd>
          </div>
        ))}
      </dl>

      <div className="overview-columns grid grid-cols-1 gap-5" data-partner={isPartner || undefined}>
        <section
          aria-label="Event schedule"
          className="min-w-0 space-y-5"
        >
          {live && (
            <article className="live-surface rounded-2xl p-5 text-ink sm:p-6">
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="label-kicker live-pill inline-flex items-center gap-2 text-brand-teal">
                    <span className="h-2 w-2 rounded-full bg-brand-amber" />
                    Live check-in
                  </p>
                  <h2 className="mt-3 text-2xl font-semibold leading-tight sm:text-3xl">
                    {live.name}
                  </h2>
                  <dl className="live-details mt-4">
                    <div><dt>Date &amp; time</dt><dd>{formatDate(live.date)} · {formatTime(live.time)}</dd></div>
                    <div><dt>Venue</dt><dd>{live.venue}</dd></div>
                  </dl>
                </div>
                <div className="relative flex h-20 w-20 shrink-0 flex-col items-center justify-center sm:h-28 sm:w-28">
                  <svg
                    className="absolute inset-0 -rotate-90"
                    viewBox="0 0 100 100"
                    aria-hidden="true"
                  >
                    <circle
                      cx="50"
                      cy="50"
                      r="45"
                      fill="none"
                      stroke="#087986"
                      strokeOpacity=".15"
                      strokeWidth="6"
                    />
                    <circle
                      cx="50"
                      cy="50"
                      r="45"
                      fill="none"
                      stroke="currentColor"
                      className="text-brand-teal"
                      strokeWidth="6"
                      pathLength="100"
                      strokeDasharray={`${percent} 100`}
                      strokeLinecap={percent ? "round" : "butt"}
                    />
                  </svg>
                  <span className="font-display text-lg font-bold sm:text-2xl">{percent}%</span>
                  <span className="text-[10px] text-ink-muted sm:text-xs">Checked in</span>
                </div>
              </div>
              <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-brand-teal/20 pt-4">
                <p className="text-sm text-ink-muted">
                  <strong className="text-ink">
                    {checked} of {guests.length}
                  </strong>{" "}
                  checked in
                </p>
                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    className="text-sm font-semibold hover:underline"
                    onClick={() => onNavigate("events", live.id)}
                  >
                    View event
                  </button>
                  {canScan && (
                    <button type="button" className="btn-primary" onClick={() => onNavigate("scanner", live.id)}>
                      Scan QR
                    </button>
                  )}
                </div>
              </div>
            </article>
          )}
          {[
            { title: "Upcoming events", events: upcoming },
            { title: "Drafts & past events", events: other },
          ].map(
            ({ title, events }) =>
              (events.length > 0 || title === "Upcoming events") && (
                <div key={title} className="card-surface px-4 sm:px-5">
                  <div className="flex items-center justify-between gap-2 py-3">
                    <h2 className="text-xl font-semibold">{title}</h2>
                    <button
                      type="button"
                      onClick={() => onNavigate("events")}
                      className="flex items-center gap-1 text-xs font-semibold text-brand-orange-ink hover:underline"
                    >
                      View all <ArrowUpRight size={15} />
                    </button>
                  </div>
                  {!events.length && (
                    <p className="pb-5 text-sm text-ink-muted">No upcoming events.</p>
                  )}
                  {events.map((evt) => (
                    <button
                      type="button"
                      key={evt.id}
                      onClick={() => onNavigate("events", evt.id)}
                      className="group flex w-full items-center gap-3 border-t border-border-subtle py-4 text-left"
                    >
                      <span className="flex w-12 shrink-0 flex-col items-center rounded-lg bg-canvas-subtle py-2">
                        <span className="label-kicker text-brand-orange-ink">
                          {formatDate(evt.date).split(" ")[1]}
                        </span>
                        <span className="font-display text-xl font-bold leading-6">
                          {evt.date.slice(-2)}
                        </span>
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block font-display font-semibold group-hover:text-brand-orange-ink">
                          {evt.name}
                        </span>
                        <span className="my-1 block text-xs leading-relaxed text-ink-muted">
                          {evt.date.slice(0, 4)} · {formatTime(evt.time)} · {evt.venue}
                        </span>
                        <EventStatusBadge status={evt.status} />
                      </span>
                      <ArrowUpRight size={17} className="shrink-0 text-ink-subtle" />
                    </button>
                  ))}
                </div>
              ),
          )}

          {isCoLead && (
            <div className="rounded-xl border border-brand-teal/25 bg-brand-teal-soft/60 p-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="label-kicker text-brand-teal">Co-Lead Special Access</p>
                <h3 className="mt-0.5 font-display text-base font-semibold text-ink">
                  Email Automation Studio
                </h3>
                <p className="text-xs text-ink-muted">
                  Configure OAuth Client ID/Secret, edit HTML QR templates, and dispatch event
                  emails.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate("email_automation")}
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
          <section className="min-w-0 space-y-5">
            {/* Assigned Tasks Snapshot */}
            <div className="card-surface px-5 pb-5 pt-3">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="mt-0.5 font-display text-lg font-semibold text-ink">Open tasks</h2>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate("tasks")}
                  className="text-xs font-semibold text-brand-orange-ink hover:underline"
                >
                  View all
                </button>
              </div>
              <div className="divide-y divide-border-subtle">
                {myOpenTasks.slice(0, 3).map((t) => (
                  <div key={t.id} className="flex items-start justify-between gap-3 py-3 last:pb-0">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-ink">{t.title}</p>
                      <p className="mt-0.5 flex items-center gap-1.5 text-[11px] text-ink-subtle">
                        <CalendarClock className="h-3 w-3 text-brand-teal" />
                        Due {formatDate(t.deadline)} · {t.assignedToName}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => updateTaskStatus(t.id, "completed")}
                      className="inline-flex shrink-0 items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-800 hover:bg-emerald-100"
                      aria-label={`Complete ${t.title}`}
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

            <div className="card-surface px-5 pb-5 pt-3">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="mt-0.5 font-display text-lg font-semibold text-ink">Team chat</h2>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate("chat")}
                  className="text-xs font-semibold text-brand-orange-ink hover:underline"
                >
                  Open chat
                </button>
              </div>
              <div className="divide-y divide-border-subtle">
                {state.messages
                  .filter((message) => visibleChannels.has(message.channel))
                  .slice(-3)
                  .reverse()
                  .map((msg) => (
                    <div key={msg.id} className="py-3 last:pb-0">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="text-sm font-semibold text-ink">{msg.senderName}</span>
                          <RoleBadge role={msg.senderRole} compact />
                        </div>
                        <span className="shrink-0 text-[10px] text-ink-subtle">
                          #
                          {msg.channel === "announcements"
                            ? "announce"
                            : msg.channel === "general"
                              ? "general"
                              : "event"}
                        </span>
                      </div>
                      <p className="mt-1.5 line-clamp-2 text-sm leading-relaxed text-ink-secondary">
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
