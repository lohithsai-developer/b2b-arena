import React, { useEffect, useMemo, useRef, useState } from 'react';
import QRCode from 'qrcode';
import {
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  Code2,
  Mail,
  MapPin,
  Megaphone,
  Monitor,
  Plus,
  Send,
  ShieldAlert,
  Smartphone,
  Trash2,
  Users,
} from 'lucide-react';
import { useArena } from '../context/ArenaContext';
import { emailRequest, emailStatus } from '../utils/email';
import { DEFAULT_TICKET_TEMPLATE } from '../data/catalog';
import {
  buildMasterAttendees,
  formatDate,
  formatTime,
  formatTimestamp,
  renderEmailTemplate,
} from '../utils/helpers';
import { BacktoBaseLoader } from './ui/BacktoBaseLoader';
import { EventStatusBadge } from './ui/RoleBadge';

type StudioTab = 'templates' | 'dispatch';
type GeneralAudience = 'all_attendees' | 'team' | 'everyone';

const GENERAL_BROADCAST_ID = 'general';

interface EmailAutomationViewProps {
  initialEventId?: string | null;
  onSelectEvent?: (eventId: string | null) => void;
  onOpenCredentials?: () => void;
}

const VARIABLE_CHIPS = [
  '{{name}}',
  '{{team_name}}',
  '{{event_name}}',
  '{{event_date}}',
  '{{event_venue}}',
  '{{ticket_id}}',
  '{{qr_code}}',
  '{{linkedin}}',
];

const GENERAL_VARIABLE_CHIPS = ['{{name}}', '{{email}}'];

const DEFAULT_GENERAL_TEMPLATE = `<div style="font-family:Inter,Arial,sans-serif;background:#FAF7F2;padding:32px 16px;color:#111215;">
  <div style="max-width:560px;margin:0 auto;background:#FFFFFF;border:1px solid #E8E3DA;border-radius:16px;overflow:hidden;">
    <div style="background:#1C353B;padding:24px 28px;color:#FFFFFF;">
      <p style="margin:0;font-size:11px;letter-spacing:0.14em;text-transform:uppercase;color:#FEF3C7;">BacktoBase · Community Broadcast</p>
      <h1 style="margin:8px 0 0;font-size:22px;line-height:1.25;">Important Update from BacktoBase</h1>
    </div>
    <div style="padding:28px;">
      <p style="margin:0 0 14px;font-size:15px;line-height:1.6;">Hi <strong>{{name}}</strong>,</p>
      <p style="margin:0 0 16px;font-size:14px;line-height:1.65;color:#2D3139;">
        We wanted to share an important community announcement with everyone in our BacktoBase network.
      </p>
      <div style="background:#F4EFE6;border:1px solid #E8E3DA;border-radius:12px;padding:16px 18px;margin:18px 0;">
        <p style="margin:0;font-size:13px;line-height:1.6;color:#111215;">
          Add your key announcement details, upcoming schedule updates, or action items here.
        </p>
      </div>
      <p style="margin:20px 0 0;font-size:13px;line-height:1.6;color:#5D626D;">
        Warm regards,<br/>
        <strong style="color:#111215;">BacktoBase Team</strong>
      </p>
    </div>
  </div>
</div>`;

