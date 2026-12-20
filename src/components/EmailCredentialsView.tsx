import React, { useEffect, useState } from 'react';
import { CheckCircle2, Eye, EyeOff, KeyRound, Mail } from 'lucide-react';
import { useArena } from '../context/ArenaContext';
import type { EmailCredentials } from '../types';
import { formatTimestamp } from '../utils/helpers';

export const EmailCredentialsView: React.FC = () => {
  const { state, saveEmailCredentials } = useArena();

  const [creds, setCreds] = useState<EmailCredentials>(state.emailCredentials);
  const [showSecret, setShowSecret] = useState(false);
  const [credNotice, setCredNotice] = useState('');
  const [oauthStatus, setOauthStatus] = useState({
    relayOnline: false,
    authorized: false,
    connectedEmail: '',
    redirectUri: `${window.location.origin}/api/oauth/google/callback`,
  });

  const refreshOAuthStatus = async () => {
    try {
      const resp = await fetch('/api/oauth/status');
      if (!resp.ok) throw new Error('offline');
      const data = await resp.json();
      setOauthStatus({
        relayOnline: true,
        authorized: Boolean(data.authorized),
        connectedEmail: data.connectedEmail || '',
        redirectUri: data.redirectUri || `${window.location.origin}/api/oauth/google/callback`,
      });
    } catch {
      setOauthStatus((prev) => ({ ...prev, relayOnline: false }));
    }
  };

  useEffect(() => {
    refreshOAuthStatus();
    if (window.location.search.includes('gmail_connected=1')) {
      setCredNotice('Google account authorized! You can now send real emails from Email Automation.');
      window.history.replaceState({}, '', window.location.pathname);
    }
  }, []);

  const handleSaveCreds = async (e: React.FormEvent) => {
    e.preventDefault();
    const ready = Boolean(creds.clientId.trim() && creds.clientSecret.trim());
    const next: EmailCredentials = {
      ...creds,
      connected: ready,
      lastTestedAt: ready ? new Date().toISOString() : undefined,
    };
    saveEmailCredentials(next);
    setCreds(next);

    try {
      const resp = await fetch('/api/oauth/config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          clientId: next.clientId,
          clientSecret: next.clientSecret,
          senderEmail: next.senderEmail,
          senderName: next.senderName,
        }),
      });
      if (resp.ok) {
        await refreshOAuthStatus();
        setCredNotice(
          ready
            ? 'Credentials saved. Click "Connect Gmail Account" below to authorize sending.'
            : 'Saved draft configuration. Enter both Client ID and Client Secret to connect.'
        );
        return;
      }
    } catch {
      // Relay offline fallback
    }

    setCredNotice(
      ready
        ? 'Saved locally (start `npm run dev:email` for real Gmail OAuth sending).'
        : 'Saved draft configuration. Enter both Client ID and Client Secret.'
    );
  };

  return (
    <div className="space-y-6">
      <header className="border-b border-border-subtle pb-5">
        <div className="flex flex-wrap items-center gap-2">
          <p className="label-kicker text-brand-teal">Co-Lead Global Setup</p>
          <span
            className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold uppercase ${
              oauthStatus.authorized
                ? 'bg-emerald-50 text-emerald-800'
                : state.emailCredentials.connected
                  ? 'bg-brand-amber-light text-ink'
                  : 'bg-canvas-subtle text-ink-muted'
            }`}
          >
            {oauthStatus.authorized
              ? `Gmail Connected (${oauthStatus.connectedEmail})`
              : state.emailCredentials.connected
                ? 'Authorize Gmail Needed'
                : 'Setup Needed'}
          </span>
        </div>
        <h1 className="mt-1.5 font-display text-3xl font-semibold tracking-tight text-ink">
          Email Credentials
        </h1>
        <p className="mt-1 max-w-2xl text-sm text-ink-muted">
          Configure your OAuth Client ID, Client Secret, and sender identity once. These
          credentials stay saved across all events.
        </p>
      </header>

      <form onSubmit={handleSaveCreds} className="card-surface max-w-2xl p-6 space-y-5">
        <div className="flex items-center gap-2.5">
          <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-brand-teal-soft text-brand-teal">
            <KeyRound className="h-4.5 w-4.5" />
          </span>
          <div>
            <h2 className="font-display text-lg font-semibold text-ink">
              OAuth Client ID &amp; Secret
            </h2>
            <p className="text-xs text-ink-subtle">
              Shared across every event in b2b arena
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="label-kicker block mb-1.5">Provider</label>
            <select
              aria-label="Email Provider"
              value={creds.provider}
              onChange={(e) =>
                setCreds({
                  ...creds,
                  provider: e.target.value as EmailCredentials['provider'],
                })
              }
              className="input-field"
            >
              <option value="gmail_oauth">Gmail API (OAuth 2.0)</option>
              <option value="outlook_oauth">Microsoft 365 / Outlook (OAuth 2.0)</option>
              <option value="custom_smtp">Custom SMTP / API Relay</option>
            </select>
          </div>
          <div>
            <label className="label-kicker block mb-1.5">Sender Name</label>
            <input
              type="text"
              value={creds.senderName}
              onChange={(e) => setCreds({ ...creds, senderName: e.target.value })}
              className="input-field"
              placeholder="BacktoBase Events"
            />
          </div>
        </div>

        <div>
          <label className="label-kicker block mb-1.5">Sender Email Address</label>
          <input
            type="email"
            value={creds.senderEmail}
            onChange={(e) => setCreds({ ...creds, senderEmail: e.target.value })}
            className="input-field"
            placeholder="events@backtobase.in"
          />
        </div>

        <div>
          <label className="label-kicker block mb-1.5">Client ID</label>
          <input
            type="text"
            value={creds.clientId}
            onChange={(e) => setCreds({ ...creds, clientId: e.target.value })}
            className="input-field font-mono text-xs"
            placeholder="your-app-client-id.apps.googleusercontent.com"
          />
        </div>

        <div>
          <label className="label-kicker block mb-1.5">Client Secret</label>
          <div className="relative">
            <input
              type={showSecret ? 'text' : 'password'}
              value={creds.clientSecret}
              onChange={(e) => setCreds({ ...creds, clientSecret: e.target.value })}
              className="input-field pr-10 font-mono text-xs"
              placeholder="GOCSPX-xxxxxxxxxxxxxxxx"
            />
            <button
              type="button"
              onClick={() => setShowSecret((v) => !v)}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-ink-subtle hover:text-ink"
              aria-label={showSecret ? 'Hide secret' : 'Show secret'}
            >
              {showSecret ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
        </div>

        {credNotice && (
          <div className="flex items-start gap-2 rounded-lg border border-brand-teal/25 bg-brand-teal-soft px-3.5 py-2.5 text-xs font-medium text-canvas-dark">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-brand-teal" />
            <span>{credNotice}</span>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border-subtle pt-4">
          <p className="text-[11px] text-ink-subtle">
            {oauthStatus.authorized
              ? `Authorized as ${oauthStatus.connectedEmail}`
              : creds.lastTestedAt
                ? `Last saved: ${formatTimestamp(creds.lastTestedAt)}`
                : 'Not yet connected'}
          </p>
          <div className="flex flex-wrap items-center gap-2">
            {oauthStatus.relayOnline && creds.clientId.trim() && creds.clientSecret.trim() && (
              <button
                type="button"
                onClick={async () => {
                  await fetch('/api/oauth/config', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                      clientId: creds.clientId,
                      clientSecret: creds.clientSecret,
                      senderEmail: creds.senderEmail,
                      senderName: creds.senderName,
                    }),
                  });
                  window.location.href = '/api/oauth/google/start';
                }}
                className="btn-primary text-xs"
              >
                <Mail className="h-3.5 w-3.5" />
                {oauthStatus.authorized ? 'Reconnect Gmail Account' : 'Connect Gmail Account'}
              </button>
            )}
            <button type="submit" className="btn-teal">
              Save Credentials
            </button>
          </div>
        </div>

        <div className="rounded-xl border border-border-subtle bg-canvas-subtle/50 p-3.5 text-[11px] text-ink-muted space-y-1">
          <p className="font-semibold text-ink">Google Cloud Console Redirect URI</p>
          <p>
            Add this exact URL under <strong>Authorized redirect URIs</strong> for your OAuth Client ID:
          </p>
          <code className="block rounded bg-white px-2.5 py-1.5 font-mono text-[11px] text-brand-orange-ink border border-border-subtle select-all">
            {oauthStatus.redirectUri}
          </code>
        </div>
      </form>
    </div>
  );
};
