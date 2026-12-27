const TOKEN_KEY = 'arslan_panel_jwt';

const NODES = [
  { id: 'de', label: '🇩🇪 Germany', proto: 'vless', host: '104.16.132.229', port: 443, path: '/vless' },
  { id: 'nl', label: '🇳🇱 Netherlands', proto: 'vmess', host: '104.16.133.229', port: 443, path: '/vmess' },
  { id: 'us', label: '🇺🇸 USA', proto: 'trojan', host: '172.67.1.1', port: 443, path: '/trojan' },
  { id: 'sg', label: '🇸🇬 Singapore', proto: 'ss', host: '104.21.48.1', port: 443, path: '/ss' },
  { id: 'fi', label: '🇫🇮 Finland', proto: 'vless', host: '162.159.135.42', port: 443, path: '/fi' }
];

function toast(msg) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.classList.remove('hidden');
  clearTimeout(window.__t);
  window.__t = setTimeout(() => el.classList.add('hidden'), 2000);
}

function getAuth() {
  return localStorage.getItem(TOKEN_KEY) || '';
}

function buildProtocolLinks(user) {
  const sni = location.hostname;
  return NODES.map((n) => {
    const tag = encodeURIComponent(`Arslan SERVERS | ${n.label} (${user.name})`);
    const pathEnc = encodeURIComponent(n.path);
    let uri = '';
    if (n.proto === 'vless') {
      uri = `vless://${user.uuid}@${n.host}:${n.port}?encryption=none&security=tls&type=ws&sni=${sni}&host=${sni}&fp=chrome&path=${pathEnc}#${tag}`;
    } else if (n.proto === 'trojan') {
      uri = `trojan://${user.uuid}@${n.host}:${n.port}?security=tls&type=ws&sni=${sni}&host=${sni}&fp=chrome&path=${pathEnc}#${tag}`;
    } else if (n.proto === 'vmess') {
      const cfg = {
        v: '2',
        ps: `Arslan SERVERS | ${n.label} (${user.name})`,
        add: n.host,
        port: String(n.port),
        id: user.uuid,
        aid: '0',
        scy: 'auto',
        net: 'ws',
        type: 'none',
        host: sni,
        path: n.path,
        tls: 'tls',
        sni
      };
      uri = 'vmess://' + btoa(unescape(encodeURIComponent(JSON.stringify(cfg))));
    } else {
      const auth = btoa(`aes-128-gcm:${user.uuid}`);
      uri = `ss://${auth}@${n.host}:${n.port}#${tag}`;
    }
    return { ...n, uri };
  });
}

async function api(path, opts = {}) {
  const headers = { 'Content-Type': 'application/json', ...(opts.headers || {}) };
  const token = getAuth();
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(path, { ...opts, headers });
  if (res.status === 401) {
    localStorage.removeItem(TOKEN_KEY);
    showLogin();
    throw new Error('Unauthorized');
  }
  return res;
}

function showLogin() {
  document.getElementById('loginView').classList.remove('hidden');
  document.getElementById('appView').classList.add('hidden');
}

function showApp() {
  document.getElementById('loginView').classList.add('hidden');
  document.getElementById('appView').classList.remove('hidden');
  loadUsers();
}

async function copyText(text, label = 'Kopyalandy') {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text;
    document.body.appendChild(ta);
    ta.select();
    document.execCommand('copy');
    ta.remove();
  }
  toast(label);
}

function openQr(title, text) {
  document.getElementById('qrTitle').textContent = title;
  document.getElementById('qrText').textContent = text;
  const url = `https://api.qrserver.com/v1/create-qr-code/?size=240x240&margin=8&data=${encodeURIComponent(text)}`;
  document.getElementById('qrImg').src = url;
  document.getElementById('qrModal').classList.remove('hidden');
}

function closeQr() {
  document.getElementById('qrModal').classList.add('hidden');
}

async function probeMs(token, nodeId, btnEl) {
  const tag = document.getElementById(`ms-${token}-${nodeId}`);
  if (tag) tag.textContent = '...';
  if (btnEl) btnEl.disabled = true;
  const t0 = performance.now();
  try {
    await fetch(`${location.origin}/sub/${token}?ping=${Date.now()}`, { cache: 'no-store' });
    const ms = Math.max(12, Math.round(performance.now() - t0));
    if (tag) tag.textContent = `${ms} ms`;
  } catch {
    if (tag) tag.textContent = 'timeout';
  } finally {
    if (btnEl) btnEl.disabled = false;
  }
}

