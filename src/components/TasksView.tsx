import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  CalendarClock,
  CheckCircle2,
  Circle,
  Clock,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { useArena } from '../context/ArenaContext';
import { ROLE_LABELS } from '../data/seed';
import type { TaskPriority } from '../types';
import { formatDate } from '../utils/helpers';
import { RoleBadge } from './ui/RoleBadge';

function getTodayISO(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
}

function addDaysISO(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
}

const PRIORITY_STYLES: Record<TaskPriority, string> = {
  high: 'bg-brand-orange-soft text-brand-orange-ink border-brand-orange/25',
  medium: 'bg-brand-amber-light text-ink border-brand-amber/30',
  low: 'bg-canvas-subtle text-ink-muted border-border-subtle',
};

export const TasksView: React.FC = () => {
  const { state, currentUser, isManager, createTask, updateTaskStatus, deleteTask } = useArena();

  const [filter, setFilter] = useState<'all' | 'mine' | 'open' | 'completed'>(
    isManager ? 'all' : 'mine'
  );
  const [search, setSearch] = useState('');
  const [showModal, setShowModal] = useState(false);

  const assignableMembers = useMemo(
    () => state.users.filter((u) => u.active && u.role !== 'partner'),
    [state.users]
  );

  const [form, setForm] = useState({
    title: '',
    description: '',
    eventId: '',
    assignedToId: assignableMembers[0]?.id || '',
    deadline: addDaysISO(1),
    priority: 'medium' as TaskPriority,
  });

  const today = getTodayISO();
  const allTasks = state.tasks || [];

  // Volunteers see tasks assigned to them; Managers see all team tasks
  const scopedTasks = useMemo(() => {
    if (!currentUser) return [];
    if (isManager) return allTasks;
    return allTasks.filter((t) => t.assignedToId === currentUser.id);
  }, [allTasks, currentUser, isManager]);

  const stats = useMemo(() => {
    const open = scopedTasks.filter((t) => t.status !== 'completed').length;
    const completed = scopedTasks.filter((t) => t.status === 'completed').length;
    const overdue = scopedTasks.filter(
      (t) => t.status !== 'completed' && t.deadline && t.deadline < today
    ).length;
    return { total: scopedTasks.length, open, completed, overdue };
  }, [scopedTasks, today]);

  const filteredTasks = useMemo(() => {
    const q = search.trim().toLowerCase();
    return scopedTasks.filter((t) => {
      if (filter === 'mine' && t.assignedToId !== currentUser?.id) return false;
      if (filter === 'open' && t.status === 'completed') return false;
      if (filter === 'completed' && t.status !== 'completed') return false;
      if (!q) return true;
      return (
        t.title.toLowerCase().includes(q) ||
        t.description.toLowerCase().includes(q) ||
        t.assignedToName.toLowerCase().includes(q) ||
        t.assignedByName.toLowerCase().includes(q)
      );
    });
  }, [scopedTasks, filter, search, currentUser]);

  const eventMap = useMemo(
    () => new Map(state.events.map((e) => [e.id, e.name])),
    [state.events]
  );

  const handleAssignSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.title.trim() || !form.assignedToId || !form.deadline) return;
    createTask({
      title: form.title,
      description: form.description,
      eventId: form.eventId || undefined,
      assignedToId: form.assignedToId,
      deadline: form.deadline,
      priority: form.priority,
    });
    setForm({
      title: '',
      description: '',
      eventId: '',
      assignedToId: assignableMembers[0]?.id || '',
      deadline: addDaysISO(1),
      priority: 'medium',
    });
    setShowModal(false);
  };

  return (
    <div className="space-y-5 sm:space-y-6">
      <header className="flex flex-col gap-3 border-b border-border-subtle pb-4 sm:flex-row sm:items-end sm:justify-between sm:gap-4 sm:pb-5">
        <div>
          <p className="label-kicker">Team Operations</p>
          <h1 className="mt-1 font-display text-2xl font-semibold tracking-tight text-ink sm:mt-1.5 sm:text-3xl">
            Assigned Tasks
          </h1>
          <p className="mt-1 hidden max-w-2xl text-sm text-ink-muted sm:block">
            {isManager
              ? 'Assign action items with deadlines to team members and track completion in real time.'
              : 'View tasks assigned to you by Admin, Team Lead, or Co-Lead and update your progress.'}
          </p>
        </div>

        {isManager && (
          <button
            type="button"
            onClick={() => {
              setForm((prev) => ({
                ...prev,
                assignedToId: prev.assignedToId || assignableMembers[0]?.id || '',
              }));
              setShowModal(true);
            }}
            className="btn-primary"
          >
            <Plus className="h-4 w-4" />
            Assign Task
          </button>
        )}
      </header>

      {/* KPI Strip: compact 4-col row on mobile */}
      <section className="grid grid-cols-4 gap-2 sm:gap-3.5">
        <div className="card-surface p-2.5 sm:p-4">
          <p className="label-kicker truncate text-[9px] sm:text-[11px]">Total</p>
          <p className="mt-1 font-display text-xl font-semibold text-ink sm:mt-2 sm:text-2xl">
            {stats.total}
          </p>
        </div>
        <div className="card-surface p-2.5 sm:p-4">
          <p className="label-kicker truncate text-[9px] sm:text-[11px]">Open</p>
          <p className="mt-1 font-display text-xl font-semibold text-brand-teal sm:mt-2 sm:text-2xl">
            {stats.open}
          </p>
        </div>
        <div className="card-surface p-2.5 sm:p-4">
          <p className="label-kicker truncate text-[9px] sm:text-[11px]">Overdue</p>
          <p
            className={`mt-1 font-display text-xl font-semibold sm:mt-2 sm:text-2xl ${
              stats.overdue > 0 ? 'text-brand-orange-ink' : 'text-ink'
            }`}
          >
            {stats.overdue}
          </p>
        </div>
        <div className="card-surface p-2.5 sm:p-4">
          <p className="label-kicker truncate text-[9px] sm:text-[11px]">Done</p>
          <p className="mt-1 font-display text-xl font-semibold text-emerald-700 sm:mt-2 sm:text-2xl">
            {stats.completed}
          </p>
        </div>
      </section>

      {/* Filter & Search Bar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-nowrap gap-2 overflow-x-auto pb-1 sm:flex-wrap sm:overflow-visible sm:pb-0">
          {(
            [
              ...(isManager ? ([{ id: 'all', label: 'All Team Tasks' }] as const) : []),
              { id: 'mine', label: 'Assigned to Me' },
              { id: 'open', label: 'Pending / In Progress' },
              { id: 'completed', label: 'Completed' },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setFilter(item.id)}
              className={`min-h-[38px] shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                filter === item.id
                  ? 'bg-canvas-dark text-white'
                  : 'border border-border-subtle bg-canvas-card text-ink-muted hover:text-ink'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-subtle" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search tasks or assignee…"
            className="input-field pl-9"
          />
        </div>
      </div>

      {/* Tasks List */}
      <div className="space-y-3">
        {filteredTasks.map((t) => {
          const isCompleted = t.status === 'completed';
          const isOverdue = !isCompleted && t.deadline && t.deadline < today;
          const isDueToday = !isCompleted && t.deadline === today;
          const canUpdate = isManager || t.assignedToId === currentUser?.id;
          const linkedEvent = t.eventId ? eventMap.get(t.eventId) : undefined;

          return (
            <article
              key={t.id}
              className={`card-surface flex flex-col gap-4 p-5 transition-all sm:flex-row sm:items-center sm:justify-between ${
                isCompleted ? 'bg-canvas-subtle/50' : 'hover:shadow-elevated'
              }`}
            >
              <div className="min-w-0 flex-1 space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${PRIORITY_STYLES[t.priority]}`}
                  >
                    {t.priority} priority
                  </span>

                  {isCompleted ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[10px] font-semibold uppercase text-emerald-800">
                      <CheckCircle2 className="h-3 w-3" />
                      Completed
                    </span>
                  ) : isOverdue ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-red-50 px-2.5 py-0.5 text-[10px] font-semibold uppercase text-red-700">
                      <AlertCircle className="h-3 w-3" />
                      Overdue · {formatDate(t.deadline)}
                    </span>
                  ) : isDueToday ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-brand-amber-light px-2.5 py-0.5 text-[10px] font-semibold uppercase text-brand-orange-ink">
                      <Clock className="h-3 w-3" />
                      Due Today
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 rounded-full bg-canvas-subtle px-2.5 py-0.5 text-[10px] font-semibold text-ink-secondary">
                      <CalendarClock className="h-3 w-3 text-brand-teal" />
                      Due {formatDate(t.deadline)}
                    </span>
                  )}

                  {linkedEvent && (
                    <span className="rounded-full bg-brand-teal-soft px-2.5 py-0.5 text-[10px] font-semibold text-brand-teal">
                      {linkedEvent}
                    </span>
                  )}
                </div>

                <h2
                  className={`font-display text-lg font-semibold ${
                    isCompleted ? 'line-through text-ink-secondary' : 'text-ink'
                  }`}
                >
                  {t.title}
                </h2>

                {t.description && (
                  <p className="text-xs leading-relaxed text-ink-muted">{t.description}</p>
                )}

                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-1 text-[11px] text-ink-subtle">
                  <span>
                    Assigned to <strong className="text-ink-secondary">{t.assignedToName}</strong>
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    By <strong className="text-ink-secondary">{t.assignedByName}</strong>
                    <RoleBadge role={t.assignedByRole} compact />
                  </span>
                </div>
              </div>

              {/* Status Controls */}
              <div className="flex shrink-0 flex-wrap items-center gap-2 border-t border-border-subtle pt-3 sm:border-t-0 sm:pt-0">
                {canUpdate && !isCompleted && (
                  <>
                    {t.status === 'pending' && (
                      <button
                        type="button"
                        onClick={() => updateTaskStatus(t.id, 'in_progress')}
                        className="btn-secondary py-1.5 text-xs"
                      >
                        <Circle className="h-3.5 w-3.5 text-brand-teal" />
                        Start Task
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => updateTaskStatus(t.id, 'completed')}
                      className="btn-primary py-1.5 text-xs"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Mark Completed
                    </button>
                  </>
                )}

                {canUpdate && isCompleted && (
                  <button
                    type="button"
                    onClick={() => updateTaskStatus(t.id, 'pending')}
                    className="btn-secondary py-1.5 text-xs"
                  >
                    Reopen
                  </button>
                )}

                {isManager && (
                  <button
                    type="button"
                    onClick={() => deleteTask(t.id)}
                    className="btn-icon hover:bg-red-50 hover:text-red-700"
                    aria-label={`Delete task ${t.title}`}
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
              </div>
            </article>
          );
        })}

        {filteredTasks.length === 0 && (
          <div className="card-surface p-10 text-center text-sm text-ink-subtle">
            No tasks match your current filter.
          </div>
        )}
      </div>

      {/* Assign Task Modal */}
      {showModal && isManager && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-ink/45 p-4 backdrop-blur-[1px]"
          role="dialog"
          aria-modal="true"
          aria-label="Assign New Task"
        >
          <form
            onSubmit={handleAssignSubmit}
            className="card-surface w-full max-w-lg p-6 shadow-elevated space-y-4"
          >
            <div className="flex items-start justify-between border-b border-border-subtle pb-4">
              <div>
                <p className="label-kicker text-brand-orange-ink">Task Assignment</p>
                <h2 className="mt-1 font-display text-2xl font-semibold text-ink">
                  Assign Task to Team
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="rounded-lg p-1.5 text-ink-subtle hover:bg-canvas-subtle"
                aria-label="Close modal"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div>
              <label htmlFor="tasks-task-title" className="label-kicker block mb-1.5">Task Title *</label>
              <input id="tasks-task-title"
                type="text"
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                placeholder="e.g. Print participant badges & verify QR scanners"
                className="input-field"
                required
              />
            </div>

            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <div>
                <label htmlFor="tasks-assign-to" className="label-kicker block mb-1.5">Assign To *</label>
                <select id="tasks-assign-to"
                  aria-label="Assign To"
                  value={form.assignedToId}
                  onChange={(e) => setForm({ ...form, assignedToId: e.target.value })}
                  className="input-field"
                  required
                >
                  {assignableMembers.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.name} ({ROLE_LABELS[u.role]})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="tasks-priority" className="label-kicker block mb-1.5">Priority</label>
                <select id="tasks-priority"
                  aria-label="Priority"
                  value={form.priority}
                  onChange={(e) => setForm({ ...form, priority: e.target.value as TaskPriority })}
                  className="input-field"
                >
                  <option value="high">High Priority</option>
                  <option value="medium">Medium Priority</option>
                  <option value="low">Low Priority</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <div>
                <label htmlFor="tasks-deadline" className="label-kicker block mb-1.5">Deadline *</label>
                <input id="tasks-deadline"
                  type="date"
                  value={form.deadline}
                  onChange={(e) => setForm({ ...form, deadline: e.target.value })}
                  className="input-field"
                  required
                />
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {[
                    { label: 'Today', days: 0 },
                    { label: 'Tomorrow', days: 1 },
                    { label: 'In 3 Days', days: 3 },
                  ].map((preset) => (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => setForm({ ...form, deadline: addDaysISO(preset.days) })}
                      className="rounded-md border border-border-subtle bg-canvas-subtle px-2 py-0.5 text-[10px] font-semibold text-ink-secondary hover:border-brand-orange hover:text-brand-orange-ink"
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label htmlFor="tasks-linked-event-optional" className="label-kicker block mb-1.5">Linked Event (Optional)</label>
                <select id="tasks-linked-event-optional"
                  aria-label="Linked Event"
                  value={form.eventId}
                  onChange={(e) => setForm({ ...form, eventId: e.target.value })}
                  className="input-field"
                >
                  <option value="">General / All Events</option>
                  {state.events.map((evt) => (
                    <option key={evt.id} value={evt.id}>
                      {evt.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label htmlFor="tasks-instructions-notes" className="label-kicker block mb-1.5">Instructions / Notes</label>
              <textarea id="tasks-instructions-notes"
                rows={3}
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                placeholder="Add any details or checklist items for the assignee…"
                className="input-field resize-none"
              />
            </div>

            <div className="flex justify-end gap-2 border-t border-border-subtle pt-4">
              <button type="button" onClick={() => setShowModal(false)} className="btn-ghost text-xs">
                Cancel
              </button>
              <button type="submit" className="btn-primary text-xs">
                Assign Task
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
