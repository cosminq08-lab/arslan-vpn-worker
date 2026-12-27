const ADMIN_USER = 'arslan';
const ADMIN_PASS = 'atabayew';
const MAX_ATTEMPTS = 3;
const BAN_SECONDS = 30;

const PANEL_HTML = `<!DOCTYPE html>
<html lang="tk">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Arslan SERVERS — VPN Panel</title>
  <link rel="stylesheet" href="/style.css" />
</head>
<body>
  <section id="loginView" class="login-wrap">
    <form id="loginForm" class="login-card" autocomplete="off">
      <div class="brand-badge">Arslan SERVERS · Secure Admin</div>
      <h1>Panel Giriş</h1>
      <p class="muted">3 nädogry synanyşykdan soň 30 sekunt ban goýulýar.</p>
      <div class="field">
        <label for="userInput">Username</label>
        <input id="userInput" name="username" type="text" autocomplete="off" spellcheck="false" required />
      </div>
      <div class="field">
        <label for="passInput">Password</label>
        <input id="passInput" name="password" type="text" autocomplete="off" spellcheck="false" required />
      </div>
      <div id="loginErr" class="err"></div>
      <button type="submit" style="width:100%">Girmek</button>
    </form>
  </section>

  <main id="appView" class="app-shell hidden">
    <header class="topbar">
      <div>
        <h2>Arslan SERVERS — VPN Panel</h2>
        <p>5 ýurt · Aýry protokol linkleri · QR kod · Ýerli ms ölçeg</p>
      </div>
      <button id="logoutBtn" class="ghost">Çykmak</button>
    </header>

    <section class="stats">
      <div class="stat"><div class="k">Jemi ulanyjy</div><div id="statUsers" class="v">0</div></div>
      <div class="stat"><div class="k">Işjeň abuna</div><div id="statActive" class="v">0</div></div>
      <div class="stat"><div class="k">Jemi GB çägi</div><div id="statQuota" class="v">0 GB</div></div>
    </section>

    <section class="card">
      <div class="create-grid">
        <div class="field" style="margin:0">
          <label for="nameInput">Ulanyjy ady</label>
          <input id="nameInput" placeholder="Mysal: Arslan" />
        </div>
        <div class="field" style="margin:0">
          <label for="limitInput">Trafik çägi (GB)</label>
          <input id="limitInput" type="number" min="1" value="100" />
        </div>
        <div class="field" style="margin:0">
          <label for="planInput">Möhleti</label>
          <select id="planInput">
            <option value="7">1 hepdelik (7 gün)</option>
            <option value="30" selected>1 aýlyk (30 gün)</option>
            <option value="365">1 ýyllyk (365 gün)</option>
          </select>
        </div>
        <button onclick="createUser()">Döret</button>
      </div>
    </section>

    <section id="usersGrid" class="users-grid"></section>
  </main>

  <div id="qrModal" class="modal hidden" onclick="if(event.target===this)closeQr()">
    <div class="modal-card">
      <h3 id="qrTitle" style="margin:0">QR Kod</h3>
      <img id="qrImg" alt="QR Code" />
      <div id="qrText" class="link-box" style="margin-bottom:12px"></div>
      <button class="secondary" style="width:100%" onclick="closeQr()">Ýap</button>
    </div>
  </div>

  <div id="toast" class="toast hidden"></div>
  <script src="/app.js"></script>
</body>
</html>`;

const SEC_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'no-referrer',
  'Cache-Control': 'no-store'
};

function withSecHeaders(res) {
  const h = new Headers(res.headers);
  for (const [k, v] of Object.entries(SEC_HEADERS)) h.set(k, v);
  return new Response(res.body, { status: res.status, statusText: res.statusText, headers: h });
}

function constantTimeEqual(a, b) {
  const enc = new TextEncoder();
  const ba = enc.encode(String(a ?? ''));
  const bb = enc.encode(String(b ?? ''));
  if (ba.length !== bb.length) return false;
  let diff = 0;
  for (let i = 0; i < ba.length; i++) diff |= ba[i] ^ bb[i];
  return diff === 0;
}

function toBase64Url(bytes) {
  return btoa(String.fromCharCode(...new Uint8Array(bytes)))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=/g, '');
}

function fromBase64Url(str) {
  const norm = str.replace(/-/g, '+').replace(/_/g, '/');
  const pad = '='.repeat((4 - (norm.length % 4)) % 4);
  return Uint8Array.from(atob(norm + pad), (c) => c.charCodeAt(0));
}

async function signJwt(payloadObj, secret) {
  const enc = new TextEncoder();
  const header = toBase64Url(enc.encode(JSON.stringify({ alg: 'HS256', typ: 'JWT' })));
  const body = toBase64Url(enc.encode(JSON.stringify(payloadObj)));
  const data = `${header}.${body}`;
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(data));
  return `${data}.${toBase64Url(sig)}`;
}

