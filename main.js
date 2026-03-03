const { app, BrowserWindow, ipcMain, dialog, shell } = require('electron');
const path = require('path');
const fs = require('fs');
const https = require('https');
const http = require('http');
const { spawn } = require('child_process');
const archiver = require('archiver');
const schedule = require('node-schedule');

let mainWindow;
// Map serverID -> { process, config }
const servers = {};
const scheduledBackups = {};

// ─── WINDOW ──────────────────────────────────────────────────────────
function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1400, height: 860, minWidth: 1100, minHeight: 650,
    frame: false, backgroundColor: '#0d1117',
    icon: path.join(__dirname, 'assets/icon.ico'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true, nodeIntegration: false
    }
  });
  mainWindow.loadFile('renderer/index.html');
  mainWindow.webContents.openDevTools();
}

app.whenReady().then(createWindow);
app.on('window-all-closed', () => {
  Object.values(servers).forEach(s => { if (s.process) s.process.kill(); });
  app.quit();
});

ipcMain.on('window-minimize', () => mainWindow.minimize());
ipcMain.on('window-maximize', () => mainWindow.isMaximized() ? mainWindow.unmaximize() : mainWindow.maximize());
ipcMain.on('window-close', () => mainWindow.close());

// ─── CONFIG PERSISTENCE ───────────────────────────────────────────────
const DATA_DIR = path.join(app.getPath('userData'), 'minepanel');
const SERVERS_FILE = path.join(DATA_DIR, 'servers.json');

function ensureDataDir() {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
}

ipcMain.handle('load-servers', () => {
  ensureDataDir();
  if (!fs.existsSync(SERVERS_FILE)) return [];
  try { return JSON.parse(fs.readFileSync(SERVERS_FILE, 'utf8')); }
  catch { return []; }
});

ipcMain.handle('save-servers', (_, list) => {
  ensureDataDir();
  fs.writeFileSync(SERVERS_FILE, JSON.stringify(list, null, 2));
  return { success: true };
});

// ─── VERSION FETCHING ─────────────────────────────────────────────────

function httpsGet(url) {
  return new Promise((resolve, reject) => {
    const mod = url.startsWith('https') ? https : http;
    mod.get(url, { headers: { 'User-Agent': 'MinePanel/2.0' } }, (res) => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        return httpsGet(res.headers.location).then(resolve).catch(reject);
      }
      let data = '';
      res.on('data', d => data += d);
      res.on('end', () => resolve(data));
    }).on('error', reject);
  });
}

// Vanilla versions from Mojang manifest
ipcMain.handle('fetch-vanilla-versions', async () => {
  try {
    const raw = await httpsGet('https://launchermeta.mojang.com/mc/game/version_manifest_v2.json');
    const manifest = JSON.parse(raw);
    return manifest.versions
      .filter(v => v.type === 'release')
      .slice(0, 30)
      .map(v => v.id);
  } catch (e) {
    return ['1.21.4','1.21.3','1.21.1','1.20.6','1.20.4','1.20.1','1.19.4','1.18.2','1.17.1','1.16.5'];
  }
});

// Paper versions
ipcMain.handle('fetch-paper-versions', async () => {
  try {
    const raw = await httpsGet('https://api.papermc.io/v2/projects/paper');
    const data = JSON.parse(raw);
    return data.versions.reverse().slice(0, 20);
  } catch {
    return ['1.21.4','1.21.3','1.21.1','1.20.6','1.20.4','1.20.1','1.19.4','1.18.2'];
  }
});

// Spigot versions (static list, BuildTools required)
ipcMain.handle('fetch-spigot-versions', async () => {
  return ['1.21.4','1.21.3','1.21.1','1.20.6','1.20.4','1.20.1','1.19.4','1.18.2','1.17.1','1.16.5','1.8.8'];
});

// ─── SERVER CREATION + DOWNLOAD ───────────────────────────────────────

async function getVanillaJarUrl(version) {
  const raw = await httpsGet('https://launchermeta.mojang.com/mc/game/version_manifest_v2.json');
  const manifest = JSON.parse(raw);
  const entry = manifest.versions.find(v => v.id === version);
  if (!entry) throw new Error('Version introuvable');
  const vRaw = await httpsGet(entry.url);
  const vData = JSON.parse(vRaw);
  return vData.downloads.server.url;
}

