import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { request } from "node:http";
import { ticketServer } from "./tickets.mjs";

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
  async function call(action, token = "", event = "a", credential = key) {
    const res = await fetch(
      "http://127.0.0.1:" + server.address().port + "/api/tickets/" + action,
      {
        method: "POST",
        headers: { authorization: "Bearer " + credential },
        body: JSON.stringify({
          event,
          token,
          ids: ["r1", "r2", "r3"],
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
