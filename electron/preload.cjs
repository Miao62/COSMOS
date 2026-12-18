const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("cosmosDesktop", {
  platform: process.platform,
  minimize: () => ipcRenderer.invoke("cosmos:window:minimize"),
  toggleMaximize: () => ipcRenderer.invoke("cosmos:window:toggleMaximize"),
  isMaximized: () => ipcRenderer.invoke("cosmos:window:isMaximized"),
  close: () => ipcRenderer.invoke("cosmos:window:close"),
  onMaximizeChange: (cb) => {
    const handler = (_event, maximized) => cb(Boolean(maximized));
    ipcRenderer.on("cosmos:window:maximize-changed", handler);
    return () =>
      ipcRenderer.removeListener("cosmos:window:maximize-changed", handler);
  },
});
