let servers = [];
let activeId = null;
let fileDirHistory = [];
let currentEditPath = null;
let cmdHistory = [];
let cmdIdx = -1;
let selectedLoader = 'paper';

// ── Detect Electron ─────────────────────────────────────────────────
const isElectron = !!(window.api);

const mockApi = {
  minimize: () => {},
  maximize: () => {},
  close: () => {},
  loadServers: async () => [],
  saveServers: async (s) => true,
  serverStatus: (id) => {
    const s = servers.find(x => x.id === id);
    return { running: s?._running || false };
  },
  startServer: async (cfg) => { await pause(800); return { success: true }; },
  stopServer: async (id) => { await pause(500); return { success: true }; },
  restartServer: async (cfg) => { await pause(1500); return { success: true }; },
  sendCommand: async (id, cmd) => {
    await pause(200);
    const responses = {
      'help': '[Server] Available commands: help, list, say, stop, op, gamemode, give, tp, time, weather',
      'list': '[Server] There are 3/20 players online: Steve, Alex, Notch',
      'time set day': '[Server] Set the time to 1000',
      'weather clear': '[Server] Changing to clear weather',
    };
    const resp = responses[cmd] || `[Server] Unknown or executed: ${cmd}`;
    setTimeout(() => appendLog(resp, 'info'), 300);
  },
  fetchPaperVersions: async () => {
    await pause(300);
    return ['1.21.4','1.21.3','1.21.1','1.20.6','1.20.4','1.20.2','1.20.1','1.19.4','1.18.2','1.16.5'];
  },
  fetchVanillaVersions: async () => {
    await pause(300);
    return ['1.21.4','1.21.3','1.21.1','1.20.6','1.20.4','1.20.1','1.19.4','1.18.2'];
  },
  fetchSpigotVersions: async () => {
    await pause(300);
    return ['1.21.4','1.21.1','1.20.4','1.20.1','1.19.4','1.18.2','1.16.5'];
  },
  createServer: async ({ id }) => {
    for (let i = 0; i <= 100; i += 5) {
      await pause(60);
      const msgs = ['Initialisation...','Telechargement...','Telechargement en cours...','Configuration EULA...','Preparation...','Finalisation...'];
      const msg = msgs[Math.min(Math.floor(i / 20), msgs.length - 1)];
      document.getElementById('createProgress').classList.add('show');
      document.getElementById('progMsg').textContent = msg;
      document.getElementById('progPct').textContent = i + '%';
      document.getElementById('progFill').style.width = i + '%';
    }
    return { success: true, serverPath: `/servers/${id}`, jarPath: `/servers/${id}/server.jar` };
  },
  openFolderDialog: async () => '/home/user/minecraft-servers',
  openFileDialog: async () => '/home/user/file.txt',
  listFiles: async (dir) => { await pause(200); return generateMockFiles(dir); },
  readFile: async (p) => {
    await pause(150);
    const contents = {
      'server.properties': '# Minecraft server properties\nserver-port=25565\ngamemode=survival\ndifficulty=normal\nmax-players=20\nmotd=A Minecraft Server\nspawn-protection=16\nview-distance=10\nonline-mode=true\nenable-command-block=false\nallow-flight=false\nlevel-name=world',
      'eula.txt': '# EULA\neula=true',
      'ops.json': '[\n  {\n    "uuid": "069a79f4-44e9-4726-a5be-fca90e38aaf5",\n    "name": "Notch",\n    "level": 4\n  }\n]',
      'whitelist.json': '[]',
      'banned-players.json': '[]',
      'bukkit.yml': '# Bukkit configuration\nsettings:\n  allow-end: true\n  warn-on-overload: true',
      'spigot.yml': '# Spigot configuration\nconfig-version: 12\nsettings:\n  bungeecord: false',
    };
    const fname = p.split('/').pop();
    return { success: true, content: contents[fname] || `# ${fname}\n# Content here` };
  },
  writeFile: async (p, c) => { await pause(200); return { success: true }; },
  deleteFile: async (p) => { await pause(200); return { success: true }; },
  openInExplorer: (p) => {},
  renameFile:      async (o, n)      => { await pause(150); return { success: true }; },
  createDirectory: async (p)         => { await pause(150); return { success: true }; },
  uploadFile:      async (d, n, b64) => { await pause(300); return { success: true }; },
  moveFile:        async (s, d)      => { await pause(150); return { success: true }; },
  downloadFile:    async (p)         => { await pause(150); return { success: true, base64: '', name: p.split('/').pop() }; },
  getPlayers: async () => {
    await pause(300);
    return [
      { name: 'Steve',    uuid: '069a79f4-44e9-4726-a5be-fca90e38aaf5' },
      { name: 'Alex',     uuid: '6ab4317889fd49089f78de5a34b73c65' },
      { name: 'Notch',    uuid: '069a79f444e94726a5befca90e38aaf5' },
      { name: 'Herobrine',uuid: 'f84c6a790a4e45e0879bcd49ebd4c4e2' },
      { name: 'Dream',    uuid: 'ec70bcaf702f4bb8b48d276fa52a780c' },
    ];
  },
  getPlayerData: async ({ uuid, name }) => {
    await pause(600);
    return generateMockPlayerData(name || 'Steve');
  },
  listBackups: async (dir) => {
    await pause(200);
    return [
      { name: 'backup-2026-03-02-18h00.zip', size: 52428800, date: '2026-03-02T18:00:00', path: `${dir}/backup-2026-03-02-18h00.zip` },
      { name: 'backup-2026-03-01-00h00.zip', size: 48234567, date: '2026-03-01T00:00:00', path: `${dir}/backup-2026-03-01-00h00.zip` },
      { name: 'backup-2026-02-28-12h00.zip', size: 45123456, date: '2026-02-28T12:00:00', path: `${dir}/backup-2026-02-28-12h00.zip` },
    ];
  },
  createBackup: async ({ id }) => {
    for (let i = 0; i <= 100; i += 2) {
      await pause(40);
      document.getElementById('backupProg').classList.add('show');
      document.getElementById('bpFill').style.width = i + '%';
      document.getElementById('bpPct').textContent = i + '%';
    }
    return { success: true, file: `backup-${Date.now()}.zip`, size: 52428800 };
  },
  restoreBackup: async (cfg) => { await pause(1500); return { success: true }; },
  deleteBackup: async (p) => { await pause(300); return { success: true }; },
  scheduleBackup: async (cfg) => { await pause(200); return { success: true }; },
  onConsoleOut: (cb) => {},
  onServerStopped: (cb) => {},
  onBackupProgress: (cb) => {},
  onBackupDone: (cb) => {},
  onCreateProgress: (cb) => {},
};

const _api = window.api || mockApi;

function pause(ms) { return new Promise(r => setTimeout(r, ms)); }

