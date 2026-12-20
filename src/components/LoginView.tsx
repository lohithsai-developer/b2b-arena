import React, { useState } from 'react';
import {
  ArrowRight,
  Building2,
  CalendarCheck2,
  KeyRound,
  MailCheck,
  QrCode,
  ShieldCheck,
  Sparkles,
  Users,
} from 'lucide-react';
import { useArena } from '../context/ArenaContext';
import { ROLE_LABELS } from '../data/seed';
import type { Role } from '../types';

const PORTAL_ROLES: Array<{
  role: Role;
  tagline: string;
  icon: React.FC<{ className?: string }>;
  iconBg: string;
  ringHover: string;
}> = [
  {
    role: 'admin',
    tagline: 'Events, team credentials, attendees & audit log',
    icon: ShieldCheck,
    iconBg: 'bg-canvas-dark text-white',
    ringHover: 'hover:border-canvas-dark/50',
  },
  {
    role: 'team_lead',
    tagline: 'Event operations, participants & check-in desk',
    icon: Users,
    iconBg: 'bg-brand-orange text-white',
    ringHover: 'hover:border-brand-orange/60',
  },
  {
    role: 'co_lead',
    tagline: 'Lead operations + Gmail OAuth & HTML templates',
    icon: MailCheck,
    iconBg: 'bg-brand-teal text-white',
    ringHover: 'hover:border-brand-teal/60',
  },
  {
    role: 'volunteer',
    tagline: 'Assigned event QR check-ins & central chat',
    icon: QrCode,
    iconBg: 'bg-brand-amber text-ink',
    ringHover: 'hover:border-brand-amber/70',
  },
  {
    role: 'partner',
    tagline: 'Read-only access to assigned event progress',
    icon: Building2,
    iconBg: 'bg-canvas-subtle text-ink-secondary border border-border-strong',
    ringHover: 'hover:border-border-strong',
  },
];

function getInitials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((n) => n[0].toUpperCase())
    .join('');
}