async function getPaperJarUrl(version) {
  const buildsRaw = await httpsGet(`https://api.papermc.io/v2/projects/paper/versions/${version}/builds`);
  const builds = JSON.parse(buildsRaw);
  const latest = builds.builds[builds.builds.length - 1];
  const fileName = latest.downloads.application.name;
  return `https://api.papermc.io/v2/projects/paper/versions/${version}/builds/${latest.build}/downloads/${fileName}`;
}

function downloadFile(url, dest, onProgress) {
  return new Promise((resolve, reject) => {
    const mod = url.startsWith('https') ? https : http;
    const file = fs.createWriteStream(dest);
    mod.get(url, { headers: { 'User-Agent': 'MinePanel/2.0' } }, (res) => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        file.close();
        fs.unlinkSync(dest);
        return downloadFile(res.headers.location, dest, onProgress).then(resolve).catch(reject);
      }
      const total = parseInt(res.headers['content-length'] || '0');
      let downloaded = 0;
      res.on('data', chunk => {
        downloaded += chunk.length;
        if (total > 0 && onProgress) onProgress(Math.round((downloaded / total) * 100));
      });
      res.pipe(file);
      file.on('finish', () => { file.close(); resolve(); });
    }).on('error', (err) => { fs.unlinkSync(dest); reject(err); });
  });
}

ipcMain.handle('create-server', async (event, config) => {
  const { id, name, version, loader, minRam, maxRam, port, serverDir } = config;
  
  try {
    // Create server directory
    const sDir = path.join(serverDir, name.replace(/[^a-zA-Z0-9_-]/g, '_'));
    if (!fs.existsSync(sDir)) fs.mkdirSync(sDir, { recursive: true });
    
    const jarPath = path.join(sDir, 'server.jar');
    
    // Send progress updates
    const sendProgress = (msg, pct) => {
      mainWindow.webContents.send('create-progress', { id, msg, pct });
    };
    
    sendProgress('Récupération du lien de téléchargement...', 10);
    
    let jarUrl;
    if (loader === 'vanilla') {
      jarUrl = await getVanillaJarUrl(version);
    } else if (loader === 'paper') {
      jarUrl = await getPaperJarUrl(version);
    } else if (loader === 'spigot') {
      // Spigot needs BuildTools — we'll download BuildTools and run it
      sendProgress('Spigot nécessite BuildTools — téléchargement...', 15);
      const btPath = path.join(sDir, 'BuildTools.jar');
      await downloadFile('https://hub.spigotmc.org/jenkins/job/BuildTools/lastSuccessfulBuild/artifact/target/BuildTools.jar', btPath, (pct) => {
        sendProgress(`Téléchargement BuildTools... ${pct}%`, 15 + pct * 0.3);
      });
      sendProgress('Compilation Spigot (peut prendre 10-15 min)...', 50);
      await new Promise((resolve, reject) => {
        const bt = spawn('java', ['-jar', 'BuildTools.jar', '--rev', version], { cwd: sDir });
        bt.stdout.on('data', d => sendProgress(d.toString().trim().substring(0, 60), 60));
        bt.stderr.on('data', d => sendProgress(d.toString().trim().substring(0, 60), 60));
        bt.on('close', (code) => {
          if (code === 0) resolve();
          else reject(new Error(`BuildTools a échoué (code ${code})`));
        });
      });
      // Find generated spigot jar
      const files = fs.readdirSync(sDir).filter(f => f.startsWith('spigot-') && f.endsWith('.jar'));
      if (!files.length) throw new Error('Spigot JAR non trouvé après compilation');
      fs.renameSync(path.join(sDir, files[0]), jarPath);
      sendProgress('Spigot compilé !', 90);
    }
    
    if (loader !== 'spigot') {
      sendProgress(`Téléchargement ${loader} ${version}...`, 20);
      await downloadFile(jarUrl, jarPath, (pct) => {
        sendProgress(`Téléchargement... ${pct}%`, 20 + pct * 0.7);
      });
    }
    
    // Accept EULA
    fs.writeFileSync(path.join(sDir, 'eula.txt'), 'eula=true\n');
    
    // Write server.properties
    fs.writeFileSync(path.join(sDir, 'server.properties'), [
      `server-port=${port || 25565}`,
      'online-mode=true',
      'max-players=20',
      'motd=\\u00A7aServeur Minecraft - MinePanel',
      'difficulty=normal',
      'gamemode=survival',
      'level-name=world',
      'view-distance=10',
      'enable-command-block=false',
    ].join('\n') + '\n');
    
    sendProgress('Serveur créé avec succès !', 100);
    
    return { success: true, serverPath: sDir, jarPath };
  } catch (err) {
    return { success: false, error: err.message };
  }
});

