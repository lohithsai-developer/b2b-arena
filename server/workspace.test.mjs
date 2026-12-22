import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { createWorkspaceServer } from "./workspace-server.mjs";
import { createWorkspaceStore, hashPassword } from "./workspace.mjs";

const password = "correct horse battery staple";
const passwordHash = hashPassword(password);
const origin = "http://localhost:5173";
const accounts = [
  { id: "admin", name: "Admin", username: "admin", email: "admin@example.com", role: "admin" },
  { id: "lead", name: "Lead", username: "lead", email: "lead@example.com", role: "co_lead" },
  { id: "staff", name: "Staff", username: "staff", email: "staff@example.com", role: "volunteer", canScanQR: true },
  { id: "partner", name: "Partner", username: "partner", email: "partner@example.com",
    role: "partner", assignedEventIds: ["e1"] },
].map((u) => ({ ...u, passwordHash }));
const event = { id: "e1", name: "Launch", eventType: "backtobase", date: "2030-01-02",
  time: "10:00", timezone: "Asia/Kolkata", venue: "Hall", city: "Hyderabad",
  category: "Meetup", capacity: 100, description: "", notes: "Internal operations", status: "live",
  volunteerScanEnabled: true, assignedVolunteerIds: ["staff"],
  volunteerVisibleFields: { email: false, mobile: false, linkedin: true },
  partnerVisibleFields: { email: false, mobile: false, linkedin: false } };

