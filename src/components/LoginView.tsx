import React, { useState } from 'react';
import { ArrowRight, Eye, EyeOff, KeyRound } from 'lucide-react';
import { useArena } from '../context/ArenaContext';
import { ROLE_LABELS } from '../data/catalog';
import type { Role } from '../types';
import { ArenaIcon, type ArenaIconName } from './ui/ArenaIcon';
import { demoMode } from '../utils/workspace';
import './login.css';

const PORTAL_ROLES: { role: Role; description: string; icon: ArenaIconName }[] = [
  { role: 'admin', description: 'Events, team access, attendees and audit log', icon: 'access' },
  { role: 'team_lead', description: 'Event operations, participants and check-in', icon: 'events' },
  { role: 'co_lead', description: 'Event operations, email and templates', icon: 'mail' },
  { role: 'volunteer', description: 'Assigned event check-ins and team chat', icon: 'scanner' },
  { role: 'partner', description: 'Read-only access to assigned event progress', icon: 'overview' },
];

const TOOLS: { title: string; description: string; icon: ArenaIconName }[] = [
  { title: 'Event planning', description: 'Prepare events and coordinate your team.', icon: 'events' },
  { title: 'QR check-in', description: 'Verify passes and catch repeat scans.', icon: 'scanner' },
  { title: 'Pass delivery', description: 'Send personalized tickets by email.', icon: 'mail' },
];

export const LoginView: React.FC = () => {
  const { loginByRole, loginWithCredentials, state } = useArena();
  const [mode, setMode] = useState<'quick' | 'credentials'>(demoMode ? 'quick' : 'credentials');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [signingIn, setSigningIn] = useState(false);

  async function signIn(event: React.FormEvent) {
    event.preventDefault();
    if (signingIn) return;
    setSigningIn(true);
    setError('');
    try {
      const result = await loginWithCredentials(username, password);
      if (!result.ok) setError(result.error || 'Invalid credentials');
    } finally {
      setSigningIn(false);
    }
  }

  function switchMode(next: 'quick' | 'credentials') {
    setMode(next);
    setError('');
    setShowPassword(false);
  }

  return (
    <div className="login-page">
      <header className="login-topbar">
        <img src="/backtobase-logo.png" alt="BacktoBase" width={154} height={28} />
        <span>Operations portal</span>
      </header>

      <main className="login-layout">
        <section className="login-brand" aria-label="About B2B ARENA">
          <div className="login-hero">
            <div className="login-hero-copy">
              <p className="label-kicker text-brand-teal">BacktoBase · Hyderabad</p>
              <h1>B2B <span>ARENA</span></h1>
              <p className="login-description">Plan events, manage registrations and check in attendees in one workspace.</p>
            </div>
            <img className="login-hero-art" src="/arena-pavilion.png" alt="" aria-hidden="true" width={900} height={470} fetchPriority="high" />
          </div>

          <section className="login-tools" aria-label="Workspace tools">
            <h2 className="label-kicker">Workspace tools</h2>
            {TOOLS.map((tool) => <div className="login-tool" key={tool.title}>
              <ArenaIcon name={tool.icon} className="login-tool-icon" />
              <div><h3>{tool.title}</h3><p>{tool.description}</p></div>
            </div>)}
          </section>

          {demoMode && <dl className="login-stats" aria-label="Workspace totals">
            {[['Events', state.events.length], ['Registrations', state.participants.length], ['Team accounts', state.users.length]].map(([label, value]) =>
              <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
          </dl>}
        </section>

        <section className="login-access" aria-labelledby="login-title">
          <p className="label-kicker text-brand-teal">Workspace access</p>
          <h2 id="login-title">Sign in to B2B ARENA</h2>
          <p className="login-access-description">{demoMode ? 'Choose a team role for quick access or use your account credentials.' : 'Use your workspace account to sign in.'}</p>

          {demoMode && <fieldset className="login-mode">
            <legend className="sr-only">Sign-in method</legend>
            <button type="button" aria-pressed={mode === 'quick'} onClick={() => switchMode('quick')}>Quick role access</button>
            <button type="button" aria-pressed={mode === 'credentials'} onClick={() => switchMode('credentials')}><KeyRound size={16} aria-hidden="true" /> Credentials</button>
          </fieldset>}

          {mode === 'quick' ? <div className="login-roles">
            {PORTAL_ROLES.map(({ role, description, icon }) => {
              const user = state.users.find((account) => account.role === role && account.active);
              return <button key={role} type="button" className="login-role" disabled={!user} onClick={() => loginByRole(role)}>
                <ArenaIcon name={icon} className="login-role-icon" />
                <span className="login-role-copy">
                  <span className="login-role-title">{ROLE_LABELS[role]}</span>
                  <span className="login-role-user">{user?.name || 'No active account'}</span>
                  <span className="login-role-description">{description}</span>
                </span>
                <ArrowRight className="login-role-arrow" size={18} aria-hidden="true" />
              </button>;
            })}
          </div> : <form className="login-form" onSubmit={signIn}>
            <label htmlFor="login-username">Username or email</label>
            <input id="login-username" className="input-field" autoComplete="username" value={username} onChange={(event) => setUsername(event.target.value)} required />
            <label htmlFor="login-password">Password</label>
            <div className="login-password-field">
              <input id="login-password" className="input-field" type={showPassword ? 'text' : 'password'} autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} required />
              <button type="button" aria-label={showPassword ? 'Hide password' : 'Show password'} aria-pressed={showPassword} onClick={() => setShowPassword((value) => !value)}>{showPassword ? <EyeOff size={18} /> : <Eye size={18} />}</button>
            </div>
            {error && <p className="login-error" role="alert">{error}</p>}
            <button type="submit" className="btn-primary" disabled={signingIn}>{signingIn ? 'Signing in…' : 'Sign in'} <ArrowRight size={16} /></button>
            <p className="login-form-note">Your administrator manages account access.</p>
          </form>}
        </section>
      </main>

      <footer className="login-footer">BacktoBase Community <span aria-hidden="true">·</span> Event Operations Workspace</footer>
    </div>
  );
};