// ─── SERVER CONTROL ───────────────────────────────────────────────────

ipcMain.handle('start-server', async (event, config) => {
  const { id, serverPath, jarPath, minRam, maxRam } = config;
  if (servers[id]?.process) return { success: false, error: 'Déjà démarré' };
  
  try {
    const proc = spawn('java', [
      `-Xms${minRam || 512}M`, `-Xmx${maxRam || 2048}M`,
      '-XX:+UseG1GC', '-XX:+ParallelRefProcEnabled',
      '-jar', jarPath || 'server.jar', '--nogui'
    ], { cwd: serverPath });
    
    servers[id] = { process: proc, config };
    
    proc.stdout.on('data', d => mainWindow.webContents.send('console-out', { id, text: d.toString(), type: 'info' }));
    proc.stderr.on('data', d => mainWindow.webContents.send('console-out', { id, text: d.toString(), type: 'warn' }));
    proc.on('close', code => {
      delete servers[id];
      mainWindow.webContents.send('server-stopped', { id, code });
    });
    
    return { success: true };
  } catch (err) {
    return { success: false, error: err.message };
  }
});

ipcMain.handle('stop-server', async (event, { id }) => {
  if (!servers[id]?.process) return { success: false, error: 'Pas démarré' };
  try {
    servers[id].process.stdin.write('stop\n');
    return { success: true };
  } catch {
    servers[id].process.kill();
    return { success: true };
  }
});

ipcMain.handle('restart-server', async (event, config) => {
  await ipcMain.handle('stop-server', null, { id: config.id });
  await new Promise(r => setTimeout(r, 3000));
  return ipcMain.handle('start-server', null, config);
});

ipcMain.handle('send-command', async (event, { id, cmd }) => {
  if (!servers[id]?.process) return { success: false };
  try { servers[id].process.stdin.write(cmd + '\n'); return { success: true }; }
  catch (e) { return { success: false, error: e.message }; }
});

ipcMain.handle('server-status', (event, { id }) => ({
  running: !!(servers[id]?.process)
}));

// ─── FILE MANAGER ─────────────────────────────────────────────────────

ipcMain.handle('list-files', async (_, dir) => {
  try {
    return fs.readdirSync(dir, { withFileTypes: true }).map(i => ({
      name: i.name, isDirectory: i.isDirectory(),
      path: path.join(dir, i.name),
      size: i.isFile() ? fs.statSync(path.join(dir, i.name)).size : 0,
      modified: fs.statSync(path.join(dir, i.name)).mtime
    }));
  } catch (e) { return { error: e.message }; }
});

ipcMain.handle('read-file', async (_, p) => {
  try { return { success: true, content: fs.readFileSync(p, 'utf8') }; }
  catch (e) { return { success: false, error: e.message }; }
});

ipcMain.handle('write-file', async (_, p, content) => {
  try { fs.writeFileSync(p, content, 'utf8'); return { success: true }; }
  catch (e) { return { success: false, error: e.message }; }
});

ipcMain.handle('delete-file', async (_, p) => {
  try {
    fs.statSync(p).isDirectory() ? fs.rmSync(p, { recursive: true }) : fs.unlinkSync(p);
    return { success: true };
  } catch (e) { return { success: false, error: e.message }; }
});