function generateMockFiles(dir) {
  const depth = (dir.match(/\//g) || []).length;
  if (depth > 5) {
    return [
      { name: 'config.yml', isDirectory: false, size: 1234, path: dir + '/config.yml' },
      { name: 'data.json', isDirectory: false, size: 5678, path: dir + '/data.json' },
    ];
  }
  return [
    { name: 'world',               isDirectory: true,  size: 0,        path: dir + '/world' },
    { name: 'plugins',             isDirectory: true,  size: 0,        path: dir + '/plugins' },
    { name: 'logs',                isDirectory: true,  size: 0,        path: dir + '/logs' },
    { name: 'config',              isDirectory: true,  size: 0,        path: dir + '/config' },
    { name: 'server.properties',   isDirectory: false, size: 1024,     path: dir + '/server.properties' },
    { name: 'eula.txt',            isDirectory: false, size: 128,      path: dir + '/eula.txt' },
    { name: 'ops.json',            isDirectory: false, size: 256,      path: dir + '/ops.json' },
    { name: 'whitelist.json',      isDirectory: false, size: 2,        path: dir + '/whitelist.json' },
    { name: 'banned-players.json', isDirectory: false, size: 2,        path: dir + '/banned-players.json' },
    { name: 'bukkit.yml',          isDirectory: false, size: 512,      path: dir + '/bukkit.yml' },
    { name: 'spigot.yml',          isDirectory: false, size: 768,      path: dir + '/spigot.yml' },
    { name: 'server.jar',          isDirectory: false, size: 45678912, path: dir + '/server.jar' },
  ];
}

// ══════════════════════════════════════
// BOOT
// ══════════════════════════════════════
document.addEventListener('DOMContentLoaded', async () => {
  document.getElementById('tbMin').onclick   = () => _api.minimize();
  document.getElementById('tbMax').onclick   = () => _api.maximize();
  document.getElementById('tbClose').onclick = () => _api.close();

  servers = (await _api.loadServers()) || [];
  renderHome();

  _api.onConsoleOut((data) => {
    if (data && typeof data === 'object') {
      appendLog(data.line || data.msg || data.data || data.text || JSON.stringify(data), 'info');
    } else {
      appendLog(String(data), 'info');
    }
  });

  _api.onServerStopped((data) => {
    const id = data?.id || activeId;
    const s = servers.find(x => x.id === id);
    if (s) {
      s._running = false;
      if (activeId === id) {
        setRunning(false);
        appendLog('[Server] Serveur arrete.', 'sys');
      }
      renderHome();
    }
  });

  _api.onCreateProgress((data) => {
    const prog = document.getElementById('createProgress');
    prog.classList.add('show');
    if (data.msg) document.getElementById('progMsg').textContent = data.msg;
    const pct = data.pct ?? data.percent ?? 0;
    document.getElementById('progPct').textContent = Math.round(pct) + '%';
    document.getElementById('progFill').style.width = Math.round(pct) + '%';
  });

  _api.onBackupProgress((data) => {
    document.getElementById('backupProg').classList.add('show');
    const pct = data.pct ?? data.percent ?? 0;
    document.getElementById('bpFill').style.width = Math.round(pct) + '%';
    document.getElementById('bpPct').textContent = Math.round(pct) + '%';
  });

  _api.onBackupDone((data) => {
    document.getElementById('backupProg').classList.remove('show');
    if (data.success) {
      toast('Backup cree !', 'ok');
      const s = servers.find(x => x.id === activeId);
      if (s) loadBackups(s);
    } else {
      toast('Erreur backup : ' + (data.error || 'Inconnu'), 'err');
    }
  });

  document.getElementById('btnNewServer').onclick   = showCreate;
  document.getElementById('btnEmptyCreate').onclick = showCreate;

  setupCreate();
  setupConsole();
  setupFiles();
  setupPlayerModal();

  document.getElementById('btnBackDash').onclick = () => {
    activeId = null;
    goTo('home');
    renderHome();
  };
  document.getElementById('btnBackCreate').onclick = () => {
    goTo('home');
    renderHome();
  };

  document.addEventListener('click', (e) => {
    const btn = e.target.closest('.btn');
    if (!btn || btn.disabled) return;
    const ripple = document.createElement('span');
    ripple.className = 'ripple';
    const rect = btn.getBoundingClientRect();
    ripple.style.left = (e.clientX - rect.left) + 'px';
    ripple.style.top  = (e.clientY - rect.top)  + 'px';
    btn.style.position = 'relative';
    btn.style.overflow = 'hidden';
    btn.appendChild(ripple);
    setTimeout(() => ripple.remove(), 600);
  });
});

// ══════════════════════════════════════
// NAVIGATION
// ══════════════════════════════════════
function goTo(screen) {
  document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
  const el = document.getElementById('screen-' + screen);
  requestAnimationFrame(() => el.classList.add('active'));
}

// ══════════════════════════════════════
// HOME
// ══════════════════════════════════════
function renderHome() {
  const grid  = document.getElementById('serverGrid');
  const empty = document.getElementById('homeEmpty');

  if (!servers.length) {
    empty.style.display = 'flex';
    grid.style.display  = 'none';
    return;
  }

  empty.style.display = 'none';
  grid.style.display  = 'grid';

  grid.innerHTML = servers.map((s, i) => `
    <div class="srv-card ${s._running ? 'online' : ''}" data-id="${s.id}" style="animation-delay:${i * 0.06}s">
      <div class="srv-card-top">
        <div class="srv-card-icon">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5">
            <path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/>
            <polyline points="3.27 6.96 12 12.01 20.73 6.96"/>
            <line x1="12" y1="22.08" x2="12" y2="12"/>
          </svg>
        </div>
        <div class="srv-card-info">
          <div class="srv-card-name">${esc(s.name)}</div>
          <div class="srv-card-meta">
            <span class="chip ${s.loader}">${s.loader}</span>
            <span class="chip chip-ver">${s.version}</span>
          </div>
        </div>
        <div class="srv-card-arrow">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">
            <polyline points="9 18 15 12 9 6"/>
          </svg>
        </div>
      </div>
      <div class="srv-card-bottom">
        <div class="srv-card-status">
          <div class="status-dot ${s._running ? 'on' : ''}"></div>
          ${s._running ? 'En ligne' : 'Eteint'}
        </div>
        <div class="srv-card-port">:${s.port || 25565}</div>
      </div>
    </div>
  `).join('');

  grid.querySelectorAll('.srv-card').forEach(card => {
    card.onclick = () => openServer(card.dataset.id);
  });
}

// ══════════════════════════════════════
// OPEN SERVER DASHBOARD
// ══════════════════════════════════════
async function openServer(id) {
  activeId = id;
  const s = servers.find(x => x.id === id);
  if (!s) return;

  goTo('dash');

  document.getElementById('dashName').textContent          = s.name;
  document.getElementById('dashLoaderChip').textContent    = s.loader;
  document.getElementById('dashLoaderChip').className      = `chip ${s.loader}`;
  document.getElementById('dashVerChip').textContent       = s.version;

  const { running } = await _api.serverStatus(id);
  s._running = running;
  setRunning(running);

  document.getElementById('dashStart').onclick   = () => doStart(s);
  document.getElementById('dashStop').onclick    = () => doStop(s);
  document.getElementById('dashRestart').onclick = () => doRestart(s);

  document.querySelectorAll('.tab').forEach(btn => {
    btn.onclick = () => switchTab(btn.dataset.tab, s);
  });
  switchTab('console', s);

  document.getElementById('consoleOut').innerHTML = '';
  appendLog('MinePanel v5 -- Console', 'sys');
  appendLog(`Serveur: ${s.name} | ${s.loader} ${s.version}`, 'sys');
  appendLog('En attente de demarrage...', 'info');
}

function setRunning(running) {
  const dot = document.getElementById('dashDot');
  dot.className = 'dash-status-dot' + (running ? ' on' : '');
  document.getElementById('dashStart').disabled   = running;
  document.getElementById('dashStop').disabled    = !running;
  document.getElementById('dashRestart').disabled = !running;
}

// ══════════════════════════════════════
// TABS
// ══════════════════════════════════════
function switchTab(tab, s) {
  document.querySelectorAll('.tab').forEach(b  => b.classList.toggle('active', b.dataset.tab === tab));
  document.querySelectorAll('.pane').forEach(p => p.classList.toggle('active', p.id === 'pane-' + tab));
  if (tab === 'files')    { fileDirHistory = []; openDir(s.serverPath); }
  if (tab === 'players')  loadPlayers(s);
  if (tab === 'backups')  loadBackups(s);
  if (tab === 'settings') fillSettings(s);
  if (tab === 'logs')     loadLogs(s);
  if (tab === 'chat')     initChat(s);
}

// ══════════════════════════════════════
// SERVER ACTIONS
// ══════════════════════════════════════
async function doStart(s) {
  document.getElementById('dashDot').className = 'dash-status-dot loading';
  appendLog('\nDemarrage du serveur...', 'sys');

  const res = await _api.startServer({ id: s.id, serverPath: s.serverPath, jarPath: s.jarPath, minRam: s.minRam || 512, maxRam: s.maxRam || 2048 });
  if (res.success !== false) {
    s._running = true;
    setRunning(true);
    renderHome();
    toast('Serveur demarre !', 'ok');

    if (!isElectron) {
      const logs = [
        '[Server] Starting minecraft server version ' + s.version,
        '[Server] Loading properties',
        '[Server] Default game type: SURVIVAL',
        '[Server] Preparing level "world"',
        '[Server] Preparing spawn area: 48%',
        '[Server] Preparing spawn area: 91%',
        '[Server] Done (4.2s)! For help, type "help"',
      ];
      for (const log of logs) { await pause(300); appendLog(log, 'info'); }
      appendLog('[Server] Serveur pret !', 'success');
    }
  } else {
    setRunning(false);
    toast('Erreur : ' + (res.error || 'Echec du demarrage'), 'err');
  }
}

async function doStop(s) {
  appendLog('\nArret du serveur...', 'sys');
  const res = await _api.stopServer(s.id);
  if (res.success !== false) {
    toast('Arret en cours...', 'info');
    if (!isElectron) {
      await pause(1200);
      s._running = false;
      setRunning(false);
      appendLog('[Server] Saving worlds...', 'info');
      await pause(400);
      appendLog('[Server] Saving players...', 'info');
      await pause(300);
      appendLog('Serveur arrete (code 0)', 'sys');
      renderHome();
    }
  } else {
    toast('Erreur : ' + (res.error || 'Echec'), 'err');
  }
}

async function doRestart(s) {
  toast('Redemarrage...', 'info');
  if (isElectron) {
    appendLog('\nRedemarrage du serveur...', 'sys');
    const res = await _api.restartServer({ id: s.id, serverPath: s.serverPath, jarPath: s.jarPath, minRam: s.minRam || 512, maxRam: s.maxRam || 2048 });
    if (res && res.success !== false) {
      s._running = true;
      setRunning(true);
      toast('Serveur redemarre !', 'ok');
    } else {
      toast('Erreur : ' + (res?.error || 'Echec'), 'err');
    }
  } else {
    await doStop(s);
    await pause(1500);
    await doStart(s);
  }
}

async function doDelete(s) {
  const ok = await showConfirmDialog(`Supprimer "${s.name}" de MinePanel ?\n(Les fichiers sur le disque ne sont PAS supprimes)`);
  if (!ok) return;
  servers = servers.filter(x => x.id !== s.id);
  await _api.saveServers(servers.map(({ _running, ...x }) => x));
  activeId = null;
  goTo('home');
  renderHome();
  toast('Serveur supprime', 'ok');
}

// ══════════════════════════════════════
// CREATE SERVER
// ══════════════════════════════════════
function showCreate() {
  goTo('create');
  document.getElementById('createProgress').classList.remove('show');
  document.getElementById('btnDoCreate').disabled = false;
  document.getElementById('newName').value    = '';
  document.getElementById('newPort').value    = '25565';
  document.getElementById('newMinRam').value  = '512';
  document.getElementById('newMaxRam').value  = '2048';
  document.getElementById('newDir').value     = '';
  loadVersions('paper');
}

function setupCreate() {
  document.querySelectorAll('.loader-card').forEach(card => {
    card.onclick = () => {
      document.querySelectorAll('.loader-card').forEach(c => c.classList.remove('selected'));
      card.classList.add('selected');
      selectedLoader = card.dataset.loader;
      loadVersions(selectedLoader);
    };
  });

  document.getElementById('btnBrowseDir').onclick = async () => {
    const p = await _api.openFolderDialog();
    if (p) document.getElementById('newDir').value = p;
  };

  document.getElementById('btnDoCreate').onclick = doCreateServer;
}

async function loadVersions(loader) {
  const sel = document.getElementById('newVersion');
  sel.innerHTML = '<option>Chargement...</option>';
  sel.disabled = true;
  let versions = [];
  try {
    if (loader === 'paper')        versions = await _api.fetchPaperVersions();
    else if (loader === 'vanilla') versions = await _api.fetchVanillaVersions();
    else                           versions = await _api.fetchSpigotVersions();
  } catch {
    versions = ['1.21.4','1.21.1','1.20.4','1.20.1','1.19.4','1.18.2'];
  }
  sel.innerHTML = versions.map(v => `<option value="${v}">${v}</option>`).join('');
  sel.disabled = false;
}

async function doCreateServer() {
  const name      = document.getElementById('newName').value.trim();
  const port      = parseInt(document.getElementById('newPort').value) || 25565;
  const version   = document.getElementById('newVersion').value;
  const minRam    = parseInt(document.getElementById('newMinRam').value) || 512;
  const maxRam    = parseInt(document.getElementById('newMaxRam').value) || 2048;
  const serverDir = document.getElementById('newDir').value.trim();

  if (!name)      { toast('Entrez un nom', 'err'); return; }
  if (!serverDir) { toast('Choisissez un dossier', 'err'); return; }
  if (!version || version === 'Chargement...') { toast('Choisissez une version', 'err'); return; }

  const id  = Date.now().toString(36) + Math.random().toString(36).slice(2);
  const btn = document.getElementById('btnDoCreate');
  btn.disabled = true;

  const res = await _api.createServer({ id, name, version, loader: selectedLoader, minRam, maxRam, port, serverDir });
  btn.disabled = false;

  if (res.success) {
    const srv = {
      id, name, version, loader: selectedLoader,
      minRam, maxRam, port,
      serverPath: res.serverPath,
      jarPath:    res.jarPath,
      backupPath: '/backups/' + id,
      _running:   false,
    };
    servers.push(srv);
    await _api.saveServers(servers.map(({ _running, ...s }) => s));
    toast(`"${name}" cree !`, 'ok');
    openServer(id);
  } else {
    toast('Erreur : ' + res.error, 'err');
    document.getElementById('createProgress').classList.remove('show');
  }
}

// ══════════════════════════════════════
// CONSOLE
// ══════════════════════════════════════
function setupConsole() {
  document.getElementById('btnSendCmd').onclick  = sendCmd;
  document.getElementById('btnClearCon').onclick = () => {
    document.getElementById('consoleOut').innerHTML = '';
    toast('Console videe', 'info');
  };
  document.getElementById('consoleIn').addEventListener('keydown', e => {
    if (e.key === 'Enter') { sendCmd(); return; }
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (cmdIdx < cmdHistory.length - 1) { cmdIdx++; document.getElementById('consoleIn').value = cmdHistory[cmdHistory.length - 1 - cmdIdx]; }
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (cmdIdx > 0) { cmdIdx--; document.getElementById('consoleIn').value = cmdHistory[cmdHistory.length - 1 - cmdIdx]; }
      else { cmdIdx = -1; document.getElementById('consoleIn').value = ''; }
    }
  });
}

function appendLog(text, type = 'info') {
  const out = document.getElementById('consoleOut');
  let cls = 'cl-info';
  if (/\[ERROR\]|ERROR|Exception|FATAL/.test(text))              cls = 'cl-error';
  else if (/\[WARN\]|WARN/.test(text))                           cls = 'cl-warn';
  else if (/Done \(|joined the game|logged in|pret|Preparing spawn/.test(text)) cls = 'cl-success';
  else if (type === 'cmd')   cls = 'cl-cmd';
  else if (type === 'sys')   cls = 'cl-sys';
  else if (type === 'warn')  cls = 'cl-warn';
  else if (type === 'error') cls = 'cl-error';

  const p  = document.createElement('p');
  p.className = `cl ${cls}`;
  const now = new Date();
  const ts  = `[${String(now.getHours()).padStart(2,'0')}:${String(now.getMinutes()).padStart(2,'0')}:${String(now.getSeconds()).padStart(2,'0')}]`;
  p.textContent = `${ts} ${text.replace(/\r?\n$/, '')}`;
  out.appendChild(p);
  out.scrollTop = out.scrollHeight;

  // Feed chat panel if it's a player chat line
  const chatMatch = text.match(/<(\w+)>\s(.+)/);
  if (chatMatch) {
    addChatMessage(chatMatch[1], chatMatch[2], false);
  }
  // Feed join/leave as system messages
  if (/joined the game|left the game|lost connection/.test(text)) {
    const sysMatch = text.match(/\]\s(.+)/);
    if (sysMatch) addChatMessage('', sysMatch[1], true);
  }
}

async function sendCmd() {
  const input = document.getElementById('consoleIn');
  const cmd   = input.value.trim();
  if (!cmd) return;
  const s = servers.find(x => x.id === activeId);
  if (!s?._running) { toast('Le serveur n\'est pas demarre', 'err'); return; }
  cmdHistory.push(cmd);
  cmdIdx = -1;
  appendLog('> ' + cmd, 'cmd');
  input.value = '';
  await _api.sendCommand(activeId, cmd);
}

// ══════════════════════════════════════
// FILE MANAGER — Advanced
// ══════════════════════════════════════
let dragSrcPath = null;

function setupFiles() {
  document.getElementById('btnFileBack').onclick = () => {
    if (fileDirHistory.length) openDir(fileDirHistory.pop());
  };
  document.getElementById('btnOpenExp').onclick = () => {
    const s = servers.find(x => x.id === activeId);
    if (s) _api.openInExplorer(s.serverPath);
  };
  document.getElementById('btnCloseEditor').onclick = () => {
    document.getElementById('editorPanel').style.display = 'none';
    currentEditPath = null;
  };
  document.getElementById('btnSaveFile').onclick = saveFile;

  document.getElementById('btnNewFolder').onclick = async () => {
    const name = await showInputDialog('Nouveau dossier', 'Nom du dossier :');
    if (!name) return;
    const cur = document.getElementById('fileBreadcrumb').textContent;
    const sep = cur.includes('\\') ? '\\' : '/';
    const newDir = cur.replace(/[\\/]+$/, '') + sep + name;
    const r = await _api.createDirectory(newDir);
    if (r.success) { toast('Dossier créé', 'ok'); openDir(cur); }
    else toast('Erreur : ' + r.error, 'err');
  };

  document.getElementById('btnUploadFile').onclick = () => {
    document.getElementById('fileUploadInput').click();
  };

  document.getElementById('fileUploadInput').onchange = async (e) => {
    const files = Array.from(e.target.files);
    if (!files.length) return;
    const cur = document.getElementById('fileBreadcrumb').textContent;
    let done = 0;
    for (const file of files) {
      const b64 = await fileToBase64(file);
      const r = await _api.uploadFile(cur, file.name, b64);
      if (r.success) done++;
      else toast('Erreur upload : ' + file.name, 'err');
    }
    toast(`${done} fichier(s) uploadé(s)`, 'ok');
    openDir(cur);
    e.target.value = '';
  };

  const fileList = document.getElementById('fileList');
  fileList.addEventListener('dragover', (e) => { e.preventDefault(); fileList.classList.add('drag-over'); });
  fileList.addEventListener('dragleave', () => fileList.classList.remove('drag-over'));
  fileList.addEventListener('drop', async (e) => {
    e.preventDefault();
    fileList.classList.remove('drag-over');
    const cur = document.getElementById('fileBreadcrumb').textContent;
    if (e.dataTransfer.files.length) {
      const files = Array.from(e.dataTransfer.files);
      let done = 0;
      for (const file of files) {
        const b64 = await fileToBase64(file);
        const r = await _api.uploadFile(cur, file.name, b64);
        if (r.success) done++;
      }
      toast(`${done} fichier(s) uploadé(s)`, 'ok');
      openDir(cur);
      return;
    }
    if (dragSrcPath && dragSrcPath !== cur) {
      const r = await _api.moveFile(dragSrcPath, cur);
      if (r.success) { toast('Déplacé', 'ok'); openDir(cur); }
      else toast('Erreur : ' + r.error, 'err');
      dragSrcPath = null;
    }
  });
}

async function openDir(dir) {
  document.getElementById('fileBreadcrumb').textContent = dir;
  const list = document.getElementById('fileList');
  list.innerHTML = '<div class="empty-msg">Chargement...</div>';

  const items = await _api.listFiles(dir);
  if (!items || items.error) {
    list.innerHTML = `<div class="empty-msg">${items?.error || 'Erreur'}</div>`;
    return;
  }
  list.innerHTML = '';

  const sep = dir.includes('\\') ? '\\' : '/';

  if (fileDirHistory.length > 0) {
    const row = makeFileRow('..', '..', '', 'is-back');
    row.onclick = () => openDir(fileDirHistory.pop());
    list.appendChild(row);
  }

  items
    .sort((a, b) => b.isDirectory - a.isDirectory || a.name.localeCompare(b.name))
    .forEach((item, i) => {
      const row = makeFileRow(
        item.isDirectory ? 'dir' : fileIcon(item.name),
        item.name,
        item.isDirectory ? '' : fmtSize(item.size),
        item.isDirectory ? 'is-dir' : '',
        true,
        item.path
      );
      row.style.animationDelay = (i * 0.03) + 's';
      row.setAttribute('draggable', 'true');
      row.setAttribute('data-path', item.path);

      row.addEventListener('dragstart', (e) => {
        dragSrcPath = item.path;
        e.dataTransfer.effectAllowed = 'move';
        row.style.opacity = '0.5';
      });
      row.addEventListener('dragend', () => { row.style.opacity = '1'; });

      if (item.isDirectory) {
        row.addEventListener('dragover', (e) => { e.preventDefault(); row.classList.add('drag-row-over'); });
        row.addEventListener('dragleave', () => row.classList.remove('drag-row-over'));
        row.addEventListener('drop', async (e) => {
          e.preventDefault(); e.stopPropagation();
          row.classList.remove('drag-row-over');
          if (!dragSrcPath || dragSrcPath === item.path) return;
          const r = await _api.moveFile(dragSrcPath, item.path);
          if (r.success) { toast('Déplacé dans ' + item.name, 'ok'); openDir(dir); }
          else toast('Erreur : ' + r.error, 'err');
          dragSrcPath = null;
        });
        row.onclick = () => { fileDirHistory.push(dir); openDir(item.path); };
      } else {
        row.querySelector('[data-action="edit"]')?.addEventListener('click', e => {
          e.stopPropagation();
          openEditor(item.path, item.name);
        });
        row.querySelector('[data-action="dl"]')?.addEventListener('click', async e => {
          e.stopPropagation();
          const r = await _api.downloadFile(item.path);
          if (!r.success) { toast('Erreur download', 'err'); return; }
          if (r.base64) {
            const blob = b64ToBlob(r.base64);
            const url  = URL.createObjectURL(blob);
            const a    = document.createElement('a');
            a.href = url; a.download = r.name; a.click();
            URL.revokeObjectURL(url);
          }
          toast('Téléchargement : ' + item.name, 'ok');
        });
        row.querySelector('[data-action="ren"]')?.addEventListener('click', async e => {
          e.stopPropagation();
          const newName = await showInputDialog('Renommer', 'Nouveau nom :', item.name);
          if (!newName || newName === item.name) return;
          const parentDir = item.path.substring(0, item.path.lastIndexOf(sep));
          const newPath = parentDir + sep + newName;
          const r = await _api.renameFile(item.path, newPath);
          if (r.success) { toast('Renommé', 'ok'); openDir(dir); }
          else toast('Erreur : ' + r.error, 'err');
        });
        row.querySelector('[data-action="del"]')?.addEventListener('click', async e => {
          e.stopPropagation();
          const ok = await showConfirmDialog('Supprimer ' + item.name + ' ?');
          if (!ok) return;
          const r = await _api.deleteFile(item.path);
          if (r.success) { toast('Supprimé', 'ok'); openDir(dir); }
          else toast('Erreur : ' + r.error, 'err');
        });
      }
      list.appendChild(row);
    });
}

function makeFileRow(icon, name, size, extraClass = '', showActions = false, itemPath = '') {
  const div = document.createElement('div');
  div.className = `file-row ${extraClass}`;
  const isDir = icon === 'dir';
  const iconSvg = isDir
    ? '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/></svg>'
    : `<span style="font-size:10px;font-weight:700;color:var(--text3)">${icon}</span>`;

  div.innerHTML = `
    <span class="frow-icon ${isDir ? 'dir' : ''}">${iconSvg}</span>
    <span class="frow-name">${esc(name)}</span>
    <span class="frow-size">${size}</span>
    ${showActions && !isDir ? `
    <div class="frow-actions">
      <button class="btn btn-ghost btn-sm" data-action="edit" title="Éditer">✎</button>
      <button class="btn btn-ghost btn-sm" data-action="dl"  title="Télécharger">↓</button>
      <button class="btn btn-ghost btn-sm" data-action="ren" title="Renommer">⟳</button>
      <button class="btn btn-sm" style="background:rgba(239,68,68,0.08);color:var(--red);border:1px solid rgba(239,68,68,0.25)" data-action="del" title="Supprimer">✕</button>
    </div>` : showActions && isDir ? `
    <div class="frow-actions">
      <button class="btn btn-ghost btn-sm" data-action="ren" title="Renommer">⟳</button>
      <button class="btn btn-sm" style="background:rgba(239,68,68,0.08);color:var(--red);border:1px solid rgba(239,68,68,0.25)" data-action="del" title="Supprimer">✕</button>
    </div>` : ''}
  `;

  if (isDir && showActions && itemPath) {
    const sep = itemPath.includes('\\') ? '\\' : '/';
    div.querySelector('[data-action="ren"]')?.addEventListener('click', async e => {
      e.stopPropagation();
      const cur = document.getElementById('fileBreadcrumb').textContent;
      const newName = await showInputDialog('Renommer', 'Nouveau nom :', name);
      if (!newName || newName === name) return;
      const parentDir = itemPath.substring(0, itemPath.lastIndexOf(sep));
      const newPath = parentDir + sep + newName;
      const r = await _api.renameFile(itemPath, newPath);
      if (r.success) { toast('Renommé', 'ok'); openDir(cur); }
      else toast('Erreur : ' + r.error, 'err');
    });
    div.querySelector('[data-action="del"]')?.addEventListener('click', async e => {
      e.stopPropagation();
      const cur = document.getElementById('fileBreadcrumb').textContent;
      const ok = await showConfirmDialog('Supprimer le dossier "' + name + '" et son contenu ?');
      if (!ok) return;
      const r = await _api.deleteFile(itemPath);
      if (r.success) { toast('Supprimé', 'ok'); openDir(cur); }
      else toast('Erreur : ' + r.error, 'err');
    });
  }
  return div;
}

async function openEditor(path, name) {
  const res = await _api.readFile(path);
  if (!res.success) { toast('Erreur : ' + res.error, 'err'); return; }
  currentEditPath = path;
  document.getElementById('editorFname').textContent = name;
  document.getElementById('editorArea').value = res.content;
  document.getElementById('editorPanel').style.display = 'flex';
}

async function saveFile() {
  if (!currentEditPath) return;
  const res = await _api.writeFile(currentEditPath, document.getElementById('editorArea').value);
  if (res.success) toast('Sauvegardé !', 'ok');
  else toast('Erreur : ' + res.error, 'err');
}

function fileIcon(name) {
  const ext = name.split('.').pop().toLowerCase();
  const m = { jar:'JAR', json:'JSON', yml:'YML', yaml:'YML', txt:'TXT', log:'LOG', properties:'CFG', zip:'ZIP', bat:'BAT', sh:'SH', toml:'TOML', xml:'XML' };
  return m[ext] || 'FILE';
}

function fileToBase64(file) {
  return new Promise((res, rej) => {
    const r = new FileReader();
    r.onload  = () => res(r.result.split(',')[1]);
    r.onerror = rej;
    r.readAsDataURL(file);
  });
}

function b64ToBlob(b64) {
  const bytes = atob(b64);
  const arr   = new Uint8Array(bytes.length);
  for (let i = 0; i < bytes.length; i++) arr[i] = bytes.charCodeAt(i);
  return new Blob([arr]);
}

// ══════════════════════════════════════
// PLAYERS
// ══════════════════════════════════════
async function loadPlayers(s) {
  const grid = document.getElementById('playerGrid');
  grid.innerHTML = '<div class="empty-msg">Chargement...</div>';
  document.getElementById('btnRefreshPlayers').onclick = () => loadPlayers(s);

  const players = await _api.getPlayers(s.serverPath);
  if (!players.length) {
    grid.innerHTML = '<div class="empty-msg">Aucun joueur connu</div>';
    return;
  }

  grid.innerHTML = players.map((p, i) => `
    <div class="player-card" data-uuid="${esc(p.uuid)}" data-name="${esc(p.name)}" style="animation-delay:${i * 0.06}s">
      <div class="player-av">
        <img src="https://mc-heads.net/avatar/${p.name}/40" alt="${esc(p.name)}" crossorigin="anonymous" onerror="this.style.display='none'" />
      </div>
      <div>
        <div class="player-name">${esc(p.name)}</div>
        <div class="player-uuid">${(p.uuid || '').substring(0, 20)}…</div>
        <div style="font-size:10px;color:var(--accent);margin-top:2px">Cliquer pour détails →</div>
      </div>
    </div>
  `).join('');

  grid.querySelectorAll('.player-card').forEach(card => {
    card.addEventListener('click', () => {
      openPlayerModal({ name: card.dataset.name, uuid: card.dataset.uuid }, s.serverPath);
    });
  });
}

// ══════════════════════════════════════
// BACKUPS
// ══════════════════════════════════════
async function loadBackups(s) {
  const list = document.getElementById('backupList');
  list.innerHTML = '<div class="empty-msg">Chargement...</div>';

  document.getElementById('btnDoBackup').onclick  = () => doBackup(s);
  document.getElementById('btnSchedule').onclick  = () => doSchedule(s);

  if (!s.backupPath) {
    list.innerHTML = '<div class="empty-msg">Configurez le dossier backup dans Parametres</div>';
    return;
  }

  const backups = await _api.listBackups(s.backupPath);
  if (!backups.length) {
    list.innerHTML = '<div class="empty-msg">Aucun backup</div>';
    return;
  }

  list.innerHTML = backups.map((b, i) => `
    <div class="backup-card" style="animation-delay:${i * 0.05}s">
      <div class="backup-card-icon">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/>
          <polyline points="7 10 12 15 17 10"/>
          <line x1="12" y1="15" x2="12" y2="3"/>
        </svg>
      </div>
      <div class="backup-card-info">
        <div class="backup-card-name">${esc(b.name)}</div>
        <div class="backup-card-meta">${fmtSize(b.size)} -- ${new Date(b.date).toLocaleString('fr-FR')}</div>
      </div>
      <div class="backup-card-actions">
        <button class="btn btn-ghost btn-sm" data-restore="${i}">Restore</button>
        <button class="btn btn-sm" style="background:rgba(239,68,68,0.08);color:var(--red);border:1px solid rgba(239,68,68,0.25)" data-delbackup="${i}">Del</button>
      </div>
    </div>
  `).join('');

  list.querySelectorAll('[data-restore]').forEach(btn => {
    const b = backups[parseInt(btn.dataset.restore)];
    btn.addEventListener('click', () => doRestore(b.path, s.serverPath));
  });
  list.querySelectorAll('[data-delbackup]').forEach(btn => {
    const b = backups[parseInt(btn.dataset.delbackup)];
    btn.addEventListener('click', () => doDelBackup(b.path, s.id));
  });
}

async function doBackup(s) {
  if (!s.backupPath) { toast('Configurez le dossier backup', 'err'); return; }
  document.getElementById('backupProg').classList.add('show');
  document.getElementById('bpFill').style.width = '0%';

  const res = await _api.createBackup({ id: s.id, serverPath: s.serverPath, backupPath: s.backupPath, name: s.name });
  if (!isElectron) {
    document.getElementById('backupProg').classList.remove('show');
    if (res.success) { toast('Backup cree !', 'ok'); loadBackups(s); }
    else toast('Erreur : ' + (res.error || 'Echec'), 'err');
  }
}

async function doRestore(backupFile, restorePath) {
  const ok = await showConfirmDialog('Restaurer ce backup ?');
  if (!ok) return;
  toast('Restauration en cours...', 'info');
  const res = await _api.restoreBackup({ backupFile, restorePath });
  if (res && res.success !== false) toast('Restauration reussie !', 'ok');
  else toast('Erreur : ' + (res?.error || 'Echec'), 'err');
}

async function doDelBackup(p, sid) {
  const ok = await showConfirmDialog('Supprimer ce backup ?');
  if (!ok) return;
  const res = await _api.deleteBackup(p);
  if (res.success) {
    toast('Backup supprime', 'ok');
    const s = servers.find(x => x.id === sid);
    if (s) loadBackups(s);
  } else toast('Erreur : ' + res.error, 'err');
}

async function doSchedule(s) {
  const cron = document.getElementById('backupSchedule').value;
  if (cron && !s.backupPath) { toast('Configurez le dossier backup', 'err'); return; }
  await _api.scheduleBackup({ id: s.id, cron, serverPath: s.serverPath, backupPath: s.backupPath });
  toast(cron ? 'Backup planifie !' : 'Planification desactivee', cron ? 'ok' : 'info');
}

// ══════════════════════════════════════
// SETTINGS
// ══════════════════════════════════════
function fillSettings(s) {
  document.getElementById('setName').value      = s.name;
  document.getElementById('setPort').value      = s.port || 25565;
  document.getElementById('setMinRam').value    = s.minRam || 512;
  document.getElementById('setMaxRam').value    = s.maxRam || 2048;
  document.getElementById('setBackupDir').value = s.backupPath || '';

  document.getElementById('btnBrowseBackup').onclick = async () => {
    const p = await _api.openFolderDialog();
    if (p) document.getElementById('setBackupDir').value = p;
  };

  document.getElementById('btnSaveSettings').onclick = async () => {
    s.name       = document.getElementById('setName').value.trim();
    s.port       = parseInt(document.getElementById('setPort').value);
    s.minRam     = parseInt(document.getElementById('setMinRam').value);
    s.maxRam     = parseInt(document.getElementById('setMaxRam').value);
    s.backupPath = document.getElementById('setBackupDir').value.trim();

    await _api.saveServers(servers.map(({ _running, ...x }) => x));
    document.getElementById('dashName').textContent = s.name;
    toast('Parametres sauvegardes !', 'ok');
  };

  document.getElementById('btnDeleteServer').onclick = () => doDelete(s);
}

// ══════════════════════════════════════
// DIALOGS (remplace prompt/confirm bloqués par Electron)
// ══════════════════════════════════════
function showInputDialog(title, label, defaultValue = '') {
  return new Promise((resolve) => {
    document.getElementById('inputDialogOverlay')?.remove();

    const overlay = document.createElement('div');
    overlay.id = 'inputDialogOverlay';
    overlay.style.cssText = `
      position:fixed;inset:0;background:rgba(0,0,0,0.65);
      display:flex;align-items:center;justify-content:center;z-index:9999;
      backdrop-filter:blur(4px);
    `;
    overlay.innerHTML = `
      <div style="
        background:var(--bg3);border:1px solid var(--border2);
        border-radius:var(--r);padding:24px 28px;min-width:340px;
        box-shadow:0 20px 60px rgba(0,0,0,0.7);
        animation:fadeScale 0.18s ease both;
      ">
        <h3 style="font-size:15px;font-weight:700;margin-bottom:16px;color:var(--text)">${title}</h3>
        <label style="font-size:11px;font-weight:700;color:var(--text2);text-transform:uppercase;letter-spacing:1px;display:block;margin-bottom:6px">${label}</label>
        <input id="inputDialogField" type="text" class="input" value="${esc(defaultValue)}" style="width:100%;margin-bottom:18px" />
        <div style="display:flex;gap:8px;justify-content:flex-end">
          <button id="inputDialogCancel" class="btn btn-ghost">Annuler</button>
          <button id="inputDialogOk" class="btn btn-primary">OK</button>
        </div>
      </div>
    `;
    document.body.appendChild(overlay);

    const input = document.getElementById('inputDialogField');
    input.focus();
    input.select();

    const finish = (val) => { overlay.remove(); resolve(val); };

    document.getElementById('inputDialogOk').onclick = () => {
      const val = input.value.trim();
      if (val) finish(val);
    };
    document.getElementById('inputDialogCancel').onclick = () => finish(null);
    overlay.addEventListener('click', (e) => { if (e.target === overlay) finish(null); });
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { const val = input.value.trim(); if (val) finish(val); }
      if (e.key === 'Escape') finish(null);
    });
  });
}

