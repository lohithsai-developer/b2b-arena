import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { request } from "node:http";
import { mkdtempSync, rmdirSync, unlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createTicketPass, ticketServer } from "./tickets.mjs";

test("ticket lifecycle through the HTTP endpoint", async (t) => {
  let time = Date.now();
  const key = randomUUID(),
    staff = randomUUID();
  const server = ticketServer({
    file: ":memory:",
    secret: randomUUID(),
    now: () => time,
    limit: 12,
    accounts: [
      { id: "lead", key, role: "organizer" },
      { id: "desk", key: staff, role: "staff", events: ["a"] },
    ],
  });
  await new Promise((done) => server.listen(0, "127.0.0.1", done));
  t.after(() => server.close());
  async function call(action, token = "", event = "a", credential = key, enabled) {
    const res = await fetch(
      "http://127.0.0.1:" + server.address().port + "/api/tickets/" + action,
      {
        method: "POST",
        headers: { authorization: "Bearer " + credential },
        body: JSON.stringify({
          event,
          token,
          ids: ["r1", "r2", "r3"],
          enabled,
          role: "organizer",
          checkedIn: false,
        }),
      },
    );
    return res.json();
  }
  const [a, b, c] = await call("issue");
  const malformedStatus = await new Promise((resolve, reject) => {
    const req = request({
      host: "127.0.0.1", port: server.address().port, path: "http://[",
      method: "POST", headers: { authorization: "Bearer " + key },
    }, (res) => {
      res.resume();
      res.on("end", () => resolve(res.statusCode));
    });
    req.on("error", reject);
    req.end();
  });
  assert.equal(malformedStatus, 400);
  assert.match(a.code, /^[A-F0-9]{32}$/);
  assert.notEqual(a.code, b.code);
  assert.deepEqual(await call("issue"), [a, b, c]);
  const scan = (...args) => call("verify", ...args);
  assert.equal((await scan(a.token, "a", "fake")).result, "unauthorized");
  assert.equal((await scan(a.token, "b", staff)).result, "forbidden");
  assert.equal((await scan(a.token, "a", staff)).result, "scan_disabled");
  assert.deepEqual(await call("scan-policy", "", "a", staff), { event: "a", enabled: false });
  assert.equal((await call("scan-policy", "", "a", staff, true)).result, "forbidden");
  assert.equal((await call("scan-policy", "", "b", staff)).result, "forbidden");
  assert.equal((await call("scan-policy", "", "a", key, "true")).result, "invalid");
  assert.deepEqual(await call("scan-policy", "", "a", key, true), { event: "a", enabled: true });
  assert.equal((await call("issue", "", "a", staff)).result, "forbidden");
  assert.equal((await scan(a.token + "x")).result, "invalid");
  assert.equal(
    (await scan(a.token.replace(/^./, (x) => (x === "a" ? "b" : "a")))).result,
    "invalid",
  );
  assert.equal((await scan(a.token, "b")).result, "wrong_event");
  const first = await scan(a.token, "a", staff);
  assert.equal(first.result, "valid");
  assert.equal(first.checkedInBy, "desk");
  assert.deepEqual(await scan(a.code), { ...first, result: "duplicate" });
  assert.deepEqual(await call("scan-policy", "", "a", key, false), { event: "a", enabled: false });
  assert.equal((await scan(a.token, "a", staff)).result, "scan_disabled");
  assert.equal((await scan(a.token)).result, "duplicate");
  const pair = await Promise.all([scan(b.token), scan(b.token)]);
  assert.deepEqual(pair.map((r) => r.result).sort(), ["duplicate", "valid"]);
  await call("cancel");
  assert.equal((await scan(c.token)).result, "cancelled");
  assert.equal((await call("issue")).result, "conflict");
  const renewed = await call("reissue");
  assert.equal((await scan(c.token)).result, "cancelled");
  assert.equal((await scan(c.code)).result, "invalid");
  assert.equal((await scan(renewed[0].token)).result, "duplicate");
  time += 91 * 86400000;
  assert.equal((await scan(renewed[2].token)).result, "expired");
  assert.equal((await call("issue")).result, "conflict");
  for (let i = 0; i < 11; i++) await scan("");
  assert.equal((await scan("")).result, "rate_limited");
});