ipcMain.handle('open-folder-dialog', async () => {
  const r = await dialog.showOpenDialog(mainWindow, { properties: ['openDirectory'] });
  return r.canceled ? null : r.filePaths[0];
});

ipcMain.handle('open-file-dialog', async () => {
  const r = await dialog.showOpenDialog(mainWindow, { properties: ['openFile'] });
  return r.canceled ? null : r.filePaths[0];
});

ipcMain.handle('open-in-explorer', (_, p) => { shell.showItemInFolder(p); return { success: true }; });

// ─── BACKUPS ──────────────────────────────────────────────────────────

ipcMain.handle('create-backup', async (event, { id, serverPath, backupPath, name }) => {
  try {
    if (!fs.existsSync(backupPath)) fs.mkdirSync(backupPath, { recursive: true });
    const ts = new Date().toISOString().replace(/[:.]/g, '-');
    const file = path.join(backupPath, `${name || 'backup'}_${ts}.zip`);
    
    await new Promise((resolve, reject) => {
      const out = fs.createWriteStream(file);
      const arc = archiver('zip', { zlib: { level: 6 } });
      out.on('close', resolve);
      arc.on('error', reject);
      arc.on('progress', p => {
        const pct = p.entries.total ? Math.round(p.entries.processed / p.entries.total * 100) : 0;
        mainWindow.webContents.send('backup-progress', { id, pct });
      });
      arc.pipe(out);
      arc.directory(serverPath, false);
      arc.finalize();
    });
    
    return { success: true, file: path.basename(file), size: fs.statSync(file).size, path: file };
  } catch (e) { return { success: false, error: e.message }; }
});

ipcMain.handle('list-backups', async (_, backupPath) => {
  try {
    if (!fs.existsSync(backupPath)) return [];
    return fs.readdirSync(backupPath).filter(f => f.endsWith('.zip')).map(f => {
      const fp = path.join(backupPath, f);
      const s = fs.statSync(fp);
      return { name: f, path: fp, size: s.size, date: s.mtime };
    }).sort((a, b) => new Date(b.date) - new Date(a.date));
  } catch { return []; }
});

ipcMain.handle('delete-backup', async (_, p) => {
  try { fs.unlinkSync(p); return { success: true }; }
  catch (e) { return { success: false, error: e.message }; }
});

ipcMain.handle('restore-backup', async (_, { backupFile, restorePath }) => {
  try {
    const { execSync } = require('child_process');
    execSync(`powershell -command "Expand-Archive -Path '${backupFile}' -DestinationPath '${restorePath}' -Force"`);
    return { success: true };
  } catch (e) { return { success: false, error: e.message }; }
});

ipcMain.handle('schedule-backup', async (_, { id, cron, serverPath, backupPath }) => {
  if (scheduledBackups[id]) scheduledBackups[id].cancel();
  if (!cron) return { success: true };
  scheduledBackups[id] = schedule.scheduleJob(cron, async () => {
    const res = await ipcMain.handle('create-backup', null, { id, serverPath, backupPath, name: 'auto' });
    mainWindow.webContents.send('backup-done', { id, ...res });
  });
  return { success: true };
});

// ─── PLAYER DATA (NBT) ────────────────────────────────────────────────
// Add this to main.js — replaces the existing get-players handler

const nbt = require('prismarine-nbt');
const zlib = require('zlib');

// Helper: read and parse a gzipped NBT .dat file
function readNbtFile(filePath) {
  return new Promise((resolve, reject) => {
    fs.readFile(filePath, (err, buffer) => {
      if (err) return reject(err);
      zlib.gunzip(buffer, (err2, decompressed) => {
        if (err2) return reject(err2);
        nbt.parse(decompressed, (err3, data) => {
          if (err3) return reject(err3);
          resolve(data);
        });
      });
    });
  });
}

function nbtVal(tag) {
  if (!tag) return null;
  if (typeof tag.value !== 'undefined') {
    if (Array.isArray(tag.value)) return tag.value;
    return tag.value;
  }
  return null;
}

