import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type {
  ArenaEvent,
  ArenaState,
  ArenaUser,
  AssignedTask,
  AuditLogEntry,
  ChatGroup,
  ChatMessage,
  EmailCredentials,
  EmailDispatchLog,
  EmailTemplate,
  EventStatus,
  Participant,
  Role,
  ScanLogEntry,
  TaskPriority,
  TaskStatus,
} from '../types';
import { generateId, markEmailDeliveries } from '../utils/helpers';

import { issue, ticketRequest, forgetKey, setScanPolicy } from '../utils/tickets';
import { forgetEmailKey } from '../utils/email';
import { demoMode, workspaceRequest, WorkspaceError } from '../utils/workspace';

const STORAGE_KEY = 'b2b_arena_state_v1';

const emptyState: ArenaState = {
  currentUserId: null, users: [], events: [], participants: [], chatGroups: [], messages: [], tasks: [],
  emailTemplates: [], emailLogs: [], scanLogs: [], auditLogs: [],
  emailCredentials: { provider: 'gmail_oauth', clientId: '', clientSecret: '', senderEmail: '', senderName: '', connected: false },
};

function migrateState(parsed: Partial<ArenaState>, seed: ArenaState): ArenaState {
  const events: ArenaEvent[] = (parsed.events || seed.events).map((e) => ({
    ...e,
    eventType: e.eventType || 'backtobase',
    timezone: e.timezone || 'Asia/Kolkata',
    assignedVolunteerIds: Array.isArray(e.assignedVolunteerIds)
      ? e.assignedVolunteerIds
      : (parsed.users || seed.users)
          .filter((u) => u.role === 'volunteer')
          .map((u) => u.id),
    volunteerVisibleFields: e.volunteerVisibleFields || {
      email: true,
      mobile: false,
      linkedin: true,
    },
    partnerVisibleFields: e.partnerVisibleFields || {
      email: false,
      mobile: false,
      linkedin: true,
    },
  }));

  const participants: Participant[] = (parsed.participants || seed.participants).map(
    (p) => ({
      ...p,
      ticketStatus: p.ticketStatus || 'active',
      ticketVersion: p.ticketVersion || 1,
    })
  );

  return {
    ...seed,
    ...parsed,
    events,
    participants,
    emailCredentials: { ...seed.emailCredentials, ...parsed.emailCredentials, clientSecret: '' },
    chatGroups: Array.isArray(parsed.chatGroups) ? parsed.chatGroups : [],
    tasks: Array.isArray(parsed.tasks) ? parsed.tasks : seed.tasks,
    auditLogs: Array.isArray(parsed.auditLogs) ? parsed.auditLogs : seed.auditLogs,
  };
}

function loadState(seed: ArenaState): { state: ArenaState; error?: string } {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { state: seed };
    const parsed = JSON.parse(raw) as Partial<ArenaState>;
    if (!parsed || !Array.isArray(parsed.users) || !Array.isArray(parsed.events)) {
      throw Error('Invalid demo data');
    }
    return { state: migrateState(parsed, seed) };
  } catch {
    return { state: seed, error: 'Existing demo data could not be read. Changes will not be saved until you reset the demo.' };
  }
}

interface ArenaContextValue {
  state: ArenaState;
  authLoading: boolean;
  notice: string;
  currentUser: ArenaUser | null;
  isManager: boolean; // admin, team_lead, co_lead
  isCoLead: boolean;
  loginByRole: (role: Role) => void;
  loginWithCredentials: (username: string, password: string) => Promise<{ ok: boolean; error?: string }>;
  logout: () => void;
  resetDemoData: () => void;
  // Audit helper
  recordAudit: (
    category: AuditLogEntry['category'],
    action: string,
    summary: string
  ) => void;
  // Events
  createEvent: (input: Omit<ArenaEvent, 'id' | 'createdBy' | 'createdAt'>) => Promise<ArenaEvent | null>;
  updateEvent: (id: string, patch: Partial<ArenaEvent>) => Promise<boolean>;
  deleteEvent: (id: string) => Promise<void>;
  setEventStatus: (id: string, status: EventStatus) => { demotedEventName?: string };
  toggleEventVolunteerScan: (id: string) => Promise<void>;
  // Participants
  addParticipant: (
    eventId: string,
    input: { name: string; email: string; mobile: string; linkedin: string; teamName?: string }
  ) => Promise<Participant>;
  addParticipantsBulk: (
    eventId: string,
    rows: Array<{ name: string; email: string; mobile: string; linkedin: string; teamName?: string }>
  ) => Promise<{ added: number; skippedInEvent: number }>;
  deleteParticipant: (id: string) => Promise<void>;
  deleteAllEventParticipants: (eventId: string) => Promise<void>;

