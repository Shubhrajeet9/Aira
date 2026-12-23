// The few things ARIA's page may ask the program to do.
const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("ariaDesktop", {
  bar: true, // the page is its own title bar (shell.css)
  open: () => ipcRenderer.send("aria:open"),
  resize: (phase) => ipcRenderer.send("aria:resize", phase),
  retry: () => ipcRenderer.send("aria:retry"),
  updates: {
    watch: (tell) => { ipcRenderer.on("aria:update", (_event, state) => tell(state)); ipcRenderer.send("aria:update", "state"); },
    check: () => ipcRenderer.send("aria:update", "check"),
    start: () => ipcRenderer.send("aria:update", "start"),
  },
});
