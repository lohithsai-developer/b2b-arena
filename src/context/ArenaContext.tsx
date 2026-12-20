import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { INITIAL_STATE } from '../data/seed';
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
import { generateId, generateTicketCode } from '../utils/helpers';

const STORAGE_KEY = 'b2b_arena_state_v1';

function migrateState(parsed: Partial<ArenaState>): ArenaState {
  const events: ArenaEvent[] = (parsed.events || INITIAL_STATE.events).map((e) => ({
    ...e,
    eventType: e.eventType || 'backtobase',
    timezone: e.timezone || 'Asia/Kolkata',
    assignedVolunteerIds: Array.isArray(e.assignedVolunteerIds)
      ? e.assignedVolunteerIds
      : (parsed.users || INITIAL_STATE.users)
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

  const participants: Participant[] = (parsed.participants || INITIAL_STATE.participants).map(
    (p) => ({
      ...p,
      ticketStatus: p.ticketStatus || 'active',
      ticketVersion: p.ticketVersion || 1,
    })
  );

  return {
    ...INITIAL_STATE,
    ...parsed,
    events,
    participants,
    chatGroups: Array.isArray(parsed.chatGroups) ? parsed.chatGroups : [],
    tasks: Array.isArray(parsed.tasks) ? parsed.tasks : INITIAL_STATE.tasks,
    auditLogs: Array.isArray(parsed.auditLogs) ? parsed.auditLogs : INITIAL_STATE.auditLogs,
  };
}

function loadState(): ArenaState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return INITIAL_STATE;
    const parsed = JSON.parse(raw) as Partial<ArenaState>;
    if (!parsed || !Array.isArray(parsed.users) || !Array.isArray(parsed.events)) {
      return INITIAL_STATE;
    }
    return migrateState(parsed);
  } catch {
    return INITIAL_STATE;
  }
}

interface ArenaContextValue {
  state: ArenaState;
  currentUser: ArenaUser | null;
  isManager: boolean; // admin, team_lead, co_lead
  isCoLead: boolean;
  loginByRole: (role: Role) => void;
  loginWithCredentials: (username: string, password: string) => { ok: boolean; error?: string };
  logout: () => void;
  resetDemoData: () => void;
  // Audit helper
  recordAudit: (
    category: AuditLogEntry['category'],
    action: string,
    summary: string
  ) => void;
  // Events
  createEvent: (input: Omit<ArenaEvent, 'id' | 'createdBy' | 'createdAt'>) => ArenaEvent;
  updateEvent: (id: string, patch: Partial<ArenaEvent>) => void;
  deleteEvent: (id: string) => void;
  setEventStatus: (id: string, status: EventStatus) => { demotedEventName?: string };
  toggleEventVolunteerScan: (id: string) => void;
  // Participants
  addParticipant: (
    eventId: string,
    input: { name: string; email: string; mobile: string; linkedin: string; teamName?: string }
  ) => Participant;
  addParticipantsBulk: (
    eventId: string,
    rows: Array<{ name: string; email: string; mobile: string; linkedin: string; teamName?: string }>
  ) => { added: number; skippedInEvent: number };
  deleteParticipant: (id: string) => void;
  deleteAllEventParticipants: (eventId: string) => void;
  toggleCheckIn: (id: string) => void;
  // Tickets
  revokeTicket: (participantId: string) => void;
  reissueTicket: (participantId: string) => string;
  // QR Scanning
  processQRScan: (eventId: string, ticketCode: string) => ScanLogEntry;
  // Users
  addUser: (input: Omit<ArenaUser, 'id' | 'createdAt'>) => ArenaUser;
  updateUser: (id: string, patch: Partial<ArenaUser>) => void;
  deleteUser: (id: string) => void;
  // Chat
  sendMessage: (channel: string, text: string, pinned?: boolean) => void;
  togglePinMessage: (id: string) => void;
  deleteMessage: (id: string) => void;
  addChatGroup: (name: string, description?: string) => ChatGroup;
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
  ) => EmailTemplate;
  deleteEmailTemplate: (id: string) => void;
  dispatchEmailCampaign: (input: {
    eventId: string;
    templateId: string;
    audience: EmailDispatchLog['audience'];
    recipientCountOverride?: number;
    eventNameOverride?: string;
  }) => EmailDispatchLog;
}

const ArenaContext = createContext<ArenaContextValue | null>(null);

