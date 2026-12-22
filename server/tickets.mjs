import { createServer } from "node:http";
import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const digest = (value) => createHash("sha256").update(value).digest();
const id = () => randomBytes(16).toString("hex");
const eventKey = (event) => digest(event).toString("hex").slice(0, 32);
const clean = (value) => typeof value === "string" && /^[\w-]{1,120}$/.test(value);
const sign = (secret, body) => createHmac("sha256", secret).update(body).digest("base64url");
class TicketConflict extends Error {}

export function createTicketPass(secret) {
  return (row) => {
    const body = [row.ticket, eventKey(row.event), row.expires].join(".");
    return { token: body + "." + sign(secret, body), code: row.code };
  };
}

// Call inside a write transaction so the ticket and workspace change together.
export function renewTicket(db, registration, event, now = Date.now) {
  if (!clean(registration) || !clean(event)) throw Error("Invalid ticket scope.");
  const get = db.prepare("SELECT * FROM tickets WHERE registration=?");
  const old = get.get(registration);
  if (old && old.event !== event) throw new TicketConflict("Registration belongs to another event.");
  db.prepare(`INSERT INTO tickets(registration,event,ticket,code,expires) VALUES(?,?,?,?,?)
    ON CONFLICT(registration) DO UPDATE SET ticket=excluded.ticket,code=excluded.code,
    expires=excluded.expires,cancelled=0`).run(
    registration, event, id(), randomBytes(16).toString("hex").toUpperCase(), now() + 90 * 86400000,
  );
  return get.get(registration);
}

