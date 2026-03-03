const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('api', {
  minimize: () => ipcRenderer.send('window-minimize'),
  maximize: () => ipcRenderer.send('window-maximize'),
  close:    () => ipcRenderer.send('window-close'),

  loadServers:  ()     => ipcRenderer.invoke('load-servers'),
  saveServers:  (list) => ipcRenderer.invoke('save-servers', list),

  fetchVanillaVersions: () => ipcRenderer.invoke('fetch-vanilla-versions'),
  fetchPaperVersions:   () => ipcRenderer.invoke('fetch-paper-versions'),
  fetchSpigotVersions:  () => ipcRenderer.invoke('fetch-spigot-versions'),

  createServer:  (config) => ipcRenderer.invoke('create-server', config),
  startServer:   (config) => ipcRenderer.invoke('start-server', config),
  stopServer:    (id)     => ipcRenderer.invoke('stop-server', { id }),
  restartServer: (config) => ipcRenderer.invoke('restart-server', config),
  sendCommand:   (id, cmd)=> ipcRenderer.invoke('send-command', { id, cmd }),
  serverStatus:  (id)     => ipcRenderer.invoke('server-status', { id }),

  listFiles:        (dir)    => ipcRenderer.invoke('list-files', dir),
  readFile:         (p)      => ipcRenderer.invoke('read-file', p),
  writeFile:        (p, c)   => ipcRenderer.invoke('write-file', p, c),
  deleteFile:       (p)      => ipcRenderer.invoke('delete-file', p),
  openFolderDialog: ()       => ipcRenderer.invoke('open-folder-dialog'),
  openFileDialog:   ()       => ipcRenderer.invoke('open-file-dialog'),
  openInExplorer:   (p)      => ipcRenderer.invoke('open-in-explorer', p),

  createBackup:  (cfg) => ipcRenderer.invoke('create-backup', cfg),
  listBackups:   (dir) => ipcRenderer.invoke('list-backups', dir),
  deleteBackup:  (p)   => ipcRenderer.invoke('delete-backup', p),
  restoreBackup: (cfg) => ipcRenderer.invoke('restore-backup', cfg),
  scheduleBackup:(cfg) => ipcRenderer.invoke('schedule-backup', cfg),

  renameFile:      (oldPath, newPath)            => ipcRenderer.invoke('rename-file', { oldPath, newPath }),
  createDirectory: (dirPath)                     => ipcRenderer.invoke('create-directory', dirPath),
  uploadFile:      (destPath, fileName, b64)     => ipcRenderer.invoke('upload-file', { destPath, fileName, base64Data: b64 }),
  moveFile:        (srcPath, destDir)            => ipcRenderer.invoke('move-file', { srcPath, destDir }),
  downloadFile:    (filePath)                    => ipcRenderer.invoke('download-file', filePath),

  getPlayers:    (serverPath) => ipcRenderer.invoke('get-players', serverPath),
  getPlayerData: (cfg)        => ipcRenderer.invoke('get-player-data', cfg),

  onConsoleOut:    (cb) => ipcRenderer.on('console-out',     (_, d) => cb(d)),
  onServerStopped: (cb) => ipcRenderer.on('server-stopped',  (_, d) => cb(d)),
  onCreateProgress:(cb) => ipcRenderer.on('create-progress', (_, d) => cb(d)),
  onBackupProgress:(cb) => ipcRenderer.on('backup-progress', (_, d) => cb(d)),
  onBackupDone:    (cb) => ipcRenderer.on('backup-done',     (_, d) => cb(d)),
});