function parsePlayerDat(data) {
  const d = data.value?.Data?.value || data.value || {};

  // Health
  const health = nbtVal(d.Health) ?? nbtVal(d['bukkit.maxHealth']) ?? 20;
  const maxHealth = nbtVal(d.Attributes?.value?.find?.(a => nbtVal(a?.Name) === 'minecraft:generic.max_health')?.Base) ?? 20;

  // Food
  const food = nbtVal(d.foodLevel) ?? 20;
  const foodSaturation = Math.round((nbtVal(d.foodSaturationLevel) ?? 0) * 10) / 10;

  // XP
  const xpLevel = nbtVal(d.XpLevel) ?? 0;
  const xpProgress = Math.round((nbtVal(d.XpP) ?? 0) * 100);

  // Position
  const pos = d.Pos?.value?.value || [];
  const position = pos.length >= 3
    ? { x: Math.round(pos[0]), y: Math.round(pos[1]), z: Math.round(pos[2]) }
    : null;

  // Dimension
  const dimension = nbtVal(d.Dimension) ?? 'minecraft:overworld';

  // Game mode (0=survival, 1=creative, 2=adventure, 3=spectator)
  const gameModeMap = { 0: 'Survie', 1: 'Créatif', 2: 'Aventure', 3: 'Spectateur' };
  const playerGameType = nbtVal(d.playerGameType) ?? 0;
  const gameMode = gameModeMap[playerGameType] ?? 'Survie';

  // Score (deaths counter / score)
  const score = nbtVal(d.Score) ?? 0;

  // Inventory
  const inventory = parseInventory(d.Inventory?.value?.value || []);

  // Ender chest
  const enderItems = parseInventory(d.EnderItems?.value?.value || []);

  return {
    health: Math.round(health * 10) / 10,
    maxHealth: Math.round(maxHealth * 10) / 10,
    food,
    foodSaturation,
    xpLevel,
    xpProgress,
    position,
    dimension,
    gameMode,
    score,
    inventory,
    enderChest: enderItems,
  };
}

