const ADMIN_USER = 'arslan';
const ADMIN_PASS = 'atabayew';
const MAX_ATTEMPTS = 3;
const BAN_SECONDS = 30;

const DEFAULT_CLEAN_DOMAINS = [
  { id: 'de', country: 'Germany', flag: '🇩🇪', proto: 'vless', ip: '104.16.132.229', domain: 'cdn.cloudflare.net', dns: 'https://1.1.1.1/dns-query', path: '/vless?ed=2048', enabled: true, ms: null },
  { id: 'nl', country: 'Netherlands', flag: '🇳🇱', proto: 'vmess', ip: '104.16.133.229', domain: 'www.speedtest.net', dns: 'https://1.0.0.1/dns-query', path: '/vmess?ed=2048', enabled: true, ms: null },
  { id: 'us', country: 'USA', flag: '🇺🇸', proto: 'trojan', ip: '172.67.1.1', domain: 'www.cloudflare.com', dns: 'https://8.8.8.8/dns-query', path: '/trojan?ed=2048', enabled: true, ms: null },
  { id: 'sg', country: 'Singapore', flag: '🇸🇬', proto: 'ss', ip: '104.21.48.1', domain: 'icook.tw', dns: 'https://9.9.9.9/dns-query', path: '/ss', enabled: true, ms: null },
  { id: 'fi', country: 'Finland', flag: '🇫🇮', proto: 'vless', ip: '162.159.135.42', domain: 'time.is', dns: 'https://dns.google/dns-query', path: '/fi?ed=2048', enabled: true, ms: null }
];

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
        <p>5 ýurt · Clean IP & DNS · JSON & Base64 · Işjeň/Öçük dolandyryş</p>
      </div>
      <div class="btn-row">
        <button id="scanAllBtn" class="secondary">Clean IP & ms Barla</button>
        <button id="logoutBtn" class="ghost">Çykmak</button>
      </div>
    </header>

    <section class="stats">
      <div class="stat"><div class="k">Jemi ulanyjy</div><div id="statUsers" class="v">0</div></div>
      <div class="stat"><div class="k">Işjeň abuna</div><div id="statActive" class="v">0</div></div>
      <div class="stat"><div class="k">Jemi GB çägi</div><div id="statQuota" class="v">0 GB</div></div>
      <div class="stat"><div class="k">Iň pes ms</div><div id="statBestMs" class="v">--</div></div>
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

    <section class="card">
      <div class="user-head" style="margin-bottom:10px">
        <strong>Clean IP & DNS Sanawy (KV)</strong>
        <button class="ghost sm" onclick="saveCleanNodes()">Sanawy Ýatda Sakla</button>
      </div>
      <div id="nodesEditor" class="nodes-grid"></div>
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

async function getNodes(env) {
  if (!env.DB) return DEFAULT_CLEAN_DOMAINS;
  const saved = await env.DB.get('cfg:nodes', 'json');
  return Array.isArray(saved) && saved.length ? saved : DEFAULT_CLEAN_DOMAINS;
}

