import React, { useEffect, useState } from 'react';
import {
  LogOut,
  Menu,
  MoreHorizontal,
  RotateCcw,
  X,
} from 'lucide-react';
import { useArena } from '../context/ArenaContext';
import type { NavSection, Role } from '../types';
import { ROLE_LABELS } from '../data/seed';
import { RoleBadge } from './ui/RoleBadge';
import { ArenaIcon, type ArenaIconName } from './ui/ArenaIcon';


interface AppShellProps {
  activeSection: NavSection;
  onSelectSection: (section: NavSection) => void;
  children: React.ReactNode;
}

interface NavItem {
  id: NavSection;
  label: string;
  icon: ArenaIconName;
  roles: Role[];
  badge?: string;
}

const NAV_ITEMS: NavItem[] = [
  {
    id: 'overview',
    label: 'Overview',
    icon: 'overview',
    roles: ['admin', 'team_lead', 'co_lead', 'volunteer', 'partner'],
  },
  {
    id: 'events',
    label: 'Events',
    icon: 'events',
    roles: ['admin', 'team_lead', 'co_lead', 'volunteer', 'partner'],
  },
  {
    id: 'attendees',
    label: 'Attendees',
    icon: 'registrations',
    roles: ['admin', 'team_lead', 'co_lead'],
  },
  {
    id: 'scanner',
    label: 'QR Scanner',
    icon: 'scanner',
    roles: ['admin', 'team_lead', 'co_lead', 'volunteer'],
  },
  {
    id: 'chat',
    label: 'Central Chat',
    icon: 'chat',
    roles: ['admin', 'team_lead', 'co_lead', 'volunteer'],
  },
  {
    id: 'tasks',
    label: 'Assigned Tasks',
    icon: 'tasks',
    roles: ['admin', 'team_lead', 'co_lead', 'volunteer'],
  },
  {
    id: 'email_automation',
    label: 'Email Automation',
    icon: 'mail',
    roles: ['co_lead'],
    badge: 'Co-Lead',
  },
  {
    id: 'email_credentials',
    label: 'Email Credentials',
    icon: 'key',
    roles: ['co_lead'],
  },
  {
    id: 'users',
    label: 'Users & Access',
    icon: 'access',
    roles: ['admin'],
  },
  {
    id: 'audit',
    label: 'Audit Log',
    icon: 'audit',
    roles: ['admin'],
  },
];