// Item ID → friendly name map (common items)
const ITEM_NAMES = {
  'minecraft:air': 'Vide',
  'minecraft:stone': 'Pierre', 'minecraft:grass_block': 'Herbe', 'minecraft:dirt': 'Terre',
  'minecraft:cobblestone': 'Cobblestone', 'minecraft:oak_planks': 'Planches de chêne',
  'minecraft:oak_log': 'Bûche de chêne', 'minecraft:oak_leaves': 'Feuilles de chêne',
  'minecraft:sand': 'Sable', 'minecraft:gravel': 'Gravier',
  'minecraft:coal': 'Charbon', 'minecraft:iron_ingot': 'Lingot de fer',
  'minecraft:gold_ingot': 'Lingot d\'or', 'minecraft:diamond': 'Diamant',
  'minecraft:emerald': 'Émeraude', 'minecraft:netherite_ingot': 'Lingot de Netherite',
  'minecraft:wooden_sword': 'Épée en bois', 'minecraft:stone_sword': 'Épée en pierre',
  'minecraft:iron_sword': 'Épée en fer', 'minecraft:golden_sword': 'Épée en or',
  'minecraft:diamond_sword': 'Épée en diamant', 'minecraft:netherite_sword': 'Épée Netherite',
  'minecraft:wooden_pickaxe': 'Pic en bois', 'minecraft:stone_pickaxe': 'Pic en pierre',
  'minecraft:iron_pickaxe': 'Pic en fer', 'minecraft:golden_pickaxe': 'Pic en or',
  'minecraft:diamond_pickaxe': 'Pic en diamant', 'minecraft:netherite_pickaxe': 'Pic Netherite',
  'minecraft:wooden_axe': 'Hache en bois', 'minecraft:stone_axe': 'Hache en pierre',
  'minecraft:iron_axe': 'Hache en fer', 'minecraft:diamond_axe': 'Hache en diamant',
  'minecraft:bow': 'Arc', 'minecraft:crossbow': 'Arbalète',
  'minecraft:arrow': 'Flèche', 'minecraft:spectral_arrow': 'Flèche spectrale',
  'minecraft:shield': 'Bouclier', 'minecraft:totem_of_undying': 'Totem d\'immortalité',
  'minecraft:ender_pearl': 'Perle de l\'Ender', 'minecraft:eye_of_ender': 'Œil de l\'Ender',
  'minecraft:iron_helmet': 'Casque en fer', 'minecraft:iron_chestplate': 'Plastron en fer',
  'minecraft:iron_leggings': 'Jambières en fer', 'minecraft:iron_boots': 'Bottes en fer',
  'minecraft:diamond_helmet': 'Casque en diamant', 'minecraft:diamond_chestplate': 'Plastron en diamant',
  'minecraft:diamond_leggings': 'Jambières en diamant', 'minecraft:diamond_boots': 'Bottes en diamant',
  'minecraft:netherite_helmet': 'Casque Netherite', 'minecraft:netherite_chestplate': 'Plastron Netherite',
  'minecraft:netherite_leggings': 'Jambières Netherite', 'minecraft:netherite_boots': 'Bottes Netherite',
  'minecraft:bread': 'Pain', 'minecraft:apple': 'Pomme', 'minecraft:golden_apple': 'Pomme d\'or',
  'minecraft:enchanted_golden_apple': 'Pomme d\'or enchantée', 'minecraft:cooked_beef': 'Steak cuit',
  'minecraft:cooked_chicken': 'Poulet cuit', 'minecraft:cooked_porkchop': 'Côte de porc cuite',
  'minecraft:cooked_salmon': 'Saumon cuit', 'minecraft:cooked_cod': 'Cabillaud cuit',
  'minecraft:beef': 'Bœuf cru', 'minecraft:chicken': 'Poulet cru',
  'minecraft:torch': 'Torche', 'minecraft:crafting_table': 'Table de craft',
  'minecraft:furnace': 'Fourneau', 'minecraft:chest': 'Coffre',
  'minecraft:ender_chest': 'Coffre de l\'Ender', 'minecraft:bed': 'Lit',
  'minecraft:water_bucket': 'Seau d\'eau', 'minecraft:lava_bucket': 'Seau de lave',
  'minecraft:bucket': 'Seau', 'minecraft:milk_bucket': 'Seau de lait',
  'minecraft:obsidian': 'Obsidienne', 'minecraft:tnt': 'TNT',
  'minecraft:blaze_rod': 'Baguette de Blaze', 'minecraft:ghast_tear': 'Larme de Ghast',
  'minecraft:brewing_stand': 'Alambic', 'minecraft:potion': 'Potion',
  'minecraft:splash_potion': 'Potion jetable', 'minecraft:lingering_potion': 'Potion persistante',
  'minecraft:experience_bottle': 'Bouteille d\'XP', 'minecraft:nether_star': 'Étoile du Nether',
  'minecraft:beacon': 'Balise', 'minecraft:elytra': 'Élytre',
  'minecraft:firework_rocket': 'Fusée', 'minecraft:trident': 'Trident',
  'minecraft:shulker_box': 'Boîte Shulker', 'minecraft:white_shulker_box': 'Boîte Shulker blanche',
};

function itemName(id) {
  if (!id) return 'Inconnu';
  return ITEM_NAMES[id] || id.replace('minecraft:', '').replace(/_/g, ' ')
    .split(' ').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
}

// Item color for display
function itemColor(id) {
  if (!id || id === 'minecraft:air') return '#27272a';
  if (id.includes('netherite')) return '#6b5c7a';
  if (id.includes('diamond')) return '#0ea5e9';
  if (id.includes('golden') || id.includes('gold')) return '#eab308';
  if (id.includes('iron')) return '#9ca3af';
  if (id.includes('stone')) return '#6b7280';
  if (id.includes('wooden') || id.includes('wood') || id.includes('oak')) return '#a16207';
  if (id.includes('sword') || id.includes('axe') || id.includes('pickaxe') || id.includes('shovel')) return '#ef4444';
  if (id.includes('helmet') || id.includes('chestplate') || id.includes('leggings') || id.includes('boots')) return '#3b82f6';
  if (id.includes('food') || id.includes('bread') || id.includes('apple') || id.includes('beef') || id.includes('chicken')) return '#22c55e';
  if (id.includes('potion')) return '#a855f7';
  if (id.includes('enchanted')) return '#f0abfc';
  return '#52525b';
}

