const TOKEN_KEY = 'arslan_panel_jwt';
let STATE = { users: [], nodes: [] };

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
  loadAll();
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
  document.getElementById('qrImg').src = `https://api.qrserver.com/v1/create-qr-code/?size=240x240&margin=8&data=${encodeURIComponent(text)}`;
  document.getElementById('qrModal').classList.remove('hidden');
}

function closeQr() {
  document.getElementById('qrModal').classList.add('hidden');
}

function b64Utf8(str) {
  return btoa(unescape(encodeURIComponent(str)));
}

function buildLinks(user) {
  const host = location.hostname;
  return STATE.nodes.filter((n) => n.enabled !== false).map((n) => {
    const sni = n.domain || host;
    const addr = n.ip || sni;
    const tag = encodeURIComponent(`Arslan SERVERS | ${n.flag} ${n.country}${n.ms ? ` (${n.ms}ms)` : ''}`);
    const pathEnc = encodeURIComponent(n.path || '/');
    let uri = '';
    if (n.proto === 'vmess') {
      uri = 'vmess://' + b64Utf8(JSON.stringify({
        v: '2', ps: `Arslan SERVERS | ${n.flag} ${n.country}`, add: addr, port: '443',
        id: user.uuid, aid: '0', scy: 'auto', net: 'ws', type: 'none', host: sni, path: n.path || '/vmess', tls: 'tls', sni
      }));
    } else if (n.proto === 'trojan') {
      uri = `trojan://${user.uuid}@${addr}:443?security=tls&type=ws&sni=${sni}&host=${sni}&fp=chrome&path=${pathEnc}#${tag}`;
    } else if (n.proto === 'ss') {
      uri = `ss://${b64Utf8(`aes-128-gcm:${user.uuid}`)}@${addr}:443#${tag}`;
    } else {
      uri = `vless://${user.uuid}@${addr}:443?encryption=none&security=tls&type=ws&sni=${sni}&host=${sni}&fp=chrome&path=${pathEnc}#${tag}`;
    }
    return { ...n, uri };
  });
}

async function measureNode(idx) {
  const node = STATE.nodes[idx];
  if (!node) return;
  const target = node.domain ? `https://${node.domain}/cdn-cgi/trace` : `${location.origin}/?ping=${Date.now()}`;
  const t0 = performance.now();
  try {
    await fetch(target, { mode: 'no-cors', cache: 'no-store' });
    node.ms = Math.max(8, Math.round(performance.now() - t0));
  } catch {
    const t1 = performance.now();
    await fetch(`${location.origin}/?ping=${Date.now()}`, { cache: 'no-store' }).catch(() => {});
    node.ms = Math.max(15, Math.round(performance.now() - t1));
  }
}

async function scanAllNodes() {
  toast('Clean IP & ms ölçülýär...');
  for (let i = 0; i < STATE.nodes.length; i++) {
    await measureNode(i);
  }
  await saveCleanNodes(true);
  renderNodes();
  renderUsers();
  toast('MS täzelendi we KV-de saklandy');
}

function renderNodes() {
  const el = document.getElementById('nodesEditor');
  el.innerHTML = STATE.nodes.map((n, i) => `
    <div class="node-card">
      <div class="user-head">
        <strong>${n.flag} ${escapeHtml(n.country)} (${n.proto.toUpperCase()})</strong>
        <span class="ms-tag">${n.ms ? `${n.ms} ms` : '-- ms'}</span>
      </div>
      <input value="${escapeAttr(n.ip || '')}" placeholder="Clean IP" onchange="STATE.nodes[${i}].ip=this.value" />
      <input value="${escapeAttr(n.domain || '')}" placeholder="Clean SNI / Domain" onchange="STATE.nodes[${i}].domain=this.value" />
      <input value="${escapeAttr(n.dns || '')}" placeholder="DNS (DoH)" onchange="STATE.nodes[${i}].dns=this.value" />
      <div class="btn-row">
        <button class="ghost sm" onclick="measureNode(${i}).then(()=>{renderNodes();renderUsers();})">ms Barla</button>
        <button class="secondary sm" onclick="STATE.nodes[${i}].enabled=!STATE.nodes[${i}].enabled;renderNodes();">${n.enabled !== false ? 'Öçür' : 'Aç'}</button>
      </div>
    </div>
  `).join('');
}

async function saveCleanNodes(silent = false) {
  await api('/api/nodes', { method: 'POST', body: JSON.stringify({ nodes: STATE.nodes }) });
  if (!silent) toast('Clean IP & DNS sanawy saklandy');
}