function buildUserPayload(user, nodes, host) {
  const activeNodes = nodes.filter((n) => n.enabled !== false);
  const profiles = activeNodes.map((n) => {
    const tag = encodeURIComponent(`Arslan SERVERS | ${n.flag} ${n.country}${n.ms ? ` (${n.ms}ms)` : ''}`);
    const sni = n.domain || host;
    const addr = n.ip || sni;
    const pathEnc = encodeURIComponent(n.path || '/');
    let uri = '';
    if (n.proto === 'vmess') {
      const cfg = {
        v: '2',
        ps: `Arslan SERVERS | ${n.flag} ${n.country}`,
        add: addr,
        port: '443',
        id: user.uuid,
        aid: '0',
        scy: 'auto',
        net: 'ws',
        type: 'none',
        host: sni,
        path: n.path || '/vmess',
        tls: 'tls',
        sni
      };
      uri = 'vmess://' + b64Utf8(JSON.stringify(cfg));
    } else if (n.proto === 'trojan') {
      uri = `trojan://${user.uuid}@${addr}:443?security=tls&type=ws&sni=${sni}&host=${sni}&fp=chrome&path=${pathEnc}#${tag}`;
    } else if (n.proto === 'ss') {
      const auth = b64Utf8(`aes-128-gcm:${user.uuid}`);
      uri = `ss://${auth}@${addr}:443#${tag}`;
    } else {
      uri = `vless://${user.uuid}@${addr}:443?encryption=none&security=tls&type=ws&sni=${sni}&host=${sni}&fp=chrome&path=${pathEnc}#${tag}`;
    }
    return {
      id: n.id,
      country: n.country,
      flag: n.flag,
      proto: n.proto,
      ip: n.ip,
      domain: sni,
      dns: n.dns,
      ms: n.ms ?? null,
      uri
    };
  });

  return {
    title: 'Arslan SERVERS',
    user: {
      name: user.name,
      token: user.token,
      uuid: user.uuid,
      active: Boolean(user.active),
      used_gb: user.used_gb,
      limit_gb: user.limit_gb,
      expires_at: user.expires_at
    },
    dns: {
      doh: activeNodes.map((n) => n.dns).filter(Boolean),
      fallback: ['1.1.1.1', '8.8.8.8', '9.9.9.9']
    },
    servers: profiles
  };
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const path = url.pathname;
    const secret = env.ADMIN_SECRET || 'arslan-atabayew-panel-secret-v1';

    if (path === '/' && request.method === 'GET') {
      return withSecHeaders(new Response(PANEL_HTML, { headers: { 'Content-Type': 'text/html; charset=utf-8' } }));
    }

    if (env.ASSETS && (path === '/style.css' || path === '/app.js')) {
      return withSecHeaders(await env.ASSETS.fetch(request));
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
      if (!constantTimeEqual(body.username, ADMIN_USER) || !constantTimeEqual(body.password, ADMIN_PASS)) {
        const fails = (state && now < (state.window_until || 0) ? state.fails : 0) + 1;
        const nextState = {
          fails,
          window_until: now + BAN_SECONDS,
          banned_until: fails > MAX_ATTEMPTS ? now + BAN_SECONDS : 0
        };
        if (env.DB) await env.DB.put(rlKey, JSON.stringify(nextState), { expirationTtl: BAN_SECONDS + 10 });

        if (nextState.banned_until) {
          return withSecHeaders(
            Response.json(
              { error: `3 gezekden köp barlandy. ${BAN_SECONDS} sekunt ban goýuldy.`, retry_after: BAN_SECONDS },
              { status: 429, headers: { 'Retry-After': String(BAN_SECONDS) } }
            )
          );
        }
        return withSecHeaders(
          Response.json({ error: `Username ýa-da password nädogry. Galan synanyşyk: ${MAX_ATTEMPTS - fails + 1}` }, { status: 401 })
        );
      }

      if (env.DB) await env.DB.delete(rlKey);
      const token = await signJwt({ sub: ADMIN_USER, exp: now + 86400 * 7 }, secret);
      return withSecHeaders(Response.json({ token }));
    }

    // Subscription (Base64 & JSON)
    const subMatch = path.match(/^\/sub\/([a-zA-Z0-9]+)(?:\/(json))?$/);
    if (subMatch && request.method === 'GET') {
      if (!env.DB) return withSecHeaders(new Response('DB binding missing', { status: 500 }));
      const user = await env.DB.get(`u:${subMatch[1]}`, 'json');
      if (!user) return withSecHeaders(new Response('Not found', { status: 404 }));
      const now = Math.floor(Date.now() / 1000);
      if (!user.active || now > user.expires_at || user.used_gb >= user.limit_gb) {
        return withSecHeaders(new Response('Öçük, möhleti gutardy ýa-da trafik çägi doldy', { status: 403 }));
      }
      const nodes = await getNodes(env);
      const payload = buildUserPayload(user, nodes, url.hostname);
      const wantJson = subMatch[2] === 'json' || url.searchParams.get('format') === 'json';

      if (wantJson) {
        return withSecHeaders(Response.json(payload));
      }

      const links = payload.servers.map((s) => s.uri).join('\n');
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

    // Protected API
    if (path.startsWith('/api/')) {
      const authHeader = request.headers.get('Authorization') || '';
      const jwt = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : '';
      if (!(await verifyJwt(jwt, secret))) {
        return withSecHeaders(Response.json({ error: 'Unauthorized' }, { status: 401 }));
      }
      if (!env.DB) return withSecHeaders(Response.json({ error: 'DB binding missing' }, { status: 500 }));

      if (path === '/api/bootstrap' && request.method === 'GET') {
        const list = await env.DB.list({ prefix: 'u:' });
        const users = [];
        for (const k of list.keys) {
          const val = await env.DB.get(k.name, 'json');
          if (val) users.push(val);
        }
        users.sort((a, b) => b.created_at - a.created_at);
        const nodes = await getNodes(env);
        return withSecHeaders(Response.json({ users, nodes }));
      }

      if (path === '/api/nodes' && request.method === 'POST') {
        const body = await request.json().catch(() => ({}));
        if (!Array.isArray(body.nodes)) return withSecHeaders(Response.json({ error: 'Invalid nodes' }, { status: 400 }));
        const clean = body.nodes.slice(0, 10).map((n, i) => ({
          id: String(n.id || `n${i}`),
          country: String(n.country || 'Node'),
          flag: String(n.flag || '🌐'),
          proto: ['vless', 'vmess', 'trojan', 'ss'].includes(n.proto) ? n.proto : 'vless',
          ip: String(n.ip || '').trim(),
          domain: String(n.domain || '').trim(),
          dns: String(n.dns || 'https://1.1.1.1/dns-query').trim(),
          path: String(n.path || '/').trim(),
          enabled: n.enabled !== false,
          ms: typeof n.ms === 'number' ? Math.round(n.ms) : null
        }));
        await env.DB.put('cfg:nodes', JSON.stringify(clean));
        return withSecHeaders(Response.json({ ok: true, nodes: clean }));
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

      const setStateMatch = path.match(/^\/api\/users\/([a-zA-Z0-9]+)\/state$/);
      if (setStateMatch && request.method === 'POST') {
        const key = `u:${setStateMatch[1]}`;
        const user = await env.DB.get(key, 'json');
        if (!user) return withSecHeaders(Response.json({ error: 'Not found' }, { status: 404 }));
        const body = await request.json().catch(() => ({}));
        user.active = typeof body.active === 'boolean' ? body.active : !user.active;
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