async function fixture(t, opts = {}) {
  const dir = mkdtempSync(join(tmpdir(), "arena-workspace-"));
  const file = join(dir, "workspace.sqlite");
  const config = { file, accounts, origin, secureCookie: false, secret: "s".repeat(48), ...opts };
  let server = createWorkspaceServer(config);
  await new Promise((done) => server.listen(0, "127.0.0.1", done));
  let base = "http://127.0.0.1:" + server.address().port;
  t.after(async () => {
    await new Promise((done) => server.close(done));
    rmSync(dir, { recursive: true, force: true });
  });
  async function call(path, { body, cookie, requestOrigin = origin } = {}) {
    const response = await fetch(base + "/api/" + path, {
      method: body === undefined ? "GET" : "POST",
      headers: { ...(body === undefined ? {} : { "Content-Type": "application/json", Origin: requestOrigin }),
        ...(cookie ? { Cookie: cookie } : {}) },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    return { status: response.status, cookie: response.headers.get("set-cookie"),
      data: await response.json() };
  }
  async function login(username) {
    const result = await call("workspace/login", { body: { username, password } });
    assert.equal(result.status, 200);
    return result.cookie.split(";")[0];
  }
  async function mutate(cookie, version, action, data) {
    return call("workspace/mutations", { cookie, body: { version, action, data } });
  }
  async function restart() {
    await new Promise((done) => server.close(done));
    server = createWorkspaceServer({ ...config, accounts: [] });
    await new Promise((done) => server.listen(0, "127.0.0.1", done));
    base = "http://127.0.0.1:" + server.address().port;
  }
  return { call, login, mutate, restart, file };
}

test("sessions, origin checks, permissions, password hashing and persistence", async (t) => {
  const f = await fixture(t);
  assert.equal((await f.call("workspace/state")).status, 401);
  assert.equal((await f.call("workspace/login", { body: { username: "admin", password: "wrong" } })).status, 401);
  assert.equal((await f.call("workspace/login", {
    body: { username: "admin", password }, requestOrigin: "https://evil.example",
  })).status, 403);
  const logged = await f.call("workspace/login", { body: { username: "ADMIN", password } });
  assert.equal(logged.status, 200);
  assert.match(logged.cookie, /HttpOnly; SameSite=Strict/);
  assert.equal(JSON.stringify(logged.data).includes(passwordHash), false);
  assert.equal("password" in logged.data.user, false);
  const admin = logged.cookie.split(";")[0], staff = await f.login("staff");
  assert.equal((await f.mutate(staff, 0, "event.create", event)).status, 403);
  const lead = await f.login("lead");
  assert.equal((await f.mutate(lead, 0, "event.create", event)).status, 403);
  assert.equal((await f.mutate(lead, 0, "group.create", { name: "Private" })).status, 403);
  assert.equal((await f.mutate(admin, 0, "user.update", { id: "admin", patch: { active: false } })).status, 400);
  const created = await f.mutate(admin, 0, "user.create", { id: "new", name: "New",
    username: "new", email: "new@example.com", role: "team_lead", password });
  assert.equal(created.status, 200);
  assert.equal(JSON.stringify(created.data).includes(passwordHash), false);
  const db = new DatabaseSync(f.file);
  const stored = db.prepare("SELECT password_hash FROM workspace_users WHERE id='new'").get().password_hash;
  assert.match(stored, /^scrypt:/);
  assert.notEqual(stored, password);
  db.close();
  const newer = await f.login("new");
  const changed = await f.mutate(admin, created.data.version, "user.update",
    { id: "new", patch: { password: "another sufficiently long password" } });
  assert.equal(changed.status, 200);
  assert.equal((await f.call("workspace/session", { cookie: newer })).status, 401);
  await f.restart();
  assert.equal((await f.call("workspace/session", { cookie: admin })).status, 200);
  assert.equal((await f.call("workspace/logout", { cookie: admin, body: {} })).status, 200);
  assert.equal((await f.call("workspace/session", { cookie: admin })).status, 401);
});

test("event policy, registration, scoped scans and concurrent edits share authoritative state", async (t) => {
  const f = await fixture(t);
  const admin = await f.login("admin"), staff = await f.login("staff"), partner = await f.login("partner");
  const created = await f.mutate(admin, 0, "event.create", event);
  assert.equal(created.status, 200);
  const version = created.data.version;
  const other = await f.mutate(admin, version, "event.create", {
    ...event, id: "e2", name: "Second", assignedVolunteerIds: [],
  });
  assert.equal(other.status, 200);
  assert.equal(other.data.state.events.find((e) => e.id === "e1").status, "published");
  assert.equal((await f.mutate(admin, version, "event.update", { id: "e1", patch: { name: "Stale" } })).status, 409);
  assert.equal((await f.call("tickets/issue", { cookie: admin, body: { event: "e1", ids: ["orphan"] } })).status, 403);
  const registration = await f.mutate(admin, other.data.version, "participant.create", {
    id: "reg1", eventId: "e1", name: "Attendee", email: "a@example.com",
    checkedIn: true, ticketToken: "fake",
  });
  assert.equal(registration.status, 200);
  const pass = { token: registration.data.state.participants[0].ticketToken };
  assert.equal(registration.data.state.participants[0].checkedIn, false);
  assert.ok(pass.token);
  const partnerView = await f.call("workspace/state", { cookie: partner });
  assert.equal(partnerView.data.state.events.length, 1);
  assert.equal(partnerView.data.state.events[0].notes, undefined);
  assert.deepEqual(partnerView.data.state.events[0].assignedVolunteerIds, []);
  assert.equal(partnerView.data.state.participants[0].email, "");
  assert.equal(partnerView.data.state.participants[0].ticketToken, undefined);
  assert.equal(partnerView.data.state.participants[0].ticketCode, "");
  const staffView = await f.call("workspace/state", { cookie: staff });
  assert.equal(staffView.data.state.events[0].notes, undefined);
  assert.deepEqual(staffView.data.state.events[0].assignedVolunteerIds, ["staff"]);
  assert.equal((await f.call("tickets/verify", { cookie: staff, body: { event: "e2", token: pass.token } })).status, 403);
  const scan = await f.call("tickets/verify", { cookie: staff, body: { event: "e1", token: pass.token } });
  assert.equal(scan.data.result, "valid");
  assert.equal(scan.data.checkedInBy, "staff");
  const duplicate = await f.call("tickets/verify", { cookie: staff, body: { event: "e1", token: pass.token } });
  assert.equal(duplicate.data.result, "duplicate");
  assert.equal(duplicate.data.checkedInAt, scan.data.checkedInAt);
  const afterScan = await f.call("workspace/state", { cookie: admin });
  assert.equal(afterScan.data.version, registration.data.version);
  assert.ok(afterScan.data.viewVersion > registration.data.viewVersion);
  assert.equal(afterScan.data.state.participants[0].checkedIn, true);
  assert.equal(afterScan.data.state.participants[0].checkedInBy, "staff");
  const policy = await f.mutate(admin, afterScan.data.version, "event.update", { id: "e1", patch: { volunteerScanEnabled: false } });
  assert.equal(policy.status, 200);
  const disabled = await f.call("workspace/state", { cookie: admin });
  assert.ok(disabled.data.version > afterScan.data.version);
  assert.equal(disabled.data.state.events.find((e) => e.id === "e1").volunteerScanEnabled, false);
  assert.equal((await f.call("tickets/verify", { cookie: staff, body: { event: "e1", token: pass.token } })).data.result, "scan_disabled");
  const simultaneous = await Promise.all(["One", "Two"].map((name) =>
    f.mutate(admin, disabled.data.version, "event.update", { id: "e1", patch: { name } })));
  assert.deepEqual(simultaneous.map((r) => r.status).sort(), [200, 409]);
});

test("email relay is restricted to the co-lead session and rejects secrets in workspace state", async (t) => {
  const emailKey = "e".repeat(48);
  const f = await fixture(t, { emailKey, emailRelay: (req, res) => {
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ authorized: req.headers.authorization === "Bearer " + emailKey }));
  } });
  const admin = await f.login("admin"), lead = await f.login("lead");
  assert.equal((await f.call("oauth/status", { cookie: admin })).status, 403);
  assert.equal((await f.call("oauth/status", { cookie: lead })).data.authorized, true);
  assert.equal((await f.mutate(lead, 0, "email.settings", {
    provider: "gmail_oauth", senderName: "Lead", clientSecret: "private",
  })).status, 400);
  assert.equal((await f.mutate(lead, 0, "audit.record", {
    category: "user", action: "user.delete",
  })).status, 403);
});