  // Tickets
  revokeTicket: (participantId: string) => Promise<void>;
  reissueTicket: (participantId: string) => Promise<void>;
  // QR Scanning
  processQRScan: (eventId: string, ticketCode: string) => Promise<ScanLogEntry>;
  // Users
  addUser: (input: Omit<ArenaUser, 'id' | 'createdAt'>) => Promise<ArenaUser | null>;
  updateUser: (id: string, patch: Partial<ArenaUser>) => Promise<boolean>;
  deleteUser: (id: string) => void;
  // Chat
  sendMessage: (channel: string, text: string, pinned?: boolean) => Promise<boolean>;
  togglePinMessage: (id: string) => void;
  deleteMessage: (id: string) => void;
  addChatGroup: (name: string, description?: string) => Promise<ChatGroup | null>;
  removeChatGroup: (groupId: string) => void;
  // Tasks
  createTask: (input: {
    title: string;
    description: string;
    eventId?: string;
    assignedToId: string;
    deadline: string;
    priority: TaskPriority;
  }) => AssignedTask | null;
  updateTaskStatus: (taskId: string, status: TaskStatus) => void;
  deleteTask: (taskId: string) => void;
  // Email Automation
  saveEmailCredentials: (creds: EmailCredentials) => void;
  saveEmailTemplate: (
    input: Omit<EmailTemplate, 'id' | 'updatedAt' | 'updatedBy'> & { id?: string }
  ) => Promise<EmailTemplate | null>;
  deleteEmailTemplate: (id: string) => void;
  dispatchEmailCampaign: (input: {
    eventId: string;
    templateId: string;
    audience: EmailDispatchLog['audience'];
    successfulIds: string[];
    attemptedCount: number;
    eventNameOverride?: string;
  }) => Promise<EmailDispatchLog | null>;
}

const ArenaContext = createContext<ArenaContextValue | null>(null);

type Snapshot = { version: number; viewVersion: number; state: ArenaState };
type StateUpdate = React.SetStateAction<ArenaState>;

function normalizeSnapshot(snapshot: Snapshot): ArenaState {
  return {
    ...emptyState,
    ...snapshot.state,
    users: snapshot.state.users.map((user) => ({ ...user, password: '' })),
    emailCredentials: { ...emptyState.emailCredentials, ...snapshot.state.emailCredentials, clientSecret: '' },
  };
}

