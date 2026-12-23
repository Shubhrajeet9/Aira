const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("setup", {
  install: () => ipcRenderer.invoke("setup:install"),
  open: () => ipcRenderer.send("setup:open"),
  progress: (tell) => ipcRenderer.on("setup:progress", (_event, part) => tell(part)),
});
