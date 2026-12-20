export type Role = 'admin' | 'team_lead' | 'co_lead' | 'volunteer' | 'partner';

export type EventStatus = 'draft' | 'published' | 'live' | 'completed' | 'archived';

export type EventType = 'backtobase' | 'college';

export interface VolunteerVisibleFields {
  email: boolean;
  mobile: boolean;
  linkedin: boolean;
}

export interface ArenaUser {
  id: string;
  name: string;
  email: string;
  username: string;
  password: string;
  role: Role;
  title: string;
  phone: string;
  active: boolean;
  canScanQR: boolean;
  assignedEventIds?: string[];
  createdAt: string;
}

export interface ArenaEvent {
  id: string;
  name: string;
  eventType: EventType;
  collegeName?: string;
  date: string; // YYYY-MM-DD
  time: string; // HH:MM
  timezone: string; // e.g. Asia/Kolkata
  venue: string;
  city: string;
  category: string;
  capacity: number;
  description: string;
  notes?: string;
  status: EventStatus;
  volunteerScanEnabled: boolean;
  assignedVolunteerIds: string[];
  volunteerVisibleFields: VolunteerVisibleFields;
  partnerVisibleFields?: VolunteerVisibleFields;
  createdBy: string;
  createdAt: string;
}

export interface Participant {
  id: string;
  eventId: string;
  name: string;
  email: string;
  mobile: string;
  linkedin: string;
  teamName?: string;
  ticketCode: string; // unique opaque QR payload (no PII)
  ticketStatus: 'active' | 'revoked';
  ticketVersion: number;
  checkedIn: boolean;
  checkedInAt?: string;
  checkedInBy?: string;
  emailedAt?: string;
  addedBy: string;
  addedAt: string;
}

export interface MasterAttendee {
  key: string; // normalized email or phone
  name: string;
  email: string;
  mobile: string;
  linkedin: string;
  eventIds: string[];
  eventNames: string[];
  totalCheckIns: number;
  firstSeenAt: string;
}

export interface ChatGroup {
  id: string;
  name: string;
  description?: string;
  createdBy: string;
  createdAt: string;
}

export interface ChatMessage {
  id: string;
  channel: string; // 'general' | 'announcements' | event.id | group.id
  senderId: string;
  senderName: string;
  senderRole: Role;
  text: string;
  pinned?: boolean;
  createdAt: string;
}

export interface EmailTemplate {
  id: string;
  eventId: string;
  name: string;
  subject: string;
  htmlBody: string;
  updatedAt: string;
  updatedBy: string;
}

export interface EmailCredentials {
  provider: 'gmail_oauth' | 'outlook_oauth' | 'custom_smtp';
  clientId: string;
  clientSecret: string;
  senderEmail: string;
  senderName: string;
  connected: boolean;
  lastTestedAt?: string;
}

export interface EmailDispatchLog {
  id: string;
  eventId: string;
  eventName: string;
  templateId: string;
  templateName: string;
  recipientCount: number;
  sentBy: string;
  sentAt: string;
  audience: 'all' | 'pending' | 'unemailed' | 'all_attendees' | 'team' | 'everyone';
  status: 'completed' | 'partial';
}

export interface ScanLogEntry {
  id: string;
  eventId: string;
  eventName: string;
  ticketCode: string;
  participantName?: string;
  result: 'verified' | 'duplicate' | 'invalid' | 'wrong_event' | 'revoked' | 'connection_error';
  message: string;
  scannedBy: string;
  scannedAt: string;
}

export interface AuditLogEntry {
  id: string;
  action: string;
  category: 'event' | 'import' | 'export' | 'ticket' | 'attendance' | 'user' | 'email';
  summary: string;
  actorName: string;
  actorRole: Role;
  createdAt: string;
}

export type TaskPriority = 'low' | 'medium' | 'high';
export type TaskStatus = 'pending' | 'in_progress' | 'completed';

export interface AssignedTask {
  id: string;
  title: string;
  description: string;
  eventId?: string;
  assignedToId: string;
  assignedToName: string;
  assignedById: string;
  assignedByName: string;
  assignedByRole: Role;
  deadline: string; // YYYY-MM-DD
  priority: TaskPriority;
  status: TaskStatus;
  completedAt?: string;
  createdAt: string;
}

export type NavSection =
  | 'overview'
  | 'events'
  | 'attendees'
  | 'scanner'
  | 'chat'
  | 'tasks'
  | 'users'
  | 'audit'
  | 'email_automation'
  | 'email_credentials';

export interface ArenaState {
  currentUserId: string | null;
  users: ArenaUser[];
  events: ArenaEvent[];
  participants: Participant[];
  chatGroups?: ChatGroup[];
  messages: ChatMessage[];
  tasks?: AssignedTask[];
  emailTemplates: EmailTemplate[];
  emailCredentials: EmailCredentials;
  emailLogs: EmailDispatchLog[];
  scanLogs: ScanLogEntry[];
  auditLogs: AuditLogEntry[];
}