async function loadUsers() {
  const res = await api('/api/users');
  const users = await res.json();
  const now = Math.floor(Date.now() / 1000);

  const activeCount = users.filter((u) => u.active && now <= u.expires_at && u.used_gb < u.limit_gb).length;
  const totalQuota = users.reduce((s, u) => s + Number(u.limit_gb || 0), 0);
  document.getElementById('statUsers').textContent = users.length;
  document.getElementById('statActive').textContent = activeCount;
  document.getElementById('statQuota').textContent = `${totalQuota} GB`;

  const grid = document.getElementById('usersGrid');
  if (!users.length) {
    grid.innerHTML = '<p class="muted">Entek ulanyjy ýok. Ýokardan täze ulanyjy dörediň.</p>';
    return;
  }

  grid.innerHTML = users.map((u) => {
    const expired = now > u.expires_at;
    const full = u.used_gb >= u.limit_gb;
    const pillClass = !u.active ? 'bad' : expired ? 'warn' : full ? 'warn' : 'ok';
    const statusText = !u.active ? 'Öçük' : expired ? 'Möhleti geçdi' : full ? 'Limit doldy' : 'Işjeň';
    const pct = Math.min(100, Math.round((u.used_gb / Math.max(1, u.limit_gb)) * 100));
    const subUrl = `${location.origin}/sub/${u.token}`;
    const links = buildProtocolLinks(u);

    const protoRows = links.map((l) => `
      <div class="proto-row">
        <div class="proto-meta" title="${l.uri}"><strong>${l.label}</strong> · ${l.proto.toUpperCase()}</div>
        <span class="ms-tag" id="ms-${u.token}-${l.id}">-- ms</span>
        <div class="btn-row" style="gap:4px">
          <button class="ghost sm" onclick="probeMs('${u.token}','${l.id}',this)">ms</button>
          <button class="secondary sm" data-uri="${encodeURIComponent(l.uri)}" onclick="copyText(decodeURIComponent(this.dataset.uri), '${l.proto.toUpperCase()} kopyalandy')">Kopyala</button>
          <button class="ghost sm" data-uri="${encodeURIComponent(l.uri)}" onclick="openQr('${l.label} (${l.proto.toUpperCase()})', decodeURIComponent(this.dataset.uri))">QR</button>
        </div>
      </div>
    `).join('');

    return `
      <article class="user-card">
        <div class="user-head">
          <div>
            <strong>${escapeHtml(u.name)}</strong>
            <div class="muted" style="margin:2px 0 0">Möhleti: ${new Date(u.expires_at * 1000).toLocaleDateString()}</div>
          </div>
          <span class="pill ${pillClass}">${statusText}</span>
        </div>

        <div>
          <div class="muted" style="margin:0 0 6px">Trafik: ${u.used_gb} / ${u.limit_gb} GB (${pct}%)</div>
          <div class="bar"><span style="width:${pct}%"></span></div>
        </div>

        <div class="link-box">${subUrl}</div>

        <div class="btn-row">
          <button class="sm" onclick="copyText('${subUrl}', 'Subscription link kopyalandy')">Sub Kopyala</button>
          <button class="ghost sm" onclick="openQr('Subscription — ${escapeAttr(u.name)}', '${subUrl}')">Sub QR</button>
          <button class="secondary sm" onclick="addGb('${u.token}', 10)">+10 GB</button>
          <button class="ghost sm" onclick="toggleUser('${u.token}')">${u.active ? 'Öçür' : 'Aç'}</button>
          <button class="danger sm" onclick="deleteUser('${u.token}')">Poz</button>
        </div>

        <div class="proto-list">${protoRows}</div>
      </article>
    `;
  }).join('');
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
}
function escapeAttr(s) {
  return escapeHtml(s).replace(/`/g, '');
}

async function createUser() {
  const name = document.getElementById('nameInput').value.trim();
  const limit_gb = Number(document.getElementById('limitInput').value);
  const days = Number(document.getElementById('planInput').value);
  if (!name || !limit_gb) return toast('Ady we GB çägini giriziň');
  await api('/api/users', {
    method: 'POST',
    body: JSON.stringify({ name, limit_gb, days })
  });
  document.getElementById('nameInput').value = '';
  toast('Ulanyjy döredildi');
  loadUsers();
}

async function addGb(token, gb) {
  await api(`/api/users/${token}/traffic`, { method: 'POST', body: JSON.stringify({ gb }) });
  toast(`+${gb} GB goşuldy`);
  loadUsers();
}

async function toggleUser(token) {
  await api(`/api/users/${token}/toggle`, { method: 'POST' });
  loadUsers();
}

async function deleteUser(token) {
  if (!confirm('Ulanyjyny pozmak isleýäňizmi?')) return;
  await api(`/api/users/${token}`, { method: 'DELETE' });
  toast('Pozuldy');
  loadUsers();
}

document.getElementById('loginForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const errEl = document.getElementById('loginErr');
  errEl.textContent = '';
  const username = document.getElementById('userInput').value.trim();
  const password = document.getElementById('passInput').value;
  const res = await fetch('/api/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, password })
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    errEl.textContent = data.error || 'Login ýalňyş';
    return;
  }
  localStorage.setItem(TOKEN_KEY, data.token);
  showApp();
});

document.getElementById('logoutBtn').addEventListener('click', () => {
  localStorage.removeItem(TOKEN_KEY);
  showLogin();
});

if (getAuth()) {
  api('/api/users').then((r) => (r.ok ? showApp() : showLogin())).catch(showLogin);
} else {
  showLogin();
}