function renderUsers() {
  const now = Math.floor(Date.now() / 1000);
  const users = STATE.users;
  const activeCount = users.filter((u) => u.active && now <= u.expires_at && u.used_gb < u.limit_gb).length;
  const totalQuota = users.reduce((s, u) => s + Number(u.limit_gb || 0), 0);
  const msList = STATE.nodes.map((n) => n.ms).filter((x) => typeof x === 'number');
  const bestMs = msList.length ? Math.min(...msList) : null;

  document.getElementById('statUsers').textContent = users.length;
  document.getElementById('statActive').textContent = activeCount;
  document.getElementById('statQuota').textContent = `${totalQuota} GB`;
  document.getElementById('statBestMs').textContent = bestMs ? `${bestMs} ms` : '--';

  const grid = document.getElementById('usersGrid');
  if (!users.length) {
    grid.innerHTML = '<p class="muted">Entek ulanyjy ýok.</p>';
    return;
  }

  grid.innerHTML = users.map((u) => {
    const expired = now > u.expires_at;
    const full = u.used_gb >= u.limit_gb;
    const pillClass = !u.active ? 'bad' : expired || full ? 'warn' : 'ok';
    const statusText = !u.active ? 'Öçük' : expired ? 'Möhleti geçdi' : full ? 'Limit doldy' : 'Işjeň';
    const pct = Math.min(100, Math.round((u.used_gb / Math.max(1, u.limit_gb)) * 100));
    const subUrl = `${location.origin}/sub/${u.token}`;
    const jsonUrl = `${location.origin}/sub/${u.token}/json`;
    const links = buildLinks(u);
    const jsonObj = JSON.stringify({
      title: 'Arslan SERVERS',
      active: Boolean(u.active),
      dns: STATE.nodes.map((n) => n.dns).filter(Boolean),
      servers: links.map((l) => ({ country: l.country, proto: l.proto, ip: l.ip, domain: l.domain, ms: l.ms, uri: l.uri }))
    }, null, 2);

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
          <button class="sm" onclick="copyText('${subUrl}', 'Sub link kopyalandy')">Sub Kopyala</button>
          <button class="secondary sm" data-json="${encodeURIComponent(jsonObj)}" onclick="copyText(decodeURIComponent(this.dataset.json), 'JSON kopyalandy')">JSON</button>
          <button class="ghost sm" onclick="openQr('Sub — ${escapeAttr(u.name)}', '${subUrl}')">QR</button>
          <button class="secondary sm" onclick="setUserState('${u.token}', true)">Işjeň et</button>
          <button class="ghost sm" onclick="setUserState('${u.token}', false)">Öçür</button>
          <button class="secondary sm" onclick="addGb('${u.token}', 10)">+10 GB</button>
          <button class="danger sm" onclick="deleteUser('${u.token}')">Poz</button>
        </div>

        <div class="proto-list">
          ${links.map((l) => `
            <div class="proto-row">
              <div class="proto-meta"><strong>${l.flag} ${l.country}</strong> · ${l.proto.toUpperCase()}</div>
              <span class="ms-tag">${l.ms ? `${l.ms} ms` : '-- ms'}</span>
              <div class="btn-row" style="gap:4px">
                <button class="secondary sm" data-uri="${encodeURIComponent(l.uri)}" onclick="copyText(decodeURIComponent(this.dataset.uri), '${l.proto.toUpperCase()} kopyalandy')">Kopyala</button>
                <button class="ghost sm" data-uri="${encodeURIComponent(l.uri)}" onclick="openQr('${l.country} (${l.proto.toUpperCase()})', decodeURIComponent(this.dataset.uri))">QR</button>
              </div>
            </div>
          `).join('')}
        </div>
        <div class="muted" style="margin:0">JSON URL: <code>${jsonUrl}</code></div>
      </article>
    `;
  }).join('');
}

async function loadAll() {
  const res = await api('/api/bootstrap');
  STATE = await res.json();
  renderNodes();
  renderUsers();
}

async function createUser() {
  const name = document.getElementById('nameInput').value.trim();
  const limit_gb = Number(document.getElementById('limitInput').value);
  const days = Number(document.getElementById('planInput').value);
  if (!name || !limit_gb) return toast('Ady we GB çägini giriziň');
  await api('/api/users', { method: 'POST', body: JSON.stringify({ name, limit_gb, days }) });
  document.getElementById('nameInput').value = '';
  toast('Ulanyjy döredildi');
  loadAll();
}

async function setUserState(token, active) {
  await api(`/api/users/${token}/state`, { method: 'POST', body: JSON.stringify({ active }) });
  toast(active ? 'Işjeň ýagdaýa geçirildi' : 'Öçük ýagdaýa geçirildi');
  loadAll();
}

async function addGb(token, gb) {
  await api(`/api/users/${token}/traffic`, { method: 'POST', body: JSON.stringify({ gb }) });
  toast(`+${gb} GB goşuldy`);
  loadAll();
}

async function deleteUser(token) {
  if (!confirm('Ulanyjyny pozmak isleýäňizmi?')) return;
  await api(`/api/users/${token}`, { method: 'DELETE' });
  toast('Pozuldy');
  loadAll();
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
}
function escapeAttr(s) {
  return escapeHtml(s).replace(/`/g, '');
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

document.getElementById('scanAllBtn').addEventListener('click', scanAllNodes);
document.getElementById('logoutBtn').addEventListener('click', () => {
  localStorage.removeItem(TOKEN_KEY);
  showLogin();
});

if (getAuth()) {
  api('/api/bootstrap').then((r) => (r.ok ? showApp() : showLogin())).catch(showLogin);
} else {
  showLogin();
}