export const AppShell: React.FC<AppShellProps> = ({
  activeSection,
  onSelectSection,
  children,
}) => {
  const { currentUser, logout, resetDemoData, state, loginByRole } = useArena();
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    if (!mobileOpen) return;
    const desktop = window.matchMedia('(min-width: 768px)');
    const closeOnResize = () => { if (desktop.matches) setMobileOpen(false); };
    closeOnResize();
    desktop.addEventListener('change', closeOnResize);
    return () => desktop.removeEventListener('change', closeOnResize);
  }, [mobileOpen]);

  if (!currentUser) return null;

  const visibleItems = NAV_ITEMS.filter((item) => item.roles.includes(currentUser.role));

  const mobileBottomIds: NavSection[] =
    currentUser.role === 'partner'
      ? ['overview', 'events']
      : currentUser.role === 'volunteer'
        ? ['overview', 'events', 'scanner', 'tasks', 'chat']
        : ['overview', 'events', 'scanner', 'tasks'];

  const mobileBottomItems = mobileBottomIds
    .map((id) => visibleItems.find((item) => item.id === id))
    .filter((item): item is NavItem => Boolean(item));

  const showMoreInBottom =
    currentUser.role === 'admin' ||
    currentUser.role === 'team_lead' ||
    currentUser.role === 'co_lead';

  const handleNav = (id: NavSection) => {
    onSelectSection(id);
    setMobileOpen(false);
  };

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between">
      <div>
        {/* Brand header */}
        <div className="flex items-center justify-between border-b border-border-subtle px-5 py-4">
          <div className="flex flex-col gap-1">
            <img
              src="/backtobase-logo.png"
              alt="BacktoBase"
              width={132}
              height={24}
              className="h-6 w-auto object-contain object-left"
            />
            <div className="flex items-center gap-1.5">
              <span className="font-display text-sm font-bold tracking-tight text-ink">
                B2B ARENA
              </span>
              <span className="text-[10px] font-medium uppercase tracking-wider text-ink-subtle">
                · Events
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            className="rounded-lg p-1.5 text-ink-muted hover:bg-canvas-subtle md:hidden"
            aria-label="Close navigation"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Navigation links */}
        <nav className="mt-4 space-y-1 px-3" aria-label="Primary">
          <p className="label-kicker px-3 pb-1.5">Workspace</p>
          {visibleItems.map((item) => {
            const active = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNav(item.id)}
                className={`flex w-full min-h-[42px] items-center justify-between rounded-xl px-3 py-2 text-sm font-medium transition-colors ${
                  active
                    ? 'bg-brand-teal-soft text-brand-teal'
                    : 'text-ink-muted hover:bg-canvas-subtle hover:text-ink'
                }`}
                aria-current={active ? 'page' : undefined}
              >
                <span className="flex items-center gap-2.5">
                  <ArenaIcon name={item.icon} className="h-7 w-7" lazy />
                  {item.label}
                </span>
                {item.badge && (
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${
                      active
                        ? 'bg-brand-teal text-white'
                        : 'bg-brand-teal-soft text-brand-teal'
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Quick role switcher for fast testing */}
        <details className="demo-controls mt-5 border-t border-border-subtle px-4 pt-3">
          <summary>Demo role controls</summary>
          <div className="mt-2 grid grid-cols-2 gap-1.5">
            {(['admin', 'team_lead', 'co_lead', 'volunteer', 'partner'] as Role[]).map((r) => (
              <button
                key={r}
                type="button"
                disabled={!state.users.some((u) => u.role === r && u.active)}
                onClick={() => {
                  loginByRole(r);
                  if (r !== 'admin' && (activeSection === 'users' || activeSection === 'audit')) {
                    onSelectSection('overview');
                  }
                  if (r === 'partner' && activeSection !== 'overview' && activeSection !== 'events') {
                    onSelectSection('overview');
                  }
                  if (
                    r === 'volunteer' &&
                    (activeSection === 'attendees' ||
                      activeSection === 'email_automation' ||
                      activeSection === 'email_credentials')
                  ) {
                    onSelectSection('overview');
                  }
                  if (
                    r !== 'co_lead' &&
                    (activeSection === 'email_automation' ||
                      activeSection === 'email_credentials')
                  ) {
                    onSelectSection('overview');
                  }
                  setMobileOpen(false);
                }}
                className={`rounded-lg border px-2 py-2 min-h-[38px] text-[11px] font-semibold transition-colors ${
                  r === 'partner' ? 'col-span-2' : ''
                } ${
                  currentUser.role === r
                    ? 'border-brand-orange bg-brand-orange-soft text-brand-orange-ink'
                    : 'border-border-subtle bg-canvas-card text-ink-muted hover:border-border-strong hover:text-ink'
                }`}
              >
                {ROLE_LABELS[r]}
              </button>
            ))}
          </div>
        </details>
      </div>

      {/* User profile footer */}
      <div className="border-t border-border-subtle p-4">
        <div className="flex items-start justify-between gap-2 rounded-xl bg-canvas-subtle p-3">
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-ink">{currentUser.name}</p>
            <p className="truncate text-xs text-ink-subtle">{currentUser.title}</p>
            <div className="mt-2">
              <RoleBadge role={currentUser.role} compact />
            </div>
          </div>
        </div>
        <div className="mt-2.5 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={logout}
            className="btn-ghost flex-1 justify-start px-2.5 py-2 text-xs"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sign out
          </button>
          <button
            type="button"
            onClick={() => {
              if (window.confirm('Reset all demo events, participants, messages, and users?')) {
                resetDemoData();
              }
            }}
            className="btn-ghost px-2.5 py-2 text-xs text-ink-subtle"
            title="Reset demo data"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="workspace-shell min-h-screen text-ink flex">
      {/* Desktop sidebar */}
      <aside className="workspace-sidebar hidden md:flex md:w-56 xl:w-64 md:shrink-0 md:flex-col md:border-r md:border-border-subtle md:sticky md:top-0 md:h-screen overflow-y-auto">
        {sidebarContent}
      </aside>

      {/* Mobile drawer */}
      {mobileOpen && (
        <dialog aria-label="Workspace navigation" ref={node=>{if(node && !node.open) node.showModal();}}
          onCancel={()=>setMobileOpen(false)} className="fixed inset-0 m-0 flex h-dvh max-h-none w-full max-w-none bg-transparent">
          <button
            type="button"
            aria-label="Close navigation"
            tabIndex={-1}
            className="fixed inset-0 bg-ink/40 backdrop-blur-[1px]"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 flex w-72 max-w-[85vw] overflow-y-auto overscroll-contain flex-col bg-canvas-card shadow-elevated">
            {sidebarContent}
          </aside>
        </dialog>
      )}

      {/* Main area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Mobile top bar */}
        <header className="sticky top-0 z-30 flex items-center justify-between border-b border-border-subtle bg-canvas-card/95 px-4 py-3 backdrop-blur-sm md:hidden">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="btn-icon border border-border-subtle text-ink"
              aria-label="Open menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="flex items-center gap-2">
              <img
                src="/backtobase-logo.png"
                alt="BacktoBase"
                width={110}
                height={20}
                className="h-5 w-auto"
              />
              <span className="font-display text-sm font-bold tracking-wide text-ink">B2B ARENA</span>
            </div>
          </div>
          <RoleBadge role={currentUser.role} compact />
        </header>

        <main className="mx-auto w-full max-w-6xl flex-1 px-3.5 pt-4 pb-24 sm:px-6 sm:pt-6 md:px-6 md:py-7 xl:px-10">
          {children}
        </main>

        {/* Mobile Bottom Navigation Bar */}
        <nav
          aria-label="Mobile bottom navigation"
          className="fixed inset-x-0 bottom-0 z-30 border-t border-border-subtle bg-canvas-card/95 backdrop-blur-md md:hidden"
          style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
        >
          <div className="mx-auto flex max-w-lg items-center justify-around px-1 py-1.5">
            {mobileBottomItems.map((item) => {
              const active = activeSection === item.id;
              const shortLabel =
                item.id === 'scanner'
                  ? 'Scan QR'
                  : item.id === 'tasks'
                    ? 'Tasks'
                    : item.id === 'chat'
                      ? 'Chat'
                      : item.label;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleNav(item.id)}
                  className={`flex min-h-12 min-w-[56px] flex-col items-center justify-center gap-0.5 rounded-xl px-2 py-1.5 transition-colors ${
                    active ? 'bg-brand-teal-soft text-brand-teal' : 'text-ink-subtle hover:text-ink'
                  }`}
                  aria-current={active ? 'page' : undefined}
                >
                  <ArenaIcon name={item.icon} className="h-6 w-6" lazy />
                  <span
                    className={`text-[10px] leading-tight ${
                      active ? 'font-bold' : 'font-medium'
                    }`}
                  >
                    {shortLabel}
                  </span>
                </button>
              );
            })}

            {showMoreInBottom && (
              <button
                type="button"
                onClick={() => setMobileOpen(true)}
                className={`flex min-h-12 min-w-[56px] flex-col items-center justify-center gap-0.5 rounded-xl px-2 py-1.5 transition-colors ${
                  mobileOpen ||
                  ['attendees', 'chat', 'email_automation', 'email_credentials', 'users', 'audit'].includes(
                    activeSection
                  )
                    ? 'text-brand-orange-ink'
                    : 'text-ink-subtle hover:text-ink'
                }`}
              >
                <MoreHorizontal className="h-5 w-5" />
                <span className="text-[10px] font-medium leading-tight">More</span>
              </button>
            )}
          </div>
        </nav>
      </div>
    </div>
  );
};