function showConfirmDialog(message) {
  return new Promise((resolve) => {
    document.getElementById('confirmDialogOverlay')?.remove();

    const overlay = document.createElement('div');
    overlay.id = 'confirmDialogOverlay';
    overlay.style.cssText = `
      position:fixed;inset:0;background:rgba(0,0,0,0.65);
      display:flex;align-items:center;justify-content:center;z-index:9999;
      backdrop-filter:blur(4px);
    `;
    overlay.innerHTML = `
      <div style="
        background:var(--bg3);border:1px solid var(--border2);
        border-radius:var(--r);padding:24px 28px;min-width:320px;max-width:420px;
        box-shadow:0 20px 60px rgba(0,0,0,0.7);
        animation:fadeScale 0.18s ease both;
      ">
        <p style="font-size:14px;color:var(--text);margin-bottom:20px;line-height:1.6;white-space:pre-line">${message}</p>
        <div style="display:flex;gap:8px;justify-content:flex-end">
          <button id="confirmDialogNo" class="btn btn-ghost">Annuler</button>
          <button id="confirmDialogYes" class="btn btn-danger">Confirmer</button>
        </div>
      </div>
    `;
    document.body.appendChild(overlay);

    const finish = (val) => { overlay.remove(); resolve(val); };
    document.getElementById('confirmDialogYes').onclick = () => finish(true);
    document.getElementById('confirmDialogNo').onclick  = () => finish(false);
    overlay.addEventListener('click', (e) => { if (e.target === overlay) finish(false); });
    document.addEventListener('keydown', function handler(e) {
      if (e.key === 'Enter')  { document.removeEventListener('keydown', handler); finish(true); }
      if (e.key === 'Escape') { document.removeEventListener('keydown', handler); finish(false); }
    });
  });
}

