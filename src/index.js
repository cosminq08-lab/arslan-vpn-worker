const HOST = 'subs.csecurity880.workers.dev';

const HTML = `<!DOCTYPE html>
<html lang="tk">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Arslan SERVERS — VPN Panel</title>
  <style>
    body { font-family: system-ui, sans-serif; background: #0f172a; color: #e2e8f0; margin: 0; padding: 20px; }
    .wrap { max-width: 960px; margin: 0 auto; }
    .card { background: #1e293b; border-radius: 12px; padding: 18px; margin-bottom: 16px; }
    .row { display: flex; gap: 10px; flex-wrap: wrap; }
    input, select, button { padding: 10px 12px; border-radius: 8px; border: 1px solid #334155; background: #0f172a; color: #f8fafc; }
    button { background: #2563eb; border: none; cursor: pointer; font-weight: 600; }
    button.danger { background: #dc2626; }
    button.muted { background: #475569; }
    table { width: 100%; border-collapse: collapse; font-size: 14px; }
    th, td { padding: 10px; border-bottom: 1px solid #334155; text-align: left; }
    code { background: #0f172a; padding: 3px 6px; border-radius: 6px; word-break: break-all; }
  </style>
</head>
<body>
  <div class="wrap">
    <h2>Arslan SERVERS — VPN Panel</h2>
    <div class="card">
      <div class="row">
        <input id="name" placeholder="Ulanyjy ady (mysal: Arslan)" />
        <input id="limitGb" type="number" min="1" value="100" placeholder="GB çägi" />
        <select id="plan">
          <option value="7">1 hepdelik (7 gün)</option>
          <option value="30" selected>1 aýlyk (30 gün)</option>
          <option value="365">1 ýyllyk (365 gün)</option>
        </select>
        <button onclick="addUser()">Döret</button>
      </div>
    </div>
    <div class="card">
      <table>
        <thead>
          <tr><th>Ady</th><th>Trafik</th><th>Möhleti</th><th>Ýagdaýy</th><th>Sub Link</th><th>Amal</th></tr>
        </thead>
        <tbody id="rows"></tbody>
      </table>
    </div>
  </div>
  <script>
    async function load() {
      const res = await fetch('/api/users');
      const users = await res.json();
      const now = Math.floor(Date.now() / 1000);
      document.getElementById('rows').innerHTML = users.map(u => {
        const st = !u.active ? 'Öçük' : now > u.expires_at ? 'Möhleti geçdi' : u.used_gb >= u.limit_gb ? 'Limit doldy' : 'Işjeň';
        const sub = location.origin + '/sub/' + u.token;
        return \`<tr>
          <td>\${u.name}</td>
          <td>\${u.used_gb} / \${u.limit_gb} GB</td>
          <td>\${new Date(u.expires_at * 1000).toLocaleDateString()}</td>
          <td>\${st}</td>
          <td><code>\${sub}</code></td>
          <td>
            <button class="muted" onclick="addGb('\${u.token}', 10)">+10GB</button>
            <button class="muted" onclick="toggle('\${u.token}')">\${u.active ? 'Öçür' : 'Aç'}</button>
            <button class="danger" onclick="del('\${u.token}')">Poz</button>
          </td>
        </tr>\`;
      }).join('');
    }
    async function addUser() {
      const name = document.getElementById('name').value.trim();
      const limit_gb = Number(document.getElementById('limitGb').value);
      const days = Number(document.getElementById('plan').value);
      if (!name || !limit_gb) return;
      await fetch('/api/users', { method: 'POST', headers: {'Content-Type':'application/json'}, body: JSON.stringify({name, limit_gb, days}) });
      document.getElementById('name').value = '';
      load();
    }
    async function addGb(token, gb) {
      await fetch('/api/users/' + token + '/traffic', { method: 'POST', headers: {'Content-Type':'application/json'}, body: JSON.stringify({gb}) });
      load();
    }
    async function toggle(token) {
      await fetch('/api/users/' + token + '/toggle', { method: 'POST' });
      load();
    }
    async function del(token) {
      await fetch('/api/users/' + token, { method: 'DELETE' });
      load();
    }
    load();
  </script>
</body>
</html>`;

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const path = url.pathname;

    if (path === '/' && request.method === 'GET') {
      return new Response(HTML, { headers: { 'Content-Type': 'text/html; charset=utf-8' } });
    }

    if (!env.DB) {
      return new Response('KV Binding "DB" tapylmady. Worker Settings -> Bindings -> KV Namespace ("DB") goşuň.', { status: 500 });
    }

    if (path === '/api/users' && request.method === 'GET') {
      const list = await env.DB.list({ prefix: 'u:' });
      const users = [];
      for (const k of list.keys) {
        const val = await env.DB.get(k.name, 'json');
        if (val) users.push(val);
      }
      users.sort((a, b) => b.created_at - a.created_at);
      return Response.json(users);
    }

    if (path === '/api/users' && request.method === 'POST') {
      const body = await request.json();
      const token = crypto.randomUUID().replace(/-/g, '').slice(0, 12);
      const uuid = crypto.randomUUID();
      const now = Math.floor(Date.now() / 1000);
      const user = {
        token,
        name: String(body.name || 'User'),
        uuid,
        limit_gb: Number(body.limit_gb) || 10,
        used_gb: 0,
        expires_at: now + (Number(body.days) || 30) * 86400,
        active: true,
        created_at: now
      };
      await env.DB.put(`u:${token}`, JSON.stringify(user));
      return Response.json(user);
    }

    const trafMatch = path.match(/^\/api\/users\/([a-zA-Z0-9]+)\/traffic$/);
    if (trafMatch && request.method === 'POST') {
      const key = `u:${trafMatch[1]}`;
      const user = await env.DB.get(key, 'json');
      if (!user) return new Response('Not found', { status: 404 });
      const body = await request.json();
      user.used_gb = Math.max(0, user.used_gb + (Number(body.gb) || 0));
      await env.DB.put(key, JSON.stringify(user));
      return Response.json(user);
    }

    const togMatch = path.match(/^\/api\/users\/([a-zA-Z0-9]+)\/toggle$/);
    if (togMatch && request.method === 'POST') {
      const key = `u:${togMatch[1]}`;
      const user = await env.DB.get(key, 'json');
      if (!user) return new Response('Not found', { status: 404 });
      user.active = !user.active;
      await env.DB.put(key, JSON.stringify(user));
      return Response.json(user);
    }

    const delMatch = path.match(/^\/api\/users\/([a-zA-Z0-9]+)$/);
    if (delMatch && request.method === 'DELETE') {
      await env.DB.delete(`u:${delMatch[1]}`);
      return Response.json({ ok: true });
    }

    const subMatch = path.match(/^\/sub\/([a-zA-Z0-9]+)$/);
    if (subMatch && request.method === 'GET') {
      const user = await env.DB.get(`u:${subMatch[1]}`, 'json');
      if (!user) return new Response('Not found', { status: 404 });
      const now = Math.floor(Date.now() / 1000);
      if (!user.active || now > user.expires_at || user.used_gb >= user.limit_gb) {
        return new Response('Möhleti gutardy ýa-da trafik çägi doldy', { status: 403 });
      }
      const links = [
        `vless://${user.uuid}@104.16.132.229:443?encryption=none&security=tls&sni=${HOST}&fp=chrome&type=ws&host=${HOST}&path=%2Fvless#Arslan%20SERVERS%20%7C%20Germany`,
        `trojan://${user.uuid}@172.67.1.1:443?security=tls&sni=${HOST}&fp=chrome&type=ws&host=${HOST}&path=%2Ftrojan#Arslan%20SERVERS%20%7C%20USA`,
        `vless://${user.uuid}@104.21.48.1:443?encryption=none&security=tls&sni=${HOST}&fp=chrome&type=ws&host=${HOST}&path=%2Fsg#Arslan%20SERVERS%20%7C%20Singapore`
      ].join('\n');
      return new Response(btoa(links), {
        headers: { 'Content-Type': 'text/plain; charset=utf-8' }
      });
    }

    return new Response('Not found', { status: 404 });
  }
};
