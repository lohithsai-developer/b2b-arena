import type { NavSection } from '../types';

export interface ParsedRoute {
  section: NavSection;
  param?: string;
}

const SECTION_TO_PATH: Record<NavSection, string> = {
  overview: '/overview',
  events: '/events',
  attendees: '/attendees',
  scanner: '/scanner',
  chat: '/chat',
  tasks: '/tasks',
  users: '/users',
  audit: '/audit',
  email_automation: '/email',
  email_credentials: '/email-credentials',
};

export function buildRoutePath(section: NavSection, param?: string | null): string {
  const base = SECTION_TO_PATH[section] || '/overview';
  if (!param) return base;
  return `${base}/${encodeURIComponent(param)}`;
}

export function parseRoutePath(pathname: string, search = ''): ParsedRoute {
  // Support OAuth callback landing even on root query
  if (search.includes('gmail_connected=1')) {
    return { section: 'email_credentials' };
  }

  const segments = pathname
    .split('/')
    .map((s) => s.trim())
    .filter(Boolean);

  if (segments.length === 0) {
    return { section: 'overview' };
  }

  const root = segments[0].toLowerCase();
  let rawParam: string | undefined;
  try {
    rawParam = segments[1] ? decodeURIComponent(segments[1]) : undefined;
  } catch {
    return { section: 'overview' };
  }

  switch (root) {
    case 'overview':
      return { section: 'overview' };
    case 'events':
      return { section: 'events', param: rawParam };
    case 'attendees':
      return { section: 'attendees' };
    case 'scanner':
      return { section: 'scanner', param: rawParam };
    case 'chat':
      return { section: 'chat', param: rawParam };
    case 'tasks':
      return { section: 'tasks' };
    case 'users':
      return { section: 'users' };
    case 'audit':
      return { section: 'audit' };
    case 'email':
    case 'email-automation':
      return { section: 'email_automation', param: rawParam };
    case 'email-credentials':
      return { section: 'email_credentials' };
    default:
      return { section: 'overview' };
  }
}