// ══════════════════════════════════════
// PLAYER MODAL
// ══════════════════════════════════════
function itemNameMock(id) {
  const m = {
    'minecraft:diamond_sword':     'Épée en diamant',
    'minecraft:diamond_pickaxe':   'Pic en diamant',
    'minecraft:diamond_axe':       'Hache en diamant',
    'minecraft:iron_sword':        'Épée en fer',
    'minecraft:bow':               'Arc',
    'minecraft:shield':            'Bouclier',
    'minecraft:elytra':            'Élytre',
    'minecraft:bread':             'Pain',
    'minecraft:cooked_beef':       'Steak cuit',
    'minecraft:golden_apple':      "Pomme d'or",
    'minecraft:torch':             'Torche',
    'minecraft:cobblestone':       'Cobblestone',
    'minecraft:oak_log':           'Bûche de chêne',
    'minecraft:iron_ingot':        'Lingot de fer',
    'minecraft:diamond':           'Diamant',
    'minecraft:ender_pearl':       "Perle de l'Ender",
    'minecraft:potion':            'Potion',
    'minecraft:arrow':             'Flèche',
    'minecraft:totem_of_undying':  "Totem d'immortalité",
    'minecraft:obsidian':          'Obsidienne',
    'minecraft:diamond_helmet':    'Casque en diamant',
    'minecraft:diamond_chestplate':'Plastron en diamant',
    'minecraft:diamond_leggings':  'Jambières en diamant',
    'minecraft:diamond_boots':     'Bottes en diamant',
  };
  return m[id] || id.replace('minecraft:','').replace(/_/g,' ').split(' ').map(w => w[0].toUpperCase() + w.slice(1)).join(' ');
}

