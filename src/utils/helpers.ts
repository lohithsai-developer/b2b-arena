import type { ArenaEvent, MasterAttendee, Participant } from '../types';

export function generateId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

export function generateTicketCode(eventName: string): string {
  const initials = eventName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 3)
    .map((w) => w[0].toUpperCase())
    .join('')
    .replace(/[^A-Z]/g, '') || 'EVT';
  const rand = Math.random().toString(36).slice(2, 6).toUpperCase();
  return `B2B-${initials}-${rand}`;
}

export function formatDate(dateStr: string): string {
  if (!dateStr) return 'TBD';
  const d = new Date(dateStr.includes('T') ? dateStr : `${dateStr}T00:00:00`);
  if (Number.isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export function formatTime(timeStr: string): string {
  if (!timeStr) return '';
  const [h, m] = timeStr.split(':').map(Number);
  if (Number.isNaN(h) || Number.isNaN(m)) return timeStr;
  const period = h >= 12 ? 'PM' : 'AM';
  const hour12 = h % 12 || 12;
  return `${hour12}:${String(m).padStart(2, '0')} ${period}`;
}

export function formatTimestamp(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleString('en-IN', {
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function normalizePhone(phone: string): string {
  return phone.replace(/[^\d]/g, '').slice(-10);
}

export function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

/**
 * Aggregates participants from all events into a deduplicated Master Attendees list.
 * Deduplicates strictly by normalized email address (V2 rule: one profile per email).
 */
export function buildMasterAttendees(
  participants: Participant[],
  events: ArenaEvent[]
): { attendees: MasterAttendee[]; totalRegistrations: number; duplicatesSkipped: number } {
  const eventMap = new Map(events.map((e) => [e.id, e.name]));
  const map = new Map<string, MasterAttendee>();

  for (const p of participants) {
    const emailKey = normalizeEmail(p.email);
    const key = emailKey || p.id;
    const eventName = eventMap.get(p.eventId) || 'Event';

    if (map.has(key)) {
      const existing = map.get(key)!;
      if (!existing.eventIds.includes(p.eventId)) {
        existing.eventIds.push(p.eventId);
        existing.eventNames.push(eventName);
      }
      if (p.checkedIn) existing.totalCheckIns += 1;
      if (!existing.linkedin && p.linkedin) existing.linkedin = p.linkedin;
      if (!existing.mobile && p.mobile) existing.mobile = p.mobile;
      if (new Date(p.addedAt) < new Date(existing.firstSeenAt)) {
        existing.firstSeenAt = p.addedAt;
      }
    } else {
      map.set(key, {
        key,
        name: p.name,
        email: p.email,
        mobile: p.mobile,
        linkedin: p.linkedin,
        eventIds: [p.eventId],
        eventNames: [eventName],
        totalCheckIns: p.checkedIn ? 1 : 0,
        firstSeenAt: p.addedAt,
      });
    }
  }

  const attendees = Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name));
  const totalRegistrations = participants.length;
  const duplicatesSkipped = Math.max(0, totalRegistrations - attendees.length);

  return { attendees, totalRegistrations, duplicatesSkipped };
}

export interface ImportRow {
  rowNumber: number;
  name: string;
  email: string;
  mobile: string;
  linkedin: string;
  teamName?: string;
}

export interface ImportValidationResult {
  valid: ImportRow[];
  duplicates: Array<ImportRow & { reason: string }>;
  rejected: Array<ImportRow & { reason: string }>;
}

/**
 * Validates parsed CSV rows against existing event participants and within-file duplicates.
 */
export function validateParticipantImport(
  rows: Array<{ name: string; email: string; mobile: string; linkedin: string; teamName?: string }>,
  existingEventParticipants: Participant[]
): ImportValidationResult {
  const existingEmails = new Set(
    existingEventParticipants.map((p) => normalizeEmail(p.email)).filter(Boolean)
  );
  const seenInFile = new Set<string>();

  const valid: ImportRow[] = [];
  const duplicates: Array<ImportRow & { reason: string }> = [];
  const rejected: Array<ImportRow & { reason: string }> = [];

  rows.forEach((r, idx) => {
    const row: ImportRow = {
      rowNumber: idx + 1,
      name: r.name.trim(),
      email: r.email.trim(),
      mobile: r.mobile.trim(),
      linkedin: r.linkedin.trim(),
      teamName: r.teamName?.trim() || '',
    };
    const emailNorm = normalizeEmail(row.email);

    if (!row.name) {
      rejected.push({ ...row, reason: 'Missing attendee name' });
      return;
    }
    if (!emailNorm || !isValidEmail(emailNorm)) {
      rejected.push({ ...row, reason: 'Missing or invalid email address' });
      return;
    }
    if (existingEmails.has(emailNorm)) {
      duplicates.push({ ...row, reason: 'Already registered in this event' });
      return;
    }
    if (seenInFile.has(emailNorm)) {
      duplicates.push({ ...row, reason: 'Duplicate email inside uploaded file' });
      return;
    }

    seenInFile.add(emailNorm);
    valid.push(row);
  });

  return { valid, duplicates, rejected };
}

/**
 * Simple CSV parser that supports quoted values, common header variants
 * (name, email, mobile/phone, linkedin, team), and merged-cell fill-down
 * for Team Name (blank Team Name cells inherit the previous row's team).
 */
export function parseParticipantsCSV(text: string): Array<{
  name: string;
  email: string;
  mobile: string;
  linkedin: string;
  teamName?: string;
}> {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length === 0) return [];

  const splitRow = (row: string): string[] => {
    const out: string[] = [];
    let cur = '';
    let inQuotes = false;
    for (let i = 0; i < row.length; i++) {
      const ch = row[i];
      if (ch === '"') {
        inQuotes = !inQuotes;
      } else if (ch === ',' && !inQuotes) {
        out.push(cur.trim());
        cur = '';
      } else {
        cur += ch;
      }
    }
    out.push(cur.trim());
    return out;
  };

  const first = splitRow(lines[0]).map((h) => h.toLowerCase());
  const looksLikeHeader =
    first.some((h) => h.includes('name')) ||
    first.some((h) => h.includes('email')) ||
    first.some((h) => h.includes('phone') || h.includes('mobile')) ||
    first.some((h) => h.includes('team'));

  let nameIdx = 0;
  let emailIdx = 1;
  let mobileIdx = 2;
  let linkedinIdx = 3;
  let teamIdx = -1;
  let startRow = 0;

  if (looksLikeHeader) {
    startRow = 1;
    teamIdx = first.findIndex((h) => h.includes('team'));
    nameIdx = first.findIndex((h) => h.includes('name') && !h.includes('team'));
    if (nameIdx < 0) nameIdx = first.findIndex((h) => h.includes('participant') || h.includes('member'));
    emailIdx = first.findIndex((h) => h.includes('email') || h.includes('mail'));
    mobileIdx = first.findIndex(
      (h) => h.includes('mobile') || h.includes('phone') || h.includes('contact') || h.includes('number')
    );
    linkedinIdx = first.findIndex((h) => h.includes('linkedin') || h.includes('link'));
  }

  let lastTeamName = '';
  const results: Array<{
    name: string;
    email: string;
    mobile: string;
    linkedin: string;
    teamName?: string;
  }> = [];

  for (let i = startRow; i < lines.length; i++) {
    const cols = splitRow(lines[i]);
    const name = nameIdx >= 0 ? cols[nameIdx] || '' : '';
    const email = emailIdx >= 0 ? cols[emailIdx] || '' : '';
    const mobile = mobileIdx >= 0 ? cols[mobileIdx] || '' : '';
    const linkedin = linkedinIdx >= 0 ? cols[linkedinIdx] || '' : '';

    let teamName = teamIdx >= 0 ? (cols[teamIdx] || '').trim() : '';
    if (teamIdx >= 0) {
      if (teamName) {
        lastTeamName = teamName;
      } else if (lastTeamName && (name || email)) {
        // Carry forward merged-cell Team Name from the row above
        teamName = lastTeamName;
      }
    }

    if (!name && !email) continue;
    results.push({
      name: name || 'Unnamed Participant',
      email,
      mobile,
      linkedin,
      ...(teamName ? { teamName } : {}),
    });
  }
  return results;
}

export function renderEmailTemplate(
  html: string,
  vars: {
    name: string;
    email?: string;
    event_name?: string;
    event_date?: string;
    event_venue?: string;
    ticket_id?: string;
    qr_code?: string;
    linkedin?: string;
    team_name?: string;
  }
): string {
  return html
    .replaceAll('{{name}}', vars.name)
    .replaceAll('{{email}}', vars.email || '')
    .replaceAll('{{event_name}}', vars.event_name || '')
    .replaceAll('{{event_date}}', vars.event_date || '')
    .replaceAll('{{event_venue}}', vars.event_venue || '')
    .replaceAll('{{ticket_id}}', vars.ticket_id || '')
    .replaceAll('{{qr_code}}', vars.qr_code || '')
    .replaceAll('{{linkedin}}', vars.linkedin || '')
    .replaceAll('{{team_name}}', vars.team_name || 'Individual');
}

export function downloadCSV(filename: string, headers: string[], rows: string[][]): void {
  const esc = (v: string) => `"${String(v ?? '').replaceAll('"', '""')}"`;
  const csv = [headers.map(esc).join(','), ...rows.map((r) => r.map(esc).join(','))].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
