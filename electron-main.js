const { app, BrowserWindow, ipcMain } = require('electron');
const path = require('path');
const url = require('url');
const fs = require('fs');

const configPath = path.join(app.getPath('userData'), 'window-config.json');

function readWindowConfig() {
  try {
    return JSON.parse(fs.readFileSync(configPath, 'utf-8'));
  } catch {
    return {};
  }
}

function writeWindowConfig(config) {
  try {
    fs.writeFileSync(configPath, JSON.stringify(config));
  } catch {
    // ignore write errors
  }
}

let mainWindow;

function createWindow() {
  const config = readWindowConfig();
  const startFullscreen = config.windowMode === 'fullscreen';

  mainWindow = new BrowserWindow({
    width: 1920,
    height: 1080,
    fullscreen: startFullscreen,
    backgroundColor: '#000000',
    opacity: 0,
    icon: path.join(__dirname, 'game', 'assets', 'icons', 'firedogHead.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      enableRemoteModule: false,
      nodeIntegration: false,
      backgroundThrottling: false
    }
  });

  //mainWindow.removeMenu()

  mainWindow.loadURL(url.format({
    pathname: path.join(__dirname, 'game', 'index.html'),
    protocol: 'file:',
    slashes: true
  }));

  if (!startFullscreen) {
    mainWindow.maximize();
  }

  const reveal = () => { if (mainWindow) mainWindow.setOpacity(1); };
  mainWindow.once('ready-to-show', reveal);
  setTimeout(reveal, 5000);

  mainWindow.on('closed', function () {
    mainWindow = null;
  });
}

ipcMain.on('quit-app', () => {
  app.quit();
});

ipcMain.on('set-window-mode', (_event, mode) => {
  writeWindowConfig({ windowMode: mode });
  if (!mainWindow) return;
  if (mode === 'fullscreen') {
    mainWindow.setFullScreen(true);
  } else if (mainWindow.isFullScreen()) {
    mainWindow.setFullScreen(false);
    mainWindow.maximize();
  }
});

app.on('ready', createWindow);

app.on('window-all-closed', function () {
  if (process.platform !== 'darwin') app.quit();
});

app.on('activate', function () {
  if (mainWindow === null) createWindow();
});

// to package
// for windows/linux
// npx electron-packager . Firedog --platform=win32,linux --arch=x64 --asar --icon=./game/assets/icons/firedogHeadIcon.ico --overwrite --out=dist
// for mac
// npx electron-packager . Firedog --platform=darwin --arch=arm64 --asar --icon=./game/assets/icons/firedogHeadIconMac.icns --overwrite --out=dist