function itemColorMock(id) {
  if (!id) return '#27272a';
  if (id.includes('netherite'))   return '#6b5c7a';
  if (id.includes('diamond'))     return '#0ea5e9';
  if (id.includes('golden') || id.includes('gold')) return '#eab308';
  if (id.includes('iron'))        return '#9ca3af';
  if (id.includes('sword') || id.includes('axe') || id.includes('pickaxe')) return '#ef4444';
  if (id.includes('helmet') || id.includes('chestplate') || id.includes('leggings') || id.includes('boots')) return '#3b82f6';
  if (id.includes('bread') || id.includes('beef') || id.includes('apple') || id.includes('food')) return '#22c55e';
  if (id.includes('potion'))      return '#a855f7';
  return '#52525b';
}

function generateMockPlayerData(name) {
  const hp    = Math.random() * 20;
  const food  = Math.floor(Math.random() * 21);
  const xpLvl = Math.floor(Math.random() * 50);

  const mockItems = [
    'minecraft:diamond_sword','minecraft:diamond_pickaxe','minecraft:diamond_axe',
    'minecraft:iron_sword','minecraft:bow','minecraft:shield','minecraft:elytra',
    'minecraft:bread','minecraft:cooked_beef','minecraft:golden_apple',
    'minecraft:torch','minecraft:cobblestone','minecraft:oak_log','minecraft:iron_ingot',
    'minecraft:diamond','minecraft:ender_pearl','minecraft:potion','minecraft:arrow',
    'minecraft:totem_of_undying','minecraft:obsidian',
  ];

  const inventory = {};
  for (let i = 0; i < 36; i++) {
    if (Math.random() > 0.45) {
      const id = mockItems[Math.floor(Math.random() * mockItems.length)];
      inventory[i] = { id, name: itemNameMock(id), count: Math.floor(Math.random() * 64) + 1, color: itemColorMock(id) };
    }
  }
  const armorIds = ['minecraft:diamond_helmet','minecraft:diamond_chestplate','minecraft:diamond_leggings','minecraft:diamond_boots'];
  [100,101,102,103].forEach((slot, i) => {
    if (Math.random() > 0.3) {
      const id = armorIds[i];
      inventory[slot] = { id, name: itemNameMock(id), count: 1, color: itemColorMock(id) };
    }
  });
  if (Math.random() > 0.5) {
    inventory[-106] = { id: 'minecraft:shield', name: 'Bouclier', count: 1, color: '#52525b' };
  }

  const ender = {};
  for (let i = 0; i < 27; i++) {
    if (Math.random() > 0.55) {
      const id = mockItems[Math.floor(Math.random() * mockItems.length)];
      ender[i] = { id, name: itemNameMock(id), count: Math.floor(Math.random() * 64) + 1, color: itemColorMock(id) };
    }
  }

  return {
    success:        true,
    health:         Math.round(hp * 10) / 10,
    maxHealth:      20,
    food,
    foodSaturation: Math.round(Math.random() * 5 * 10) / 10,
    xpLevel:        xpLvl,
    xpProgress:     Math.floor(Math.random() * 100),
    position:       { x: Math.floor(Math.random()*2000-1000), y: Math.floor(Math.random()*100+50), z: Math.floor(Math.random()*2000-1000) },
    dimension:      ['minecraft:overworld','minecraft:the_nether','minecraft:the_end'][Math.floor(Math.random()*3)],
    gameMode:       ['Survie','Créatif','Aventure','Spectateur'][Math.floor(Math.random()*2)],
    score:          Math.floor(Math.random() * 500),
    inventory,
    enderChest:     ender,
    stats: {
      deaths:         Math.floor(Math.random() * 50),
      kills:          Math.floor(Math.random() * 30),
      mobKills:       Math.floor(Math.random() * 500),
      playTime:       Math.round(Math.random() * 200 * 10) / 10,
      jumps:          Math.floor(Math.random() * 50000),
      distanceWalked: Math.floor(Math.random() * 500000),
    },
  };
}