export const LoginView: React.FC = () => {
  const { loginByRole, loginWithCredentials, state } = useArena();
  const [mode, setMode] = useState<'quick' | 'credentials'>('quick');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');

  const handleCredLogin = (e: React.FormEvent) => {
    e.preventDefault();
    const res = loginWithCredentials(username, password);
    if (!res.ok) setError(res.error || 'Invalid credentials');
  };

  return (
    <div className="min-h-screen bg-canvas-base text-ink flex flex-col lg:flex-row">
      {/* Left: Editorial Brand Canvas */}
      <aside className="relative flex flex-col justify-between overflow-hidden bg-canvas-dark px-7 py-10 text-white sm:px-12 lg:w-[46%] lg:px-14 lg:py-12">
        {/* Subtle warm ambient accents */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-24 -top-24 h-80 w-80 rounded-full bg-brand-teal/25 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-28 -left-20 h-72 w-72 rounded-full bg-brand-orange/15 blur-3xl"
        />

        <div className="relative z-10">
          {/* Brand Lockup */}
          <div className="flex items-center justify-between gap-4">
            <div className="inline-flex items-center rounded-xl bg-white px-3.5 py-2 shadow-card">
              <img
                src="/backtobase-logo.png"
                alt="BacktoBase"
                width={154}
                height={28}
                className="h-6 w-auto object-contain sm:h-7"
              />
            </div>
            <span className="rounded-full border border-white/15 bg-white/5 px-3 py-1 text-[11px] font-medium tracking-wide text-white/80">
              Operations Portal
            </span>
          </div>

          {/* Headline */}
          <div className="mt-10 lg:mt-14">
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-brand-amber-light">
              BacktoBase · Hyderabad
            </p>
            <h1 className="mt-3 font-display text-4xl font-semibold leading-[1.06] tracking-tight sm:text-5xl">
              b2b <span className="font-serif italic font-normal text-brand-amber-light">arena</span>
            </h1>
            <p className="mt-4 max-w-md text-[15px] leading-relaxed text-white/75">
              Unified event operations for BacktoBase and partner campus chapters — from
              registrations and deduplication to QR check-ins and automated passes.
            </p>
          </div>

          {/* 3 Clean Capability Pillars */}
          <div className="mt-9 space-y-3 border-t border-white/10 pt-7">
            <div className="flex items-start gap-3">
              <span className="mt-0.5 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-white/10 text-brand-amber-light">
                <CalendarCheck2 className="h-3.5 w-3.5" />
              </span>
              <div>
                <p className="text-xs font-semibold text-white">Structured Event Lifecycle</p>
                <p className="text-xs text-white/75">
                  Save locally for leads first, then notify volunteers when ready.
                </p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <span className="mt-0.5 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-white/10 text-brand-amber-light">
                <QrCode className="h-3.5 w-3.5" />
              </span>
              <div>
                <p className="text-xs font-semibold text-white">Verified QR Check-In Desk</p>
                <p className="text-xs text-white/75">
                  Opaque ticket tokens with live tally and duplicate-scan protection.
                </p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <span className="mt-0.5 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-white/10 text-brand-amber-light">
                <Sparkles className="h-3.5 w-3.5" />
              </span>
              <div>
                <p className="text-xs font-semibold text-white">Gmail OAuth Pass Delivery</p>
                <p className="text-xs text-white/75">
                  Personalized HTML templates with embedded QR passes per attendee.
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Bottom Workspace Pulse */}
        <div className="relative z-10 mt-10 grid grid-cols-3 gap-4 rounded-xl border border-white/10 bg-white/[0.04] px-5 py-4 backdrop-blur-sm">
          <div>
            <p className="font-display text-2xl font-semibold text-white">{state.events.length}</p>
            <p className="mt-0.5 text-[11px] text-white/75">Events</p>
          </div>
          <div className="border-l border-white/10 pl-4">
            <p className="font-display text-2xl font-semibold text-white">
              {state.participants.length}
            </p>
            <p className="mt-0.5 text-[11px] text-white/75">Registrations</p>
          </div>
          <div className="border-l border-white/10 pl-4">
            <p className="font-display text-2xl font-semibold text-white">{state.users.length}</p>
            <p className="mt-0.5 text-[11px] text-white/75">Team Accounts</p>
          </div>
        </div>
      </aside>

      {/* Right: Workspace Sign-In Panel */}
      <main className="flex flex-1 flex-col justify-center px-6 py-10 sm:px-12 lg:px-16">
        <div className="mx-auto w-full max-w-lg">
          <div>
            <p className="label-kicker text-brand-orange-ink">Workspace Access</p>
            <h2 className="mt-1.5 font-display text-3xl font-semibold tracking-tight text-ink">
              Sign in to b2b arena
            </h2>
            <p className="mt-1.5 text-sm text-ink-muted">
              Select your team portal for instant access, or sign in with your account credentials.
            </p>
          </div>

          {/* Segmented Mode Switcher */}
          <div
            className="mt-6 inline-flex rounded-full border border-border-subtle bg-canvas-subtle p-1"
            aria-label="Sign-in method"
          >
            <button
              type="button"
              aria-pressed={mode === 'quick'}
              onClick={() => {
                setMode('quick');
                setError('');
              }}
              className={`rounded-full px-4 py-1.5 text-xs font-semibold transition-all ${
                mode === 'quick'
                  ? 'bg-canvas-card text-ink shadow-card'
                  : 'text-ink-muted hover:text-ink'
              }`}
            >
              Quick Role Access
            </button>
            <button
              type="button"
              aria-pressed={mode === 'credentials'}
              onClick={() => {
                setMode('credentials');
                setError('');
              }}
              className={`inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-semibold transition-all ${
                mode === 'credentials'
                  ? 'bg-canvas-card text-ink shadow-card'
                  : 'text-ink-muted hover:text-ink'
              }`}
            >
              <KeyRound className="h-3.5 w-3.5" />
              Username &amp; Password
            </button>
          </div>

          {mode === 'quick' ? (
            <div key="quick" className="tab-transition mt-5 space-y-2.5">
              {PORTAL_ROLES.map(({ role, tagline, icon: Icon, iconBg, ringHover }) => {
                const user = state.users.find((u) => u.role === role && u.active) || state.users.find((u) => u.role === role);
                return (
                  <button
                    key={role}
                    type="button"
                    onClick={() => loginByRole(role)}
                    className={`group flex w-full items-center justify-between gap-4 rounded-2xl border border-border-subtle bg-canvas-card p-4 text-left shadow-card transition-all hover:shadow-elevated active:scale-[0.995] ${ringHover}`}
                  >
                    <div className="flex min-w-0 items-center gap-3.5">
                      <span
                        className={`inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${iconBg}`}
                      >
                        <Icon className="h-5 w-5" />
                      </span>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <p className="font-display text-base font-semibold text-ink">
                            {ROLE_LABELS[role]}
                          </p>
                          {user && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-canvas-subtle px-2 py-0.5 text-[10px] font-semibold text-ink-secondary">
                              <span className="inline-flex h-3.5 w-3.5 items-center justify-center rounded-full bg-border-strong/60 text-[8px] font-bold text-ink">
                                {getInitials(user.name)}
                              </span>
                              {user.name}
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 truncate text-xs text-ink-muted">{tagline}</p>
                      </div>
                    </div>

                    <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-canvas-subtle text-ink-subtle transition-all group-hover:bg-brand-orange group-hover:text-white">
                      <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                    </span>
                  </button>
                );
              })}
            </div>
          ) : (
            <form key="credentials" onSubmit={handleCredLogin} className="tab-transition mt-5 card-surface p-6 space-y-4">
              <div>
                <label className="label-kicker block mb-1.5" htmlFor="login-username">
                  Username or Email
                </label>
                <input
                  id="login-username"
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="e.g. admin or rohan@backtobase.in"
                  className="input-field"
                  autoFocus
                  required
                />
              </div>

              <div>
                <label className="label-kicker block mb-1.5" htmlFor="login-password">
                  Password
                </label>
                <input
                  id="login-password"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  className="input-field"
                  required
                />
              </div>

              {error && (
                <p
                  className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700"
                  role="alert"
                >
                  {error}
                </p>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <p className="text-[11px] text-ink-subtle">
                  Managed by Admin in <strong>Users &amp; Access</strong>
                </p>
                <button type="submit" className="btn-primary">
                  Sign in
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </form>
          )}

          <p className="mt-6 text-center text-[11px] text-ink-subtle sm:text-left">
            BacktoBase Community · Event Operations Workspace
          </p>
        </div>
      </main>
    </div>
  );
};
