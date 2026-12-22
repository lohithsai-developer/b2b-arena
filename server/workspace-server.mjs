import { createServer } from "node:http";
import { createReadStream } from "node:fs";
import { realpath, stat } from "node:fs/promises";
import { extname, isAbsolute, relative, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { createWorkspaceStore, hashPassword } from "./workspace.mjs";
import { createTicketPass, ticketServer } from "./tickets.mjs";

const mime = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8", ".json": "application/json", ".svg": "image/svg+xml",
  ".png": "image/png", ".jpg": "image/jpeg", ".webp": "image/webp", ".woff2": "font/woff2",
  ".ico": "image/x-icon", ".apk": "application/vnd.android.package-archive" };

function reply(res, code, message) {
  res.writeHead(code, { "Content-Type": "application/json", "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff" });
  res.end(JSON.stringify({ error: message }));
}

export function createWorkspaceServer({ file, accounts = [], origin, secureCookie = true, secret,
  dist = resolve("dist"), emailRelay, emailKey, now = Date.now }) {
  if (!secret || secret.length < 32) throw Error("Configure TICKET_SECRET with at least 32 characters.");
  if (emailRelay && (!emailKey || emailKey.length < 32 || emailKey === secret))
    throw Error("Configure an independent EMAIL_RELAY_KEY with at least 32 characters.");
  const workspace = createWorkspaceStore({ file, accounts, origin, secureCookie, now, ticketPass: createTicketPass(secret) });
  let tickets;
  try {
    tickets = ticketServer({ secret, file, now, workspaceManaged: true, resolveUser: workspace.resolveTicketUser,
      isRegistered: workspace.isRegistered });
    workspace.enableTicketSync();
  } catch (e) {
    tickets?.closeStore(); workspace.close(); throw e;
  }
  const ticketHandler = tickets.listeners("request")[0];
  const root = resolve(dist);
  const server = createServer(async (req, res) => {
    try {
      const path = new URL(req.url || "/", origin).pathname;
      if (req.method === "POST" && req.headers.origin !== origin)
        return reply(res, 403, "Request origin is not allowed.");
      if (await workspace.handler(req, res)) return;
      if (path.startsWith("/api/tickets/")) return ticketHandler(req, res);
      const emailPath = ["/api/oauth/status", "/api/oauth/config", "/api/oauth/google/start",
        "/api/oauth/google/callback", "/api/email/send"].includes(path);
      if (emailPath) {
        const callback = path === "/api/oauth/google/callback" && req.method === "GET";
        if (!callback && workspace.getUser(req)?.role !== "co_lead")
          return reply(res, 403, "Co-lead access required.");
        if (!emailRelay) return reply(res, 503, "Email relay is not configured.");
        req.headers.authorization = "Bearer " + emailKey;
        return emailRelay(req, res);
      }
      if (path.startsWith("/api/")) return reply(res, 404, "Endpoint not found.");
      if (req.method !== "GET" && req.method !== "HEAD") return reply(res, 405, "Method not allowed.");
      let decoded;
      try { decoded = decodeURIComponent(path); } catch { return reply(res, 400, "Invalid path."); }
      if (decoded.includes("\0") || decoded.includes("\\")) return reply(res, 400, "Invalid path.");
      const requested = extname(decoded) ? resolve(root, "." + decoded) : resolve(root, "index.html");
      const rel = relative(root, requested);
      if (rel.startsWith("..") || isAbsolute(rel) || rel.split(/[\\/]/).some((part) => part.startsWith(".")))
        return reply(res, 404, "File not found.");
      let actual, info;
      try {
        actual = await realpath(requested);
        const actualRel = relative(await realpath(root), actual);
        if (actualRel.startsWith("..") || isAbsolute(actualRel)) return reply(res, 404, "File not found.");
        info = await stat(actual);
      } catch { return reply(res, 404, "File not found."); }
      if (!info.isFile()) return reply(res, 404, "File not found.");
      res.writeHead(200, { "Content-Type": mime[extname(actual).toLowerCase()] || "application/octet-stream",
        "Content-Length": info.size, "X-Content-Type-Options": "nosniff",
        "Cache-Control": rel.startsWith("assets") ? "public, max-age=31536000, immutable" : "no-cache" });
      if (req.method === "HEAD") return res.end();
      createReadStream(actual).on("error", () => res.destroy()).pipe(res);
    } catch {
      if (!res.headersSent) reply(res, 500, "Server unavailable."); else res.destroy();
    }
  });
  server.on("close", () => { tickets.closeStore(); workspace.close(); });
  return server;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (process.argv.includes("--hash-password")) {
    let password = process.env.WORKSPACE_PASSWORD;
    if (!password) {
      const chunks = [];
      for await (const chunk of process.stdin) chunks.push(chunk);
      password = Buffer.concat(chunks).toString("utf8").replace(/\r?\n$/, "");
    }
    console.log(hashPassword(password));
  } else {
    const origin = process.env.WORKSPACE_ORIGIN;
    const emailKey = process.env.EMAIL_RELAY_KEY;
    let emailRelay;
    if (emailKey) {
      if (process.env.EMAIL_PUBLIC_ORIGIN && process.env.EMAIL_PUBLIC_ORIGIN !== origin)
        throw Error("EMAIL_PUBLIC_ORIGIN must match WORKSPACE_ORIGIN.");
      process.env.EMAIL_PUBLIC_ORIGIN = origin;
      const { server } = await import("./email-server.mjs");
      emailRelay = server.listeners("request")[0];
    }
    const server = createWorkspaceServer({
      file: resolve(process.env.WORKSPACE_DB || "arena-workspace.sqlite"),
      accounts: JSON.parse(process.env.WORKSPACE_ACCOUNTS || "[]"), origin,
      secureCookie: process.env.WORKSPACE_INSECURE_LOCAL !== "1",
      secret: process.env.TICKET_SECRET, emailRelay, emailKey,
    });
    const port = Number(process.env.PORT || 5176);
    server.listen(port, process.env.WORKSPACE_HOST || "127.0.0.1", () => console.log("Workspace listening on port " + port));
    for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => server.close());
  }
}
