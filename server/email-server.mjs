import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { URL, pathToFileURL } from 'node:url';
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';

const PORT = 5174;
const TOKEN_FILE = process.env.EMAIL_TOKEN_FILE || path.resolve(process.cwd(), 'server', '.oauth-tokens.json');
const RELAY_KEY = process.env.EMAIL_RELAY_KEY || '';
const publicUrl = new URL(process.env.EMAIL_PUBLIC_ORIGIN || 'http://localhost:5173');
if (publicUrl.username || publicUrl.password || publicUrl.pathname !== '/' || publicUrl.search || publicUrl.hash ||
    (publicUrl.protocol !== 'https:' && !(publicUrl.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(publicUrl.hostname)))) {
  throw Error('EMAIL_PUBLIC_ORIGIN must be an HTTPS origin or a loopback HTTP origin.');
}
const redirectUri = new URL('/api/oauth/google/callback', publicUrl).href;
const pendingStates = new Map();
const digest = (value) => createHash('sha256').update(value).digest();
const authorized = (req) => RELAY_KEY.length >= 32 &&
  timingSafeEqual(digest(req.headers.authorization || ''), digest('Bearer ' + RELAY_KEY));
const validEmail = (value) => typeof value === 'string' && /^[^\s@<>,;:"\\]+@[a-z\d.-]+\.[a-z]{2,}$/i.test(value);

function loadTokens() {
  try {
    if (fs.existsSync(TOKEN_FILE)) {
      return JSON.parse(fs.readFileSync(TOKEN_FILE, 'utf8'));
    }
  } catch {
    // ignore
  }
  return {
    clientId: '',
    clientSecret: '',
    senderEmail: '',
    senderName: 'BacktoBase Events',
    accessToken: '',
    refreshToken: '',
    expiresAt: 0,
    connectedEmail: '',
  };
}

function saveTokens(data) {
  fs.mkdirSync(path.dirname(TOKEN_FILE), { recursive: true });
  const temporary = TOKEN_FILE + '.tmp';
  fs.writeFileSync(temporary, JSON.stringify(data, null, 2), { encoding: 'utf8', mode: 0o600 });
  fs.renameSync(temporary, TOKEN_FILE);
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
      if (raw.length > 5_000_000) {
        reject(new Error('Payload too large'));
      }
    });
    req.on('end', () => {
      try {
        resolve(raw ? JSON.parse(raw) : {});
      } catch (err) {
        reject(err);
      }
    });
    req.on('error', reject);
  });
}

function sendJson(res, status, payload) {
  res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(payload));
}