export function ticketServer({ secret, accounts = [], resolveUser, isRegistered, workspaceManaged = false, file, now = Date.now, limit = 120 }) {
  if (
    !secret ||
    secret.length < 32 ||
    !Array.isArray(accounts) ||
    (!resolveUser && !accounts.length) ||
    new Set(accounts.map((a) => a.id)).size !== accounts.length ||
    new Set(accounts.map((a) => a.key)).size !== accounts.length ||
    accounts.some(
      (a) =>
        a.role !== "organizer" &&
        !(a.role === "staff" && Array.isArray(a.events) && a.events.every(clean)),
    ) ||
    accounts.some(
      (a) => !clean(a.id) || typeof a.key !== "string" || a.key.length < 32 || a.key === secret,
    )
  )
    throw Error(
      "Configure TICKET_SECRET and STAFF_ACCOUNTS with independent keys (32+ characters).",
    );
  const db = new DatabaseSync(file);
  db.exec(`PRAGMA busy_timeout=5000;
    CREATE TABLE IF NOT EXISTS tickets (
      registration TEXT PRIMARY KEY, event TEXT NOT NULL, ticket TEXT UNIQUE, code TEXT UNIQUE,
      expires INTEGER, cancelled INTEGER DEFAULT 0, checked_in_at TEXT, checked_in_by TEXT);
    CREATE TABLE IF NOT EXISTS scans (
      time INTEGER, actor TEXT, event TEXT, ticket TEXT, result TEXT);
    CREATE TABLE IF NOT EXISTS scan_policies (
      event TEXT PRIMARY KEY, enabled INTEGER NOT NULL CHECK(enabled IN (0,1)));
    DROP INDEX IF EXISTS scan_window;
    CREATE INDEX IF NOT EXISTS scan_count_window ON scans(actor,time) WHERE result!='rate_limited';`);
  const get = db.prepare("SELECT * FROM tickets WHERE registration=?");
  const scanCount = db.prepare("SELECT count(*) n FROM scans WHERE actor=? AND time>? AND result!='rate_limited'");
  const logScan = db.prepare("INSERT INTO scans VALUES(?,?,?,?,?)");
  const scanPolicy = db.prepare("SELECT enabled FROM scan_policies WHERE event=?");
  const setScanPolicy = db.prepare(`INSERT INTO scan_policies(event,enabled) VALUES(?,?)
    ON CONFLICT(event) DO UPDATE SET enabled=excluded.enabled`);
  const pass = createTicketPass(secret);
  function verify(event, input, actor) {
    if (typeof input !== "string") return { result: "invalid" };
    let token = input.trim();
    if (/^(?:[a-f0-9]{16}|[a-f0-9]{32})$/i.test(token)) {
      const row = db.prepare("SELECT * FROM tickets WHERE code=?").get(token.toUpperCase());
      if (!row) return { result: "invalid" };
      token = pass(row).token;
    }
    const [ticket, scope, expiry, mac, ...extra] = token.split(".");
    if (
      extra.length ||
      !mac ||
      mac.length !== 43 ||
      !/^[\w-]+$/.test(mac) ||
      !timingSafeEqual(Buffer.from(mac), Buffer.from(sign(secret, [ticket, scope, expiry].join("."))))
    )
      return { result: "invalid" };
    if (scope !== eventKey(event)) return { result: "wrong_event", ticket };
    const row = db.prepare("SELECT * FROM tickets WHERE ticket=? AND event=?").get(ticket, event);
    if (!row || row.cancelled) return { result: "cancelled", ticket };
    if (isRegistered && !isRegistered(row.registration, event)) return { result: "invalid" };
    if (row.expires <= now() || String(row.expires) !== expiry)
      return { result: "expired", ticket };
    const changed = db
      .prepare(`UPDATE tickets SET checked_in_at=?,checked_in_by=?
      WHERE ticket=? AND event=? AND cancelled=0 AND checked_in_at IS NULL AND expires>?`)
      .run(new Date(now()).toISOString(), actor, ticket, event, now()).changes;
    const saved = get.get(row.registration);
    if (!saved.checked_in_at) return { result: "expired", ticket };
    return {
      result: changed ? "valid" : "duplicate",
      ticket,
      registration: row.registration,
      checkedInAt: saved.checked_in_at,
      checkedInBy: saved.checked_in_by,
    };
  }
  function manage(action, event, ids) {
    return ids.map((reg) => {
      const old = get.get(reg);
      if (old && old.event !== event) throw new TicketConflict("Registration belongs to another event.");
      if (action === "cancel") {
        db.prepare("UPDATE tickets SET cancelled=1 WHERE registration=?").run(reg);
        return null;
      }
      if (old && action === "issue") {
        if (old.cancelled || old.expires <= now())
          throw new TicketConflict("Ticket cancelled or expired. Reissue the pass.");
        return pass(old);
      }
      return pass(renewTicket(db, reg, event, now));
    });
  }
  const server = createServer(async (req, res) => {
    const action = /^\/api\/tickets\/(verify|issue|cancel|reissue|scan-policy)$/.exec((req.url || "").split("?")[0])?.[1];
    const scan = action === "verify";
    const anonymous = "anonymous:" + createHmac("sha256", secret)
      .update(req.socket.remoteAddress || "unknown").digest("hex").slice(0, 32);
    let actor = anonymous;
    let event = "";
    const rateLimited = () => scan && scanCount.get(actor, now() - 60000).n >= limit;
    function respond(status, data) {
      if (scan)
        logScan.run(
          now(),
          actor,
          event,
          data.ticket || null,
          data.result,
        );
      if (db.isTransaction) db.exec("COMMIT");
      res.writeHead(status, { "Content-Type": "application/json", "Cache-Control": "no-store" });
      res.end(JSON.stringify(data));
    }
    try {
      let user = resolveUser
        ? await resolveUser(req)
        : accounts.find((a) => timingSafeEqual(digest(req.headers.authorization || ""), digest("Bearer " + a.key)));
      actor = user?.id || anonymous;
      if (rateLimited()) return respond(429, { result: "rate_limited" });
      if (!user) return respond(401, { result: "unauthorized" });
      if (req.method !== "POST" || !action)
        return respond(400, { result: "invalid" });
      let raw = "";
      for await (const chunk of req) {
        raw += chunk;
        if (raw.length > (scan ? 2048 : 1000000)) return respond(413, { result: "invalid" });
      }
      const body = JSON.parse(raw) || {};
      if (!clean(body.event)) return respond(400, { result: "invalid" });
      event = body.event;
      db.exec("BEGIN IMMEDIATE");
      if (resolveUser) {
        // Resolve again under the write lock so permission changes cannot race a scan.
        user = resolveUser(req);
        if (user && typeof user.then === "function") user = await user;
        if (!user) return respond(401, { result: "unauthorized" });
        actor = user.id;
      }
      if (
        user.role !== "organizer" &&
        !((scan || (action === "scan-policy" && body.enabled === undefined)) &&
          user.role === "staff" && user.events?.includes(event))
      )
        return respond(403, { result: "forbidden" });
      // Workspace mutations own ticket and policy writes so they remain atomic
      // with registration and event changes.
      if (workspaceManaged && !scan && !(action === "scan-policy" && body.enabled === undefined))
        return respond(403, { result: "forbidden" });
      if (!scan && action !== "scan-policy" &&
          (!Array.isArray(body.ids) || !body.ids.length || body.ids.length > 5000 ||
            !body.ids.every(clean) || new Set(body.ids).size !== body.ids.length))
        return respond(400, { result: "invalid" });
      if (rateLimited()) return respond(429, { result: "rate_limited" });
      if (action === "scan-policy") {
        if (body.enabled !== undefined) {
          if (typeof body.enabled !== "boolean") return respond(400, { result: "invalid" });
          setScanPolicy.run(event, Number(body.enabled));
        }
        return respond(200, { event, enabled: Boolean(scanPolicy.get(event)?.enabled) });
      }
      if (scan && user.role === "staff" && !scanPolicy.get(event)?.enabled)
        return respond(403, { result: "scan_disabled" });
      const data = scan ? verify(event, body.token, actor) : manage(action, event, body.ids);
      if (!data) throw Error("Invalid registration");
      respond(200, data);
    } catch (error) {
      if (db.isTransaction) db.exec("ROLLBACK");
      if (error instanceof TicketConflict && !res.headersSent)
        return respond(409, { result: "conflict", message: error.message });
      if (!res.headersSent)
        respond(error instanceof SyntaxError ? 400 : 500, {
          result: error instanceof SyntaxError ? "invalid" : "unavailable",
        });
    }
  });
  let closed = false;
  server.closeStore = () => {
    if (!closed) db.close();
    closed = true;
  };
  server.on("close", server.closeStore);
  return server;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  ticketServer({
    secret: process.env.TICKET_SECRET,
    accounts: JSON.parse(process.env.STAFF_ACCOUNTS || "[]"),
    file: resolve("../arena-tickets.sqlite"),
  }).listen(5175, "127.0.0.1");
}