export const EmailAutomationView: React.FC<EmailAutomationViewProps> = ({
  initialEventId,
  onSelectEvent,
  onOpenCredentials,
}) => {
  const {
    state,
    notice,
    saveEmailTemplate,
    deleteEmailTemplate,
    dispatchEmailCampaign,
  } = useArena();

  // Step 1: Select Event first (empty string = event picker screen)
  const [selectedEventId, setSelectedEventId] = useState<string>(initialEventId || '');

  useEffect(() => {
    setSelectedEventId(initialEventId || '');
  }, [initialEventId]);

  const chooseEvent = (id: string) => {
    setSelectedEventId(id);
    onSelectEvent?.(id || null);
  };
  const [tab, setTab] = useState<StudioTab>('templates');

  // Template editor state
  const eventTemplates = useMemo(
    () => state.emailTemplates.filter((t) => t.eventId === selectedEventId),
    [state.emailTemplates, selectedEventId]
  );
  const [selectedTplId, setSelectedTplId] = useState<string>('');
  const [isCreatingNew, setIsCreatingNew] = useState(false);
  const [tplName, setTplName] = useState('');
  const [tplSubject, setTplSubject] = useState('');
  const [tplHtml, setTplHtml] = useState(DEFAULT_TICKET_TEMPLATE);
  const [tplSavedNotice, setTplSavedNotice] = useState('');
  const [templateSaving, setTemplateSaving] = useState(false);
  const [templateFailed, setTemplateFailed] = useState(false);
  const templateLock = useRef(false);
  const templatesRef = useRef(state.emailTemplates);
  templatesRef.current = state.emailTemplates;
  const [previewMode, setPreviewMode] = useState<'desktop' | 'mobile'>('desktop');
  const [sampleQrDataUrl, setSampleQrDataUrl] = useState('');

  // OAuth relay status
  const [oauthStatus, setOauthStatus] = useState({
    relayOnline: false,
    authorized: false,
    connectedEmail: '',
  });

  useEffect(() => {
    emailStatus()
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data) {
          setOauthStatus({
            relayOnline: true,
            authorized: Boolean(data.authorized),
            connectedEmail: data.connectedEmail || '',
          });
        }
      })
      .catch(() => {});
  }, []);

  // Dispatch state
  const [audience, setAudience] = useState<'all' | 'pending' | 'unemailed'>('all');
  const [generalAudience, setGeneralAudience] = useState<GeneralAudience>('everyone');
  const [sending, setSending] = useState(false);
  const dispatchLock = useRef(false);
  const [sendResult, setSendResult] = useState('');
  const [sendError, setSendError] = useState('');
  const [sentRecipients, setSentRecipients] = useState<
    Array<{ id: string; name: string; email: string; ticketCode: string; ok: boolean; error?: string }>
  >([]);

  const isGeneralMode = selectedEventId === GENERAL_BROADCAST_ID;
  const selectedEvent = isGeneralMode
    ? null
    : state.events.find((e) => e.id === selectedEventId) || null;

  const masterAttendees = useMemo(
    () => buildMasterAttendees(state.participants, state.events),
    [state.participants, state.events]
  );

  const activeTeamRecipients = useMemo(
    () =>
      state.users
        .filter((u) => u.active && u.email?.trim())
        .map((u) => ({
          id: u.id,
          name: u.name,
          email: u.email.trim(),
        })),
    [state.users]
  );

  const attendeeRecipients = useMemo(
    () =>
      masterAttendees.attendees
        .filter((a) => a.email?.trim())
        .map((a) => ({
          id: `att-${a.key}`,
          name: a.name,
          email: a.email.trim(),
        })),
    [masterAttendees]
  );

  const generalTargets = useMemo(() => {
    const byEmail = new Map<string, { id: string; name: string; email: string }>();
    const addList = (list: Array<{ id: string; name: string; email: string }>) => {
      for (const item of list) {
        const key = item.email.toLowerCase();
        if (!byEmail.has(key)) byEmail.set(key, item);
      }
    };
    if (generalAudience === 'all_attendees' || generalAudience === 'everyone') {
      addList(attendeeRecipients);
    }
    if (generalAudience === 'team' || generalAudience === 'everyone') {
      addList(activeTeamRecipients);
    }
    return Array.from(byEmail.values());
  }, [generalAudience, attendeeRecipients, activeTeamRecipients]);

  const everyoneCount = useMemo(() => {
    const emails = new Set<string>();
    attendeeRecipients.forEach((r) => { emails.add(r.email.toLowerCase()); });
    activeTeamRecipients.forEach((r) => { emails.add(r.email.toLowerCase()); });
    return emails.size;
  }, [attendeeRecipients, activeTeamRecipients]);

  const sampleParticipant = useMemo(
    () =>
      state.participants.find((p) => p.eventId === selectedEventId) || {
        name: 'Ananya Rao',
        email: 'ananya.rao@example.com',
        ticketCode: '', ticketToken: '',
        linkedin: 'https://linkedin.com/in/ananya-rao-hyd',
        teamName: 'Team Phoenix',
      },
    [state.participants, selectedEventId]
  );

  // Generate real QR code data URL for the HTML preview
  useEffect(() => {
    if (isGeneralMode) {
      setSampleQrDataUrl('');
      return;
    }
    if (!sampleParticipant.ticketToken) { setSampleQrDataUrl(''); return; }
    QRCode.toDataURL(sampleParticipant.ticketToken, {
      width: 240,
      margin: 4,
      color: { dark: '#111215', light: '#FFFFFF' },
    })
      .then(setSampleQrDataUrl)
      .catch(() => setSampleQrDataUrl(''));
  }, [sampleParticipant.ticketToken, isGeneralMode]);

  // Sync template editor when switching event or selecting a template
  useEffect(() => {
    if (!selectedEventId || isCreatingNew) return;
    const tpls = templatesRef.current.filter((t) => t.eventId === selectedEventId);
    const active = tpls.find((t) => t.id === selectedTplId) || tpls[0];
    if (active) {
      if (active.id !== selectedTplId) setSelectedTplId(active.id);
      setTplName(active.name);
      setTplSubject(active.subject);
      setTplHtml(active.htmlBody);
    } else if (isGeneralMode) {
      setSelectedTplId('');
      setTplName('General Community Announcement');
      setTplSubject('Important update from BacktoBase');
      setTplHtml(DEFAULT_GENERAL_TEMPLATE);
    } else {
      setSelectedTplId('');
      setTplName('Official Pass & Unique QR');
      setTplSubject('Your QR pass for {{event_name}}');
      setTplHtml(DEFAULT_TICKET_TEMPLATE);
    }
  }, [selectedEventId, selectedTplId, isCreatingNew, isGeneralMode]);

  const renderedPreview = useMemo(
    () =>
      renderEmailTemplate(tplHtml, {
        name: sampleParticipant.name,
        email: sampleParticipant.email,
        event_name: selectedEvent?.name || 'BacktoBase Event',
        event_date: selectedEvent ? formatDate(selectedEvent.date) : 'TBD',
        event_venue: selectedEvent?.venue || 'Hyderabad',
        ticket_id: sampleParticipant.ticketCode,
        qr_code: sampleQrDataUrl,
        linkedin: sampleParticipant.linkedin,
        team_name: sampleParticipant.teamName,
      }),
    [tplHtml, sampleParticipant, selectedEvent, sampleQrDataUrl]
  );

  const audienceCount = useMemo(() => {
    if (isGeneralMode) return generalTargets.length;
    return state.participants.filter((p) => {
      if (p.eventId !== selectedEventId) return false;
      if (audience === 'pending') return !p.checkedIn;
      if (audience === 'unemailed') return !p.emailedAt;
      return true;
    }).length;
  }, [state.participants, selectedEventId, audience, isGeneralMode, generalTargets.length]);

  const handleSaveTemplate = async () => {
    if (!selectedEventId || !tplName.trim() || templateLock.current) return;
    templateLock.current = true;
    setTemplateSaving(true);
    setTemplateFailed(false);
    setTplSavedNotice('');
    try {
      const saved = await saveEmailTemplate({
        id: selectedTplId || undefined,
        eventId: selectedEventId,
        name: tplName.trim(),
        subject: tplSubject.trim() || 'Event Update',
        htmlBody: tplHtml,
      });
      if (!saved) {
        setTemplateFailed(true);
        return;
      }
      setIsCreatingNew(false);
      setSelectedTplId(saved.id);
      setTplSavedNotice(`Saved template "${saved.name}".`);
      setTimeout(() => setTplSavedNotice(''), 3000);
    } catch {
      setTemplateFailed(true);
    } finally {
      templateLock.current = false;
      setTemplateSaving(false);
    }
  };

  const handleNewTemplate = () => {
    setIsCreatingNew(true);
    setSelectedTplId('');
    if (isGeneralMode) {
      setTplName('New Broadcast Notification');
      setTplSubject('Important update from BacktoBase');
      setTplHtml(DEFAULT_GENERAL_TEMPLATE);
    } else {
      setTplName('New Event Email');
      setTplSubject('Important update for {{event_name}}');
      setTplHtml(DEFAULT_TICKET_TEMPLATE);
    }
  };

  const handleDispatch = async () => {
    if (dispatchLock.current || templateLock.current || !selectedEventId || audienceCount === 0) return;
    dispatchLock.current = true;
    setSending(true);
    setSendError('');
    setSendResult('');
    try {
      await dispatch();
    } catch {
      setSendError('The send could not be confirmed. Check Gmail Sent before retrying.');
    } finally {
      dispatchLock.current = false;
      setSending(false);
    }
  };

  const dispatch = async () => {

    let templateIdToUse = selectedTplId;
    let activeTpl = state.emailTemplates.find((t) => t.id === templateIdToUse);
    if (!activeTpl) {
      const created = await saveEmailTemplate({
        eventId: selectedEventId,
        name:
          tplName.trim() ||
          (isGeneralMode ? 'General Community Announcement' : 'Official Pass & Unique QR'),
        subject:
          tplSubject.trim() ||
          (isGeneralMode
            ? 'Important update from BacktoBase'
            : 'Your check-in QR pass for {{event_name}}'),
        htmlBody:
          tplHtml || (isGeneralMode ? DEFAULT_GENERAL_TEMPLATE : DEFAULT_TICKET_TEMPLATE),
      });
      if (!created) {
        setSendError(notice || 'Could not save the template. No emails were sent.');
        return;
      }
      templateIdToUse = created.id;
      activeTpl = created;
      setIsCreatingNew(false);
      setSelectedTplId(created.id);
    }

    const targets = isGeneralMode
      ? generalTargets.map((t) => ({
          id: t.id,
          name: t.name,
          email: t.email,
          ticketCode: 'BROADCAST', ticketToken: undefined, ticketStatus: undefined,
        }))
      : state.participants.filter((p) => {
          if (p.eventId !== selectedEventId) return false;
          if (audience === 'pending') return !p.checkedIn;
          if (audience === 'unemailed') return !p.emailedAt;
          return true;
        });

    setSending(true);
    setSendResult('');
    setSendError('');
    setSentRecipients([]);

    if (oauthStatus.relayOnline && oauthStatus.authorized) {
      try {
        const payloadMessages = await Promise.all(
          targets.map(async (p) => {
            if (isGeneralMode) {
              const vars = {
                name: p.name,
                email: p.email,
              };
              return {
                id: p.id,
                to: p.email,
                subject: renderEmailTemplate(activeTpl!.subject, vars, true),
                html: renderEmailTemplate(activeTpl!.htmlBody, vars),
              };
            }
            if (!p.ticketToken || p.ticketStatus !== 'active') throw Error('Reissue unsigned or cancelled passes before sending.');
            const qrDataUrl = await QRCode.toDataURL(p.ticketToken, {
              width: 280,
              margin: 4,
              color: { dark: '#111215', light: '#FFFFFF' },
            });
            const participant = p as typeof p & { linkedin?: string; teamName?: string };
            const vars = {
              name: p.name,
              event_name: selectedEvent?.name || 'BacktoBase Event',
              event_date: selectedEvent ? formatDate(selectedEvent.date) : 'TBD',
              event_venue: selectedEvent?.venue || 'Hyderabad',
              ticket_id: p.ticketCode,
              qr_code: qrDataUrl,
              linkedin: participant.linkedin,
              team_name: participant.teamName,
            };
            return {
              id: p.id,
              to: p.email,
              subject: renderEmailTemplate(activeTpl!.subject, vars, true),
              html: renderEmailTemplate(activeTpl!.htmlBody, vars),
            };
          })
        );

        const data = await emailRequest('/api/email/send', {
          method: 'POST',
          body: JSON.stringify({ messages: payloadMessages }),
        });

        const resultMap = new Map<string, { ok: boolean; error?: string }>(
          (data.results || []).map((r: { id: string; ok: boolean; error?: string }) => [r.id, r])
        );

        const log = await dispatchEmailCampaign({
          eventId: selectedEventId,
          templateId: templateIdToUse,
          audience: isGeneralMode ? generalAudience : audience,
          successfulIds: targets.filter((t) => resultMap.get(t.id)?.ok).map((t) => t.id),
          attemptedCount: targets.length,
          ...(isGeneralMode
            ? {
                eventNameOverride: 'Generalised Broadcast',
              }
            : {}),
        });

        setSending(false);
        setSentRecipients(
          targets.map((t) => {
            const r = resultMap.get(t.id);
            return {
              id: t.id,
              name: t.name,
              email: t.email,
              ticketCode: t.ticketCode,
              ok: r ? r.ok : false,
              error: r?.error,
            };
          })
        );
        setSendResult(
          `Gmail API sent ${data.sentCount} email${data.sentCount === 1 ? '' : 's'} for "${
            log?.eventName || selectedEvent?.name || 'Generalised Broadcast'
          }"${data.failedCount > 0 ? ` (${data.failedCount} failed)` : ''}.`
        );
        if (!log) setSendError('The emails were sent, but the dispatch log could not be saved. Check Gmail Sent and the workspace before retrying.');
        return;
      } catch (err) {
        setSending(false);
        setSendError(`${err instanceof Error ? err.message : 'The send could not be confirmed.'} Check Gmail Sent before retrying.`);
        return;
      }
    }

    setSending(false);
    setSendError('Connect Gmail in Email Credentials before sending. No emails were sent.');
  };

  // STEP 1: Select an Event or Generalised Broadcast first
  if (!isGeneralMode && !selectedEvent) {
    return (
      <div className="space-y-6">
        <header className="flex flex-col gap-4 border-b border-border-subtle pb-5 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <p className="label-kicker text-brand-teal">Co-Lead Special Studio</p>
              <span
                className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold uppercase ${
                  oauthStatus.authorized
                    ? 'bg-emerald-50 text-emerald-800'
                    : 'bg-brand-amber-light text-ink'
                }`}
              >
                {oauthStatus.authorized
                  ? oauthStatus.connectedEmail ? `Gmail Connected (${oauthStatus.connectedEmail})` : 'Gmail Connected'
                  : 'Gmail Not Connected'}
              </span>
            </div>
            <h1 className="mt-1.5 font-display text-3xl font-semibold tracking-tight text-ink">
              Email Automation
            </h1>
            <p className="mt-1 max-w-2xl text-sm text-ink-muted">
              Select an event below to design its HTML email templates and send unique QR passes.
            </p>
          </div>

          {onOpenCredentials && (
            <button type="button" onClick={onOpenCredentials} className="btn-secondary text-xs">
              Manage Email Credentials
            </button>
          )}
        </header>

        <div className="space-y-4">
          <button
            type="button"
            onClick={() => {
              setSelectedTplId('');
              setIsCreatingNew(false);
              setSendResult('');
              setSendError('');
              setSentRecipients([]);
              chooseEvent(GENERAL_BROADCAST_ID);
            }}
            className="card-surface group flex w-full flex-col justify-between gap-4 border-brand-orange/30 bg-gradient-to-br from-canvas-card to-brand-amber-light/20 p-5 text-left transition-colors hover:border-brand-orange hover:shadow-md sm:flex-row sm:items-center"
          >
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-orange/10 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-brand-orange-ink">
                  <Megaphone className="h-3 w-3" />
                  Generalised Broadcast
                </span>
                <span className="text-[11px] text-ink-subtle">
                  {state.emailTemplates.filter((t) => t.eventId === GENERAL_BROADCAST_ID).length} template
                  {state.emailTemplates.filter((t) => t.eventId === GENERAL_BROADCAST_ID).length === 1 ? '' : 's'}
                </span>
              </div>
              <h2 className="font-display text-xl font-semibold text-ink group-hover:text-brand-orange-ink transition-colors">
                Generalised Notification · Everyone
              </h2>
              <p className="text-xs text-ink-muted">
                Send announcements, schedule updates, or general notifications to all unique attendees across events, active team members, or everyone at once.
              </p>
            </div>
            <div className="flex shrink-0 items-center justify-between gap-4 border-t border-border-subtle pt-3 sm:border-t-0 sm:pt-0">
              <div className="text-xs text-ink-muted">
                <span className="inline-flex items-center gap-1.5 font-semibold text-ink">
                  <Users className="h-3.5 w-3.5 text-brand-teal" />
                  {everyoneCount}
                </span>{' '}
                unique contacts
              </div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-orange px-4 py-2 text-xs font-semibold text-white transition-transform group-hover:translate-x-0.5">
                Open Broadcast Studio
                <ArrowRight className="h-3.5 w-3.5" />
              </span>
            </div>
          </button>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {state.events.map((evt) => {
            const evtParts = state.participants.filter((p) => p.eventId === evt.id);
            const tplCount = state.emailTemplates.filter((t) => t.eventId === evt.id).length;
            return (
              <button
                key={evt.id}
                type="button"
                onClick={() => {
                  setIsCreatingNew(false);
                  setSelectedTplId('');
                  setSendResult('');
                  setSendError('');
                  setSentRecipients([]);
                  chooseEvent(evt.id);
                }}
                className="card-surface group flex flex-col justify-between p-5 text-left transition-colors hover:border-brand-teal/60 hover:shadow-elevated"
              >
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <EventStatusBadge status={evt.status} />
                    <span className="text-[11px] font-medium text-ink-subtle">
                      {tplCount} template{tplCount === 1 ? '' : 's'}
                    </span>
                  </div>
                  <h2 className="mt-3 font-display text-xl font-semibold text-ink group-hover:text-brand-teal">
                    {evt.name}
                  </h2>
                  <div className="mt-3 space-y-1 text-xs text-ink-secondary">
                    <p className="flex items-center gap-2">
                      <CalendarDays className="h-3.5 w-3.5 text-brand-orange-ink" />
                      {formatDate(evt.date)} · {formatTime(evt.time)}
                    </p>
                    <p className="flex items-center gap-2">
                      <MapPin className="h-3.5 w-3.5 text-brand-teal" />
                      {evt.venue}, {evt.city}
                    </p>
                  </div>
                </div>

                <div className="mt-5 flex items-center justify-between border-t border-border-subtle pt-4">
                  <span className="text-xs text-ink-subtle">
                    <strong className="font-semibold text-ink">{evtParts.length}</strong> participant
                    {evtParts.length === 1 ? '' : 's'}
                  </span>
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-brand-teal">
                    Open Email Studio
                    <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                  </span>
                </div>
              </button>
            );
          })}
          </div>
        </div>
      </div>
    );
  }

  // STEP 2: Event Email Studio (Templates & Send Automation)
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => {
            chooseEvent('');
            setSendResult('');
            setSendError('');
            setSentRecipients([]);
          }}
          className="btn-ghost -ml-2 text-xs font-semibold"
        >
          <ArrowLeft className="h-4 w-4" />
          All Events
        </button>

        {onOpenCredentials && (
          <button
            type="button"
            onClick={onOpenCredentials}
            className={`rounded-full px-3 py-1 text-[11px] font-semibold transition-colors ${
              oauthStatus.authorized
                ? 'bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                : 'bg-brand-amber-light text-ink hover:bg-brand-amber/30'
            }`}
          >
            {oauthStatus.authorized
              ? oauthStatus.connectedEmail ? `Gmail Connected (${oauthStatus.connectedEmail})` : 'Gmail Connected'
              : 'Authorize Gmail in Email Credentials →'}
          </button>
        )}
      </div>

      <header className="flex flex-col gap-4 border-b border-border-subtle pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="label-kicker text-brand-teal">
            {isGeneralMode
              ? 'Email Automation · Community-Wide Broadcast'
              : `Email Automation · ${formatDate(selectedEvent!.date)}`}
          </p>
          <h1 className="mt-1.5 font-display text-3xl font-semibold tracking-tight text-ink">
            {isGeneralMode ? 'Generalised Notification' : selectedEvent!.name}
          </h1>
          <p className="mt-1 text-sm text-ink-muted">
            {isGeneralMode
              ? 'Design general HTML announcements and notify all unique attendees and team members.'
              : 'Design HTML email templates and dispatch unique QR passes for this event.'}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {(
            [
              { id: 'templates', label: 'HTML Templates', icon: Code2 },
              { id: 'dispatch', label: 'Send Automation', icon: Send },
            ] as const
          ).map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-semibold transition-colors ${
                tab === id
                  ? 'bg-canvas-dark text-white'
                  : 'border border-border-subtle bg-canvas-card text-ink-muted hover:border-border-strong hover:text-ink'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {label}
            </button>
          ))}
        </div>
      </header>

      {/* TAB 1: HTML Templates */}
      {tab === 'templates' && (
        <div key="templates" className="tab-transition space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              {eventTemplates.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  disabled={templateSaving || sending}
                  onClick={() => {
                    setIsCreatingNew(false);
                    setSelectedTplId(t.id);
                  }}
                  className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
                    selectedTplId === t.id
                      ? 'border-brand-teal bg-brand-teal-soft text-brand-teal'
                      : 'border-border-subtle bg-canvas-card text-ink-muted hover:text-ink'
                  }`}
                >
                  {t.name}
                </button>
              ))}
              <button
                type="button"
                disabled={templateSaving || sending}
                onClick={handleNewTemplate}
                className="inline-flex items-center gap-1 rounded-lg border border-dashed border-border-strong px-3 py-1.5 text-xs font-semibold text-ink-muted hover:border-brand-orange hover:text-brand-orange-ink"
              >
                <Plus className="h-3.5 w-3.5" />
                New Template
              </button>
            </div>

            <div className="flex items-center gap-2">
              {selectedTplId && (
                <button
                  type="button"
                  disabled={templateSaving || sending}
                  onClick={() => {
                    deleteEmailTemplate(selectedTplId);
                    setSelectedTplId('');
                  }}
                  className="btn-ghost text-xs text-red-700 hover:bg-red-50"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Delete
                </button>
              )}
              <button type="button" disabled={templateSaving || sending || !tplName.trim()} onClick={handleSaveTemplate} className="btn-teal py-2 text-xs">
                {templateSaving ? 'Saving…' : 'Save Template'}
              </button>
            </div>
          </div>

          {tplSavedNotice && (
            <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-medium text-emerald-900">
              {tplSavedNotice}
            </div>
          )}
          {templateFailed && <p role="alert" className="text-sm text-red-700">{notice || 'Could not save the template. Check the workspace before retrying.'}</p>}

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            <fieldset disabled={templateSaving || sending} className="card-surface p-4 space-y-3 lg:col-span-6">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="emailautomation-template-name" className="label-kicker block mb-1">Template Name</label>
                  <input id="emailautomation-template-name"
                    type="text"
                    value={tplName}
                    onChange={(e) => setTplName(e.target.value)}
                    className="input-field py-2 text-xs"
                  />
                </div>
                <div>
                  <label htmlFor="emailautomation-email-subject-line" className="label-kicker block mb-1">Email Subject Line</label>
                  <input id="emailautomation-email-subject-line"
                    type="text"
                    value={tplSubject}
                    onChange={(e) => setTplSubject(e.target.value)}
                    className="input-field py-2 text-xs"
                  />
                </div>
              </div>

              <div>
                <p className="label-kicker mb-1.5">Click to insert variable</p>
                <div className="flex flex-wrap gap-1.5">
                  {(isGeneralMode ? GENERAL_VARIABLE_CHIPS : VARIABLE_CHIPS).map((v) => (
                    <button
                      key={v}
                      type="button"
                      onClick={() => setTplHtml((prev) => `${prev}\n${v}`)}
                      className="rounded-md border border-border-subtle bg-canvas-subtle px-2 py-1 font-mono text-[10px] font-semibold text-ink-secondary hover:border-brand-orange hover:text-brand-orange-ink"
                    >
                      {v}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label htmlFor="emailautomation-html-body" className="label-kicker block mb-1">HTML Body</label>
                <textarea id="emailautomation-html-body"
                  value={tplHtml}
                  onChange={(e) => setTplHtml(e.target.value)}
                  rows={16}
                  className="input-field font-mono text-xs leading-relaxed resize-y"
                  spellCheck={false}
                />
              </div>
            </fieldset>

            <div className="card-surface flex flex-col overflow-hidden lg:col-span-6">
              <div className="flex items-center justify-between border-b border-border-subtle bg-canvas-subtle/60 px-4 py-2.5">
                <div className="min-w-0">
                  <p className="label-kicker">
                    {isGeneralMode ? 'Live Preview' : 'Live Preview (with real QR)'}
                  </p>
                  <p className="truncate text-xs text-ink-secondary">
                    Sample: {sampleParticipant.name}
                    {isGeneralMode ? ` · ${sampleParticipant.email}` : ` · ${sampleParticipant.ticketCode}`}
                  </p>
                </div>
                <div className="flex items-center gap-1 rounded-lg border border-border-subtle bg-canvas-card p-0.5">
                  <button
                    type="button"
                    onClick={() => setPreviewMode('desktop')}
                    className={`rounded p-1.5 ${
                      previewMode === 'desktop' ? 'bg-canvas-dark text-white' : 'text-ink-subtle'
                    }`}
                    aria-label="Desktop preview"
                  >
                    <Monitor className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewMode('mobile')}
                    className={`rounded p-1.5 ${
                      previewMode === 'mobile' ? 'bg-canvas-dark text-white' : 'text-ink-subtle'
                    }`}
                    aria-label="Mobile preview"
                  >
                    <Smartphone className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
              <div className="flex flex-1 justify-center bg-canvas-subtle/40 p-4 overflow-auto">
                <iframe
                  key={sampleQrDataUrl ? 'qr-ready' : 'qr-loading'}
                  title="Email HTML preview"
                  sandbox=""
                  srcDoc={renderedPreview}
                  className={`h-[480px] rounded-lg border border-border-subtle bg-white ${
                    previewMode === 'mobile' ? 'w-[340px]' : 'w-full'
                  }`}
                />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: Send Automation */}
      {tab === 'dispatch' && (
        <div key="dispatch" className="tab-transition grid grid-cols-1 gap-6 lg:grid-cols-12">
          <section className="card-surface p-6 space-y-5 lg:col-span-7">
            <div>
              <p className="label-kicker">Automated Dispatch</p>
              <h2 className="mt-1 font-display text-xl font-semibold text-ink">
                {isGeneralMode ? 'Send Generalised Notification' : 'Send Unique QR Passes'}
              </h2>
              <p className="mt-1 text-xs text-ink-muted">
                {isGeneralMode
                  ? 'Broadcast this HTML announcement to every selected attendee and team member without duplicates.'
                  : 'Each recipient automatically receives their own unique check-in QR code embedded in the selected HTML template.'}
              </p>
            </div>

            {!oauthStatus.authorized && (
              <div className="flex items-start gap-2.5 rounded-xl border border-brand-amber/40 bg-brand-amber-light/50 p-3.5 text-xs text-ink-secondary">
                <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-brand-orange-ink" />
                <span>
                  Gmail is not authorized yet. Open{' '}
                  {onOpenCredentials ? (
                    <button
                      type="button"
                      onClick={onOpenCredentials}
                      className="font-semibold text-brand-orange-ink underline"
                    >
                      Email Credentials
                    </button>
                  ) : (
                    <strong>Email Credentials</strong>
                  )}{' '}
                  to connect your Gmail account for real inbox delivery.
                </span>
              </div>
            )}

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="emailautomation-email-template" className="label-kicker block mb-1.5">Email Template</label>
                <select id="emailautomation-email-template"
                  aria-label="Email Template"
                  value={selectedTplId}
                  onChange={(e) => {
                    setIsCreatingNew(false);
                    setSelectedTplId(e.target.value);
                  }}
                  className="input-field"
                >
                  {eventTemplates.length === 0 && (
                    <option value="">Default: Official Pass &amp; Unique QR</option>
                  )}
                  {eventTemplates.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="emailautomation-target-audience" className="label-kicker block mb-1.5">Target Audience</label>
                {isGeneralMode ? (
                  <select id="emailautomation-target-audience"
                    aria-label="Target Audience"
                    value={generalAudience}
                    onChange={(e) => setGeneralAudience(e.target.value as GeneralAudience)}
                    className="input-field"
                  >
                    <option value="everyone">
                      Everyone — Attendees &amp; Team ({everyoneCount})
                    </option>
                    <option value="all_attendees">
                      All unique attendees ({attendeeRecipients.length})
                    </option>
                    <option value="team">
                      All active team members ({activeTeamRecipients.length})
                    </option>
                  </select>
                ) : (
                  <select id="emailautomation-target-audience"
                    aria-label="Target Audience"
                    value={audience}
                    onChange={(e) => setAudience(e.target.value as 'all' | 'pending' | 'unemailed')}
                    className="input-field"
                  >
                    <option value="all">All event participants</option>
                    <option value="pending">Pending check-in only</option>
                    <option value="unemailed">Not yet emailed</option>
                  </select>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-border-subtle bg-canvas-subtle/60 p-4">
              <div>
                <p className="label-kicker">Recipients Ready</p>
                <p className="mt-1 font-display text-2xl font-semibold text-ink">
                  {audienceCount} {isGeneralMode ? 'recipient' : 'participant'}
                  {audienceCount === 1 ? '' : 's'}
                </p>
                <p className="text-[11px] text-ink-subtle">
                  From: {state.emailCredentials.senderName} (
                  {oauthStatus.connectedEmail || state.emailCredentials.senderEmail})
                </p>
              </div>
              <button
                type="button"
                disabled={sending || audienceCount === 0}
                onClick={handleDispatch}
                className="btn-primary"
              >
                {sending ? (
                  <BacktoBaseLoader size="sm" />
                ) : (
                  <Mail className="h-4 w-4" />
                )}
                {sending
                  ? isGeneralMode
                    ? 'Sending broadcast…'
                    : 'Sending passes…'
                  : isGeneralMode
                    ? 'Send Generalised Emails'
                    : 'Send Automated Emails'}
              </button>
            </div>

            {sendError && (
              <div
                role="alert"
                className="rounded-xl border border-red-200 bg-red-50 p-4 text-xs font-medium text-red-900"
              >
                {sendError}
              </div>
            )}

            {sendResult && (
              <div
                role="status"
                className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-xs text-emerald-950 space-y-2.5"
              >
                <div className="flex items-start gap-2.5 font-medium">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
                  <span>{sendResult}</span>
                </div>
                {sentRecipients.length > 0 && (
                  <div className="max-h-36 space-y-1 overflow-y-auto rounded-lg border border-emerald-200/80 bg-white/80 p-2.5">
                    {sentRecipients.map((r) => (
                      <div
                        key={r.id}
                        className="flex items-center justify-between gap-2 text-[11px]"
                      >
                        <span className="truncate font-medium text-ink">
                          {r.name} ({r.email})
                        </span>
                        <span
                          className={`shrink-0 font-mono text-[10px] font-semibold ${
                            r.ok ? 'text-emerald-800' : 'text-red-700'
                          }`}
                        >
                          {r.ok ? (r.ticketCode === 'BROADCAST' ? 'Sent' : r.ticketCode) : r.error || 'Failed'}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </section>

          <section className="card-surface p-5 lg:col-span-5">
            <p className="label-kicker">Dispatch History</p>
            <h3 className="mt-0.5 font-display text-lg font-semibold text-ink">
              Sent Campaigns
            </h3>
            <div className="mt-4 space-y-3">
              {state.emailLogs
                .filter((log) => log.eventId === selectedEventId)
                .map((log) => (
                  <div
                    key={log.id}
                    className="rounded-lg border border-border-subtle bg-canvas-subtle/50 p-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className="truncate text-xs font-semibold text-ink">{log.templateName}</p>
                      <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase ${log.status === 'partial' ? 'bg-brand-amber-light text-ink' : 'bg-emerald-50 text-emerald-800'}`}>
                        {log.recipientCount} sent{log.status === 'partial' ? ' · partial' : ''}
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] text-ink-subtle">
                      {log.eventName} · by {log.sentBy}
                    </p>
                    <p className="mt-0.5 text-[10px] text-ink-subtle">
                      {formatTimestamp(log.sentAt)}
                    </p>
                  </div>
                ))}
              {state.emailLogs.filter((log) => log.eventId === selectedEventId).length === 0 && (
                <p className="text-xs text-ink-subtle">
                  No campaigns dispatched for this event yet.
                </p>
              )}
            </div>
          </section>
        </div>
      )}
    </div>
  );
};
