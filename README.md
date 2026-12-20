# b2b arena — BacktoBase Event Management System

A lightweight event operations portal for BacktoBase teams to manage events, participants, unique QR check-ins, team tasks, central chat, and automated Gmail broadcasts.

---

## Quick Start

1. **Install dependencies**
   ```bash
   npm install
   ```

2. **Start the Gmail OAuth relay** *(needed only if sending real emails via Gmail)*
   ```bash
   npm run dev:email
   ```

3. **Start the app**
   ```bash
   npm run dev
   ```

4. Open **http://localhost:5173** in your browser.

> All workspace data (events, participants, tasks, messages, and audit logs) is stored locally in browser `localStorage`.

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
| `npm run typecheck` | Run TypeScript type checking (`tsc --noEmit`) |
| `npm run build` | Type-check and build production bundle to `dist/` |
| `npm run preview` | Preview production build locally |
