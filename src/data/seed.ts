import type { ArenaState, Role } from '../types';

export const ROLE_LABELS: Record<Role, string> = {
  admin: 'Admin',
  team_lead: 'Team Lead',
  co_lead: 'Co-Lead',
  volunteer: 'Volunteer',
  partner: 'External Partner',
};

export const ROLE_DESCRIPTIONS: Record<Role, string> = {
  admin: 'Full control over events, participants, team credentials, QR access, and central chat.',
  team_lead: 'Same operational access as Admin — manage events, participants, attendees, and team.',
  co_lead: 'Full Lead access plus Email Automation Studio with OAuth credentials and HTML templates.',
  volunteer: 'Check-in desk access for QR scanning (when enabled), participants list, and central chat.',
  partner: 'Read-only access to assigned event progress and approved participant fields.',
};

export const DEFAULT_TICKET_TEMPLATE = `<!doctype html>
<html>
  <body style="margin:0;padding:0;background:#FAF7F2;font-family:Inter,Arial,sans-serif;color:#111215;">
    <table width="100%" cellpadding="0" cellspacing="0" style="padding:32px 16px;">
      <tr>
        <td align="center">
          <table width="560" cellpadding="0" cellspacing="0" style="max-width:560px;width:100%;background:#FFFFFF;border:1px solid #E8E3DA;border-radius:16px;overflow:hidden;">
            <tr>
              <td style="background:#1C353B;padding:24px 28px;">
                <p style="margin:0;font-size:11px;letter-spacing:0.12em;text-transform:uppercase;color:#FEF3C7;font-weight:700;">BacktoBase · b2b arena</p>
                <h1 style="margin:8px 0 0;font-size:24px;color:#FFFFFF;line-height:1.2;">Your pass is ready, {{name}}</h1>
              </td>
            </tr>
            <tr>
              <td style="padding:28px;">
                <p style="margin:0 0 16px;font-size:15px;line-height:1.6;color:#2D3139;">
                  You are confirmed for <strong>{{event_name}}</strong>. Show the unique QR code below at the registration desk for instant check-in.
                </p>
                <table width="100%" cellpadding="0" cellspacing="0" style="background:#F4EFE6;border-radius:12px;padding:16px;margin-bottom:24px;">
                  <tr>
                    <td style="font-size:13px;color:#4A4E57;padding:4px 0;"><strong>Date:</strong> {{event_date}}</td>
                  </tr>
                  <tr>
                    <td style="font-size:13px;color:#4A4E57;padding:4px 0;"><strong>Venue:</strong> {{event_venue}}</td>
                  </tr>
                  <tr>
                    <td style="font-size:13px;color:#4A4E57;padding:4px 0;"><strong>Ticket ID:</strong> <span style="font-family:monospace;color:#B93800;font-weight:700;">{{ticket_id}}</span></td>
                  </tr>
                </table>
                <div style="text-align:center;padding:20px;border:1px dashed #D4CDC2;border-radius:12px;background:#FAF7F2;">
                  <img src="{{qr_code}}" alt="Check-in QR code" width="180" height="180" style="display:block;margin:0 auto 10px;border-radius:8px;background:#FFFFFF;padding:8px;" />
                  <p style="margin:0;font-size:12px;color:#5D626D;">Unique check-in pass · Do not share</p>
                </div>
                <p style="margin:24px 0 0;font-size:13px;color:#5D626D;line-height:1.5;">
                  Questions? Reply to this email or message the volunteer desk when you arrive.
                </p>
              </td>
            </tr>
            <tr>
              <td style="padding:16px 28px;border-top:1px solid #E8E3DA;background:#FAF7F2;font-size:11px;color:#5D626D;">
                Sent via <strong>b2b arena</strong> · BacktoBase Community Events
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;

export const DEFAULT_REMINDER_TEMPLATE = `<!doctype html>
<html>
  <body style="margin:0;padding:0;background:#FAF7F2;font-family:Inter,Arial,sans-serif;color:#111215;">
    <table width="100%" cellpadding="0" cellspacing="0" style="padding:32px 16px;">
      <tr>
        <td align="center">
          <table width="560" cellpadding="0" cellspacing="0" style="max-width:560px;width:100%;background:#FFFFFF;border:1px solid #E8E3DA;border-radius:16px;overflow:hidden;">
            <tr>
              <td style="padding:28px;">
                <p style="margin:0;font-size:11px;letter-spacing:0.12em;text-transform:uppercase;color:#B93800;font-weight:700;">Event Reminder</p>
                <h1 style="margin:8px 0 12px;font-size:24px;color:#111215;">See you soon at {{event_name}}</h1>
                <p style="margin:0 0 16px;font-size:15px;line-height:1.6;color:#2D3139;">
                  Hi {{name}}, doors open 30 minutes prior at <strong>{{event_venue}}</strong> on <strong>{{event_date}}</strong>. Keep your ticket ID <strong>{{ticket_id}}</strong> handy.
                </p>
                <div style="text-align:center;margin:20px 0;">
                  <img src="{{qr_code}}" alt="QR Pass" width="150" height="150" style="border:1px solid #E8E3DA;border-radius:8px;padding:6px;background:#fff;" />
                </div>
                <p style="margin:0;font-size:13px;color:#5D626D;">Warm regards, Team BacktoBase</p>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;

