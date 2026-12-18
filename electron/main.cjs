const { app, BrowserWindow, ipcMain, shell } = require("electron");
const path = require("node:path");

const isDev = !app.isPackaged && Boolean(process.env.COSMOS_DEV_URL);
let mainWindow = null;
function createWindow() {
  const iconPath = path.join(__dirname, "..", "src-tauri", "icons", "icon.ico");
  const win = new BrowserWindow({
    width: 1380,
    height: 860,
    minWidth: 940,
    minHeight: 620,
    title: "COSMOS",
    icon: iconPath,
    frame: false,
    backgroundColor: "#080b10",
    show: false,
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      spellcheck: false,
    },
  });

  win.setMenuBarVisibility(false);

  win.once("ready-to-show", () => {
    win.show();
  });

  win.on("maximize", () => {
    win.webContents.send("cosmos:window:maximize-changed", true);
  });
  win.on("unmaximize", () => {
    win.webContents.send("cosmos:window:maximize-changed", false);
  });
  win.on("closed", () => {
    if (mainWindow === win) mainWindow = null;
  });

  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) {
      void shell.openExternal(url);
    }
    return { action: "deny" };
  });

  if (isDev) {
    void win.loadURL(process.env.COSMOS_DEV_URL);
  } else {
    void win.loadFile(path.join(__dirname, "..", "dist", "index.html"));
  }

  mainWindow = win;
}

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on("second-instance", () => {
    if (mainWindow?.isMinimized()) mainWindow.restore();
    mainWindow?.focus();
  });
  app.whenReady().then(() => {
    app.setAppUserModelId("com.cosmos.eda");

    ipcMain.handle("cosmos:window:minimize", (e) => {
      BrowserWindow.fromWebContents(e.sender)?.minimize();
    });

    ipcMain.handle("cosmos:window:toggleMaximize", (e) => {
      const win = BrowserWindow.fromWebContents(e.sender);
      if (!win) return false;
      if (win.isMaximized()) {
        win.unmaximize();
        return false;
      }
      win.maximize();
      return true;
    });

    ipcMain.handle("cosmos:window:isMaximized", (e) => {
      return BrowserWindow.fromWebContents(e.sender)?.isMaximized() ?? false;
    });

    ipcMain.handle("cosmos:window:close", (e) => {
      BrowserWindow.fromWebContents(e.sender)?.close();
    });

    createWindow();

    app.on("activate", () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow();
    });
  });

  app.on("window-all-closed", () => {
    if (process.platform !== "darwin") app.quit();
  });
}