function setupPlayerModal() {
  document.getElementById('pmClose').onclick = closePlayerModal;
  document.getElementById('playerModalOverlay').addEventListener('click', (e) => {
    if (e.target === document.getElementById('playerModalOverlay')) closePlayerModal();
  });
  document.querySelectorAll('.pm-inv-tab').forEach(tab => {
    tab.onclick = () => switchInvTab(tab.dataset.inv);
  });
}

function closePlayerModal() {
  document.getElementById('playerModalOverlay').classList.remove('open');
}

function switchInvTab(tab) {
  document.querySelectorAll('.pm-inv-tab').forEach(t =>
    t.classList.toggle('active', t.dataset.inv === tab)
  );
  document.querySelectorAll('.pm-inv-section').forEach(s => s.style.display = 'none');
  const section = document.getElementById('invSection' + tab.charAt(0).toUpperCase() + tab.slice(1));
  if (section) section.style.display = 'block';
}

async function openPlayerModal(player, serverPath) {
  const overlay = document.getElementById('playerModalOverlay');
  overlay.classList.add('open');

  document.getElementById('pmName').textContent = player.name;
  const avatarEl = document.getElementById('pmAvatar');
  avatarEl.src = `https://mc-heads.net/avatar/${player.name}/56`;
  avatarEl.onerror = function() { this.src = ''; };

  document.getElementById('pmInvLoading').style.display = 'flex';
  document.getElementById('pmInvError').style.display   = 'none';
  document.querySelectorAll('.pm-inv-section').forEach(s => s.style.display = 'none');
  document.getElementById('pmCounters').style.display   = 'none';
  document.getElementById('pmHearts').innerHTML         = '';
  document.getElementById('pmDrumsticks').innerHTML     = '';
  document.getElementById('pmXpFill').style.width       = '0%';
  document.getElementById('pmGameMode').textContent     = '…';
  document.getElementById('pmDimension').textContent    = '…';
  document.getElementById('pmPosition').textContent     = '';

  switchInvTab('inventory');

  let data;
  if (isElectron) {
    data = await _api.getPlayerData({ serverPath, uuid: player.uuid, name: player.name });
  } else {
    await pause(600);
    data = generateMockPlayerData(player.name);
  }

  document.getElementById('pmInvLoading').style.display = 'none';

  if (!data || !data.success) {
    document.getElementById('pmInvError').style.display = 'flex';
    document.getElementById('pmErrMsg').textContent = data?.error || 'Erreur inconnue';
    return;
  }

  document.getElementById('pmGameMode').textContent = data.gameMode || 'Survie';
  const dimMap = {
    'minecraft:overworld':  '🌍 Overworld',
    'minecraft:the_nether': '🔥 Nether',
    'minecraft:the_end':    '⚡ End',
  };
  document.getElementById('pmDimension').textContent = dimMap[data.dimension] || data.dimension || 'Overworld';
  if (data.position) {
    document.getElementById('pmPosition').textContent = `${data.position.x}, ${data.position.y}, ${data.position.z}`;
  }

  const heartsEl  = document.getElementById('pmHearts');
  const maxHearts = Math.ceil((data.maxHealth || 20) / 2);
  const fullH     = Math.floor((data.health || 0) / 2);
  const halfH     = ((data.health || 0) % 2) >= 1;
  heartsEl.innerHTML = `<svg width="0" height="0"><defs>
    <linearGradient id="halfHeart" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="50%" stop-color="#ef4444"/>
      <stop offset="50%" stop-color="#3f3f46"/>
    </linearGradient></defs></svg>`;
  for (let i = 0; i < maxHearts; i++) {
    const d = document.createElement('div');
    let t = 'empty';
    if (i < fullH) t = 'full';
    else if (i === fullH && halfH) t = 'half';
    d.className = `pm-heart ${t}`;
    d.innerHTML = `<svg viewBox="0 0 24 24"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>`;
    heartsEl.appendChild(d);
  }
  document.getElementById('pmHealthVal').textContent = data.health;
  document.getElementById('pmHealthMax').textContent = data.maxHealth;

  const foodEl = document.getElementById('pmDrumsticks');
  const fullD  = Math.floor((data.food || 0) / 2);
  const halfD  = (data.food || 0) % 2 >= 1;
  for (let i = 0; i < 10; i++) {
    const sp = document.createElement('span');
    sp.className = 'pm-drumstick';
    if (i < fullD) sp.className += ' full';
    else if (i === fullD && halfD) sp.className += ' half';
    sp.textContent = '🍖';
    foodEl.appendChild(sp);
  }
  document.getElementById('pmFoodVal').textContent    = data.food;
  document.getElementById('pmSaturation').textContent = data.foodSaturation > 0 ? `(sat: ${data.foodSaturation})` : '';

  document.getElementById('pmXpFill').style.width  = (data.xpProgress || 0) + '%';
  document.getElementById('pmXpLevel').textContent = data.xpLevel || 0;
  document.getElementById('pmXpPct').textContent   = data.xpProgress || 0;

  if (data.stats) {
    document.getElementById('pmCounters').style.display = 'grid';
    document.getElementById('cntDeaths').textContent = data.stats.deaths   ?? 0;
    document.getElementById('cntKills').textContent  = data.stats.kills    ?? 0;
    document.getElementById('cntMobs').textContent   = data.stats.mobKills ?? 0;
    document.getElementById('cntTime').textContent   = (data.stats.playTime || 0) + 'h';
    document.getElementById('cntJumps').textContent  = (data.stats.jumps || 0).toLocaleString('fr-FR');
    document.getElementById('cntDist').textContent   = Math.round((data.stats.distanceWalked || 0) / 1000) + 'km';
  }

  renderInventoryGrid('pmHotbar',   data.inventory,  Array.from({length: 9},  (_, i) => i));
  renderInventoryGrid('pmMainInv',  data.inventory,  Array.from({length: 27}, (_, i) => i + 9));
  renderInventoryGrid('pmEnderInv', data.enderChest, Array.from({length: 27}, (_, i) => i));
  renderArmorSlots('pmArmorSlots',  data.inventory,  [103, 102, 101, 100]);
  renderArmorSlots('pmOffhand',     data.inventory,  [-106]);

  document.getElementById('invSectionInventory').style.display = 'block';
}

