// The few things ARIA's page may ask the program to do.
const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("ariaDesktop", {
  open: () => ipcRenderer.send("aria:open"),
  resize: (phase) => ipcRenderer.send("aria:resize", phase),
  retry: () => ipcRenderer.send("aria:retry"),
});
