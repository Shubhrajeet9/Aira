// The few things ARIA's page may ask the program to do.
const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("ariaDesktop", {
  bar: true, // the page is its own title bar (shell.css)
  folders: () => ipcRenderer.send("aria:folders"), // open the music folders again after a restart
  listen: (langs) => ipcRenderer.invoke("aria:listen", langs), // one spoken request (voice.cjs)
  stopListening: () => ipcRenderer.send("aria:listen-stop"),
  google: (client) => ipcRenderer.invoke("aria:google", client), // sign in with the browser (google.cjs)
  open: () => ipcRenderer.send("aria:open"),
  resize: (phase) => ipcRenderer.send("aria:resize", phase),
  retry: () => ipcRenderer.send("aria:retry"),
  updates: {
    watch: (tell) => { ipcRenderer.on("aria:update", (_event, state) => tell(state)); ipcRenderer.send("aria:update", "state"); },
    check: () => ipcRenderer.send("aria:update", "check"),
    start: () => ipcRenderer.send("aria:update", "start"),
  },
});