export const ArenaProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [state, setState] = useState<ArenaState>(emptyState);
  const [authLoading, setAuthLoading] = useState(true);
  const [notice, setNotice] = useState('');
  const [saving, setSaving] = useState(false);
  const seed = useRef<ArenaState>(emptyState);
  const storageBlocked = useRef(false);
  const version = useRef<number | null>(null);
  const viewVersion = useRef<number | null>(null);
  const pending = useRef(0);
  const generation = useRef(0);
  const revision = useRef(0);
  const blocked = useRef(false);
  const queue = useRef<Promise<void>>(Promise.resolve());

  const applySnapshot = useCallback((snapshot: Snapshot) => {
    version.current = snapshot.version;
    viewVersion.current = snapshot.viewVersion;
    blocked.current = false;
    setState(normalizeSnapshot(snapshot));
  }, []);

  useEffect(() => {
    let active = true;
    if (demoMode) {
      import('../data/seed').then(({ INITIAL_STATE }) => {
        if (!active) return;
        seed.current = INITIAL_STATE;
        const loaded = loadState(INITIAL_STATE);
        storageBlocked.current = !!loaded.error;
        if (loaded.error) setNotice(loaded.error);
        setState(loaded.state);
        setAuthLoading(false);
      }).catch(() => {
        if (active) { setNotice('Could not load the demo workspace.'); setAuthLoading(false); }
      });
    } else {
      workspaceRequest<Snapshot>('session').then((snapshot) => {
        if (active) applySnapshot(snapshot);
      }).catch((error: WorkspaceError) => {
        if (active && error.status !== 401) setNotice(error.message);
      }).finally(() => { if (active) setAuthLoading(false); });
    }
    return () => { active = false; };
  }, [applySnapshot]);

  useEffect(() => {
    if (!demoMode || authLoading || storageBlocked.current) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      setNotice('The demo could not be saved in this browser. Free up storage before making more changes.');
    }
  }, [state, authLoading]);

  async function reloadWorkspace() {
    try {
      const snapshot = await workspaceRequest<Snapshot>('state');
      applySnapshot(snapshot);
      setNotice('');
    } catch (error) {
      if (error instanceof WorkspaceError && error.status === 401) {
        version.current = null;
        setState(emptyState);
      }
      setNotice(error instanceof Error ? error.message : 'Could not reload the workspace.');
    }
  }

  function commit(action: string, data: unknown, update: StateUpdate) {
    if (demoMode) { setState(update); return Promise.resolve(true); }
    if (blocked.current || version.current === null) {
      setNotice('Changes are paused. Reload the workspace before continuing.');
      return Promise.resolve(false);
    }
    const currentGeneration = generation.current;
    revision.current++;
    pending.current++;
    setSaving(true);
    setState(update);
    const operation = queue.current.then(async () => {
      if (generation.current !== currentGeneration) return false;
      try {
        const snapshot = await workspaceRequest<Snapshot>('mutations', { version: version.current, action, data });
        version.current = snapshot.version;
        pending.current--;
        if (!pending.current) { applySnapshot(snapshot); setSaving(false); }
        return true;
      } catch (error) {
        generation.current++;
        pending.current = 0;
        blocked.current = true;
        setSaving(false);
        try {
          const snapshot = await workspaceRequest<Snapshot>('state');
          applySnapshot(snapshot);
          setNotice(error instanceof WorkspaceError && error.status === 409 && error.message.includes('Workspace changed')
            ? 'Another user changed the workspace. Your unsaved changes were discarded. Review the latest data and retry.'
            : error instanceof WorkspaceError && error.status >= 400 && error.status < 500
              ? `Change rejected. ${error.message} The workspace was refreshed.`
              : 'The save could not be confirmed. The workspace was refreshed. Check the result before retrying.');
        } catch (reloadError) {
          if (reloadError instanceof WorkspaceError && reloadError.status === 401) {
            version.current = null;
            setState(emptyState);
          }
          setNotice('The save could not be confirmed and the workspace could not be reloaded. Reload before continuing.');
        }
        return false;
      }
    });
    queue.current = operation.then(() => {});
    return operation;
  }

  useEffect(() => {
    if (demoMode) return;
    async function refresh() {
      if (document.hidden || version.current === null || pending.current || blocked.current) return;
      const before = revision.current;
      try {
        const snapshot = await workspaceRequest<{ version: number; viewVersion: number; state?: ArenaState }>('state?since=' + viewVersion.current);
        if (before === revision.current && !pending.current && !blocked.current && snapshot.state && snapshot.viewVersion !== viewVersion.current) {
          applySnapshot({ version: snapshot.version, viewVersion: snapshot.viewVersion, state: snapshot.state });
        }
      } catch (error) {
        if (error instanceof WorkspaceError && error.status === 401 && before === revision.current) {
          version.current = null;
          setState(emptyState);
          setNotice('Your session expired. Sign in again.');
        }
      }
    }
    const timer = window.setInterval(refresh, 20000);
    window.addEventListener('focus', refresh);
    return () => { window.clearInterval(timer); window.removeEventListener('focus', refresh); };
  }, [applySnapshot]);

  const currentUser = useMemo(
    () => state.users.find((u) => u.id === state.currentUserId && u.active) || null,
    [state.users, state.currentUserId]
  );

  // biome-ignore lint/correctness/useExhaustiveDependencies: Clear service keys whenever the signed-in user changes.
  useEffect(() => { forgetKey(); forgetEmailKey(); }, [state.currentUserId]);

  const isManager =
    currentUser?.role === 'admin' ||
    currentUser?.role === 'team_lead' ||
    currentUser?.role === 'co_lead';

  const isCoLead = currentUser?.role === 'co_lead';

  const makeAudit = (
    category: AuditLogEntry['category'],
    action: string,
    summary: string
  ): AuditLogEntry => ({
    id: generateId('aud'),
    category,
    action,
    summary,
    actorName: currentUser?.name || 'System',
    actorRole: currentUser?.role || 'admin',
    createdAt: new Date().toISOString(),
  });

  const recordAudit = (
    category: AuditLogEntry['category'],
    action: string,
    summary: string
  ) => {
    const entry = makeAudit(category, action, summary);
    const update = (prev: ArenaState) => ({ ...prev, auditLogs: [entry, ...prev.auditLogs].slice(0, 150) });
    if (!demoMode && category === 'export') commit('audit.record', { category, action }, update);
    else if (demoMode) setState(update);
  };

  const loginByRole = (role: Role) => {
    if (!demoMode) return;
    const target = state.users.find((u) => u.role === role && u.active);
    if (target) {
      setState((prev) => ({ ...prev, currentUserId: target.id }));
    }
  };

  const loginWithCredentials = async (username: string, password: string) => {
    const clean = username.trim().toLowerCase();
    if (!clean) return { ok: false, error: 'Enter your username or email.' };
    if (!demoMode) {
      try {
        const snapshot = await workspaceRequest<Snapshot>('login', { username: clean, password });
        revision.current++;
        applySnapshot(snapshot);
        setNotice('');
        return { ok: true };
      } catch (error) {
        return { ok: false, error: error instanceof Error ? error.message : 'Could not sign in.' };
      }
    }
    const match = state.users.find(
      (u) => u.username.toLowerCase() === clean || u.email.toLowerCase() === clean
    );
    if (!match) return { ok: false, error: 'No account found with that username or email.' };
    if (!match.active) return { ok: false, error: 'This account has been deactivated by an Admin.' };
    if (match.password !== password) return { ok: false, error: 'Incorrect password.' };
    setState((prev) => ({ ...prev, currentUserId: match.id }));
    return { ok: true };
  };

  const logout = async () => {
    if (demoMode) { setState((prev) => ({ ...prev, currentUserId: null })); return; }
    try {
      await queue.current;
      await workspaceRequest('logout', {});
      revision.current++;
      version.current = null;
      blocked.current = false;
      setState(emptyState);
      setNotice('');
    } catch {
      setNotice('Sign out could not be confirmed. Check your connection and try again.');
    }
  };

  const resetDemoData = () => {
    if (!demoMode) return;
    try {
      localStorage.removeItem(STORAGE_KEY);
      storageBlocked.current = false;
      setNotice('');
      setState(seed.current);
    } catch {
      setNotice('The demo could not be reset. Check browser storage permissions.');
    }
  };

  const createEvent = async (input: Omit<ArenaEvent, 'id' | 'createdBy' | 'createdAt'>): Promise<ArenaEvent | null> => {
    const newEvent: ArenaEvent = {
      ...input,
      id: generateId('evt'),
      createdBy: currentUser?.name || 'Admin',
      createdAt: new Date().toISOString(),
    };
    const audit = makeAudit(
      'event',
      'event.create',
      `Created ${input.eventType === 'college' ? 'college' : 'BacktoBase'} event "${input.name}" as ${input.status}.`
    );
    const saved = await commit('event.create', newEvent, (prev) => ({
      ...prev,
      events: [newEvent, ...prev.events],
      auditLogs: [audit, ...prev.auditLogs].slice(0, 150),
    }));
    return saved ? newEvent : null;
  };

  const updateEvent = (id: string, patch: Partial<ArenaEvent>) => {
    const existing = state.events.find((e) => e.id === id);
    const audit = makeAudit(
      'event',
      'event.update',
      `Updated event "${patch.name || existing?.name || id}".`
    );
    return commit('event.update', { id, patch }, (prev) => ({
      ...prev,
      events: prev.events.map((e) => (e.id === id ? { ...e, ...patch } : e)),
      auditLogs: [audit, ...prev.auditLogs].slice(0, 150),
    }));
  };

  const cancelEventTickets = async (event: string) => {
    if (!demoMode) return;
    const ids = state.participants.filter(p => p.eventId === event && p.ticketToken).map(p=>p.id);
    if (ids.length) await ticketRequest('cancel',event,ids);
  };

  const deleteEvent = async (id: string) => {
    await cancelEventTickets(id);
    const target = state.events.find((e) => e.id === id);
    const audit = makeAudit(
      'event',
      'event.delete',
      `Deleted event "${target?.name || id}" and its registration records.`
    );
    const saved = await commit('event.delete', { id }, (prev) => ({
      ...prev,
      events: prev.events.filter((e) => e.id !== id),
      participants: prev.participants.filter((p) => p.eventId !== id),
      emailTemplates: prev.emailTemplates.filter((t) => t.eventId !== id),
      auditLogs: [audit, ...prev.auditLogs].slice(0, 150),
    }));
    if (!saved) throw Error('Could not confirm event deletion. Check the workspace before retrying.');
  };

  // Enforces V2 one-active-event rule: only one event can be 'live' at a time.
  const setEventStatus = (id: string, status: EventStatus): { demotedEventName?: string } => {
    const target = state.events.find((e) => e.id === id);
    const currentLive =
      status === 'live' ? state.events.find((e) => e.status === 'live' && e.id !== id) : undefined;

    const auditSummary = currentLive
      ? `Set "${target?.name || id}" to live and moved "${currentLive.name}" back to published (one-active-event rule).`
      : `Changed status of "${target?.name || id}" to ${status}.`;

    const audit = makeAudit('event', `event.${status}`, auditSummary);

    commit('event.update', { id, patch: { status } }, (prev) => ({
      ...prev,
      events: prev.events.map((e) => {
        if (e.id === id) return { ...e, status };
        if (status === 'live' && e.status === 'live') return { ...e, status: 'published' };
        return e;
      }),
      auditLogs: [audit, ...prev.auditLogs].slice(0, 150),
    }));

    return { demotedEventName: currentLive?.name };
  };

  const toggleEventVolunteerScan = async (id: string) => {
    const target = state.events.find((e) => e.id === id);
    if (!target) throw Error('Event not found.');
    const next = !target.volunteerScanEnabled;
    if (demoMode) await setScanPolicy(id, next);
    const audit = makeAudit(
      'event',
      'event.volunteer_scan',
      `${next ? 'Enabled' : 'Disabled'} volunteer QR scanning for "${target?.name || id}".`
    );
    const saved = await commit('event.update', { id, patch: { volunteerScanEnabled: next } }, (prev) => ({
      ...prev,
      events: prev.events.map((e) =>
        e.id === id ? { ...e, volunteerScanEnabled: next } : e
      ),
      auditLogs: [audit, ...prev.auditLogs].slice(0, 150),
    }));
    if (!saved) throw Error('Could not save the scan setting. Check the workspace and retry.');
  };

  const addParticipant = async (
    eventId: string,
    input: { name: string; email: string; mobile: string; linkedin: string; teamName?: string }
  ) => {
    const registration = generateId('reg');
    const [pass] = demoMode ? await issue(eventId,[registration]) : [{ code: '', token: '' }];
    const event = state.events.find((e) => e.id === eventId);
    const cleanTeam = input.teamName?.trim();
    const participant: Participant = {
      id: registration,
      eventId,
      name: input.name.trim(),
      email: input.email.trim(),
      mobile: input.mobile.trim(),
      linkedin: input.linkedin.trim(),
      ...(cleanTeam ? { teamName: cleanTeam } : {}),
      ticketCode: pass.code, ticketToken: pass.token,
      ticketStatus: 'active',
      ticketVersion: 1,
      checkedIn: false,
      addedBy: currentUser?.name || 'Team',
      addedAt: new Date().toISOString(),
    };
    const audit = makeAudit(
      'import',
      'participant.add',
      `Added participant "${participant.name}" to "${event?.name || 'Event'}".`
    );
    const saved = await commit('participant.create', participant, (prev) => ({
      ...prev,
      participants: [participant, ...prev.participants],
      auditLogs: [audit, ...prev.auditLogs].slice(0, 150),
    }));
    if (!saved) throw Error('Could not save the registration. Check the workspace before retrying.');
    return participant;
  };

  const addParticipantsBulk = async (
    eventId: string,
    rows: Array<{ name: string; email: string; mobile: string; linkedin: string; teamName?: string }>
  ) => {
    const event = state.events.find((e) => e.id === eventId);
    const existingEmails = new Set(
      state.participants
        .filter((p) => p.eventId === eventId)
        .map((p) => p.email.trim().toLowerCase())
        .filter(Boolean)
    );

    const toAdd: Participant[] = [];
    let skippedInEvent = 0;

    for (const r of rows) {
      const emailNorm = r.email.trim().toLowerCase();
      if (emailNorm && existingEmails.has(emailNorm)) {
        skippedInEvent += 1;
        continue;
      }
      if (emailNorm) existingEmails.add(emailNorm);
      const cleanTeam = r.teamName?.trim();
      toAdd.push({
        id: generateId('reg'),
        eventId,
        name: r.name.trim() || 'Participant',
        email: r.email.trim(),
        mobile: r.mobile.trim(),
        linkedin: r.linkedin.trim(),
        ...(cleanTeam ? { teamName: cleanTeam } : {}),
        ticketCode: '',
        ticketStatus: 'active',
        ticketVersion: 1,
        checkedIn: false,
        addedBy: currentUser?.name || 'Team',
        addedAt: new Date().toISOString(),
      });
    }

    if (toAdd.length > 0) {
      if (demoMode) {
        const passes = await issue(eventId,toAdd.map(p=>p.id));
        toAdd.forEach((p,i)=>{ p.ticketCode=passes[i].code; p.ticketToken=passes[i].token; });
      }
      const audit = makeAudit(
        'import',
        'participant.import_csv',
        `Imported ${toAdd.length} participant${toAdd.length === 1 ? '' : 's'} into "${event?.name || 'Event'}" (${skippedInEvent} duplicate${skippedInEvent === 1 ? '' : 's'} skipped).`
      );
      const saved = await commit('participant.create_many', { eventId, rows: toAdd }, (prev) => ({
        ...prev,
        participants: [...toAdd, ...prev.participants],
        auditLogs: [audit, ...prev.auditLogs].slice(0, 150),
      }));
      if (!saved) throw Error('Could not save the import. Check the workspace before retrying.');
    }
    return { added: toAdd.length, skippedInEvent };
  };

  const deleteParticipant = async (id: string) => {
    const target = state.participants.find((p) => p.id === id);
    if (demoMode && target?.ticketToken) await ticketRequest('cancel',target.eventId,[id]);
    const audit = makeAudit(
      'attendance',
      'participant.delete',
      `Removed registration for "${target?.name || id}".`
    );
    const saved = await commit('participant.delete', { id }, (prev) => ({
      ...prev,
      participants: prev.participants.filter((p) => p.id !== id),
      auditLogs: [audit, ...prev.auditLogs].slice(0, 150),
    }));
    if (!saved) throw Error('Could not confirm registration deletion. Check the workspace before retrying.');
  };

  const deleteAllEventParticipants = async (eventId: string) => {
    await cancelEventTickets(eventId);
    const evt = state.events.find((e) => e.id === eventId);
    const count = state.participants.filter((p) => p.eventId === eventId).length;
    const audit = makeAudit(
      'attendance',
      'participant.delete_all',
      `Removed all ${count} participant(s) from "${evt?.name || eventId}".`
    );
    const saved = await commit('participant.delete_all', { eventId }, (prev) => ({
      ...prev,
      participants: prev.participants.filter((p) => p.eventId !== eventId),
      auditLogs: [audit, ...prev.auditLogs].slice(0, 150),
    }));
    if (!saved) throw Error('Could not confirm registration deletion. Check the workspace before retrying.');
  };

  const revokeTicket = async (id: string) => {
    const p = state.participants.find(p => p.id === id);
    if (!p) return;
    if (demoMode) await ticketRequest('cancel',p.eventId,[id]);
    const saved = await commit('participant.ticket', { id, operation: 'revoke' }, prev=>({...prev,participants:prev.participants.map(row =>
      row.id === id ? {...row,ticketStatus:'revoked'} : row)}));
    if (!saved) throw Error('Could not confirm ticket revocation. Check the workspace before retrying.');
    recordAudit('ticket','ticket.revoke',`Revoked pass for ${p.name}`);
  };

  const reissueTicket = async (id: string) => {
    const p = state.participants.find(p=>p.id===id);
    if (!p) return;
    if (!p.ticketToken && p.checkedIn) throw Error('Reconcile legacy attendance before issuing another pass.');
    const pass = demoMode ? (await issue(p.eventId,[id],'reissue'))[0] : undefined;
    const saved = await commit('participant.ticket', { id, operation: 'reissue' }, prev=>({...prev,participants:prev.participants.map(row =>
      row.id === id ? {...row,...(pass ? { ticketCode:pass.code,ticketToken:pass.token } : {}),ticketStatus:'active',
        emailedAt:undefined,ticketVersion:row.ticketVersion+1} : row)}));
    if (!saved) throw Error('Could not confirm ticket reissue. Check the workspace before retrying.');
    recordAudit('ticket','ticket.reissue',`Reissued pass for ${p.name}`);
  };

  const processQRScan = async (eventId: string, token: string): Promise<ScanLogEntry> => {
    const labels = {valid:'Checked in',duplicate:'Already checked in',cancelled:'Cancelled',
      expired:'Expired',invalid:'Invalid ticket',wrong_event:'Wrong event'};
    const data: {result:keyof typeof labels; registration?:string;checkedInAt?:string;checkedInBy?:string}
      = await ticketRequest('verify', eventId, token);
    const p = state.participants.find(p=>p.eventId===eventId && p.id===data.registration);
    const scanner = state.users.find((u) => u.id === data.checkedInBy)?.name || data.checkedInBy;
    const entry: ScanLogEntry = {
      id:generateId('scn'),eventId,eventName:state.events.find(e=>e.id===eventId)?.name || 'Shared event',
      result:data.result==='valid'?'verified':data.result==='cancelled'?'revoked':data.result,
      ticketCode:labels[data.result],participantName:p?.name,
      message:data.checkedInAt ? `${new Date(data.checkedInAt).toLocaleString()} · ${scanner}` : '',
      scannedBy:scanner || currentUser?.name || '', scannedAt:new Date().toISOString(),
    };
    setState(prev=>({...prev,scanLogs:[entry,...prev.scanLogs].slice(0,80),
      participants:prev.participants.map(row=>row.id===p?.id && data.checkedInAt ?
        {...row,checkedIn:true,checkedInAt:data.checkedInAt,checkedInBy:data.checkedInBy}:row)}));
    return entry;
  };

  const addUser = async (input: Omit<ArenaUser, 'id' | 'createdAt'>): Promise<ArenaUser | null> => {
    const newUser: ArenaUser = {
      ...input,
      id: generateId('usr'),
      createdAt: new Date().toISOString(),
    };
    const audit = makeAudit(
      'user',
      'user.create',
      `Created ${input.role} account for "${input.name}" (${input.username}).`
    );
    const saved = await commit('user.create', newUser, (prev) => ({
      ...prev,
      users: [...prev.users, demoMode ? newUser : { ...newUser, password: '' }],
      auditLogs: [audit, ...prev.auditLogs].slice(0, 150),
    }));
    return saved ? newUser : null;
  };

  const updateUser = (id: string, patch: Partial<ArenaUser>) => {
    const existing = state.users.find((u) => u.id === id);
    const audit = makeAudit(
      'user',
      'user.update',
      `Updated account/permissions for "${patch.name || existing?.name || id}".`
    );
    return commit('user.update', { id, patch }, (prev) => ({
      ...prev,
      users: prev.users.map((u) => (u.id === id ? { ...u, ...patch, ...(!demoMode ? { password: '' } : {}) } : u)),
      auditLogs: [audit, ...prev.auditLogs].slice(0, 150),
    }));
  };

  const deleteUser = (id: string) => {
    const target = state.users.find((u) => u.id === id);
    const audit = makeAudit('user', 'user.delete', `Removed user account "${target?.name || id}".`);
    commit('user.delete', { id }, (prev) => ({
      ...prev,
      users: prev.users.filter((u) => u.id !== id),
      auditLogs: [audit, ...prev.auditLogs].slice(0, 150),
    }));
  };

  const sendMessage = (channel: string, text: string, pinned = false) => {
    if (!currentUser || !text.trim()) return Promise.resolve(false);
    const msg: ChatMessage = {
      id: generateId('msg'),
      channel,
      senderId: currentUser.id,
      senderName: currentUser.name,
      senderRole: currentUser.role,
      text: text.trim(),
      pinned,
      createdAt: new Date().toISOString(),
    };
    return commit('message.create', { id: msg.id, channel, text: msg.text, pinned }, (prev) => ({ ...prev, messages: [...prev.messages, msg] }));
  };

  const togglePinMessage = (id: string) => {
    commit('message.pin', { id }, (prev) => ({
      ...prev,
      messages: prev.messages.map((m) => (m.id === id ? { ...m, pinned: !m.pinned } : m)),
    }));
  };

  const deleteMessage = (id: string) => {
    if (currentUser?.role !== 'admin') return;
    const target = state.messages.find((m) => m.id === id);
    const audit = makeAudit(
      'event',
      'chat.message_delete',
      `Deleted chat message by "${target?.senderName || 'user'}" in #${target?.channel || 'channel'}.`
    );
    commit('message.delete', { id }, (prev) => ({
      ...prev,
      messages: prev.messages.filter((m) => m.id !== id),
      auditLogs: [audit, ...prev.auditLogs].slice(0, 150),
    }));
  };

  const addChatGroup = async (name: string, description?: string): Promise<ChatGroup | null> => {
    const group: ChatGroup = {
      id: generateId('grp'),
      name: name.trim(),
      description: description?.trim() || 'Team group channel',
      createdBy: currentUser?.name || 'Admin',
      createdAt: new Date().toISOString(),
    };
    const audit = makeAudit('event', 'chat.group_create', `Created chat group "${group.name}".`);
    const saved = await commit('group.create', group, (prev) => ({
      ...prev,
      chatGroups: [...(prev.chatGroups || []), group],
      auditLogs: [audit, ...prev.auditLogs].slice(0, 150),
    }));
    return saved ? group : null;
  };

  const removeChatGroup = (groupId: string) => {
    const target = (state.chatGroups || []).find((g) => g.id === groupId);
    const audit = makeAudit(
      'event',
      'chat.group_remove',
      `Removed chat group "${target?.name || groupId}".`
    );
    commit('group.delete', { id: groupId }, (prev) => ({
      ...prev,
      chatGroups: (prev.chatGroups || []).filter((g) => g.id !== groupId),
      messages: prev.messages.filter((m) => m.channel !== groupId),
      auditLogs: [audit, ...prev.auditLogs].slice(0, 150),
    }));
  };

  const createTask = (input: {
    title: string;
    description: string;
    eventId?: string;
    assignedToId: string;
    deadline: string;
    priority: TaskPriority;
  }): AssignedTask | null => {
    if (!currentUser || !isManager) return null;
    const assignee = state.users.find((u) => u.id === input.assignedToId);
    if (!assignee) return null;

    const task: AssignedTask = {
      id: generateId('tsk'),
      title: input.title.trim(),
      description: input.description.trim(),
      ...(input.eventId ? { eventId: input.eventId } : {}),
      assignedToId: assignee.id,
      assignedToName: assignee.name,
      assignedById: currentUser.id,
      assignedByName: currentUser.name,
      assignedByRole: currentUser.role,
      deadline: input.deadline,
      priority: input.priority,
      status: 'pending',
      createdAt: new Date().toISOString(),
    };
    const audit = makeAudit(
      'event',
      'task.assign',
      `Assigned task "${task.title}" to ${assignee.name} (due ${task.deadline}).`
    );
    commit('task.create', task, (prev) => ({
      ...prev,
      tasks: [task, ...(prev.tasks || [])],
      auditLogs: [audit, ...prev.auditLogs].slice(0, 150),
    }));
    return task;
  };

  const updateTaskStatus = (taskId: string, status: TaskStatus) => {
    const target = (state.tasks || []).find((t) => t.id === taskId);
    if (!target) return;
    const audit = makeAudit(
      'event',
      `task.${status}`,
      `Marked task "${target.title}" as ${status.replace('_', ' ')}.`
    );
    commit('task.status', { id: taskId, status }, (prev) => ({
      ...prev,
      tasks: (prev.tasks || []).map((t) =>
        t.id === taskId
          ? {
              ...t,
              status,
              completedAt: status === 'completed' ? new Date().toISOString() : undefined,
            }
          : t
      ),
      auditLogs: [audit, ...prev.auditLogs].slice(0, 150),
    }));
  };

  const deleteTask = (taskId: string) => {
    if (!isManager) return;
    const target = (state.tasks || []).find((t) => t.id === taskId);
    const audit = makeAudit(
      'event',
      'task.delete',
      `Deleted task "${target?.title || taskId}".`
    );
    commit('task.delete', { id: taskId }, (prev) => ({
      ...prev,
      tasks: (prev.tasks || []).filter((t) => t.id !== taskId),
      auditLogs: [audit, ...prev.auditLogs].slice(0, 150),
    }));
  };

  const saveEmailCredentials = (creds: EmailCredentials) => {
    const audit = makeAudit(
      'email',
      'email.credentials',
      `Updated email provider settings (${creds.provider}).`
    );
    commit('email.settings', { ...creds, clientSecret: undefined }, (prev) => ({
      ...prev,
      emailCredentials: { ...creds, clientSecret: '' },
      auditLogs: [audit, ...prev.auditLogs].slice(0, 150),
    }));
  };

  const saveEmailTemplate = async (
    input: Omit<EmailTemplate, 'id' | 'updatedAt' | 'updatedBy'> & { id?: string }
  ): Promise<EmailTemplate | null> => {
    const now = new Date().toISOString();
    const updatedBy = currentUser?.name || 'Co-Lead';
    if (input.id) {
      const updated: EmailTemplate = {
        id: input.id,
        eventId: input.eventId,
        name: input.name,
        subject: input.subject,
        htmlBody: input.htmlBody,
        updatedAt: now,
        updatedBy,
      };
      const saved = await commit('template.save', updated, (prev) => ({
        ...prev,
        emailTemplates: prev.emailTemplates.map((t) => (t.id === input.id ? updated : t)),
      }));
      return saved ? updated : null;
    }
    const created: EmailTemplate = {
      id: generateId('tpl'),
      eventId: input.eventId,
      name: input.name,
      subject: input.subject,
      htmlBody: input.htmlBody,
      updatedAt: now,
      updatedBy,
    };
    const saved = await commit('template.save', created, (prev) => ({
      ...prev,
      emailTemplates: [created, ...prev.emailTemplates],
    }));
    return saved ? created : null;
  };

  const deleteEmailTemplate = (id: string) => {
    commit('template.delete', { id }, (prev) => ({
      ...prev,
      emailTemplates: prev.emailTemplates.filter((t) => t.id !== id),
    }));
  };

  const dispatchEmailCampaign = async (input: {
    eventId: string;
    templateId: string;
    audience: EmailDispatchLog['audience'];
    successfulIds: string[];
    attemptedCount: number;
    eventNameOverride?: string;
  }): Promise<EmailDispatchLog | null> => {
    const isGeneral = input.eventId === 'general';
    const event = isGeneral ? null : state.events.find((e) => e.id === input.eventId);
    const tpl = state.emailTemplates.find((t) => t.id === input.templateId);
    const now = new Date().toISOString();

    const targetIds = new Set(input.successfulIds);
    const recipientCount = targetIds.size;
    const eventName = isGeneral
      ? input.eventNameOverride || 'Generalised Broadcast'
      : event?.name || 'Event';

    const log: EmailDispatchLog = {
      id: generateId('log'),
      eventId: input.eventId,
      eventName,
      templateId: input.templateId,
      templateName: tpl?.name || 'Template',
      recipientCount,
      sentBy: currentUser?.name || 'Co-Lead',
      sentAt: now,
      audience: input.audience,
      status: recipientCount === input.attemptedCount ? 'completed' : 'partial',
    };

    const audit = makeAudit(
      'email',
      'email.dispatch',
      `Delivered "${tpl?.name || 'Template'}" to ${recipientCount} of ${input.attemptedCount} recipients for "${eventName}".`
    );

    const saved = await commit('email.log', input, (prev) => ({
      ...prev,
      participants: isGeneral
        ? prev.participants
        : markEmailDeliveries(prev.participants, input.eventId, targetIds, now),
      emailLogs: [log, ...prev.emailLogs],
      auditLogs: [audit, ...prev.auditLogs].slice(0, 150),
    }));

    return saved ? log : null;
  };

  return (
    <ArenaContext.Provider
      value={{
        state,
        authLoading,
        notice,
        currentUser,
        isManager,
        isCoLead,
        loginByRole,
        loginWithCredentials,
        logout,
        resetDemoData,
        recordAudit,
        createEvent,
        updateEvent,
        deleteEvent,
        setEventStatus,
        toggleEventVolunteerScan,
        addParticipant,
        addParticipantsBulk,
        deleteParticipant,
        deleteAllEventParticipants,

        revokeTicket,
        reissueTicket,
        processQRScan,
        addUser,
        updateUser,
        deleteUser,
        sendMessage,
        togglePinMessage,
        deleteMessage,
        addChatGroup,
        removeChatGroup,
        createTask,
        updateTaskStatus,
        deleteTask,
        saveEmailCredentials,
        saveEmailTemplate,
        deleteEmailTemplate,
        dispatchEmailCampaign,
      }}
    >
      {children}
      {(notice || saving) && <div className="fixed bottom-4 left-1/2 z-[100] w-[min(92vw,36rem)] -translate-x-1/2 rounded-xl border border-border-subtle bg-canvas-card p-3 text-sm text-ink shadow-elevated" role={notice ? 'alert' : 'status'}>
        {notice || 'Saving changes…'}
        {notice && <span className="ml-3 inline-flex gap-3">
          {!demoMode && blocked.current && <button type="button" className="font-semibold text-brand-teal underline" onClick={() => void reloadWorkspace()}>Reload</button>}
          {!storageBlocked.current && <button type="button" className="font-semibold text-brand-teal underline" onClick={() => setNotice('')}>Dismiss</button>}
        </span>}
      </div>}
    </ArenaContext.Provider>
  );
};

export function useArena(): ArenaContextValue {
  const ctx = useContext(ArenaContext);
  if (!ctx) throw new Error('useArena must be used inside ArenaProvider');
  return ctx;
}