function toBase64Url(strOrBuf) {
  return Buffer.from(strOrBuf)
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

/**
 * Builds an RFC 2822 multipart/related MIME email so an inline PNG QR code
 * renders inside Gmail via cid:qrcode instead of being stripped as data: URL.
 */
function buildMimeEmail({ fromName, fromEmail, toEmail, subject, htmlBody }) {
  const boundary = `b2b_arena_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const dataUrlMatch = htmlBody.match(/src=["'](data:image\/png;base64,([^"']+))["']/i);

  const safeFromName = (fromName || 'BacktoBase Events').replace(/["\r\n]/g, '');
  const headers = [
    fromEmail ? `From: "${safeFromName}" <${fromEmail}>` : `From: "${safeFromName}" <me>`,
    `To: ${toEmail}`,
    `Subject: =?UTF-8?B?${Buffer.from(subject, 'utf8').toString('base64')}?=`,
    'MIME-Version: 1.0',
  ];

  if (!dataUrlMatch) {
    headers.push('Content-Type: text/html; charset="UTF-8"', 'Content-Transfer-Encoding: base64');
    return `${headers.join('\r\n')}\r\n\r\n${Buffer.from(htmlBody, 'utf8').toString('base64')}`;
  }

  const qrBase64 = dataUrlMatch[2];
  const htmlWithCid = htmlBody.replace(dataUrlMatch[1], 'cid:qrcode');

  headers.push(`Content-Type: multipart/related; boundary="${boundary}"`);

  const parts = [
    `--${boundary}`,
    'Content-Type: text/html; charset="UTF-8"',
    'Content-Transfer-Encoding: base64',
    '',
    Buffer.from(htmlWithCid, 'utf8').toString('base64'),
    `--${boundary}`,
    'Content-Type: image/png; name="qr-pass.png"',
    'Content-Transfer-Encoding: base64',
    'Content-ID: <qrcode>',
    'Content-Disposition: inline; filename="qr-pass.png"',
    '',
    qrBase64.match(/.{1,76}/g)?.join('\r\n') || qrBase64,
    `--${boundary}--`,
  ];

  return `${headers.join('\r\n')}\r\n\r\n${parts.join('\r\n')}`;
}

async function ensureValidAccessToken() {
  const store = loadTokens();
  if (!store.accessToken && !store.refreshToken) {
    throw new Error('Gmail is not authorized yet. Click "Connect Gmail Account" first.');
  }

  if (store.accessToken && store.expiresAt && Date.now() < store.expiresAt - 60_000) {
    return store.accessToken;
  }

  if (!store.refreshToken) {
    throw new Error('Access token expired and no refresh token found. Reconnect Gmail.');
  }

  const body = new URLSearchParams({
    client_id: store.clientId,
    client_secret: store.clientSecret,
    refresh_token: store.refreshToken,
    grant_type: 'refresh_token',
  });

  const resp = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body,
  });
  const json = await resp.json();
  if (!resp.ok || !json.access_token) {
    throw new Error(json.error_description || json.error || 'Failed to refresh Gmail token.');
  }

  store.accessToken = json.access_token;
  store.expiresAt = Date.now() + (json.expires_in || 3600) * 1000;
  saveTokens(store);
  return store.accessToken;
}

export const server = http.createServer(async (req, res) => {
  const url = new URL(req.url || '/', 'http://localhost');

  try {
    if (req.method === 'GET' && url.pathname === '/api/health') {
      return sendJson(res, 200, { ok: true });
    }

    if (req.method === 'GET' && url.pathname === '/api/oauth/status') {
      const store = loadTokens();
      return sendJson(res, 200, {
        hasCredentials: Boolean(store.clientId && store.clientSecret),
        authorized: Boolean(store.accessToken || store.refreshToken),
        connectedEmail: authorized(req) ? store.connectedEmail || store.senderEmail || '' : '',
        redirectUri,
      });
    }

    if (!(req.method === 'GET' && url.pathname === '/api/oauth/google/callback') && !authorized(req)) {
      return sendJson(res, 401, { error: 'Email relay access key required.' });
    }

    if (req.method === 'POST' && url.pathname === '/api/oauth/config') {
      const body = await readJsonBody(req);
      if (!body || typeof body.clientId !== 'string' || !body.clientId.trim() ||
          typeof body.clientSecret !== 'string' || !body.clientSecret.trim() ||
          (body.senderName != null && typeof body.senderName !== 'string') ||
          (body.senderEmail && !validEmail(body.senderEmail))) {
        return sendJson(res, 400, { error: 'Enter a client ID, client secret and valid sender email.' });
      }
      const prev = loadTokens();
      const credsChanged =
        prev.clientId !== (body.clientId || '').trim() ||
        prev.clientSecret !== (body.clientSecret || '').trim();

      const next = {
        ...prev,
        clientId: (body.clientId || '').trim(),
        clientSecret: (body.clientSecret || '').trim(),
        senderEmail: (body.senderEmail || '').trim(),
        senderName: (body.senderName || 'BacktoBase Events').trim(),
        ...(credsChanged ? { accessToken: '', refreshToken: '', expiresAt: 0, connectedEmail: '' } : {}),
      };
      if (credsChanged) pendingStates.clear();
      saveTokens(next);
      return sendJson(res, 200, {
        ok: true,
        authorized: Boolean(next.accessToken || next.refreshToken),
        redirectUri,
      });
    }

    if (req.method === 'POST' && url.pathname === '/api/oauth/google/start') {
      const store = loadTokens();
      if (!store.clientId || !store.clientSecret) {
        return sendJson(res, 400, { error: 'Save Client ID and Client Secret first.' });
      }

      for (const [state, expires] of pendingStates) if (expires <= Date.now()) pendingStates.delete(state);
      if (pendingStates.size >= 100) return sendJson(res, 429, { error: 'Too many authorization attempts.' });
      const state = randomBytes(32).toString('base64url');
      pendingStates.set(state, Date.now() + 600_000);
      const authUrl = new URL('https://accounts.google.com/o/oauth2/v2/auth');
      authUrl.searchParams.set('state', state);
      authUrl.searchParams.set('client_id', store.clientId);
      authUrl.searchParams.set('redirect_uri', redirectUri);
      authUrl.searchParams.set('response_type', 'code');
      authUrl.searchParams.set(
        'scope',
        'https://www.googleapis.com/auth/gmail.send https://www.googleapis.com/auth/userinfo.email'
      );
      authUrl.searchParams.set('access_type', 'offline');
      authUrl.searchParams.set('prompt', 'select_account consent');

      return sendJson(res, 200, { url: authUrl.toString() });
    }

    if (req.method === 'GET' && url.pathname === '/api/oauth/google/callback') {
      const code = url.searchParams.get('code');
      const err = url.searchParams.get('error');
      const state = url.searchParams.get('state') || '';
      const expires = pendingStates.get(state);
      pendingStates.delete(state);
      if (!expires || expires <= Date.now() || err || !code) {
        res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
        return res.end('Authorization expired, was cancelled, or could not be verified. Start again from Email Credentials.');
      }

      const store = loadTokens();
      const tokenResp = await fetch('https://oauth2.googleapis.com/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          code,
          client_id: store.clientId,
          client_secret: store.clientSecret,
          redirect_uri: redirectUri,
          grant_type: 'authorization_code',
        }),
      });
      const tokenJson = await tokenResp.json();
      if (!tokenResp.ok || !tokenJson.access_token) {
        res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
        return res.end('Google token exchange failed. Check the client credentials and authorized redirect URI, then try again.');
      }

      let connectedEmail = store.senderEmail;
      try {
        const userResp = await fetch('https://www.googleapis.com/oauth2/v2/userinfo', {
          headers: { Authorization: `Bearer ${tokenJson.access_token}` },
        });
        const userJson = await userResp.json();
        if (userJson.email) connectedEmail = userJson.email;
      } catch {
        // ignore userinfo failure
      }

      saveTokens({
        ...store,
        accessToken: tokenJson.access_token,
        refreshToken: tokenJson.refresh_token || '',
        expiresAt: Date.now() + (tokenJson.expires_in || 3600) * 1000,
        connectedEmail,
      });

      res.writeHead(302, { Location: new URL('/email-credentials?gmail_connected=1', publicUrl).href });
      return res.end();
    }

    if (req.method === 'POST' && url.pathname === '/api/email/send') {
      const body = await readJsonBody(req);
      const messages = Array.isArray(body?.messages) ? body.messages : [];
      if (messages.length === 0) {
        return sendJson(res, 400, { error: 'No messages provided.' });
      }

      const accessToken = await ensureValidAccessToken();
      const store = loadTokens();
      const fromEmail = store.connectedEmail || store.senderEmail;
      const fromName = store.senderName || 'BacktoBase Events';

      const results = [];
      for (const m of messages) {
        if (!m || !validEmail(m.to) || (fromEmail && !validEmail(fromEmail)) ||
            (m.subject != null && typeof m.subject !== 'string') || (m.html != null && typeof m.html !== 'string')) {
          results.push({ id: m?.id, email: m?.to, ok: false, error: 'Invalid email message' });
          continue;
        }
        try {
          const mime = buildMimeEmail({
            fromName,
            fromEmail,
            toEmail: m.to,
            subject: m.subject || 'Your Event QR Pass',
            htmlBody: m.html || '',
          });
          const raw = toBase64Url(mime);

          const gmailResp = await fetch(
            'https://gmail.googleapis.com/gmail/v1/users/me/messages/send',
            {
              method: 'POST',
              headers: {
                Authorization: `Bearer ${accessToken}`,
                'Content-Type': 'application/json',
              },
              body: JSON.stringify({ raw }),
            }
          );
          const gmailJson = await gmailResp.json();
          if (!gmailResp.ok) {
            results.push({
              id: m.id,
              email: m.to,
              ok: false,
              error: gmailJson?.error?.message || 'Gmail API error',
            });
          } else {
            results.push({
              id: m.id,
              email: m.to,
              ok: true,
              messageId: gmailJson.id,
            });
          }
        } catch (err) {
          results.push({
            id: m.id,
            email: m.to,
            ok: false,
            error: err instanceof Error ? err.message : 'Send failed',
          });
        }
      }

      const sentCount = results.filter((r) => r.ok).length;
      const failedCount = results.length - sentCount;
      return sendJson(res, 200, { ok: true, sentCount, failedCount, results });
    }

    sendJson(res, 404, { error: 'Not found' });
  } catch (err) {
    sendJson(res, 500, { error: err instanceof Error ? err.message : 'Server error' });
  }
});

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (RELAY_KEY.length < 32) throw Error('Configure EMAIL_RELAY_KEY with at least 32 random characters.');
  server.listen(PORT, '127.0.0.1', () => {
    console.log(`B2B ARENA Gmail relay listening on http://127.0.0.1:${PORT}`);
  });
}
