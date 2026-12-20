import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { URL } from 'node:url';

const PORT = 5174;
const TOKEN_FILE = path.resolve(process.cwd(), 'server', '.oauth-tokens.json');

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
  fs.writeFileSync(TOKEN_FILE, JSON.stringify(data, null, 2), 'utf8');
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
  res.writeHead(status, { 'Content-Type': 'application/json' });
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

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost:5174'}`);
  const originHost = req.headers['x-forwarded-host'] || req.headers.host || 'localhost:5173';
  const proto = req.headers['x-forwarded-proto'] || 'http';
  const redirectUri = `${proto}://${originHost}/api/oauth/google/callback`;

  try {
    if (req.method === 'GET' && url.pathname === '/api/health') {
      return sendJson(res, 200, { ok: true });
    }

    if (req.method === 'GET' && url.pathname === '/api/oauth/status') {
      const store = loadTokens();
      return sendJson(res, 200, {
        hasCredentials: Boolean(store.clientId && store.clientSecret),
        authorized: Boolean(store.accessToken || store.refreshToken),
        connectedEmail: store.connectedEmail || store.senderEmail || '',
        redirectUri,
      });
    }

    if (req.method === 'POST' && url.pathname === '/api/oauth/config') {
      const body = await readJsonBody(req);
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
      saveTokens(next);
      return sendJson(res, 200, {
        ok: true,
        authorized: Boolean(next.accessToken || next.refreshToken),
        redirectUri,
      });
    }

    if (req.method === 'GET' && url.pathname === '/api/oauth/google/start') {
      const store = loadTokens();
      if (!store.clientId || !store.clientSecret) {
        res.writeHead(400, { 'Content-Type': 'text/plain' });
        return res.end('Save Client ID and Client Secret first.');
      }

      const authUrl = new URL('https://accounts.google.com/o/oauth2/v2/auth');
      authUrl.searchParams.set('client_id', store.clientId);
      authUrl.searchParams.set('redirect_uri', redirectUri);
      authUrl.searchParams.set('response_type', 'code');
      authUrl.searchParams.set(
        'scope',
        'https://www.googleapis.com/auth/gmail.send https://www.googleapis.com/auth/userinfo.email'
      );
      authUrl.searchParams.set('access_type', 'offline');
      authUrl.searchParams.set('prompt', 'select_account consent');

      res.writeHead(302, { Location: authUrl.toString() });
      return res.end();
    }

    if (req.method === 'GET' && url.pathname === '/api/oauth/google/callback') {
      const code = url.searchParams.get('code');
      const err = url.searchParams.get('error');
      if (!err && !code) {
        // Visited callback URL directly — start OAuth flow if credentials exist, else return home
        const store = loadTokens();
        if (store.clientId && store.clientSecret) {
          res.writeHead(302, { Location: '/api/oauth/google/start' });
          return res.end();
        }
        res.writeHead(302, { Location: '/' });
        return res.end();
      }
      if (err || !code) {
        res.writeHead(200, { 'Content-Type': 'text/html' });
        return res.end(
          `<html><body style="font-family:sans-serif;padding:32px;"><h2>Google Authorization Cancelled</h2><p>${
            err || 'No authorization code received.'
          }</p><p><a href="/">Return to b2b arena</a></p></body></html>`
        );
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
        res.writeHead(400, { 'Content-Type': 'text/html' });
        return res.end(
          `<html><body style="font-family:sans-serif;padding:32px;"><h2>OAuth Token Exchange Failed</h2><pre>${JSON.stringify(
            tokenJson,
            null,
            2
          )}</pre><p>Make sure <code>${redirectUri}</code> is added under Authorized redirect URIs in Google Cloud Console.</p><p><a href="/">Return to b2b arena</a></p></body></html>`
        );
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
        refreshToken: tokenJson.refresh_token || store.refreshToken,
        expiresAt: Date.now() + (tokenJson.expires_in || 3600) * 1000,
        connectedEmail,
      });

      res.writeHead(302, { Location: 'http://localhost:5173/email-credentials?gmail_connected=1' });
      return res.end();
    }

    if (req.method === 'POST' && url.pathname === '/api/email/send') {
      const body = await readJsonBody(req);
      const messages = Array.isArray(body.messages) ? body.messages : [];
      if (messages.length === 0) {
        return sendJson(res, 400, { error: 'No messages provided.' });
      }

      const accessToken = await ensureValidAccessToken();
      const store = loadTokens();
      const fromEmail = store.connectedEmail || store.senderEmail;
      const fromName = store.senderName || 'BacktoBase Events';

      const results = [];
      for (const m of messages) {
        if (!m.to) {
          results.push({ id: m.id, email: m.to, ok: false, error: 'Missing recipient email' });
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

server.listen(PORT, '127.0.0.1', () => {
  console.log(`b2b-arena Gmail relay listening on http://127.0.0.1:${PORT}`);
});
