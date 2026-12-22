import React, { useRef, useState } from 'react';
import {
  KeyRound,
  Plus,
  QrCode,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import { useArena } from '../context/ArenaContext';
import type { ArenaUser, Role } from '../types';
import { RoleBadge } from './ui/RoleBadge';
import { demoMode } from '../utils/workspace';

const EMPTY_USER = {
  name: '',
  email: '',
  username: '',
  password: '',
  role: 'volunteer' as Role,
  title: '',
  phone: '',
  canScanQR: true,
  assignedEventIds: [] as string[],
};

export const UsersView: React.FC = () => {
  const { state, currentUser, notice, addUser, updateUser, deleteUser } = useArena();
  const [showModal, setShowModal] = useState(false);
  const [editingUser, setEditingUser] = useState<ArenaUser | null>(null);
  const [form, setForm] = useState(EMPTY_USER);
  const [showPasswords, setShowPasswords] = useState<Record<string, boolean>>({});
  const [formError, setFormError] = useState('');
  const [saveFailed, setSaveFailed] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const saving = useRef(false);

  const openAdd = () => {
    setFormError('');
    setSaveFailed(false);
    setEditingUser(null);
    setForm(EMPTY_USER);
    setShowModal(true);
  };

  const openEdit = (u: ArenaUser) => {
    setFormError('');
    setSaveFailed(false);
    setEditingUser(u);
    setForm({
      name: u.name,
      email: u.email,
      username: u.username,
      password: demoMode ? u.password : '',
      role: u.role,
      title: u.title,
      phone: u.phone,
      canScanQR: u.canScanQR,
      assignedEventIds: u.assignedEventIds || [],
    });
    setShowModal(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving.current) return;
    setFormError('');
    setSaveFailed(false);
    if (!form.name.trim() || !form.username.trim() || (!editingUser && !form.password.trim())) {
      setFormError('Enter a name, username and a password for new accounts.');
      return;
    }
    if (!demoMode && !/^[\w.-]{1,120}$/.test(form.username.trim())) {
      setFormError('Use letters, numbers, dots, underscores or hyphens for the username.');
      return;
    }
    if (editingUser?.id === currentUser?.id && form.role !== currentUser?.role) {
      setFormError('You cannot change your own role.');
      return;
    }
    const identifiers = [form.username, form.email].map((v) => v.trim().toLowerCase()).filter(Boolean);
    if (state.users.some((u) => u.id !== editingUser?.id &&
      [u.username, u.email].some((v) => identifiers.includes(v.trim().toLowerCase())))) {
      setFormError('That username or email is already used by another account.');
      return;
    }
    const payload = {
      ...form,
      name: form.name.trim(),
      username: form.username.trim(),
      email: form.email.trim(),
      canScanQR: form.role === 'partner' ? false : form.canScanQR,
      assignedEventIds: form.role === 'partner' ? form.assignedEventIds : undefined,
    };
    saving.current = true;
    setIsSaving(true);
    try {
      if (editingUser) {
        const { password, ...profile } = payload;
        if (!await updateUser(editingUser.id, { ...profile, ...(password ? { password } : {}) })) {
          setSaveFailed(true);
          return;
        }
      } else {
        if (!await addUser({ ...payload, active: true })) {
          setSaveFailed(true);
          return;
        }
      }
      setShowModal(false);
      setEditingUser(null);
    } catch (error) {
      setFormError(error instanceof Error ? error.message : 'Could not save the account. Retry.');
    } finally {
      saving.current = false;
      setIsSaving(false);
    }
  };

  const togglePartnerEvent = (eventId: string) => {
    setForm((prev) => ({
      ...prev,
      assignedEventIds: prev.assignedEventIds.includes(eventId)
        ? prev.assignedEventIds.filter((id) => id !== eventId)
        : [...prev.assignedEventIds, eventId],
    }));
  };

  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-4 border-b border-border-subtle pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="label-kicker">Team & Credentials</p>
          <h1 className="mt-1 font-display text-2xl font-semibold tracking-tight text-ink sm:mt-1.5 sm:text-3xl">
            Users & Access
          </h1>
          <p className="mt-1 hidden max-w-2xl text-sm text-ink-muted sm:block">
            Add Team Leads, Co-Leads, and Volunteers, update login credentials, and toggle QR
            scanning permissions.
          </p>
        </div>

        <button type="button" onClick={openAdd} className="btn-primary">
          <Plus className="h-4 w-4" />
          Add Team Member
        </button>
      </header>

      {/* Mobile Card List */}
      <div className="space-y-2.5 sm:hidden">
        {state.users.map((u) => {
          const isSelf = u.id === currentUser?.id;
          return (
            <div key={`mob-${u.id}`} className="card-surface p-3.5 space-y-2.5">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-ink">
                    {u.name} {isSelf && <span className="text-[10px] font-normal text-ink-subtle">(you)</span>}
                  </p>
                  <p className="truncate text-xs text-ink-subtle">@{u.username}</p>
                </div>
                <RoleBadge role={u.role} compact />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border-subtle pt-2.5">
                <span className="text-[11px] font-medium text-ink-muted">
                  {u.role === 'partner'
                    ? `Partner (${(u.assignedEventIds || []).length} events)`
                    : u.canScanQR
                      ? 'QR Scan: Enabled'
                      : 'QR Scan: Off'}
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => openEdit(u)}
                    className="btn-secondary min-h-[36px] px-3 py-1 text-xs"
                  >
                    <KeyRound className="h-3 w-3" />
                    Edit
                  </button>
                  {!isSelf && (
                    <button
                      type="button"
                      onClick={() => {
                        if (window.confirm(`Remove user "${u.name}"?`)) {
                          deleteUser(u.id);
                        }
                      }}
                      className="btn-icon hover:bg-red-50 hover:text-red-700"
                      aria-label={`Delete ${u.name}`}
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Desktop Table */}
      <div className="hidden sm:block card-surface overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-border-subtle bg-canvas-subtle/70">
              <tr>
                <th className="label-kicker px-4 py-3">Member</th>
                <th className="label-kicker px-4 py-3">Role</th>
                <th className="label-kicker px-4 py-3">Credentials</th>
                <th className="label-kicker px-4 py-3">QR Scan Access</th>
                <th className="label-kicker px-4 py-3">Status</th>
                <th className="label-kicker px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-subtle">
              {state.users.map((u) => {
                const pwVisible = !!showPasswords[u.id];
                const isSelf = u.id === currentUser?.id;
                return (
                  <tr key={u.id} className="hover:bg-canvas-subtle/40 transition-colors">
                    <td className="px-4 py-3.5">
                      <p className="font-semibold text-ink">
                        {u.name} {isSelf && <span className="text-[10px] font-normal text-ink-subtle">(you)</span>}
                      </p>
                      <p className="text-[11px] text-ink-subtle">{u.title || u.email}</p>
                    </td>
                    <td className="px-4 py-3.5">
                      <RoleBadge role={u.role} />
                    </td>
                    <td className="px-4 py-3.5">
                      <p className="font-mono text-xs text-ink-secondary">{u.username}</p>
                      {demoMode && <div className="mt-0.5 flex items-center gap-2">
                        <span className="font-mono text-[11px] text-ink-subtle">
                          {pwVisible ? u.password : '••••••••'}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setShowPasswords((prev) => ({ ...prev, [u.id]: !prev[u.id] }))
                          }
                          className="text-[10px] font-semibold text-brand-teal hover:underline"
                        >
                          {pwVisible ? 'Hide' : 'Show'}
                        </button>
                      </div>}
                    </td>
                    <td className="px-4 py-3.5">
                      {u.role === 'partner' ? (
                        <span className="inline-flex items-center rounded-full border border-border-subtle bg-canvas-subtle px-2.5 py-1 text-[11px] font-medium text-ink-muted">
                          Read-only ({(u.assignedEventIds || []).length} event
                          {(u.assignedEventIds || []).length === 1 ? '' : 's'})
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => updateUser(u.id, { canScanQR: !u.canScanQR })}
                          className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                            u.canScanQR
                              ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                              : 'bg-canvas-subtle text-ink-subtle border border-border-subtle'
                          }`}
                        >
                          <QrCode className="h-3 w-3" />
                          {u.canScanQR ? 'Enabled' : 'Disabled'}
                        </button>
                      )}
                    </td>
                    <td className="px-4 py-3.5">
                      <button
                        type="button"
                        disabled={isSelf}
                        onClick={() => updateUser(u.id, { active: !u.active })}
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                          u.active
                            ? 'bg-brand-teal-soft text-brand-teal'
                            : 'bg-red-50 text-red-700'
                        } disabled:opacity-60`}
                      >
                        {u.active ? 'Active' : 'Inactive'}
                      </button>
                    </td>
                    <td className="px-4 py-3.5 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openEdit(u)}
                          className="inline-flex items-center gap-1 rounded-lg border border-border-subtle px-2.5 py-1 text-[11px] font-semibold text-ink-secondary hover:bg-canvas-subtle"
                        >
                          <KeyRound className="h-3 w-3" />
                          Edit / Password
                        </button>
                        {!isSelf && (
                          <button
                            type="button"
                            onClick={() => {
                              if (window.confirm(`Remove user "${u.name}"?`)) {
                                deleteUser(u.id);
                              }
                            }}
                            className="rounded-lg p-1.5 text-ink-subtle hover:bg-red-50 hover:text-red-700"
                            aria-label={`Delete ${u.name}`}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add/Edit User Modal */}
      {showModal && (
        <dialog ref={node=>{ if(node && !node.open) node.showModal(); }}
          onCancel={e=>{ if (saving.current) e.preventDefault(); else setShowModal(false); }} className="form-dialog"
          aria-label={editingUser ? 'Edit team member' : 'Add team member'}>
          <form
            onSubmit={handleSubmit}
            className="card-surface max-h-[92vh] w-full max-w-lg overflow-y-auto p-6 shadow-elevated space-y-4"
          >
            <div className="flex items-start justify-between border-b border-border-subtle pb-4">
              <div>
                <p className="label-kicker">B2B ARENA · Access Control</p>
                <h2 className="mt-1 font-display text-2xl font-semibold text-ink">
                  {editingUser ? 'Edit User & Credentials' : 'Add Team Member'}
                </h2>
              </div>
              <button
                type="button"
                disabled={isSaving}
                onClick={() => setShowModal(false)}
                className="rounded-lg p-1.5 text-ink-subtle hover:bg-canvas-subtle"
                aria-label="Close modal"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <div>
                <label htmlFor="users-full-name" className="label-kicker block mb-1.5">Full Name *</label>
                <input id="users-full-name"
                  type="text"
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  className="input-field"
                  required
                />
              </div>
              <div>
                <label htmlFor="users-role" className="label-kicker block mb-1.5">Role *</label>
                <select id="users-role"
                  aria-label="Role"
                  value={form.role}
                  onChange={(e) => setForm({ ...form, role: e.target.value as Role })}
                  className="input-field"
                >
                  <option value="volunteer">Volunteer</option>
                  <option value="partner">External Partner (Event-Scoped)</option>
                  <option value="co_lead">Co-Lead (Email Automation)</option>
                  <option value="team_lead">Team Lead</option>
                  <option value="admin">Admin</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <div>
                <label htmlFor="users-email" className="label-kicker block mb-1.5">{demoMode ? 'Email' : 'Email *'}</label>
                <input id="users-email"
                  type="email"
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  className="input-field"
                  required={!demoMode}
                />
              </div>
              <div>
                <label htmlFor="users-phone" className="label-kicker block mb-1.5">Phone</label>
                <input id="users-phone"
                  type="tel"
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                  className="input-field"
                />
              </div>
            </div>

            <div>
              <label htmlFor="users-title-responsibility" className="label-kicker block mb-1.5">Title / Responsibility</label>
              <input id="users-title-responsibility"
                type="text"
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                placeholder="e.g. Registration Desk Volunteer"
                className="input-field"
              />
            </div>

            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <div>
                <label htmlFor="users-username" className="label-kicker block mb-1.5">Username *</label>
                <input id="users-username"
                  type="text"
                  maxLength={120}
                  value={form.username}
                  onChange={(e) => setForm({ ...form, username: e.target.value })}
                  className="input-field font-mono"
                  required
                />
              </div>
              <div>
                <label htmlFor="users-password" className="label-kicker block mb-1.5">{editingUser ? 'New password (optional)' : 'Password *'}</label>
                <input id="users-password"
                  type="password"
                  autoComplete="new-password"
                  value={form.password}
                  onChange={(e) => setForm({ ...form, password: e.target.value })}
                  className="input-field font-mono"
                  required={!editingUser}
                  minLength={demoMode ? undefined : 12}
                  maxLength={demoMode ? undefined : 256}
                />
              </div>
            </div>

            {form.role === 'partner' ? (
              <div className="rounded-xl border border-border-subtle bg-canvas-subtle/60 p-3.5 space-y-2">
                <p className="label-kicker">Assigned Events (Partner Access Scope)</p>
                <p className="text-[11px] text-ink-muted">
                  External Partners can only view the events selected below (no chat, no scanner, no other events).
                </p>
                <div className="flex flex-wrap gap-2 pt-1">
                  {state.events.map((evt) => {
                    const selected = form.assignedEventIds.includes(evt.id);
                    return (
                      <button
                        key={evt.id}
                        type="button"
                        onClick={() => togglePartnerEvent(evt.id)}
                        className={`rounded-full border px-3 py-1 text-xs font-semibold transition-colors ${
                          selected
                            ? 'border-brand-teal bg-brand-teal-soft text-brand-teal'
                            : 'border-border-subtle bg-canvas-card text-ink-subtle hover:text-ink'
                        }`}
                      >
                        {selected ? '✓ ' : '+ '}
                        {evt.name}
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : (
              <label className="flex cursor-pointer items-center gap-2.5 rounded-lg border border-border-subtle bg-canvas-subtle/60 p-3 text-xs font-medium text-ink">
                <input
                  type="checkbox"
                  checked={form.canScanQR}
                  onChange={(e) => setForm({ ...form, canScanQR: e.target.checked })}
                  className="rounded border-border-strong text-brand-orange focus:ring-brand-orange"
                />
                <ShieldCheck className="h-4 w-4 text-brand-teal" />
                Grant permission to scan attendee QR codes
              </label>
            )}

            {(formError || saveFailed) && <p role="alert" className="text-sm text-red-700">{formError || notice || 'Could not save the account. Retry.'}</p>}
            <div className="flex justify-end gap-2 border-t border-border-subtle pt-4">
              <button type="button" disabled={isSaving} onClick={() => setShowModal(false)} className="btn-ghost text-xs">
                Cancel
              </button>
              <button type="submit" disabled={isSaving} className="btn-primary text-xs">
                {isSaving ? 'Saving…' : editingUser ? 'Save Changes' : 'Create User'}
              </button>
            </div>
          </form>
        </dialog>
      )}
    </div>
  );
};
