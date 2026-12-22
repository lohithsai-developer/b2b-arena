import type { Role } from '../types';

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
                <p style="margin:0;font-size:11px;letter-spacing:0.12em;text-transform:uppercase;color:#FEF3C7;font-weight:700;">BacktoBase · B2B ARENA</p>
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
                Sent via <strong>B2B ARENA</strong> · BacktoBase Community Events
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
