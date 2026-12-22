# B2B ARENA — BacktoBase Event Management System

A lightweight event operations portal for BacktoBase teams to manage events, participants, unique QR check-ins, team tasks, central chat, and automated Gmail broadcasts.

[Watch the laptop and mobile walkthrough](docs/B2B-ARENA-responsive-walkthrough.webm)

---

## Quick start

Use Node.js 24 or later and run `npm install`.

### Shared workspace

Follow the [deployment guide](server/WORKSPACE.md) to configure server accounts, persistent storage, HTTPS, and optional Gmail delivery. Then run `npm run build` and `npm start`.

Changes are shared across devices. Stale edits are rejected and the client reloads the latest workspace. Ticket scans record the first check-in atomically. Volunteers need both event assignment and the event scan switch.

### Local demo

Run `npm run dev` and open `http://localhost:5173`. Quick roles and browser-local data are for demonstrations only. For demo ticket operations, configure `TICKET_SECRET` and `STAFF_ACCOUNTS`, then run `npm run dev:tickets` in a second terminal. The demo prompts for a personal bearer key. Never use demo credentials for a shared deployment. Demo email also requires `npm run dev:email`, `EMAIL_RELAY_KEY`, and `EMAIL_PUBLIC_ORIGIN`.

QR passes expire after 90 days. Reissuing a pass preserves its existing check-in. Camera access requires HTTPS or localhost.

### Camera testing

In QR Scanner, select an event and tap **Start Camera**. The scanner prefers the back camera and falls back to the available camera on laptops. Use **Switch to front/back camera** while scanning on a phone. Camera access requires browser permission and a secure context. Use HTTPS or `localhost`; a plain HTTP LAN address cannot access the camera. If access is denied, check the browser site permissions and the operating system’s camera settings. QR images and pass codes remain available as fallbacks.

### Live visual feedback

Run `npx agentation-mcp server --port 4748 --host 127.0.0.1` in a separate terminal. The development toolbar sends annotations to this local server. Connect an MCP client with `npx agentation-mcp server --mcp-only --http-url http://127.0.0.1:4748` to read them. Production builds omit the toolbar.

The current Agentation MCP development dependency has a Zod memory-exhaustion advisory. Keep it on loopback and avoid untrusted inputs until an upstream fix is available. `npm audit --omit=dev` checks production dependencies separately.

Keep the feedback server on loopback. The Vite demo stores its workspace in browser `localStorage`; the production build uses the shared server.

---

## Roles & What They Can Do

Sign in with a workspace account. The **Quick Login / Quick Switch Role** buttons are available in the development demo:

| Role | Access |
| --- | --- |
| **Admin** | Create & delete events, manage users & permissions, manage chat groups & delete messages, view Audit Log, assign tasks, import/export participants, and scan QR codes. |
| **Team Lead** | Manage existing events, import/manage participants, assign & track tasks, scan QR codes, and view attendees & chat. Cannot create or delete events or manage users. |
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
| `npm run dev:workspace` | Start the shared workspace server |
| `npm start` | Serve the production build and shared API |
| `npm run lint` | Run lint checks |
| `npm test` | Run ticket, relay, and utility tests |
| `npm run typecheck` | Run TypeScript type checking (`tsc --noEmit`) |
| `npm run build` | Type-check and build production bundle to `dist/` |
| `npm run preview` | Preview static build assets locally, without the shared API |
