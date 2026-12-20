# b2b arena — BacktoBase Event Management System

A lightweight event operations portal for BacktoBase teams to manage events, participants, unique QR check-ins, team tasks, central chat, and automated Gmail broadcasts.

[Watch the laptop and mobile walkthrough](docs/B2B-ARENA-responsive-walkthrough.webm)

---

## Quick Start

1. **Install dependencies**
   ```bash
   npm install
   ```

2. **Start the ticket service** (Node 24 or later)

   Set TICKET_SECRET and STAFF_ACCOUNTS in the server environment or gitignored .env.local. Generate a separate random 32-byte secret for signing and for each person. STAFF_ACCOUNTS is a JSON array of objects with a unique id, key and role. Use role organizer for issuing, cancelling and scanning, or staff with an events array of allowed event IDs for scanning only. Never prefix these variables with VITE_. Run `npm run dev:tickets` in a separate terminal. Enter only your personal key in the staff prompt. Sign out to clear it.

   Vite proxies /api/tickets to loopback port 5175. For deployment, proxy that path over HTTPS to one persistent service and back up ../arena-tickets.sqlite. Passes expire 90 days after issuance. Reissue unsigned passes from the participant dialog. Reissuing retains existing check-ins. Event and participant lists remain local to each browser. Resetting demo data does not revoke server tickets. Staff event assignments come from the server environment independently of demo roles.

   QR passes contain an HMAC-signed ticket, event scope and expiry. New manual codes contain 128 random bits, and existing 16-character codes remain usable. The server records scan attempts and atomically saves the first check-in; repeat scans return its original time and operator. Cancelled passes must be reissued.

3. **Start the Gmail OAuth relay** *(needed only if sending real emails via Gmail)*
   Set `EMAIL_RELAY_KEY` to a separate random secret of at least 32 characters in `.env.local`. Set `EMAIL_PUBLIC_ORIGIN` to the exact browser origin if it differs from `http://localhost:5173`. Enter the relay key when saving credentials, connecting Gmail, or sending. Register the displayed callback URL in Google Cloud Console.
   ```bash
   npm run dev:email
   ```
   OAuth credentials and tokens are stored in `server/.oauth-tokens.json`, which is ignored by Git. Restrict access to this file and back it up securely.

4. **Start the app**
   ```bash
   npm run dev
   ```

5. Open **http://localhost:5173** in your browser.

### Live visual feedback

Run `npx agentation-mcp server --port 4748 --host 127.0.0.1` in a separate terminal. The development toolbar sends annotations to this local server. Connect an MCP client with `npx agentation-mcp server --mcp-only --http-url http://127.0.0.1:4748` to read them. Production builds omit the toolbar.

The current Agentation MCP development dependency has a Zod memory-exhaustion advisory. Keep it on loopback and avoid untrusted inputs until an upstream fix is available. `npm audit --omit=dev` checks production dependencies separately.

> Workspace data except signed ticket records and server scan logs (events, participants, tasks, messages, and audit logs) is stored locally in browser `localStorage`.
> Role login and quick access are for local demonstrations. Do not deploy this as a multi-user production system without server-side authentication, authorization, and persistent shared workspace data. Keep the feedback server on loopback.

---

## Roles & What They Can Do

You can sign in with credentials or use the **Quick Login / Quick Switch Role** buttons during testing:

| Role | Access |
| --- | --- |
| **Admin** | Create & delete events, manage users & permissions, manage chat groups & delete messages, view Audit Log, assign tasks, import/export participants, and scan QR codes. |
| **Team Lead** | Manage existing events, import/manage participants, assign & track tasks, scan QR codes, and view attendees & chat. *(Cannot create events or manage users/audit logs.)* |
| **Co-Lead** | Everything Team Lead can do, plus **Email Automation** (per-event QR passes & Generalised Notifications) and **Email Credentials** (Gmail OAuth setup). |
| **Volunteer** | View assigned ongoing events, scan participant QR codes (when enabled), update assigned tasks, and use Central Chat. |
| **External Partner** | Limited read-only access to assigned events. |

---

## How to Use

1. **Create an Event (Admin)**
   - Go to **Events** → **+ Create Event**.
   - Enter event details and click **Save Event**.
   - Choose **Save & Inform Team** to make it visible to Volunteers and appear under **Ongoing Events**, or **Save Locally** to keep it visible only to Admin, Team Lead, and Co-Lead.

2. **Add Participants (Admin / Team Lead / Co-Lead)**
   - Open an event → **Participants** section.
   - Add individuals manually or click **Import CSV** (supports `name`, `email`, `mobile`, `linkedin`, and `team` columns with automatic duplicate skipping and unique ticket QR generation).
   - All unique participants across events are automatically merged into the **Attendees** directory.

3. **Send Emails & QR Passes (Co-Lead)**
   - First configure Gmail OAuth in **Email Credentials** (enter Client ID & Client Secret, then authorize your Gmail account).
   - Open **Email Automation**:
     - Select an **Event** to customize its HTML template and send unique QR passes.
     - Or select **Generalised Notification · Everyone** to broadcast announcements to all unique attendees, active team members, or both.

4. **Check-In with QR Scanner**
   - Open **QR Scanner** → choose an **Ongoing Event** → scan with camera or enter the ticket code manually.
   - Admins/Leads can toggle **Volunteer Scan** on or off per event.

5. **Coordinate Team & Tasks**
   - Use **Assigned Tasks** to assign action items with deadlines and track completion.
   - Use **Central Chat** (`Announcements`, `General Hub`, custom **Groups**, and per-event channels) for live coordination.

---

## Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start Vite dev server |
| `npm run dev:email` | Start local Gmail OAuth relay on port `5174` |
| `npm run dev:tickets` | Start the ticket service on port `5175` |
| `npm run lint` | Run lint checks |
| `npm test` | Run ticket, relay, and utility tests |
| `npm run typecheck` | Run TypeScript type checking (`tsc --noEmit`) |
| `npm run build` | Type-check and build production bundle to `dist/` |
| `npm run preview` | Preview production build locally |