export const ArenaProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [state, setState] = useState<ArenaState>(loadState);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore storage quota errors
    }
  }, [state]);

  const currentUser = useMemo(
    () => state.users.find((u) => u.id === state.currentUserId) || null,
    [state.users, state.currentUserId]
  );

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
    setState((prev) => ({ ...prev, auditLogs: [entry, ...prev.auditLogs].slice(0, 150) }));
  };

  const loginByRole = (role: Role) => {
    const target =
      state.users.find((u) => u.role === role && u.active) ||
      state.users.find((u) => u.role === role);
    if (target) {
      setState((prev) => ({ ...prev, currentUserId: target.id }));
    }
  };

  const loginWithCredentials = (username: string, password: string) => {
    const clean = username.trim().toLowerCase();
    const match = state.users.find(
      (u) => u.username.toLowerCase() === clean || u.email.toLowerCase() === clean
    );
    if (!match) return { ok: false, error: 'No account found with that username or email.' };
    if (!match.active) return { ok: false, error: 'This account has been deactivated by an Admin.' };
    if (match.password !== password) return { ok: false, error: 'Incorrect password.' };
    setState((prev) => ({ ...prev, currentUserId: match.id }));
    return { ok: true };
  };

  const logout = () => {
    setState((prev) => ({ ...prev, currentUserId: null }));
  };

  const resetDemoData = () => {
    localStorage.removeItem(STORAGE_KEY);
    setState(INITIAL_STATE);
  };

  const createEvent = (input: Omit<ArenaEvent, 'id' | 'createdBy' | 'createdAt'>): ArenaEvent => {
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
    setState((prev) => ({
      ...prev,
      events: [newEvent, ...prev.events],
      auditLogs: [audit, ...prev.auditLogs].slice(0, 150),
    }));
    return newEvent;
  };

  const updateEvent = (id: string, patch: Partial<ArenaEvent>) => {
    const existing = state.events.find((e) => e.id === id);
    const audit = makeAudit(
      'event',
      'event.update',
      `Updated event "${patch.name || existing?.name || id}".`
    );
    setState((prev) => ({
      ...prev,
      events: prev.events.map((e) => (e.id === id ? { ...e, ...patch } : e)),
      auditLogs: [audit, ...prev.auditLogs].slice(0, 150),
    }));
  };

  const deleteEvent = (id: string) => {
    const target = state.events.find((e) => e.id === id);
    const audit = makeAudit(
      'event',
      'event.delete',
      `Deleted event "${target?.name || id}" and its registration records.`
    );
    setState((prev) => ({
      ...prev,
      events: prev.events.filter((e) => e.id !== id),
      participants: prev.participants.filter((p) => p.eventId !== id),
      emailTemplates: prev.emailTemplates.filter((t) => t.eventId !== id),
      auditLogs: [audit, ...prev.auditLogs].slice(0, 150),
    }));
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

    setState((prev) => ({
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

  const toggleEventVolunteerScan = (id: string) => {
    const target = state.events.find((e) => e.id === id);
    const next = !target?.volunteerScanEnabled;
    const audit = makeAudit(
      'event',
      'event.volunteer_scan',
      `${next ? 'Enabled' : 'Disabled'} volunteer QR scanning for "${target?.name || id}".`
    );
    setState((prev) => ({
      ...prev,
      events: prev.events.map((e) =>
        e.id === id ? { ...e, volunteerScanEnabled: next } : e
      ),
      auditLogs: [audit, ...prev.auditLogs].slice(0, 150),
    }));
  };

  const addParticipant = (
    eventId: string,
    input: { name: string; email: string; mobile: string; linkedin: string; teamName?: string }
  ): Participant => {
    const event = state.events.find((e) => e.id === eventId);
    const cleanTeam = input.teamName?.trim();
    const participant: Participant = {
      id: generateId('prt'),
      eventId,
      name: input.name.trim(),
      email: input.email.trim(),
      mobile: input.mobile.trim(),
      linkedin: input.linkedin.trim(),
      ...(cleanTeam ? { teamName: cleanTeam } : {}),
      ticketCode: generateTicketCode(event?.name || 'B2B'),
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
    setState((prev) => ({
      ...prev,
      participants: [participant, ...prev.participants],
      auditLogs: [audit, ...prev.auditLogs].slice(0, 150),
    }));
    return participant;
  };

  const addParticipantsBulk = (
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
        id: generateId('prt'),
        eventId,
        name: r.name.trim() || 'Participant',
        email: r.email.trim(),
        mobile: r.mobile.trim(),
        linkedin: r.linkedin.trim(),
        ...(cleanTeam ? { teamName: cleanTeam } : {}),
        ticketCode: generateTicketCode(event?.name || 'B2B'),
        ticketStatus: 'active',
        ticketVersion: 1,
        checkedIn: false,
        addedBy: currentUser?.name || 'Team',
        addedAt: new Date().toISOString(),
      });
    }

    if (toAdd.length > 0) {
      const audit = makeAudit(
        'import',
        'participant.import_csv',
        `Imported ${toAdd.length} participant${toAdd.length === 1 ? '' : 's'} into "${event?.name || 'Event'}" (${skippedInEvent} duplicate${skippedInEvent === 1 ? '' : 's'} skipped).`
      );
      setState((prev) => ({
        ...prev,
        participants: [...toAdd, ...prev.participants],
        auditLogs: [audit, ...prev.auditLogs].slice(0, 150),
      }));
    }
    return { added: toAdd.length, skippedInEvent };
  };

  const deleteParticipant = (id: string) => {
    const target = state.participants.find((p) => p.id === id);
    const audit = makeAudit(
      'attendance',
      'participant.delete',
      `Removed registration for "${target?.name || id}".`
    );
    setState((prev) => ({
      ...prev,
      participants: prev.participants.filter((p) => p.id !== id),
      auditLogs: [audit, ...prev.auditLogs].slice(0, 150),
    }));
  };

  const deleteAllEventParticipants = (eventId: string) => {
    const evt = state.events.find((e) => e.id === eventId);
    const count = state.participants.filter((p) => p.eventId === eventId).length;
    const audit = makeAudit(
      'attendance',
      'participant.delete_all',
      `Removed all ${count} participant(s) from "${evt?.name || eventId}".`
    );
    setState((prev) => ({
      ...prev,
      participants: prev.participants.filter((p) => p.eventId !== eventId),
      auditLogs: [audit, ...prev.auditLogs].slice(0, 150),
    }));
  };

  const toggleCheckIn = (id: string) => {
    const target = state.participants.find((p) => p.id === id);
    const nextChecked = !target?.checkedIn;
    const audit = makeAudit(
      'attendance',
      nextChecked ? 'attendance.check_in' : 'attendance.undo',
      `${nextChecked ? 'Manually checked in' : 'Reverted check-in for'} "${target?.name || id}".`
    );
    setState((prev) => ({
      ...prev,
      participants: prev.participants.map((p) => {
        if (p.id !== id) return p;
        return {
          ...p,
          checkedIn: nextChecked,
          checkedInAt: nextChecked ? new Date().toISOString() : undefined,
          checkedInBy: nextChecked ? currentUser?.name || 'Team' : undefined,
        };
      }),
      auditLogs: [audit, ...prev.auditLogs].slice(0, 150),
    }));
  };

  const revokeTicket = (participantId: string) => {
    const target = state.participants.find((p) => p.id === participantId);
    const audit = makeAudit(
      'ticket',
      'ticket.revoke',
      `Revoked QR ticket ${target?.ticketCode || ''} for "${target?.name || participantId}".`
    );
    setState((prev) => ({
      ...prev,
      participants: prev.participants.map((p) =>
        p.id === participantId ? { ...p, ticketStatus: 'revoked' } : p
      ),
      auditLogs: [audit, ...prev.auditLogs].slice(0, 150),
    }));
  };

  const reissueTicket = (participantId: string): string => {
    const target = state.participants.find((p) => p.id === participantId);
    const evt = state.events.find((e) => e.id === target?.eventId);
    const newCode = generateTicketCode(evt?.name || 'B2B');
    const nextVer = (target?.ticketVersion || 1) + 1;
    const audit = makeAudit(
      'ticket',
      'ticket.reissue',
      `Reissued QR ticket v${nextVer} (${newCode}) for "${target?.name || participantId}" (replaced ${target?.ticketCode || 'old code'}).`
    );
    setState((prev) => ({
      ...prev,
      participants: prev.participants.map((p) =>
        p.id === participantId
          ? {
              ...p,
              ticketCode: newCode,
              ticketStatus: 'active',
              ticketVersion: nextVer,
            }
          : p
      ),
      auditLogs: [audit, ...prev.auditLogs].slice(0, 150),
    }));
    return newCode;
  };

  const processQRScan = (eventId: string, ticketCode: string): ScanLogEntry => {
    const cleanCode = ticketCode.trim().toUpperCase();
    const event = state.events.find((e) => e.id === eventId);
    const scannerName = currentUser?.name || 'Volunteer';
    const now = new Date().toISOString();

    // Online-only check-in rule from V2 plan
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      const offlineEntry: ScanLogEntry = {
        id: generateId('scn'),
        eventId,
        eventName: event?.name || 'Event',
        ticketCode: cleanCode || 'EMPTY',
        result: 'connection_error',
        message: 'No internet connection. Check-in is online-only and could not be confirmed.',
        scannedBy: scannerName,
        scannedAt: now,
      };
      setState((prev) => ({
        ...prev,
        scanLogs: [offlineEntry, ...prev.scanLogs].slice(0, 80),
      }));
      return offlineEntry;
    }

    const exact = state.participants.find(
      (p) => p.ticketCode.toUpperCase() === cleanCode
    );

    let entry: ScanLogEntry;

    if (!exact) {
      entry = {
        id: generateId('scn'),
        eventId,
        eventName: event?.name || 'Unknown Event',
        ticketCode: cleanCode || 'EMPTY',
        result: 'invalid',
        message: 'Ticket QR code not found in registration records.',
        scannedBy: scannerName,
        scannedAt: now,
      };
    } else if (exact.eventId !== eventId) {
      const actualEvt = state.events.find((e) => e.id === exact.eventId);
      entry = {
        id: generateId('scn'),
        eventId,
        eventName: event?.name || 'Selected Event',
        ticketCode: cleanCode,
        participantName: exact.name,
        result: 'wrong_event',
        message: `Pass belongs to "${actualEvt?.name || 'another event'}".`,
        scannedBy: scannerName,
        scannedAt: now,
      };
    } else if (exact.ticketStatus === 'revoked') {
      entry = {
        id: generateId('scn'),
        eventId,
        eventName: event?.name || 'Event',
        ticketCode: cleanCode,
        participantName: exact.name,
        result: 'revoked',
        message: 'This QR ticket was revoked or replaced. Ask a lead to reissue the latest pass.',
        scannedBy: scannerName,
        scannedAt: now,
      };
    } else if (exact.checkedIn) {
      entry = {
        id: generateId('scn'),
        eventId,
        eventName: event?.name || 'Event',
        ticketCode: cleanCode,
        participantName: exact.name,
        result: 'duplicate',
        message: `Already checked in${exact.checkedInBy ? ` by ${exact.checkedInBy}` : ''}.`,
        scannedBy: scannerName,
        scannedAt: now,
      };
    } else {
      entry = {
        id: generateId('scn'),
        eventId,
        eventName: event?.name || 'Event',
        ticketCode: cleanCode,
        participantName: exact.name,
        result: 'verified',
        message: exact.teamName
          ? `Team "${exact.teamName}" · Checked in successfully!`
          : 'Checked in successfully. Welcome aboard!',
        scannedBy: scannerName,
        scannedAt: now,
      };
    }

    setState((prev) => ({
      ...prev,
      participants:
        entry.result === 'verified' && exact
          ? prev.participants.map((p) =>
              p.id === exact.id
                ? { ...p, checkedIn: true, checkedInAt: now, checkedInBy: scannerName }
                : p
            )
          : prev.participants,
      scanLogs: [entry, ...prev.scanLogs].slice(0, 80),
    }));

    return entry;
  };

  const addUser = (input: Omit<ArenaUser, 'id' | 'createdAt'>): ArenaUser => {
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
    setState((prev) => ({
      ...prev,
      users: [...prev.users, newUser],
      auditLogs: [audit, ...prev.auditLogs].slice(0, 150),
    }));
    return newUser;
  };

  const updateUser = (id: string, patch: Partial<ArenaUser>) => {
    const existing = state.users.find((u) => u.id === id);
    const audit = makeAudit(
      'user',
      'user.update',
      `Updated account/permissions for "${patch.name || existing?.name || id}".`
    );
    setState((prev) => ({
      ...prev,
      users: prev.users.map((u) => (u.id === id ? { ...u, ...patch } : u)),
      auditLogs: [audit, ...prev.auditLogs].slice(0, 150),
    }));
  };

  const deleteUser = (id: string) => {
    const target = state.users.find((u) => u.id === id);
    const audit = makeAudit('user', 'user.delete', `Removed user account "${target?.name || id}".`);
    setState((prev) => ({
      ...prev,
      users: prev.users.filter((u) => u.id !== id),
      auditLogs: [audit, ...prev.auditLogs].slice(0, 150),
    }));
  };

  const sendMessage = (channel: string, text: string, pinned = false) => {
    if (!currentUser || !text.trim()) return;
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
    setState((prev) => ({ ...prev, messages: [...prev.messages, msg] }));
  };

  const togglePinMessage = (id: string) => {
    setState((prev) => ({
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
    setState((prev) => ({
      ...prev,
      messages: prev.messages.filter((m) => m.id !== id),
      auditLogs: [audit, ...prev.auditLogs].slice(0, 150),
    }));
  };

  const addChatGroup = (name: string, description?: string): ChatGroup => {
    const group: ChatGroup = {
      id: generateId('grp'),
      name: name.trim(),
      description: description?.trim() || 'Team group channel',
      createdBy: currentUser?.name || 'Admin',
      createdAt: new Date().toISOString(),
    };
    const audit = makeAudit('event', 'chat.group_create', `Created chat group "${group.name}".`);
    setState((prev) => ({
      ...prev,
      chatGroups: [...(prev.chatGroups || []), group],
      auditLogs: [audit, ...prev.auditLogs].slice(0, 150),
    }));
    return group;
  };

  const removeChatGroup = (groupId: string) => {
    const target = (state.chatGroups || []).find((g) => g.id === groupId);
    const audit = makeAudit(
      'event',
      'chat.group_remove',
      `Removed chat group "${target?.name || groupId}".`
    );
    setState((prev) => ({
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
    setState((prev) => ({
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
    setState((prev) => ({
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
    setState((prev) => ({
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
    setState((prev) => ({
      ...prev,
      emailCredentials: creds,
      auditLogs: [audit, ...prev.auditLogs].slice(0, 150),
    }));
  };

  const saveEmailTemplate = (
    input: Omit<EmailTemplate, 'id' | 'updatedAt' | 'updatedBy'> & { id?: string }
  ): EmailTemplate => {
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
      setState((prev) => ({
        ...prev,
        emailTemplates: prev.emailTemplates.map((t) => (t.id === input.id ? updated : t)),
      }));
      return updated;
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
    setState((prev) => ({
      ...prev,
      emailTemplates: [created, ...prev.emailTemplates],
    }));
    return created;
  };

  const deleteEmailTemplate = (id: string) => {
    setState((prev) => ({
      ...prev,
      emailTemplates: prev.emailTemplates.filter((t) => t.id !== id),
    }));
  };

  const dispatchEmailCampaign = (input: {
    eventId: string;
    templateId: string;
    audience: EmailDispatchLog['audience'];
    recipientCountOverride?: number;
    eventNameOverride?: string;
  }): EmailDispatchLog => {
    const isGeneral = input.eventId === 'general';
    const event = isGeneral ? null : state.events.find((e) => e.id === input.eventId);
    const tpl = state.emailTemplates.find((t) => t.id === input.templateId);
    const now = new Date().toISOString();

    const targets = isGeneral
      ? []
      : state.participants.filter((p) => {
          if (p.eventId !== input.eventId) return false;
          if (input.audience === 'pending') return !p.checkedIn;
          if (input.audience === 'unemailed') return !p.emailedAt;
          return true;
        });

    const recipientCount = isGeneral
      ? input.recipientCountOverride ?? 0
      : targets.length;
    const eventName = isGeneral
      ? input.eventNameOverride || 'Generalised Broadcast'
      : event?.name || 'Event';

    const targetIds = new Set(targets.map((t) => t.id));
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
      status: 'completed',
    };

    const audit = makeAudit(
      'email',
      'email.dispatch',
      `Dispatched "${tpl?.name || 'Template'}" to ${recipientCount} recipient${recipientCount === 1 ? '' : 's'} for "${eventName}".`
    );

    setState((prev) => ({
      ...prev,
      participants: isGeneral
        ? prev.participants
        : prev.participants.map((p) =>
            targetIds.has(p.id) ? { ...p, emailedAt: now } : p
          ),
      emailLogs: [log, ...prev.emailLogs],
      auditLogs: [audit, ...prev.auditLogs].slice(0, 150),
    }));

    return log;
  };

  return (
    <ArenaContext.Provider
      value={{
        state,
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
        toggleCheckIn,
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
    </ArenaContext.Provider>
  );
};

export function useArena(): ArenaContextValue {
  const ctx = useContext(ArenaContext);
  if (!ctx) throw new Error('useArena must be used inside ArenaProvider');
  return ctx;
}
