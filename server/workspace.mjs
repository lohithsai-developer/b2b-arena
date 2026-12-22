import { createHash, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { renewTicket } from "./tickets.mjs";

const roles = ["admin", "team_lead", "co_lead", "volunteer", "partner"];
const managers = ["admin", "team_lead", "co_lead"];
const statuses = ["draft", "published", "live", "completed", "archived"];
const idPattern = /^[\w-]{1,120}$/;
const hash = (value) => createHash("sha256").update(value).digest("hex");
const makeId = (prefix) => prefix + "_" + randomBytes(12).toString("hex");
const own = (obj, key) => Object.hasOwn(obj, key);

class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
const fail = (status, message) => { throw new HttpError(status, message); };
const text = (v, max, required = false) => {
  if (typeof v !== "string" || v.length > max || (required && !v.trim()))
    fail(400, "Invalid text field.");
  return v.trim();
};
const cleanId = (v) => {
  if (typeof v !== "string" || !idPattern.test(v)) fail(400, "Invalid ID.");
  return v;
};
const choice = (v, values) => {
  if (!values.includes(v)) fail(400, "Invalid value.");
  return v;
};
const bool = (v) => {
  if (typeof v !== "boolean") fail(400, "Invalid boolean.");
  return v;
};
const ids = (v, max = 1000) => {
  if (!Array.isArray(v) || v.length > max) fail(400, "Invalid IDs.");
  return [...new Set(v.map(cleanId))];
};
const object = (v) => {
  if (!v || typeof v !== "object" || Array.isArray(v)) fail(400, "Invalid object.");
  return v;
};
const date = (v) => {
  if (typeof v !== "string" || !/^\d{4}-\d\d-\d\d$/.test(v) ||
      !Number.isFinite(Date.parse(v + "T00:00:00Z")) ||
      new Date(v + "T00:00:00Z").toISOString().slice(0, 10) !== v)
    fail(400, "Invalid date.");
  return v;
};
const email = (v) => {
  const result = text(v, 254, true).toLowerCase();
  if (!/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(result)) fail(400, "Invalid email.");
  return result;
};

export function hashPassword(password) {
  if (typeof password !== "string" || password.length < 12 || password.length > 256)
    fail(400, "Password must be between 12 and 256 characters.");
  const salt = randomBytes(16).toString("hex");
  return "scrypt:" + salt + ":" + scryptSync(password, salt, 64).toString("hex");
}
const validHash = (v) => typeof v === "string" && /^scrypt:[0-9a-f]{32}:[0-9a-f]{128}$/.test(v);
function verifyPassword(password, stored) {
  const valid = validHash(stored);
  const [, salt, expected] = (valid ? stored : "scrypt:" + "0".repeat(32) + ":" + "0".repeat(128)).split(":");
  const actual = scryptSync(typeof password === "string" && password.length <= 256 ? password : "", salt, 64);
  return timingSafeEqual(actual, Buffer.from(expected, "hex")) && valid;
}
function profile(data, previous, stamp) {
  const d = object(data);
  const out = previous ? { ...previous } : { id: d.id ? cleanId(d.id) : makeId("usr"), createdAt: stamp };
  for (const k of ["name", "username", "title", "phone"]) {
    if (own(d, k)) out[k] = text(d[k], k === "phone" ? 40 : 120, ["name", "username"].includes(k));
  }
  if (!out.name || !out.username || !/^[\w.-]{1,120}$/.test(out.username)) fail(400, "Invalid username or name.");
  if (own(d, "email")) out.email = email(d.email);
  if (!out.email) fail(400, "Email is required.");
  if (own(d, "role")) out.role = choice(d.role, roles);
  if (!out.role) fail(400, "Role is required.");
  for (const k of ["active", "canScanQR"]) if (own(d, k)) out[k] = bool(d[k]);
  out.active ??= true;
  out.canScanQR ??= false;
  out.title ??= "";
  out.phone ??= "";
  out.assignedEventIds = own(d, "assignedEventIds") ? ids(d.assignedEventIds) : out.assignedEventIds || [];
  if (out.role === "partner") out.canScanQR = false;
  return out;
}

// A single SQLite file is shared with the ticket service. Ticket rows are authoritative.
export function createWorkspaceStore({ file, accounts = [], secureCookie = true, origin, now = Date.now, ticketPass } = {}) {
  if (!file) throw Error("Workspace database file is required.");
  const publicOrigin = origin ? new URL(origin) : null;
  if (!publicOrigin || publicOrigin.origin !== origin ||
      (publicOrigin.protocol !== "https:" && !(publicOrigin.protocol === "http:" &&
        ["localhost", "127.0.0.1", "[::1]"].includes(publicOrigin.hostname))) ||
      (!secureCookie && publicOrigin.protocol !== "http:"))
    throw Error("Configure an exact HTTPS origin, or a loopback HTTP origin.");
  const db = new DatabaseSync(file);
  db.exec(`PRAGMA busy_timeout=5000; PRAGMA journal_mode=WAL;
    CREATE TABLE IF NOT EXISTS workspace (id INTEGER PRIMARY KEY CHECK(id=1), version INTEGER NOT NULL, data TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS workspace_data_revision (id INTEGER PRIMARY KEY CHECK(id=1), revision INTEGER NOT NULL);
    INSERT OR IGNORE INTO workspace_data_revision VALUES(1,0);
    CREATE TRIGGER IF NOT EXISTS workspace_data_revision_update AFTER UPDATE OF data ON workspace
    BEGIN UPDATE workspace_data_revision SET revision=revision+1 WHERE id=1; END;
    CREATE TABLE IF NOT EXISTS workspace_users (id TEXT PRIMARY KEY, username TEXT UNIQUE COLLATE NOCASE NOT NULL,
      email TEXT UNIQUE COLLATE NOCASE NOT NULL, profile TEXT NOT NULL, password_hash TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS workspace_sessions (token_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL, expires INTEGER NOT NULL);
    CREATE INDEX IF NOT EXISTS workspace_session_user ON workspace_sessions(user_id);
    CREATE TABLE IF NOT EXISTS scan_policies (event TEXT PRIMARY KEY, enabled INTEGER NOT NULL CHECK(enabled IN (0,1)));`);
  const stamp = () => new Date(now()).toISOString();
  const empty = { events: [], participants: [], messages: [], chatGroups: [], tasks: [], emailTemplates: [],
    emailCredentials: { provider: "gmail_oauth", clientId: "", clientSecret: "", senderEmail: "",
      senderName: "BacktoBase Events", connected: false }, emailLogs: [], auditLogs: [] };
  db.prepare("INSERT OR IGNORE INTO workspace VALUES(1,0,?)").run(JSON.stringify(empty));
  const insertUser = db.prepare("INSERT INTO workspace_users VALUES(?,?,?,?,?)");
  const readUser = db.prepare("SELECT * FROM workspace_users WHERE id=?");
  const allUsers = () => db.prepare("SELECT * FROM workspace_users").all().map((r) => JSON.parse(r.profile));
  const saveUser = (p, passwordHash) => db.prepare(`INSERT INTO workspace_users VALUES(?,?,?,?,?)
    ON CONFLICT(id) DO UPDATE SET username=excluded.username,email=excluded.email,
    profile=excluded.profile,password_hash=excluded.password_hash`)
    .run(p.id, p.username, p.email, JSON.stringify(p), passwordHash);
  try {
    if (!db.prepare("SELECT 1 FROM workspace_users LIMIT 1").get()) {
      if (!Array.isArray(accounts)) throw Error("WORKSPACE_ACCOUNTS must be an array.");
      db.exec("BEGIN IMMEDIATE");
      for (const a of accounts) {
        if (!validHash(a.passwordHash)) throw Error("Account needs a valid scrypt password hash.");
        const p = profile(a, null, stamp());
        insertUser.run(p.id, p.username, p.email, JSON.stringify(p), a.passwordHash);
      }
      db.exec("COMMIT");
    }
  } catch (e) {
    if (db.isTransaction) db.exec("ROLLBACK");
    db.close();
    throw e;
  }
  const getSession = db.prepare(`SELECT u.* FROM workspace_sessions s JOIN workspace_users u ON u.id=s.user_id
    WHERE s.token_hash=? AND s.expires>?`);
  function cookieToken(req) {
    const cookies = (req.headers.cookie || "").split(";").map((s) => s.trim());
    return cookies.find((s) => /^arena_session=[A-Za-z0-9_-]{43}$/.test(s))?.slice(14) || "";
  }
  function current(req) {
    const token = cookieToken(req);
    const row = token ? getSession.get(hash(token), now()) : null;
    const p = row ? JSON.parse(row.profile) : null;
    return p?.active ? p : null;
  }
  const stateRow = () => db.prepare(`SELECT w.version,w.data,r.revision AS write_version FROM workspace w
    JOIN workspace_data_revision r ON r.id=w.id WHERE w.id=1`).get();
  const dataRevision = db.prepare("SELECT revision FROM workspace_data_revision WHERE id=1");
  const indexedData = db.prepare(`SELECT revision,data FROM workspace_data_revision
    JOIN workspace ON workspace.id=workspace_data_revision.id WHERE workspace.id=1`);
  let index;
  function workspaceIndex() {
    if (index?.revision === dataRevision.get().revision) return index;
    const row = indexedData.get(), state = JSON.parse(row.data);
    const registrations = new Map(state.participants.map((p) => [p.id, p.eventId]));
    const staffEvents = new Map();
    for (const event of state.events) if (event.status !== "draft") {
      for (const id of event.assignedVolunteerIds || []) {
        if (!staffEvents.has(id)) staffEvents.set(id, []);
        staffEvents.get(id).push(event.id);
      }
    }
    index = { revision: row.revision, registrations, staffEvents };
    return index;
  }
  const managed = (u) => managers.includes(u.role);
  const assigned = (u, event) => u.role === "partner" ? u.assignedEventIds.includes(event.id) :
    u.role === "volunteer" && event.assignedVolunteerIds.includes(u.id);
  const visibleEvents = (u, state) => managed(u) ? state.events :
    state.events.filter((e) => e.status !== "draft" && assigned(u, e));
  const tableExists = (name) => !!db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?").get(name);
  function view(u) {
    const row = stateRow();
    const state = JSON.parse(row.data);
    const events = visibleEvents(u, state);
    const eventIds = new Set(events.map((e) => e.id));
    const policies = new Map(db.prepare("SELECT event,enabled FROM scan_policies").all().map((p) => [p.event, !!p.enabled]));
    state.events = events.map((e) => {
      const visible = { ...e, volunteerScanEnabled: policies.get(e.id) ?? false };
      if (!managed(u)) {
        delete visible.notes;
        visible.assignedVolunteerIds = u.role === "volunteer" ? [u.id] : [];
      }
      return visible;
    });
    const hasTickets = tableExists("tickets");
    const ticketGet = hasTickets ? db.prepare("SELECT * FROM tickets WHERE registration=? AND event=?") : null;
    state.participants = state.participants.filter((p) => eventIds.has(p.eventId)).map((p) => {
      const t = ticketGet?.get(p.id, p.eventId);
      const pass = t && ticketPass ? ticketPass(t) : null;
      const result = { ...p, ticketCode: pass?.code || "", ticketToken: pass?.token || "",
        ticketStatus: t && !t.cancelled && t.expires > now() ? "active" : "revoked",
        checkedIn: !!t?.checked_in_at, ...(t?.checked_in_at ? { checkedInAt: t.checked_in_at, checkedInBy: t.checked_in_by } : {}) };
      if (!managed(u)) {
        const ev = events.find((e) => e.id === p.eventId);
        const fields = u.role === "partner" ? ev?.partnerVisibleFields : ev?.volunteerVisibleFields;
        result.email = fields?.email ? result.email : "";
        result.mobile = fields?.mobile ? result.mobile : "";
        result.linkedin = fields?.linkedin ? result.linkedin : "";
        delete result.ticketToken;
        result.ticketCode = "";
      }
      return result;
    });
    state.users = u.role === "partner" ? [u] : u.role === "volunteer" ?
      allUsers().filter((p) => p.active && p.role !== "partner").map((p) =>
        p.id === u.id ? p : { ...p, email: "", phone: "", assignedEventIds: [] }) : allUsers();
    state.currentUserId = u.id;
    state.messages = u.role === "partner" ? [] : state.messages.filter((m) =>
      ["general", "announcements"].includes(m.channel) || eventIds.has(m.channel) ||
      state.chatGroups.some((g) => g.id === m.channel));
    if (u.role === "partner") state.chatGroups = [];
    state.tasks = state.tasks.filter((t) => managed(u) || t.assignedToId === u.id);
    if (u.role !== "co_lead") {
      state.emailTemplates = [];
      state.emailLogs = [];
      state.emailCredentials = { ...empty.emailCredentials };
    }
    if (u.role !== "admin") state.auditLogs = [];
    state.scanLogs = [];
    if (u.role !== "partner" && tableExists("scans") && hasTickets) {
      const rows = db.prepare(`SELECT s.*,t.code,t.registration FROM scans s
        LEFT JOIN tickets t ON t.ticket=s.ticket ORDER BY s.time DESC LIMIT 500`).all();
      const users = new Map(allUsers().map((p) => [p.id, p.name]));
      state.scanLogs = rows.filter((r) => eventIds.has(r.event) && (managed(u) || r.actor === u.id))
        .map((r, i) => ({ id: "scan_" + r.time + "_" + i, eventId: r.event,
          eventName: events.find((e) => e.id === r.event)?.name || "", ticketCode: r.code || "",
          participantName: state.participants.find((p) => p.id === r.registration && p.eventId === r.event)?.name,
          result: ({ valid: "verified", cancelled: "revoked" })[r.result] || r.result,
          message: r.result, scannedBy: users.get(r.actor) || r.actor, scannedAt: new Date(r.time).toISOString() }));
    }
    return { version: row.write_version, viewVersion: row.version, state };
  }
  function resolveTicketUser(req) {
    const u = current(req);
    if (!u) return null;
    if (managed(u)) return { id: u.id, role: "organizer", events: [] };
    if (u.role !== "volunteer" || !u.canScanQR) return null;
    return { id: u.id, role: "staff", events: workspaceIndex().staffEvents.get(u.id) || [] };
  }

  function change(u, action, input, state) {
    const d = object(input);
    const requireRole = (...allowed) => {
      if (!allowed.includes(u.role)) fail(403, "You do not have permission for this action.");
    };
    const manager = () => requireRole(...managers);
    const find = (list, id) => {
      const result = list.find((item) => item.id === cleanId(id));
      if (!result) fail(404, "Record not found.");
      return result;
    };
    const unique = (list, id) => {
      const result = id ? cleanId(id) : makeId("item");
      if (list.some((item) => item.id === result)) fail(409, "ID already exists.");
      return result;
    };
    const audit = (category, summary) => {
      state.auditLogs.unshift({ id: makeId("aud"), action, category, summary,
        actorName: u.name, actorRole: u.role, createdAt: stamp() });
      state.auditLogs = state.auditLogs.slice(0, 500);
    };
    const policy = (id, enabled) => db.prepare(`INSERT INTO scan_policies(event,enabled) VALUES(?,?)
      ON CONFLICT(event) DO UPDATE SET enabled=excluded.enabled`).run(id, +enabled);
    const hasTickets = tableExists("tickets");
    const cancelTickets = (column, id) => {
      if (hasTickets) db.prepare(`UPDATE tickets SET cancelled=1 WHERE ${column}=?`).run(id);
    };
    const eventFields = (data, old) => {
      const e = old ? { ...old } : { id: unique(state.events, data.id), createdBy: u.name, createdAt: stamp(),
        assignedVolunteerIds: [], volunteerScanEnabled: false,
        volunteerVisibleFields: { email: false, mobile: false, linkedin: true } };
      for (const k of ["name", "venue", "city", "category", "timezone", "description", "notes", "collegeName"])
        if (own(data, k)) e[k] = text(data[k], k === "description" || k === "notes" ? 10000 : 200, k === "name");
      if (own(data, "eventType")) e.eventType = choice(data.eventType, ["backtobase", "college"]);
      if (own(data, "date")) e.date = date(data.date);
      if (own(data, "time")) {
        if (typeof data.time !== "string" || !/^([01]\d|2[0-3]):[0-5]\d$/.test(data.time)) fail(400, "Invalid time.");
        e.time = data.time;
      }
      if (own(data, "capacity")) {
        if (!Number.isSafeInteger(data.capacity) || data.capacity < 1 || data.capacity > 1000000) fail(400, "Invalid capacity.");
        e.capacity = data.capacity;
      }
      if (own(data, "status")) e.status = choice(data.status, statuses);
      if (own(data, "volunteerScanEnabled")) e.volunteerScanEnabled = bool(data.volunteerScanEnabled);
      if (own(data, "assignedVolunteerIds")) {
        e.assignedVolunteerIds = ids(data.assignedVolunteerIds);
        const users = allUsers();
        if (e.assignedVolunteerIds.some((id) => !users.some((a) => a.id === id && a.role === "volunteer" && a.active)))
          fail(400, "Invalid volunteer assignment.");
      }
      for (const k of ["volunteerVisibleFields", "partnerVisibleFields"]) {
        if (own(data, k)) {
          const fields = object(data[k]);
          e[k] = { email: bool(fields.email), mobile: bool(fields.mobile), linkedin: bool(fields.linkedin) };
        }
      }
      if (!e.name || !e.eventType || !e.date || !e.time || !e.timezone || !e.status || !e.capacity)
        fail(400, "Event details are incomplete.");
      try { new Intl.DateTimeFormat("en", { timeZone: e.timezone }); } catch { fail(400, "Invalid timezone."); }
      if (e.status === "live")
        state.events = state.events.map((x) => x.id !== e.id && x.status === "live" ? { ...x, status: "published" } : x);
      return e;
    };
    const addParticipant = (data, eventId) => {
      const p = object(data);
      find(state.events, eventId);
      const id = unique(state.participants, p.id);
      if (!hasTickets) fail(503, "Ticket service unavailable.");
      if (db.prepare("SELECT 1 FROM tickets WHERE registration=?").get(id)) fail(409, "Ticket ID already exists.");
      const contact = p.email ? email(p.email) : "";
      if (contact && state.participants.some((x) => x.eventId === eventId && x.email.toLowerCase() === contact))
        fail(409, "This email is already registered for the event.");
      const row = { id, eventId, name: text(p.name, 200, true), email: contact,
        mobile: text(p.mobile || "", 40), linkedin: text(p.linkedin || "", 500),
        ticketVersion: 1, addedBy: u.name, addedAt: stamp() };
      if (p.teamName) row.teamName = text(p.teamName, 200);
      renewTicket(db, id, eventId, now);
      state.participants.unshift(row);
    };
    switch (action) {
      case "event.create": {
        requireRole("admin");
        const e = eventFields(d, null);
        state.events.unshift(e); policy(e.id, e.volunteerScanEnabled);
        audit("event", "Created event " + e.name + "."); break;
      }
      case "event.update": {
        manager();
        const old = find(state.events, d.id);
        const e = eventFields(object(d.patch), old);
        state.events = state.events.map((x) => x.id === e.id ? e : x);
        if (own(d.patch, "volunteerScanEnabled")) policy(e.id, e.volunteerScanEnabled);
        audit("event", "Updated event " + e.name + "."); break;
      }
      case "event.delete": {
        requireRole("admin"); const e = find(state.events, d.id);
        cancelTickets("event", e.id);
        db.prepare("DELETE FROM scan_policies WHERE event=?").run(e.id);
        state.events = state.events.filter((x) => x.id !== e.id);
        state.participants = state.participants.filter((x) => x.eventId !== e.id);
        state.emailTemplates = state.emailTemplates.filter((x) => x.eventId !== e.id);
        state.messages = state.messages.filter((x) => x.channel !== e.id);
        state.tasks = state.tasks.filter((x) => x.eventId !== e.id);
        audit("event", "Deleted event " + e.name + "."); break;
      }
      case "participant.create": {
        manager(); addParticipant(d, cleanId(d.eventId));
        audit("import", "Added a registration."); break;
      }
      case "participant.create_many": {
        manager(); const eventId = cleanId(d.eventId);
        if (!Array.isArray(d.rows) || !d.rows.length || d.rows.length > 5000) fail(400, "Invalid registration rows.");
        for (const p of d.rows) addParticipant(p, eventId);
        audit("import", "Added " + d.rows.length + " registrations."); break;
      }
      case "participant.delete": {
        manager(); const p = find(state.participants, d.id);
        cancelTickets("registration", p.id);
        state.participants = state.participants.filter((x) => x.id !== p.id);
        audit("attendance", "Removed registration for " + p.name + "."); break;
      }
      case "participant.delete_all": {
        manager(); const e = find(state.events, d.eventId);
        cancelTickets("event", e.id);
        state.participants = state.participants.filter((x) => x.eventId !== e.id);
        audit("attendance", "Removed registrations for " + e.name + "."); break;
      }
      case "participant.ticket": {
        manager(); const p = find(state.participants, d.id);
        if (!hasTickets || !db.prepare("SELECT 1 FROM tickets WHERE registration=? AND event=?").get(p.id, p.eventId))
          fail(404, "Ticket not found.");
        const operation = choice(d.operation, ["revoke", "reissue"]);
        if (operation === "revoke")
          db.prepare("UPDATE tickets SET cancelled=1 WHERE registration=? AND event=?").run(p.id, p.eventId);
        else {
          renewTicket(db, p.id, p.eventId, now);
          p.ticketVersion = (p.ticketVersion || 1) + 1;
          delete p.emailedAt;
        }
        audit("ticket", (operation === "revoke" ? "Revoked" : "Reissued") + " ticket for " + p.name + "."); break;
      }
      case "user.create": {
        requireRole("admin"); const p = profile(d, null, stamp());
        if (readUser.get(p.id)) fail(409, "User ID already exists.");
        if (allUsers().some((a) => a.username.toLowerCase() === p.username.toLowerCase() || a.email === p.email))
          fail(409, "Username or email already exists.");
        saveUser(p, hashPassword(d.password));
        audit("user", "Created account " + p.name + "."); break;
      }
      case "user.update": {
        requireRole("admin"); const row = readUser.get(cleanId(d.id));
        if (!row) fail(404, "User not found.");
        const patch = object(d.patch), old = JSON.parse(row.profile), p = profile(patch, old, stamp());
        if (p.id !== old.id) fail(400, "User ID cannot change.");
        if (p.id === u.id && (p.role !== "admin" || !p.active)) fail(400, "You cannot deactivate or demote your own account.");
        if (allUsers().some((a) => a.id !== p.id &&
          (a.username.toLowerCase() === p.username.toLowerCase() || a.email === p.email)))
          fail(409, "Username or email already exists.");
        const passwordHash = patch.password ? hashPassword(patch.password) : row.password_hash;
        saveUser(p, passwordHash);
        if (patch.password || !p.active || p.role !== old.role || p.canScanQR !== old.canScanQR ||
            JSON.stringify(p.assignedEventIds) !== JSON.stringify(old.assignedEventIds))
          db.prepare("DELETE FROM workspace_sessions WHERE user_id=?").run(p.id);
        audit("user", "Updated account " + p.name + "."); break;
      }
      case "user.delete": {
        requireRole("admin"); const id = cleanId(d.id), row = readUser.get(id);
        if (!row) fail(404, "User not found.");
        if (id === u.id) fail(400, "You cannot delete your own account.");
        db.prepare("DELETE FROM workspace_sessions WHERE user_id=?").run(id);
        db.prepare("DELETE FROM workspace_users WHERE id=?").run(id);
        state.events = state.events.map((e) => ({ ...e, assignedVolunteerIds: e.assignedVolunteerIds.filter((v) => v !== id) }));
        audit("user", "Deleted account " + JSON.parse(row.profile).name + "."); break;
      }
      case "message.create": {
        requireRole(...managers, "volunteer");
        const channel = cleanId(d.channel);
        if (!["general", "announcements"].includes(channel) &&
            !state.events.some((e) => e.id === channel && (managed(u) || assigned(u, e))) &&
            !state.chatGroups.some((g) => g.id === channel)) fail(403, "Channel unavailable.");
        if (channel === "announcements") manager();
        state.messages.push({ id: unique(state.messages, d.id), channel, senderId: u.id, senderName: u.name,
          senderRole: u.role, text: text(d.text, 5000, true),
          pinned: managed(u) && d.pinned === true, createdAt: stamp() }); break;
      }
      case "message.pin": {
        manager(); const m = find(state.messages, d.id); m.pinned = !m.pinned; break;
      }
      case "message.delete": {
        requireRole("admin"); find(state.messages, d.id);
        state.messages = state.messages.filter((m) => m.id !== d.id); break;
      }
      case "group.create": {
        requireRole("admin"); state.chatGroups.push({ id: unique(state.chatGroups, d.id), name: text(d.name, 120, true),
          description: text(d.description || "Team group channel", 500), createdBy: u.name, createdAt: stamp() });
        audit("event", "Created chat group."); break;
      }
      case "group.delete": {
        requireRole("admin"); find(state.chatGroups, d.id);
        state.chatGroups = state.chatGroups.filter((g) => g.id !== d.id);
        state.messages = state.messages.filter((m) => m.channel !== d.id);
        audit("event", "Removed chat group."); break;
      }
      case "task.create": {
        manager(); const assignee = find(allUsers(), d.assignedToId);
        if (!assignee.active || assignee.role === "partner") fail(400, "Assignee is unavailable.");
        if (d.eventId) find(state.events, d.eventId);
        state.tasks.unshift({ id: unique(state.tasks, d.id), title: text(d.title, 200, true),
          description: text(d.description || "", 5000), ...(d.eventId ? { eventId: d.eventId } : {}),
          assignedToId: assignee.id, assignedToName: assignee.name, assignedById: u.id,
          assignedByName: u.name, assignedByRole: u.role, deadline: date(d.deadline),
          priority: choice(d.priority, ["low", "medium", "high"]), status: "pending", createdAt: stamp() });
        audit("event", "Assigned task."); break;
      }
      case "task.status": {
        const t = find(state.tasks, d.id);
        if (u.role === "partner") fail(403, "Task unavailable.");
        if (!managed(u) && t.assignedToId !== u.id) fail(403, "Task unavailable.");
        t.status = choice(d.status, ["pending", "in_progress", "completed"]);
        if (t.status === "completed") t.completedAt = stamp(); else delete t.completedAt;
        audit("event", "Updated task status."); break;
      }
      case "task.delete": {
        manager(); find(state.tasks, d.id);
        state.tasks = state.tasks.filter((t) => t.id !== d.id);
        audit("event", "Deleted task."); break;
      }
      case "template.save": {
        requireRole("co_lead");
        if (d.eventId !== "general") find(state.events, d.eventId);
        const existing = d.id && state.emailTemplates.find((t) => t.id === d.id);
        const id = existing ? existing.id : unique(state.emailTemplates, d.id);
        const t = { id, eventId: d.eventId, name: text(d.name, 200, true),
          subject: text(d.subject, 500, true), htmlBody: text(d.htmlBody, 500000, true),
          updatedAt: stamp(), updatedBy: u.name };
        state.emailTemplates = [t, ...state.emailTemplates.filter((x) => x.id !== id)];
        audit("email", "Saved email template " + t.name + "."); break;
      }
      case "template.delete": {
        requireRole("co_lead"); find(state.emailTemplates, d.id);
        state.emailTemplates = state.emailTemplates.filter((x) => x.id !== d.id);
        audit("email", "Deleted email template."); break;
      }
      case "email.settings": {
        requireRole("co_lead");
        if (d.clientSecret) fail(400, "Email secrets must be configured on the server.");
        state.emailCredentials = { provider: choice(d.provider, ["gmail_oauth", "outlook_oauth", "custom_smtp"]),
          clientId: text(d.clientId || "", 500), clientSecret: "", senderEmail: d.senderEmail ? email(d.senderEmail) : "",
          senderName: text(d.senderName || "", 200), connected: false };
        audit("email", "Updated email settings."); break;
      }
      case "email.log": {
        requireRole("co_lead");
        const tpl = find(state.emailTemplates, d.templateId);
        const ev = d.eventId === "general" ? null : find(state.events, d.eventId);
        const successful = ids(d.successfulIds, 5000);
        if (!Number.isSafeInteger(d.attemptedCount) || d.attemptedCount < successful.length || d.attemptedCount > 1000000)
          fail(400, "Invalid recipient count.");
        const time = stamp();
        state.emailLogs.unshift({ id: unique(state.emailLogs, d.id), eventId: d.eventId,
          eventName: ev?.name || text(d.eventNameOverride || "Generalised Broadcast", 200),
          templateId: tpl.id, templateName: tpl.name, recipientCount: successful.length, sentBy: u.name,
          sentAt: time, audience: choice(d.audience, ["all", "pending", "unemailed", "all_attendees", "team", "everyone"]),
          status: successful.length === d.attemptedCount ? "completed" : "partial" });
        const delivered = new Set(successful);
        if (ev) for (const p of state.participants)
          if (p.eventId === ev.id && delivered.has(p.id)) p.emailedAt = time;
        audit("email", "Recorded email dispatch."); break;
      }
      case "audit.record": {
        manager();
        if (d.category !== "export" || d.action !== "attendees.export_csv") fail(403, "Audit action unavailable.");
        audit("export", "Exported attendee profiles to CSV."); break;
      }
      default: fail(400, "Unknown action.");
    }
  }

  const attempts = new Map();
  function rateLogin(req) {
    const ip = req.socket.remoteAddress || "unknown", time = now();
    for (const [key, entry] of attempts) if (entry.until <= time) attempts.delete(key);
    if (attempts.size >= 10000 && !attempts.has(ip)) fail(429, "Try again later.");
    const entry = attempts.get(ip) || { count: 0, until: time + 300000 };
    if (++entry.count > 20) fail(429, "Try again later.");
    attempts.set(ip, entry);
  }
  async function readBody(req) {
    if (!(req.headers["content-type"] || "").toLowerCase().startsWith("application/json"))
      fail(415, "JSON is required.");
    const chunks = []; let length = 0;
    for await (const chunk of req) {
      length += chunk.length;
      if (length > 2000000) fail(413, "Request is too large.");
      chunks.push(chunk);
    }
    try { return object(JSON.parse(Buffer.concat(chunks).toString("utf8"))); }
    catch (e) { if (e instanceof HttpError) throw e; fail(400, "Invalid JSON."); }
  }
  function cookie(value, maxAge) {
    return "arena_session=" + value + "; Path=/api; HttpOnly; SameSite=Strict; Max-Age=" + maxAge +
      (secureCookie ? "; Secure" : "");
  }
  function send(res, status, payload, extra = {}) {
    res.writeHead(status, { "Content-Type": "application/json", "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff", ...extra });
    res.end(JSON.stringify(payload));
  }
  async function handler(req, res) {
    const path = (req.url || "").split("?")[0];
    if (!path.startsWith("/api/workspace/")) return false;
    try {
      if (req.method === "POST" && req.headers.origin !== origin)
        fail(403, "Request origin is not allowed.");
      if (path === "/api/workspace/login" && req.method === "POST") {
        rateLogin(req);
        const body = await readBody(req);
        const identifier = text(body.username, 254, true).toLowerCase();
        const row = db.prepare("SELECT * FROM workspace_users WHERE username=? COLLATE NOCASE OR email=? COLLATE NOCASE")
          .get(identifier, identifier);
        const valid = verifyPassword(body.password, row?.password_hash);
        let u = row && JSON.parse(row.profile);
        if (!valid || !u?.active) fail(401, "Invalid username or password.");
        const token = randomBytes(32).toString("base64url"), lifetime = 12 * 60 * 60;
        const previous = cookieToken(req);
        db.exec("BEGIN IMMEDIATE");
        try {
          const latest = readUser.get(u.id);
          if (!latest || latest.password_hash !== row.password_hash || !JSON.parse(latest.profile).active)
            fail(401, "Invalid username or password.");
          u = JSON.parse(latest.profile);
          db.prepare("DELETE FROM workspace_sessions WHERE expires<=? OR token_hash=?").run(now(), hash(previous));
          db.prepare("INSERT INTO workspace_sessions VALUES(?,?,?)").run(hash(token), u.id, now() + lifetime * 1000);
          db.exec("COMMIT");
        } catch (e) { if (db.isTransaction) db.exec("ROLLBACK"); throw e; }
        attempts.delete(req.socket.remoteAddress || "unknown");
        send(res, 200, { user: u, ...view(u) }, { "Set-Cookie": cookie(token, lifetime) });
      } else if (path === "/api/workspace/logout" && req.method === "POST") {
        const token = cookieToken(req);
        if (token) db.prepare("DELETE FROM workspace_sessions WHERE token_hash=?").run(hash(token));
        send(res, 200, { ok: true }, { "Set-Cookie": cookie("", 0) });
      } else {
        let u = current(req);
        if (!u) fail(401, "Sign in required.");
        if (path === "/api/workspace/session" && req.method === "GET")
          send(res, 200, { user: u, ...view(u) });
        else if (path === "/api/workspace/state" && req.method === "GET") {
          const since = new URL(req.url, origin).searchParams.get("since");
          const row = db.prepare(`SELECT w.version AS view_version,r.revision AS write_version FROM workspace w
            JOIN workspace_data_revision r ON r.id=w.id WHERE w.id=1`).get();
          send(res, 200, since === String(row.view_version)
            ? { version: row.write_version, viewVersion: row.view_version } : view(u));
        }
        else if (path === "/api/workspace/mutations" && req.method === "POST") {
          const body = await readBody(req);
          if (!Number.isSafeInteger(body.version) || body.version < 0 || typeof body.action !== "string")
            fail(400, "Version and action are required.");
          db.exec("BEGIN IMMEDIATE");
          try {
            u = current(req);
            if (!u) fail(401, "Sign in required.");
            const row = stateRow();
            if (row.write_version !== body.version) fail(409, "Workspace changed. Reload and try again.");
            const state = JSON.parse(row.data);
            change(u, body.action, body.data, state);
            // The immediate transaction already checked the version. Policy triggers may
            // advance it while applying this change.
            db.prepare("UPDATE workspace SET version=version+1,data=? WHERE id=1")
              .run(JSON.stringify(state));
            db.exec("COMMIT");
          } catch (e) { if (db.isTransaction) db.exec("ROLLBACK"); throw e; }
          send(res, 200, view(u));
        } else fail(404, "Endpoint not found.");
      }
    } catch (e) {
      if (!res.headersSent) send(res, e instanceof HttpError ? e.status : 500,
        { error: e instanceof HttpError ? e.message : "Workspace unavailable." });
    }
    return true;
  }
  function enableTicketSync() {
    if (!tableExists("tickets")) throw Error("Initialize the ticket store first.");
    db.exec(`CREATE TRIGGER IF NOT EXISTS ticket_checkin_workspace_version
      AFTER UPDATE OF checked_in_at,checked_in_by ON tickets
      WHEN OLD.checked_in_at IS NOT NEW.checked_in_at OR OLD.checked_in_by IS NOT NEW.checked_in_by
      BEGIN UPDATE workspace SET version=version+1 WHERE id=1; END;
      CREATE TRIGGER IF NOT EXISTS scan_insert_workspace_version AFTER INSERT ON scans
      BEGIN UPDATE workspace SET version=version+1 WHERE id=1; END;
      CREATE TRIGGER IF NOT EXISTS scan_policy_insert_workspace_version AFTER INSERT ON scan_policies
      BEGIN UPDATE workspace SET version=version+1 WHERE id=1; END;
      CREATE TRIGGER IF NOT EXISTS scan_policy_update_workspace_version AFTER UPDATE ON scan_policies
      WHEN OLD.enabled IS NOT NEW.enabled
      BEGIN UPDATE workspace SET version=version+1 WHERE id=1; END;
      CREATE TRIGGER IF NOT EXISTS scan_policy_delete_workspace_version AFTER DELETE ON scan_policies
      BEGIN UPDATE workspace SET version=version+1 WHERE id=1; END;`);
  }
  function isRegistered(registration, event) {
    return workspaceIndex().registrations.get(registration) === event;
  }
  return { handler, getUser: current, resolveTicketUser, isRegistered, enableTicketSync, close: () => db.close() };
}