function renderInventoryGrid(containerId, inventory, slots) {
  const container = document.getElementById(containerId);
  container.innerHTML = '';
  for (const slot of slots) {
    container.appendChild(makeItemSlot(inventory?.[slot]));
  }
}

function renderArmorSlots(containerId, inventory, slots) {
  const container = document.getElementById(containerId);
  container.innerHTML = '';
  const labels = { 103:'Casque', 102:'Plastron', 101:'Jambières', 100:'Bottes', [-106]:'Offhand' };
  for (const slot of slots) {
    container.appendChild(makeItemSlot(inventory?.[slot], labels[slot]));
  }
}

function makeItemSlot(item, fallbackLabel) {
  const div = document.createElement('div');
  if (!item) {
    div.className = 'pm-slot pm-slot-empty';
    if (fallbackLabel) div.innerHTML = `<div class="pm-slot-abbr" style="color:var(--text3);font-size:8px">${fallbackLabel}</div>`;
    return div;
  }
  div.className = 'pm-slot';
  div.setAttribute('data-name', `${item.name}${item.count > 1 ? ' ×' + item.count : ''}`);
  const abbr = item.name.split(' ').map(w => w[0]).join('').substring(0, 3).toUpperCase();
  div.innerHTML = `
    <div class="pm-slot-color" style="background:${item.color}22;border:1px solid ${item.color}44">
      <span style="color:${item.color};font-size:9px;font-weight:900">${abbr}</span>
    </div>
    ${item.count > 1 ? `<div class="pm-slot-count">${item.count > 99 ? '99+' : item.count}</div>` : ''}
  `;
  return div;
}

// ══════════════════════════════════════
// LOGS & CRASHES
// ══════════════════════════════════════
let logsCurrentFile = null;

async function loadLogs(s) {
  const fileList  = document.getElementById('logFileList');
  const viewer    = document.getElementById('logViewer');
  const btnRefresh = document.getElementById('btnRefreshLogs');

  fileList.innerHTML = '<div class="empty-msg">Chargement...</div>';
  viewer.textContent = 'Sélectionnez un fichier à gauche.';
  logsCurrentFile = null;

  if (btnRefresh) btnRefresh.onclick = () => loadLogs(s);

  // Scan logs/ folder
  const logsDir = s.serverPath
    ? (s.serverPath.includes('\\') ? s.serverPath.replace(/\\+$/, '') + '\\logs' : s.serverPath.replace(/\/+$/, '') + '/logs')
    : null;

  let logFiles = [];
  if (logsDir) {
    const items = await _api.listFiles(logsDir);
    if (Array.isArray(items)) {
      logFiles = items
        .filter(f => !f.isDirectory && (f.name.endsWith('.log') || f.name.endsWith('.log.gz') || f.name.endsWith('.txt')))
        .sort((a, b) => {
          // latest.log first, then by name desc
          if (a.name === 'latest.log') return -1;
          if (b.name === 'latest.log') return 1;
          return b.name.localeCompare(a.name);
        });
    }
  }

  // Also look for crash-reports/
  const sep = s.serverPath?.includes('\\') ? '\\' : '/';
  const crashDir = s.serverPath ? s.serverPath.replace(/[\\/]+$/, '') + sep + 'crash-reports' : null;
  let crashFiles = [];
  if (crashDir) {
    const items = await _api.listFiles(crashDir);
    if (Array.isArray(items)) {
      crashFiles = items
        .filter(f => !f.isDirectory && f.name.endsWith('.txt'))
        .sort((a, b) => b.name.localeCompare(a.name))
        .map(f => ({ ...f, isCrash: true }));
    }
  }

  if (!logFiles.length && !crashFiles.length) {
    // Mock data for demo
    if (!isElectron) {
      logFiles = [
        { name: 'latest.log',          size: 48230, path: logsDir + sep + 'latest.log',          isCrash: false },
        { name: '2026-03-02-1.log.gz', size: 12800, path: logsDir + sep + '2026-03-02-1.log.gz', isCrash: false },
        { name: '2026-03-01-1.log.gz', size: 9400,  path: logsDir + sep + '2026-03-01-1.log.gz', isCrash: false },
      ];
      crashFiles = [
        { name: 'crash-2026-03-01_22.18.12-server.txt', size: 6200, path: crashDir + sep + 'crash-2026-03-01_22.18.12-server.txt', isCrash: true },
      ];
    } else {
      fileList.innerHTML = '<div class="empty-msg">Aucun fichier log trouvé</div>';
      return;
    }
  }

  const all = [...logFiles, ...crashFiles];
  fileList.innerHTML = '';

  all.forEach((f, i) => {
    const row = document.createElement('div');
    row.className = 'log-file-row' + (f.isCrash ? ' log-crash' : '');
    row.style.animationDelay = (i * 0.04) + 's';
    row.innerHTML = `
      <span class="log-file-icon">${f.isCrash ? '💥' : '📄'}</span>
      <span class="log-file-name">${esc(f.name)}</span>
      <span class="log-file-size">${fmtSize(f.size)}</span>
    `;
    row.onclick = () => openLogFile(f, row, all);
    fileList.appendChild(row);
  });

  // Auto-open latest.log
  if (all.length > 0) {
    fileList.firstElementChild?.click();
  }
}