// Slot indices: 0-8 = hotbar, 9-35 = main inventory, 100-103 = armor, -106 = offhand
function parseInventory(items) {
  const slots = {};
  for (const item of items) {
    const id = nbtVal(item.id);
    const count = nbtVal(item.Count) || nbtVal(item.count) || 1;
    const slot = nbtVal(item.Slot);
    if (!id || id === 'minecraft:air') continue;
    slots[slot] = {
      id,
      name: itemName(id),
      count,
      color: itemColor(id),
    };
  }
  return slots;
}

// Replace the existing get-players handler:
ipcMain.handle('get-players', async (_, serverPath) => {
  try {
    const cachePath = path.join(serverPath, 'usercache.json');
    if (!fs.existsSync(cachePath)) return [];
    const cache = JSON.parse(fs.readFileSync(cachePath, 'utf8'));
    return cache.map(x => ({ name: x.name, uuid: x.uuid }));
  } catch { return []; }
});

// New handler: read full player data from NBT
ipcMain.handle('get-player-data', async (_, { serverPath, uuid }) => {
  try {
    const datPath = path.join(serverPath, 'world', 'playerdata', `${uuid}.dat`);
    if (!fs.existsSync(datPath)) return { success: false, error: 'Fichier .dat introuvable' };

    const data = await readNbtFile(datPath);
    const parsed = parsePlayerDat(data);

    // Also read stats if available
    const statsPath = path.join(serverPath, 'world', 'stats', `${uuid}.json`);
    let stats = null;
    if (fs.existsSync(statsPath)) {
      try {
        const raw = JSON.parse(fs.readFileSync(statsPath, 'utf8'));
        const s = raw.stats || raw;
        stats = {
          deaths: s['minecraft:custom']?.['minecraft:deaths'] ?? 0,
          kills: s['minecraft:custom']?.['minecraft:player_kills'] ?? 0,
          mobKills: s['minecraft:custom']?.['minecraft:mob_kills'] ?? 0,
          playTime: Math.round((s['minecraft:custom']?.['minecraft:play_time'] ?? s['minecraft:custom']?.['minecraft:play_one_minute'] ?? 0) / 20 / 3600 * 10) / 10,
          jumps: s['minecraft:custom']?.['minecraft:jump'] ?? 0,
          distanceWalked: Math.round((s['minecraft:custom']?.['minecraft:walk_one_cm'] ?? 0) / 100),
        };
      } catch {}
    }

    return { success: true, ...parsed, stats };
  } catch (e) {
    return { success: false, error: e.message };
  }
});

// ─── ADVANCED FILE MANAGER ────────────────────────────────────────────

// Rename / Move
ipcMain.handle('rename-file', async (_, { oldPath, newPath }) => {
  try {
    fs.renameSync(oldPath, newPath);
    return { success: true };
  } catch (e) { return { success: false, error: e.message }; }
});

// Create directory
ipcMain.handle('create-directory', async (_, dirPath) => {
  try {
    fs.mkdirSync(dirPath, { recursive: true });
    return { success: true };
  } catch (e) { return { success: false, error: e.message }; }
});

// Upload file (receives base64 content)
ipcMain.handle('upload-file', async (_, { destPath, fileName, base64Data }) => {
  try {
    const buffer = Buffer.from(base64Data, 'base64');
    const fullPath = path.join(destPath, fileName);
    fs.writeFileSync(fullPath, buffer);
    return { success: true, path: fullPath };
  } catch (e) { return { success: false, error: e.message }; }
});

// Move (drag & drop between dirs)
ipcMain.handle('move-file', async (_, { srcPath, destDir }) => {
  try {
    const name = path.basename(srcPath);
    const destPath = path.join(destDir, name);
    fs.renameSync(srcPath, destPath);
    return { success: true };
  } catch (e) { return { success: false, error: e.message }; }
});

// Download file — returns base64
ipcMain.handle('download-file', async (_, filePath) => {
  try {
    const buffer = fs.readFileSync(filePath);
    return { success: true, base64: buffer.toString('base64'), name: path.basename(filePath) };
  } catch (e) { return { success: false, error: e.message }; }
});