test("ticket lifecycle changes are atomic and scanning does not invalidate edits", async (t) => {
  const f = await fixture(t);
  const admin = await f.login("admin"), staff = await f.login("staff");
  const created = await f.mutate(admin, 0, "event.create", event);
  const registration = await f.mutate(admin, created.data.version, "participant.create", {
    id: "reg1", eventId: "e1", name: "Attendee", email: "a@example.com",
  });
  assert.equal(registration.status, 200);
  const token = registration.data.state.participants[0].ticketToken;
  const version = registration.data.version;
  const unchanged = await f.call("workspace/state?since=" + registration.data.viewVersion, { cookie: admin });
  assert.deepEqual(unchanged.data, { version, viewVersion: registration.data.viewVersion });
  assert.equal((await f.call("workspace/state?since=" + registration.data.viewVersion)).status, 401);
  const scan = await f.call("tickets/verify", { cookie: staff, body: { event: "e1", token } });
  assert.equal(scan.data.result, "valid");
  const changed = await f.call("workspace/state?since=" + registration.data.viewVersion, { cookie: admin });
  assert.equal(changed.data.version, version);
  assert.ok(changed.data.viewVersion > registration.data.viewVersion);
  assert.ok(changed.data.state);
  const edit = await f.mutate(admin, version, "event.update", { id: "e1", patch: { name: "Updated" } });
  assert.equal(edit.status, 200);
  const stale = await f.mutate(admin, version, "participant.ticket", { id: "reg1", operation: "revoke" });
  assert.equal(stale.status, 409);
  assert.equal((await f.call("tickets/verify", { cookie: staff, body: { event: "e1", token } })).data.result, "duplicate");
  const revoked = await f.mutate(admin, edit.data.version, "participant.ticket", { id: "reg1", operation: "revoke" });
  assert.equal(revoked.status, 200);
  assert.equal((await f.call("tickets/verify", { cookie: staff, body: { event: "e1", token } })).data.result, "cancelled");
  const renewed = await f.mutate(admin, revoked.data.version, "participant.ticket", { id: "reg1", operation: "reissue" });
  assert.equal(renewed.status, 200);
  const next = renewed.data.state.participants[0];
  assert.notEqual(next.ticketToken, token);
  assert.equal(next.checkedIn, true);
  assert.equal((await f.call("tickets/verify", { cookie: staff, body: { event: "e1", token } })).data.result, "cancelled");
  assert.equal((await f.call("tickets/verify", { cookie: staff, body: { event: "e1", token: next.ticketToken } })).data.result, "duplicate");
  const badBatch = await f.mutate(admin, renewed.data.version, "participant.create_many", { eventId: "e1", rows: [
    { id: "batch1", name: "First", email: "first@example.com" },
    { id: "batch2", name: "Second", email: "a@example.com" },
  ] });
  assert.equal(badBatch.status, 409);
  const db = new DatabaseSync(f.file);
  assert.equal(db.prepare("SELECT count(*) n FROM tickets WHERE registration IN ('batch1','batch2')").get().n, 0);
  db.close();
  const staleDelete = await f.mutate(admin, edit.data.version, "participant.delete", { id: "reg1" });
  assert.equal(staleDelete.status, 409);
  const deleted = await f.mutate(admin, renewed.data.version, "participant.delete", { id: "reg1" });
  assert.equal(deleted.status, 200);
});

test("scan authorization index follows changes made by another database connection", async (t) => {
  const f = await fixture(t);
  const admin = await f.login("admin"), staff = await f.login("staff");
  const other = createWorkspaceStore({ file: f.file, origin, secureCookie: false });
  try {
    const req = { headers: { cookie: staff } };
    const created = await f.mutate(admin, 0, "event.create", event);
    assert.deepEqual(other.resolveTicketUser(req).events, ["e1"]);
    const registered = await f.mutate(admin, created.data.version, "participant.create", {
      id: "reg1", eventId: "e1", name: "Attendee", email: "a@example.com",
    });
    assert.equal(other.isRegistered("reg1", "e1"), true);
    const draft = await f.mutate(admin, registered.data.version, "event.update", { id: "e1", patch: { status: "draft" } });
    assert.deepEqual(other.resolveTicketUser(req).events, []);
    const deleted = await f.mutate(admin, draft.data.version, "participant.delete", { id: "reg1" });
    assert.equal(deleted.status, 200);
    assert.equal(other.isRegistered("reg1", "e1"), false);
  } finally { other.close(); }
});