test("scan limits apply to anonymous requests and concurrent authenticated requests", async (t) => {
  const key = randomUUID();
  const server = ticketServer({
    file: ":memory:", secret: randomUUID(), limit: 3,
    accounts: [{ id: "lead", key, role: "organizer" }],
  });
  await new Promise((done) => server.listen(0, "127.0.0.1", done));
  t.after(() => server.close());
  const scan = async (credential) => {
    const response = await fetch("http://127.0.0.1:" + server.address().port + "/api/tickets/verify", {
      method: "POST",
      headers: { authorization: "Bearer " + credential },
      body: JSON.stringify({ event: "a", token: "" }),
    });
    return (await response.json()).result;
  };
  const anonymous = await Promise.all(Array.from({ length: 5 }, () => scan("wrong")));
  assert.equal(anonymous.filter((r) => r === "unauthorized").length, 3);
  assert.equal(anonymous.filter((r) => r === "rate_limited").length, 2);
  const authenticated = await Promise.all(Array.from({ length: 8 }, () => scan(key)));
  assert.equal(authenticated.filter((r) => r === "invalid").length, 3);
  assert.equal(authenticated.filter((r) => r === "rate_limited").length, 5);
});

test("session resolver controls ticket access without falling back to bearer keys", async (t) => {
  const secret = randomUUID();
  const server = ticketServer({
    file: ":memory:", secret,
    accounts: [{ id: "legacy", key: randomUUID(), role: "organizer" }],
    resolveUser: (req) => req.headers.cookie === "session=lead"
      ? { id: "lead", role: "organizer" }
      : req.headers.cookie === "session=desk"
        ? { id: "desk", role: "staff", events: ["a"] } : null,
  });
  await new Promise((done) => server.listen(0, "127.0.0.1", done));
  t.after(() => server.close());
  const call = async (action, session, body) => {
    const response = await fetch("http://127.0.0.1:" + server.address().port + "/api/tickets/" + action, {
      method: "POST", headers: { cookie: "session=" + session, authorization: "Bearer fake" },
      body: JSON.stringify(body),
    });
    return { status: response.status, data: await response.json() };
  };
  assert.equal((await call("issue", "unknown", { event: "a", ids: ["r"] })).status, 401);
  const issued = await call("issue", "lead", { event: "a", ids: ["r"] });
  assert.equal(issued.status, 200);
  assert.equal((await call("scan-policy", "desk", { event: "a", enabled: true })).status, 403);
  await call("scan-policy", "lead", { event: "a", enabled: true });
  const scan = await call("verify", "desk", { event: "a", token: issued.data[0].token });
  assert.equal(scan.data.result, "valid");
  assert.equal(scan.data.checkedInBy, "desk");
  assert.deepEqual(createTicketPass(secret)({
    ticket: issued.data[0].token.split(".")[0], event: "a",
    expires: issued.data[0].token.split(".")[2], code: issued.data[0].code,
  }), issued.data[0]);
});

test("ticket requests recheck a session after reading the request body", async (t) => {
  let calls = 0;
  const server = ticketServer({
    file: ":memory:", secret: randomUUID(),
    resolveUser: () => ++calls === 1 ? { id: "lead", role: "organizer" } : null,
  });
  await new Promise((done) => server.listen(0, "127.0.0.1", done));
  t.after(() => server.close());
  const response = await fetch("http://127.0.0.1:" + server.address().port + "/api/tickets/issue", {
    method: "POST", body: JSON.stringify({ event: "a", ids: ["r"] }),
  });
  assert.equal(response.status, 401);
});

