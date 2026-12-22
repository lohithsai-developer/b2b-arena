# Shared workspace deployment

Use Node 24 or later. Build with `npm run build`, then start with `npm start`. The
server serves `dist`, the workspace API, ticket verification and the optional
Gmail relay on one origin. It listens on `127.0.0.1:5176` by default.

Set these values in the server environment or a private, gitignored
`.env.local`.

| Variable | Purpose |
| --- | --- |
| `WORKSPACE_ORIGIN` | Exact public HTTPS origin, for example `https://arena.example.com`. |
| `TICKET_SECRET` | Independent random signing secret, at least 32 characters. Keep it stable across restarts. |
| `WORKSPACE_DB` | Persistent SQLite file path. Defaults to `arena-workspace.sqlite` in the working directory. |
| `WORKSPACE_ACCOUNTS` | JSON array used to bootstrap an empty database. Each account has `id`, `name`, `username`, `email`, `role`, and `passwordHash`. Optional fields include `title`, `phone`, `active`, `canScanQR`, and `assignedEventIds`. |
| `EMAIL_RELAY_KEY` | Optional independent random secret of at least 32 characters to enable Gmail. |
| `EMAIL_TOKEN_FILE` | Private persistent path for Gmail OAuth credentials and tokens when Gmail is enabled. |
| `PORT` / `WORKSPACE_HOST` | Optional listening port and host. |

Generate a password hash with `node server/workspace-server.mjs --hash-password`.
The command reads from standard input, or from the `WORKSPACE_PASSWORD`
environment variable. Use a password of at least 12 characters and avoid
putting it in shell history. Put the resulting hash in `passwordHash`, never
the plaintext password. Bootstrap at least one active admin. Accounts are
persisted after the first startup and can then be managed by an admin in the
app. Updating the bootstrap variable does not overwrite existing accounts.

Place the server behind an HTTPS reverse proxy that preserves the browser's
`Origin` header. Back up the SQLite database and its WAL files using SQLite's
backup facilities, and restrict access to the database and token file. For
local HTTP testing only, set `WORKSPACE_ORIGIN=http://localhost:5176` and
`WORKSPACE_INSECURE_LOCAL=1`. The insecure cookie setting is rejected for
non-loopback origins.

For Vite development against the shared server, set
`VITE_WORKSPACE_MODE=server`, `WORKSPACE_ORIGIN=http://localhost:5173` and
`WORKSPACE_INSECURE_LOCAL=1`, run `npm run dev:workspace`, and start
`npm run dev` in another terminal. Default Vite development uses the isolated
demo mode. The production build always uses the shared server.

For Gmail, register `WORKSPACE_ORIGIN/api/oauth/google/callback` as the
authorized redirect URI in Google Cloud. Only co-leads can access the relay.
The token file contains sensitive credentials and must not be committed.