export const INITIAL_STATE: ArenaState = {
  currentUserId: null,
  users: [
    {
      id: 'usr-admin',
      name: 'Rohan Kulkarni',
      email: 'rohan@backtobase.in',
      username: 'admin',
      password: 'b2b-admin',
      role: 'admin',
      title: 'Founder & Event Admin',
      phone: '+91 98480 11223',
      active: true,
      canScanQR: true,
      createdAt: '2026-10-01T09:00:00Z',
    },
    {
      id: 'usr-lead',
      name: 'Meghana Reddy',
      email: 'meghana@backtobase.in',
      username: 'lead',
      password: 'b2b-lead',
      role: 'team_lead',
      title: 'Operations Team Lead',
      phone: '+91 98480 22334',
      active: true,
      canScanQR: true,
      createdAt: '2026-10-03T10:30:00Z',
    },
    {
      id: 'usr-colead',
      name: 'Karthik Varma',
      email: 'karthik@backtobase.in',
      username: 'colead',
      password: 'b2b-colead',
      role: 'co_lead',
      title: 'Co-Lead · Comms & Automation',
      phone: '+91 98480 33445',
      active: true,
      canScanQR: true,
      createdAt: '2026-10-05T11:15:00Z',
    },
    {
      id: 'usr-vol-1',
      name: 'Sana Fatima',
      email: 'sana@backtobase.in',
      username: 'volunteer',
      password: 'b2b-vol',
      role: 'volunteer',
      title: 'Check-In Desk Volunteer',
      phone: '+91 98480 44556',
      active: true,
      canScanQR: true,
      createdAt: '2026-10-12T14:00:00Z',
    },
    {
      id: 'usr-vol-2',
      name: 'Aditya Nair',
      email: 'aditya@backtobase.in',
      username: 'aditya',
      password: 'b2b-vol2',
      role: 'volunteer',
      title: 'Stage & Hospitality Volunteer',
      phone: '+91 98480 55667',
      active: true,
      canScanQR: false,
      createdAt: '2026-10-15T16:20:00Z',
    },
    {
      id: 'usr-partner-1',
      name: 'Vikram Sethi (Partner)',
      email: 'vikram@partner-campus.edu',
      username: 'partner',
      password: 'b2b-partner',
      role: 'partner',
      title: 'External Event Partner',
      phone: '+91 98480 66778',
      active: true,
      canScanQR: false,
      assignedEventIds: ['evt-builders-hyd'],
      createdAt: '2026-10-18T10:00:00Z',
    },
  ],
  events: [
    {
      id: 'evt-builders-hyd',
      name: 'Builders & Founders Mixer',
      eventType: 'backtobase',
      date: '2026-12-19',
      time: '16:30',
      timezone: 'Asia/Kolkata',
      venue: 'T-Hub Phase 2, Raidurg',
      city: 'Hyderabad',
      category: 'Community Meetup',
      capacity: 120,
      description:
        'An evening of lightning demos, candid founder roundtables, and open networking for student builders and early-stage operators across Hyderabad.',
      notes: 'Registration desk opens at 4:00 PM sharp. Projector HDMI ready in Hall B.',
      status: 'live',
      volunteerScanEnabled: true,
      assignedVolunteerIds: ['usr-vol-1', 'usr-vol-2'],
      volunteerVisibleFields: { email: true, mobile: false, linkedin: true },
      createdBy: 'Rohan Kulkarni',
      createdAt: '2026-11-18T10:00:00Z',
    },
    {
      id: 'evt-design-sprint',
      name: 'Product & Design Sprint',
      eventType: 'college',
      collegeName: 'IIIT Hyderabad',
      date: '2027-01-09',
      time: '09:30',
      timezone: 'Asia/Kolkata',
      venue: 'IIIT Hyderabad, Vindhya C2',
      city: 'Hyderabad',
      category: 'Workshop',
      capacity: 80,
      description:
        'Hands-on full-day sprint pairing designers, engineers, and product thinkers to prototype, test, and ship real community tools.',
      notes: 'Power strips required for all 12 tables.',
      status: 'published',
      volunteerScanEnabled: false,
      assignedVolunteerIds: ['usr-vol-1'],
      volunteerVisibleFields: { email: true, mobile: false, linkedin: false },
      createdBy: 'Meghana Reddy',
      createdAt: '2026-11-28T12:30:00Z',
    },
    {
      id: 'evt-demo-night',
      name: 'B2B Demo Night · Winter Edition',
      eventType: 'backtobase',
      date: '2027-01-24',
      time: '18:00',
      timezone: 'Asia/Kolkata',
      venue: '91springboard, Kondapur',
      city: 'Hyderabad',
      category: 'Showcase',
      capacity: 150,
      description:
        'Curated showcase of 10 student-led startups and open-source projects presenting live demos to mentors and peers.',
      notes: 'Still finalizing speaker lineup and sponsor badges.',
      status: 'draft',
      volunteerScanEnabled: false,
      assignedVolunteerIds: [],
      volunteerVisibleFields: { email: false, mobile: false, linkedin: false },
      createdBy: 'Rohan Kulkarni',
      createdAt: '2026-12-08T15:00:00Z',
    },
  ],
  participants: [
    {
      id: 'prt-101',
      eventId: 'evt-builders-hyd',
      name: 'Ananya Rao',
      email: 'ananya.rao@example.com',
      mobile: '+91 90001 23456',
      linkedin: 'https://linkedin.com/in/ananya-rao-hyd',
      ticketCode: 'B2B-BFM-101A',
      ticketStatus: 'active',
      ticketVersion: 1,
      checkedIn: true,
      checkedInAt: '2026-12-12T05:10:00Z',
      checkedInBy: 'Sana Fatima',
      emailedAt: '2026-12-10T09:00:00Z',
      addedBy: 'Rohan Kulkarni',
      addedAt: '2026-12-02T10:00:00Z',
    },
    {
      id: 'prt-102',
      eventId: 'evt-builders-hyd',
      name: 'Vikramaditya Joshi',
      email: 'vikram.joshi@example.com',
      mobile: '+91 90002 34567',
      linkedin: 'https://linkedin.com/in/vikramaditya-joshi',
      ticketCode: 'B2B-BFM-102B',
      ticketStatus: 'active',
      ticketVersion: 1,
      checkedIn: true,
      checkedInAt: '2026-12-12T05:24:00Z',
      checkedInBy: 'Sana Fatima',
      emailedAt: '2026-12-10T09:00:00Z',
      addedBy: 'Rohan Kulkarni',
      addedAt: '2026-12-02T10:15:00Z',
    },
    {
      id: 'prt-103',
      eventId: 'evt-builders-hyd',
      name: 'Priya Menon',
      email: 'priya.menon@example.com',
      mobile: '+91 90003 45678',
      linkedin: 'https://linkedin.com/in/priya-menon-pm',
      ticketCode: 'B2B-BFM-103C',
      ticketStatus: 'active',
      ticketVersion: 1,
      checkedIn: false,
      emailedAt: '2026-12-10T09:00:00Z',
      addedBy: 'Meghana Reddy',
      addedAt: '2026-12-03T14:20:00Z',
    },
    {
      id: 'prt-104',
      eventId: 'evt-builders-hyd',
      name: 'Arjun Deshmukh',
      email: 'arjun.d@example.com',
      mobile: '+91 90004 56789',
      linkedin: 'https://linkedin.com/in/arjun-deshmukh-dev',
      ticketCode: 'B2B-BFM-104D',
      ticketStatus: 'active',
      ticketVersion: 1,
      checkedIn: false,
      addedBy: 'Karthik Varma',
      addedAt: '2026-12-05T11:10:00Z',
    },
    {
      id: 'prt-105',
      eventId: 'evt-builders-hyd',
      name: 'Neha Kapoor',
      email: 'neha.kapoor@example.com',
      mobile: '+91 90005 67890',
      linkedin: 'https://linkedin.com/in/neha-kapoor-ux',
      ticketCode: 'B2B-BFM-105E',
      ticketStatus: 'active',
      ticketVersion: 1,
      checkedIn: false,
      emailedAt: '2026-12-10T09:00:00Z',
      addedBy: 'Rohan Kulkarni',
      addedAt: '2026-12-06T09:30:00Z',
    },
    {
      id: 'prt-106',
      eventId: 'evt-design-sprint',
      name: 'Ananya Rao',
      email: 'ananya.rao@example.com',
      mobile: '+91 90001 23456',
      linkedin: 'https://linkedin.com/in/ananya-rao-hyd',
      ticketCode: 'B2B-PDS-201A',
      ticketStatus: 'active',
      ticketVersion: 1,
      checkedIn: false,
      addedBy: 'Meghana Reddy',
      addedAt: '2026-12-07T08:45:00Z',
    },
    {
      id: 'prt-107',
      eventId: 'evt-design-sprint',
      name: 'Siddharth Iyer',
      email: 'siddharth.iyer@example.com',
      mobile: '+91 90006 78901',
      linkedin: 'https://linkedin.com/in/siddharth-iyer-design',
      ticketCode: 'B2B-PDS-202B',
      ticketStatus: 'active',
      ticketVersion: 1,
      checkedIn: false,
      addedBy: 'Meghana Reddy',
      addedAt: '2026-12-07T09:00:00Z',
    },
    {
      id: 'prt-108',
      eventId: 'evt-design-sprint',
      name: 'Tanvi Sharma',
      email: 'tanvi.sharma@example.com',
      mobile: '+91 90007 89012',
      linkedin: 'https://linkedin.com/in/tanvi-sharma-eng',
      ticketCode: 'B2B-PDS-203C',
      ticketStatus: 'active',
      ticketVersion: 1,
      checkedIn: false,
      addedBy: 'Karthik Varma',
      addedAt: '2026-12-08T13:15:00Z',
    },
    {
      id: 'prt-109',
      eventId: 'evt-design-sprint',
      name: 'Priya Menon',
      email: 'priya.menon@example.com',
      mobile: '+91 90003 45678',
      linkedin: 'https://linkedin.com/in/priya-menon-pm',
      ticketCode: 'B2B-PDS-204D',
      ticketStatus: 'active',
      ticketVersion: 1,
      checkedIn: false,
      addedBy: 'Rohan Kulkarni',
      addedAt: '2026-12-09T10:30:00Z',
    },
    {
      id: 'prt-110',
      eventId: 'evt-demo-night',
      name: 'Rahul Vengal',
      email: 'rahul.vengal@example.com',
      mobile: '+91 90008 90123',
      linkedin: 'https://linkedin.com/in/rahul-vengal',
      ticketCode: 'B2B-BDN-301A',
      ticketStatus: 'active',
      ticketVersion: 1,
      checkedIn: false,
      addedBy: 'Rohan Kulkarni',
      addedAt: '2026-12-11T16:00:00Z',
    },
  ],
  messages: [
    {
      id: 'msg-1',
      channel: 'announcements',
      senderId: 'usr-admin',
      senderName: 'Rohan Kulkarni',
      senderRole: 'admin',
      text: 'Welcome to b2b arena! QR check-in is now LIVE for Builders & Founders Mixer. Volunteers with scan access can start checking in attendees at T-Hub Phase 2.',
      pinned: true,
      createdAt: '2026-12-12T04:45:00Z',
    },
    {
      id: 'msg-2',
      channel: 'general',
      senderId: 'usr-lead',
      senderName: 'Meghana Reddy',
      senderRole: 'team_lead',
      text: 'Uploaded the latest CSV list for Product & Design Sprint. Duplicate attendees will automatically merge in the Attendees directory.',
      createdAt: '2026-12-12T05:05:00Z',
    },
    {
      id: 'msg-3',
      channel: 'general',
      senderId: 'usr-colead',
      senderName: 'Karthik Varma',
      senderRole: 'co_lead',
      text: 'Ticket emails with unique QR passes went out for Builders Mixer. Let me know if anyone needs a resend!',
      createdAt: '2026-12-12T05:18:00Z',
    },
    {
      id: 'msg-4',
      channel: 'evt-builders-hyd',
      senderId: 'usr-vol-1',
      senderName: 'Sana Fatima',
      senderRole: 'volunteer',
      text: 'Check-in desk A is set up. First 2 attendees verified smoothly via QR.',
      createdAt: '2026-12-12T05:26:00Z',
    },
  ],
  emailTemplates: [
    {
      id: 'tpl-bfm-ticket',
      eventId: 'evt-builders-hyd',
      name: 'Official Pass & Unique QR',
      subject: 'Your check-in QR pass for {{event_name}}',
      htmlBody: DEFAULT_TICKET_TEMPLATE,
      updatedAt: '2026-12-10T08:30:00Z',
      updatedBy: 'Karthik Varma',
    },
    {
      id: 'tpl-bfm-reminder',
      eventId: 'evt-builders-hyd',
      name: '24h Event Reminder',
      subject: 'Tomorrow: {{event_name}} at {{event_venue}}',
      htmlBody: DEFAULT_REMINDER_TEMPLATE,
      updatedAt: '2026-12-11T10:15:00Z',
      updatedBy: 'Karthik Varma',
    },
    {
      id: 'tpl-pds-ticket',
      eventId: 'evt-design-sprint',
      name: 'Workshop Confirmation & QR',
      subject: 'Confirmed: {{event_name}} — Your QR Ticket',
      htmlBody: DEFAULT_TICKET_TEMPLATE,
      updatedAt: '2026-12-09T11:45:00Z',
      updatedBy: 'Karthik Varma',
    },
  ],
  emailCredentials: {
    provider: 'gmail_oauth',
    clientId: '',
    clientSecret: '',
    senderEmail: 'events@backtobase.in',
    senderName: 'BacktoBase Events',
    connected: false,
  },
  emailLogs: [
    {
      id: 'log-1',
      eventId: 'evt-builders-hyd',
      eventName: 'Builders & Founders Mixer',
      templateId: 'tpl-bfm-ticket',
      templateName: 'Official Pass & Unique QR',
      recipientCount: 4,
      sentBy: 'Karthik Varma',
      sentAt: '2026-12-10T09:00:00Z',
      audience: 'all',
      status: 'completed',
    },
  ],
  scanLogs: [
    {
      id: 'scn-1',
      eventId: 'evt-builders-hyd',
      eventName: 'Builders & Founders Mixer',
      ticketCode: 'B2B-BFM-101A',
      participantName: 'Ananya Rao',
      result: 'verified',
      message: 'Checked in successfully',
      scannedBy: 'Sana Fatima',
      scannedAt: '2026-12-12T05:10:00Z',
    },
    {
      id: 'scn-2',
      eventId: 'evt-builders-hyd',
      eventName: 'Builders & Founders Mixer',
      ticketCode: 'B2B-BFM-102B',
      participantName: 'Vikramaditya Joshi',
      result: 'verified',
      message: 'Checked in successfully',
      scannedBy: 'Sana Fatima',
      scannedAt: '2026-12-12T05:24:00Z',
    },
  ],
  auditLogs: [
    {
      id: 'aud-1',
      action: 'event.live',
      category: 'event',
      summary: 'Set "Builders & Founders Mixer" as the active live event.',
      actorName: 'Rohan Kulkarni',
      actorRole: 'admin',
      createdAt: '2026-12-12T04:40:00Z',
    },
    {
      id: 'aud-2',
      action: 'email.dispatch',
      category: 'email',
      summary: 'Dispatched "Official Pass & Unique QR" to 4 recipients.',
      actorName: 'Karthik Varma',
      actorRole: 'co_lead',
      createdAt: '2026-12-10T09:00:00Z',
    },
  ],
  tasks: [
    {
      id: 'tsk-1',
      title: 'Set up Registration Desk A & QR Tablets',
      description: 'Test camera QR scanning and arrange printed name badges at the entrance.',
      eventId: 'evt-builders-hyd',
      assignedToId: 'usr-vol-1',
      assignedToName: 'Sana Fatima',
      assignedById: 'usr-lead',
      assignedByName: 'Meghana Reddy',
      assignedByRole: 'team_lead',
      deadline: '2026-12-19',
      priority: 'high',
      status: 'in_progress',
      createdAt: '2026-12-12T08:00:00Z',
    },
    {
      id: 'tsk-2',
      title: 'Send 24h Reminder & QR Passes to Pending List',
      description: 'Use the 24h Event Reminder HTML template in Email Automation for unemailed guests.',
      eventId: 'evt-builders-hyd',
      assignedToId: 'usr-colead',
      assignedToName: 'Karthik Varma',
      assignedById: 'usr-admin',
      assignedByName: 'Rohan Kulkarni',
      assignedByRole: 'admin',
      deadline: '2026-12-18',
      priority: 'medium',
      status: 'pending',
      createdAt: '2026-12-12T09:15:00Z',
    },
    {
      id: 'tsk-3',
      title: 'Coordinate Stage Audio & HDMI Check',
      description: 'Verify wireless mics and projector adapters before speakers arrive.',
      eventId: 'evt-builders-hyd',
      assignedToId: 'usr-vol-2',
      assignedToName: 'Aditya Nair',
      assignedById: 'usr-colead',
      assignedByName: 'Karthik Varma',
      assignedByRole: 'co_lead',
      deadline: '2026-12-19',
      priority: 'medium',
      status: 'completed',
      completedAt: '2026-12-14T10:30:00Z',
      createdAt: '2026-12-11T14:00:00Z',
    },
  ],
};