test("invalid ticket batches leave existing passes unchanged", async (t) => {
  const key = randomUUID();
  const server = ticketServer({
    file: ":memory:", secret: randomUUID(),
    accounts: [{ id: "lead", key, role: "organizer" }],
  });
  await new Promise((done) => server.listen(0, "127.0.0.1", done));
  t.after(() => server.close());
  const call = (action, ids, event = "a") => fetch("http://127.0.0.1:" + server.address().port + "/api/tickets/" + action, {
    method: "POST", headers: { authorization: "Bearer " + key }, body: JSON.stringify({ event, ids }),
  });
  const [original] = await (await call("issue", ["r"])).json();
  for (const ids of [undefined, [], ["r", "r"], ["r", "!"], Array.from({ length: 5001 }, (_, i) => "r" + i)])
    assert.equal((await call("reissue", ids)).status, 400);
  assert.equal((await call("issue", ["other"], "b")).status, 200);
  assert.equal((await call("reissue", ["r", "other"])).status, 409);
  assert.deepEqual(await (await call("issue", ["r"])).json(), [original]);
});

test("workspace-managed tickets and policies cannot be written directly", async (t) => {
  const key = randomUUID();
  const server = ticketServer({
    file: ":memory:", secret: randomUUID(), workspaceManaged: true,
    accounts: [{ id: "lead", key, role: "organizer" }],
  });
  await new Promise((done) => server.listen(0, "127.0.0.1", done));
  t.after(() => server.close());
  const call = (action, body) => fetch("http://127.0.0.1:" + server.address().port + "/api/tickets/" + action, {
    method: "POST", headers: { authorization: "Bearer " + key }, body: JSON.stringify({ event: "a", ...body }),
  });
  for (const action of ["issue", "cancel", "reissue"])
    assert.equal((await call(action, { ids: ["r"] })).status, 403);
  assert.equal((await call("scan-policy", { enabled: true })).status, 403);
  assert.deepEqual(await (await call("scan-policy", {})).json(), { event: "a", enabled: false });
});

test("policy and check-in are shared across independent database connections", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "arena-tickets-"));
  const file = join(dir, "tickets.sqlite");
  const key = randomUUID(), staff = randomUUID(), secret = randomUUID();
  const options = { file, secret, accounts: [
    { id: "lead", key, role: "organizer" },
    { id: "desk", key: staff, role: "staff", events: ["a"] },
  ] };
  const servers = [];
  t.after(async () => {
    await Promise.all(servers.map((server) => new Promise((done) => server.close(done))));
    unlinkSync(file);
    rmdirSync(dir);
  });
  async function start() {
    const server = ticketServer(options);
    servers.push(server);
    await new Promise((done) => server.listen(0, "127.0.0.1", done));
    return server;
  }
  async function call(server, action, body, credential = key) {
    const response = await fetch("http://127.0.0.1:" + server.address().port + "/api/tickets/" + action, {
      method: "POST", headers: { authorization: "Bearer " + credential }, body: JSON.stringify(body),
    });
    return response.json();
  }
  const first = await start();
  const [pass] = await call(first, "issue", { event: "a", ids: ["r"] });
  await call(first, "scan-policy", { event: "a", enabled: true });
  const second = await start();
  assert.deepEqual(await call(second, "scan-policy", { event: "a" }, staff), { event: "a", enabled: true });
  const scans = await Promise.all([first, second].map((server) =>
    call(server, "verify", { event: "a", token: pass.token }, staff)));
  assert.deepEqual(scans.map((scan) => scan.result).sort(), ["duplicate", "valid"]);
  assert.equal(scans[0].checkedInAt, scans[1].checkedInAt);
  assert.equal(scans[0].checkedInBy, scans[1].checkedInBy);
  await call(second, "scan-policy", { event: "a", enabled: false });
  assert.equal((await call(first, "verify", { event: "a", token: pass.token }, staff)).result, "scan_disabled");
});