async function openLogFile(f, rowEl, all) {
  // Highlight selected
  document.querySelectorAll('.log-file-row').forEach(r => r.classList.remove('active'));
  rowEl.classList.add('active');

  const viewer = document.getElementById('logViewer');
  const title  = document.getElementById('logViewerTitle');
  if (title) title.textContent = f.name;
  viewer.textContent = 'Chargement...';
  logsCurrentFile = f.path;

  let content = '';
  if (!isElectron) {
    // Mock log content
    if (f.isCrash) {
      content = `---- Minecraft Crash Report ----
// Oops.

Time: 2026-03-01 22:18:12
Description: Exception in server tick loop

java.lang.NullPointerException: Cannot invoke method tick()
\tat net.minecraft.server.MinecraftServer.tickChildren(MinecraftServer.java:942)
\tat net.minecraft.server.dedicated.DedicatedServer.tickChildren(DedicatedServer.java:472)

-- System Details --
Minecraft Version: 1.21.4
Operating System: Windows 11 (amd64) v10.0
Java Version: 21.0.2, Eclipse Adoptium
Memory: 1847 MB / 2048 MB
JVM Flags: -Xms512M -Xmx2048M -XX:+UseG1GC`;
    } else {
      content = `[00:00:01] [main/INFO]: Environment: Environment[sessionHost=...]
[00:00:02] [Server thread/INFO]: Starting minecraft server version 1.21.4
[00:00:02] [Server thread/INFO]: Loading properties
[00:00:03] [Server thread/INFO]: Default game type: SURVIVAL
[00:00:04] [Server thread/INFO]: Preparing level "world"
[00:00:05] [Server thread/INFO]: Preparing spawn area: 83%
[00:00:06] [Server thread/INFO]: Done (4.217s)! For help, type "help"
[10:32:14] [Server thread/INFO]: Steve joined the game
[10:32:15] [Server thread/INFO]: <Steve> Bonjour tout le monde !
[10:45:22] [Server thread/INFO]: <Alex> Salut Steve !
[11:02:44] [Server thread/WARN]: Can't keep up! Is the server overloaded?
[11:15:10] [Server thread/INFO]: Steve lost connection: Disconnected
[11:15:10] [Server thread/INFO]: Steve left the game`;
    }
  } else {
    const r = await _api.readFile(f.path);
    if (!r.success) { viewer.textContent = 'Erreur : ' + r.error; return; }
    content = r.content;
  }

  // Colorize
  viewer.innerHTML = '';
  const lines = content.split('\n');
  lines.forEach(line => {
    const span = document.createElement('div');
    span.className = 'log-line';
    if (/crash|FATAL|Exception|Error|NullPointer/i.test(line)) span.classList.add('log-error');
    else if (/WARN/i.test(line))    span.classList.add('log-warn');
    else if (/Done \(|joined|logged in/i.test(line)) span.classList.add('log-success');
    else if (/INFO/i.test(line))    span.classList.add('log-info');
    else                            span.classList.add('log-sys');
    span.textContent = line;
    viewer.appendChild(span);
  });

  // Scroll to bottom for latest.log, top for crash
  if (f.isCrash) viewer.scrollTop = 0;
  else viewer.scrollTop = viewer.scrollHeight;

  // Download button
  const btnDl = document.getElementById('btnDownloadLog');
  if (btnDl) {
    btnDl.onclick = async () => {
      if (isElectron) {
        const r = await _api.downloadFile(f.path);
        if (r.success && r.base64) {
          const blob = b64ToBlob(r.base64);
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a'); a.href = url; a.download = f.name; a.click();
          URL.revokeObjectURL(url);
        }
      } else {
        const blob = new Blob([content], { type: 'text/plain' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a'); a.href = url; a.download = f.name; a.click();
        URL.revokeObjectURL(url);
      }
      toast('Téléchargement : ' + f.name, 'ok');
    };
  }
}

// ══════════════════════════════════════
// CHAT
// ══════════════════════════════════════
let chatMessages = [];
let chatAutoScroll = true;
let chatLogWatcher = null;

function initChat(s) {
  chatMessages = [];
  const out = document.getElementById('chatOut');
  out.innerHTML = '';
  document.getElementById('btnSendChat').onclick  = () => sendChat(s);
  document.getElementById('btnClearChat').onclick = () => {
    chatMessages = [];
    out.innerHTML = '';
    toast('Chat vidé', 'info');
  };
  document.getElementById('chatInput').onkeydown = (e) => {
    if (e.key === 'Enter') sendChat(s);
  };

  // Parse chat from existing console output
  document.querySelectorAll('#consoleOut .cl').forEach(el => {
    const text = el.textContent;
    const match = text.match(/\[.*?\].*?<(\w+)>\s(.+)/);
    if (match) addChatMessage(match[1], match[2], false);
  });

  if (!isElectron) {
    // Inject mock chat messages
    const mockMsgs = [
      { player: 'Steve',    msg: 'Bonjour tout le monde !' },
      { player: 'Alex',     msg: 'Salut ! Quelqu\'un veut farmer ?' },
      { player: 'Notch',    msg: 'Je suis dans le Nether' },
      { player: 'Steve',    msg: 'J\'arrive !' },
      { player: 'Dream',    msg: 'Speedrun any% ?' },
    ];
    mockMsgs.forEach((m, i) => {
      setTimeout(() => addChatMessage(m.player, m.msg, false), i * 300);
    });
  }

  // Live: listen to console output for chat lines
  // Already handled by onConsoleOut — we hook into appendLog
}

function addChatMessage(player, message, isSystem = false) {
  const out = document.getElementById('chatOut');
  if (!out) return;

  const colors = ['#10b981','#3b82f6','#a855f7','#f97316','#eab308','#ef4444','#06b6d4'];
  const colorIdx = player ? player.split('').reduce((a, c) => a + c.charCodeAt(0), 0) % colors.length : 0;
  const color = isSystem ? 'var(--text3)' : colors[colorIdx];

  const now = new Date();
  const ts  = `${String(now.getHours()).padStart(2,'0')}:${String(now.getMinutes()).padStart(2,'0')}`;

  const msg = document.createElement('div');
  msg.className = 'chat-msg' + (isSystem ? ' chat-sys' : '');
  msg.innerHTML = `
    <span class="chat-ts">${ts}</span>
    ${!isSystem ? `<img class="chat-avatar" src="https://mc-heads.net/avatar/${esc(player)}/20" onerror="this.style.display='none'" crossorigin="anonymous"/>` : ''}
    <span class="chat-player" style="color:${color}">${isSystem ? '⚙ Système' : esc(player)}</span>
    <span class="chat-text">${esc(message)}</span>
  `;
  out.appendChild(msg);
  chatMessages.push({ player, message, ts });

  if (chatAutoScroll) out.scrollTop = out.scrollHeight;
}

async function sendChat(s) {
  const input = document.getElementById('chatInput');
  const msg   = input.value.trim();
  if (!msg) return;
  input.value = '';

  if (!s._running) { toast('Le serveur n\'est pas démarré', 'err'); return; }

  // Send as "say" command
  await _api.sendCommand(s.id, `say ${msg}`);
  addChatMessage('Console', msg, false);
  toast('Message envoyé', 'ok');
}

// Hook into appendLog to catch chat lines live
const _origAppendLog = appendLog;

// ══════════════════════════════════════
// UTILS
// ══════════════════════════════════════
function toast(msg, type = 'info') {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.className = `toast show ${type}`;
  clearTimeout(el._t);
  el._t = setTimeout(() => el.classList.remove('show'), 3500);
}

function fmtSize(b) {
  if (!b) return '0 B';
  if (b < 1024)       return b + ' B';
  if (b < 1048576)    return (b / 1024).toFixed(1)    + ' KB';
  if (b < 1073741824) return (b / 1048576).toFixed(1) + ' MB';
  return (b / 1073741824).toFixed(1) + ' GB';
}

function esc(str) {
  return String(str)
    .replace(/&/g,  '&amp;')
    .replace(/</g,  '&lt;')
    .replace(/>/g,  '&gt;')
    .replace(/"/g,  '&quot;');
}