async function verifyJwt(token, secret) {
  if (!token || token.split('.').length !== 3) return false;
  const [header, body, sig] = token.split('.');
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['verify']);
  const ok = await crypto.subtle.verify('HMAC', key, fromBase64Url(sig), enc.encode(`${header}.${body}`));
  if (!ok) return false;
  const payload = JSON.parse(new TextDecoder().decode(fromBase64Url(body)));
  return payload.sub === ADMIN_USER && payload.exp && payload.exp > Math.floor(Date.now() / 1000);
}

function getClientIp(request) {
  return (
    request.headers.get('CF-Connecting-IP') ||
    request.headers.get('X-Forwarded-For')?.split(',')[0]?.trim() ||
    'unknown'
  );
}

function b64Utf8(str) {
  const bytes = new TextEncoder().encode(str);
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) {
    bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  }
  return btoa(bin);
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const path = url.pathname;
    const secret = env.ADMIN_SECRET || 'arslan-atabayew-panel-secret-v1';

    if (path === '/' && request.method === 'GET') {
      return withSecHeaders(
        new Response(PANEL_HTML, { headers: { 'Content-Type': 'text/html; charset=utf-8' } })
      );
    }

    if (env.ASSETS && (path === '/style.css' || path === '/app.js')) {
      const assetRes = await env.ASSETS.fetch(request);
      return withSecHeaders(assetRes);
    }

    // Login + 3 synanyşykdan soň 30 sekunt ban
    if (path === '/api/login' && request.method === 'POST') {
      const ip = getClientIp(request);
      const rlKey = `rl:${ip}`;
      const now = Math.floor(Date.now() / 1000);
      const state = env.DB ? await env.DB.get(rlKey, 'json') : null;

      if (state && state.banned_until && now < state.banned_until) {
        const left = state.banned_until - now;
        return withSecHeaders(
          Response.json(
            { error: `3 gezekden köp nädogry synanyşyk. ${left} sekunt garaşyň.`, retry_after: left },
            { status: 429, headers: { 'Retry-After': String(left) } }
          )
        );
      }

      const body = await request.json().catch(() => ({}));
      const validUser = constantTimeEqual(body.username, ADMIN_USER);
      const validPass = constantTimeEqual(body.password, ADMIN_PASS);

      if (!validUser || !validPass) {
        const fails = (state && now < (state.window_until || 0) ? state.fails : 0) + 1;
        const nextState = {
          fails,
          window_until: now + BAN_SECONDS,
          banned_until: fails > MAX_ATTEMPTS ? now + BAN_SECONDS : 0
        };
        if (env.DB) {
          await env.DB.put(rlKey, JSON.stringify(nextState), { expirationTtl: BAN_SECONDS + 10 });
        }

        if (nextState.banned_until) {
          return withSecHeaders(
            Response.json(
              { error: `3 gezekden köp barlandy. ${BAN_SECONDS} sekunt ban goýuldy.`, retry_after: BAN_SECONDS },
              { status: 429, headers: { 'Retry-After': String(BAN_SECONDS) } }
            )
          );
        }

        const leftTries = MAX_ATTEMPTS - fails + 1;
        return withSecHeaders(
          Response.json(
            { error: `Username ýa-da password nädogry. Galan synanyşyk: ${leftTries}` },
            { status: 401 }
          )
        );
      }

      if (env.DB) await env.DB.delete(rlKey);
      const token = await signJwt({ sub: ADMIN_USER, exp: now + 86400 * 7 }, secret);
      return withSecHeaders(Response.json({ token }));
    }

    // Subscription endpoint
    const subMatch = path.match(/^\/sub\/([a-zA-Z0-9]+)$/);
    if (subMatch && request.method === 'GET') {
      if (!env.DB) return withSecHeaders(new Response('DB binding missing', { status: 500 }));
      const user = await env.DB.get(`u:${subMatch[1]}`, 'json');
      if (!user) return withSecHeaders(new Response('Not found', { status: 404 }));
      const now = Math.floor(Date.now() / 1000);
      if (!user.active || now > user.expires_at || user.used_gb >= user.limit_gb) {
        return withSecHeaders(new Response('Möhleti gutardy ýa-da trafik çägi doldy', { status: 403 }));
      }
      const host = url.hostname;
      const vmess = b64Utf8(JSON.stringify({
        v: '2', ps: `Arslan SERVERS | NL (${user.name})`, add: '104.16.133.229', port: '443',
        id: user.uuid, aid: '0', scy: 'auto', net: 'ws', type: 'none', host, path: '/vmess', tls: 'tls', sni: host
      }));
      const ss = b64Utf8(`aes-128-gcm:${user.uuid}`);
      const links = [
        `vless://${user.uuid}@104.16.132.229:443?encryption=none&security=tls&type=ws&sni=${host}&host=${host}&fp=chrome&path=%2Fvless#Arslan%20SERVERS%20%7C%20DE%20(${encodeURIComponent(user.name)})`,
        `vmess://${vmess}`,
        `trojan://${user.uuid}@172.67.1.1:443?security=tls&type=ws&sni=${host}&host=${host}&fp=chrome&path=%2Ftrojan#Arslan%20SERVERS%20%7C%20US%20(${encodeURIComponent(user.name)})`,
        `ss://${ss}@104.21.48.1:443#Arslan%20SERVERS%20%7C%20SG%20(${encodeURIComponent(user.name)})`,
        `vless://${user.uuid}@162.159.135.42:443?encryption=none&security=tls&type=ws&sni=${host}&host=${host}&fp=chrome&path=%2Ffi#Arslan%20SERVERS%20%7C%20FI%20(${encodeURIComponent(user.name)})`
      ].join('\n');
      const download = Math.round(Number(user.used_gb || 0) * 1024 ** 3);
      const total = Math.round(Number(user.limit_gb || 0) * 1024 ** 3);
      return withSecHeaders(
        new Response(b64Utf8(links), {
          headers: {
            'Content-Type': 'text/plain; charset=utf-8',
            'Profile-Title': `base64:${b64Utf8('Arslan SERVERS')}`,
            'Subscription-Userinfo': `upload=0; download=${download}; total=${total}; expire=${user.expires_at}`
          }
        })
      );
    }

    // Protected API routes
    if (path.startsWith('/api/')) {
      const authHeader = request.headers.get('Authorization') || '';
      const jwt = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : '';
      if (!(await verifyJwt(jwt, secret))) {
        return withSecHeaders(Response.json({ error: 'Unauthorized' }, { status: 401 }));
      }
      if (!env.DB) return withSecHeaders(Response.json({ error: 'DB binding missing' }, { status: 500 }));

      if (path === '/api/users' && request.method === 'GET') {
        const list = await env.DB.list({ prefix: 'u:' });
        const users = [];
        for (const k of list.keys) {
          const val = await env.DB.get(k.name, 'json');
          if (val) users.push(val);
        }
        users.sort((a, b) => b.created_at - a.created_at);
        return withSecHeaders(Response.json(users));
      }

      if (path === '/api/users' && request.method === 'POST') {
        const body = await request.json().catch(() => ({}));
        const token = crypto.randomUUID().replace(/-/g, '').slice(0, 12);
        const now = Math.floor(Date.now() / 1000);
        const user = {
          token,
          name: String(body.name || 'User').trim(),
          uuid: crypto.randomUUID(),
          limit_gb: Math.max(1, Number(body.limit_gb) || 10),
          used_gb: 0,
          expires_at: now + (Number(body.days) || 30) * 86400,
          active: true,
          created_at: now
        };
        await env.DB.put(`u:${token}`, JSON.stringify(user));
        return withSecHeaders(Response.json(user));
      }

      const trafMatch = path.match(/^\/api\/users\/([a-zA-Z0-9]+)\/traffic$/);
      if (trafMatch && request.method === 'POST') {
        const key = `u:${trafMatch[1]}`;
        const user = await env.DB.get(key, 'json');
        if (!user) return withSecHeaders(Response.json({ error: 'Not found' }, { status: 404 }));
        const body = await request.json().catch(() => ({}));
        user.used_gb = Math.max(0, Number(user.used_gb || 0) + (Number(body.gb) || 0));
        await env.DB.put(key, JSON.stringify(user));
        return withSecHeaders(Response.json(user));
      }

      const togMatch = path.match(/^\/api\/users\/([a-zA-Z0-9]+)\/toggle$/);
      if (togMatch && request.method === 'POST') {
        const key = `u:${togMatch[1]}`;
        const user = await env.DB.get(key, 'json');
        if (!user) return withSecHeaders(Response.json({ error: 'Not found' }, { status: 404 }));
        user.active = !user.active;
        await env.DB.put(key, JSON.stringify(user));
        return withSecHeaders(Response.json(user));
      }

      const delMatch = path.match(/^\/api\/users\/([a-zA-Z0-9]+)$/);
      if (delMatch && request.method === 'DELETE') {
        await env.DB.delete(`u:${delMatch[1]}`);
        return withSecHeaders(Response.json({ ok: true }));
      }
    }

    return withSecHeaders(new Response('Not found', { status: 404 }));
  }
};
