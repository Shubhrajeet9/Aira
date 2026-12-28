// ARIA for Windows: the ARIA site in its own program, plus the mini Walkman as
// a bare window (no title bar) that stays on the desktop when ARIA is closed.
const { app, BrowserWindow, dialog, Menu, ipcMain, screen, session, shell } = require("electron");
const fs = require("fs"), path = require("path");
const setup = require("./setup.cjs");

const home = process.env.ARIA_URL || "https://aira-three-wheat.vercel.app";
const origin = new URL(home).origin;
const preload = path.join(__dirname, "preload.cjs");
const smallest = { width: 260, height: 170 };
let main, mini, quitting = false;

if (process.env.ARIA_DATA) app.setPath("userData", process.env.ARIA_DATA); // tests keep out of your library
const settingUp = app.isPackaged && !setup.installed();
if (settingUp) app.setPath("userData", path.join(app.getPath("temp"), "aria-setup")); // apart from an ARIA that's open
app.setAppUserModelId("com.aria.desktop");
app.commandLine.appendSwitch("autoplay-policy", "no-user-gesture-required"); // the next song starts by itself

// Where the windows were last time.
const placesFile = () => path.join(app.getPath("userData"), "windows.json");
let places = {};
function place(name, usual) {
  const was = places[name];
  const seen = was && screen.getAllDisplays().some(({ workArea: a }) =>
    was.x < a.x + a.width - 60 && was.x + was.width > a.x + 60 && was.y >= a.y - 10 && was.y < a.y + a.height - 60);
  return seen ? was : usual;
}
function keepPlace(win, name) {
  let timer;
  const save = () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      if (win.isDestroyed() || win.isMinimized() || win.isMaximized() || win.isFullScreen()) return;
      places[name] = win.getBounds();
      fs.writeFile(placesFile(), JSON.stringify(places), () => {});
    }, 400);
  };
  win.on("move", save);
  win.on("resize", save);
}

function showMain() {
  if (!main || main.isDestroyed()) return openMain();
  if (main.isMinimized()) main.restore();
  main.show();
  main.focus();
}

function openMain() {
  main = new BrowserWindow({
    ...place("main", { width: 1280, height: 820 }), minWidth: 380, minHeight: 540,
    title: "ARIA", icon: path.join(__dirname, "icon.ico"), backgroundColor: "#0b0a0d", autoHideMenuBar: true,
    // No title bar: the page runs to the top, with Windows' own buttons over it.
    titleBarStyle: "hidden", titleBarOverlay: { color: "#00000000", symbolColor: "#ffffff", height: 64 },
    // Music and the Walkman keep running while this window is hidden.
    webPreferences: { preload, backgroundThrottling: false, contextIsolation: true, sandbox: true, nodeIntegration: false },
  });
  keepPlace(main, "main");
  main.loadURL(home);

  main.webContents.setWindowOpenHandler(({ url, frameName }) => {
    if (frameName === "aria-mini" && url === "about:blank") {
      const { workArea: a } = screen.getPrimaryDisplay(), width = 460, height = 300;
      return { action: "allow", overrideBrowserWindowOptions: {
        ...place("mini", { x: a.x + a.width - width - 20, y: a.y + a.height - height - 20, width, height }),
        minWidth: smallest.width, minHeight: smallest.height,
        title: "ARIA Walkman", icon: path.join(__dirname, "icon.ico"),
        frame: false, transparent: true, backgroundColor: "#00000000", hasShadow: false,
        alwaysOnTop: true, resizable: false, maximizable: false, fullscreenable: false, minimizable: true,
        webPreferences: { preload, backgroundThrottling: false, contextIsolation: true, sandbox: true, nodeIntegration: false },
      } };
    }
    if (/^https?:/.test(url)) shell.openExternal(url);
    return { action: "deny" };
  });
  main.webContents.on("did-create-window", (win) => {
    mini = win;
    win.setAlwaysOnTop(true, "floating");
    keepPlace(win, "mini");
    win.on("closed", () => {
      mini = null;
      // Nothing left on the desktop: stop, rather than play on with no controls.
      if (!quitting && main && !main.isDestroyed() && !main.isVisible()) app.quit();
    });
  });
  // Other sites open in the browser, never in ARIA's window.
  main.webContents.on("will-navigate", (event, url) => {
    if (new URL(url).origin === origin) return;
    event.preventDefault();
    if (/^https?:/.test(url)) shell.openExternal(url);
  });
  // The Walkman is drawn by ARIA's page, so it can't outlive a reload.
  main.webContents.on("did-start-navigation", (details) => {
    if (details.isMainFrame && !details.isSameDocument) mini?.close();
  });
  main.webContents.on("did-fail-load", (_e, code, _text, url, top) => {
    if (top && code !== -3) main.loadFile(path.join(__dirname, "offline.html"));
  });

  for (const end of ["query-session-end", "session-end"]) main.on(end, () => (quitting = true)); // Windows is shutting down
  // Closing ARIA leaves the Walkman on the desktop, playing.
  main.on("close", async (event) => {
    if (quitting) return;
    event.preventDefault();
    if (!mini) await main.webContents.executeJavaScript("window.openMiniWalkman?.()", true).catch(() => {});
    if (mini) main.hide();
    else app.quit(); // no Walkman to leave behind: offline, or still loading
  });
}

const ours = (event) => event.senderFrame && (event.senderFrame.url === "about:blank" || new URL(event.senderFrame.url).origin === origin);
ipcMain.on("aria:open", (event) => {
  if (!ours(event)) return;
  showMain(); // first, or closing the Walkman would end the program
  mini?.close();
});
// Reading a folder again needs a click, unless the program itself asks.
ipcMain.on("aria:folders", (event) => { if (ours(event)) main?.webContents.executeJavaScript("window.openMusicFolders?.()", true).catch(() => {}); });
const voice = require("./voice.cjs");
ipcMain.handle("aria:listen", (event, langs) => {
  if (!ours(event) || !main || main.isDestroyed()) return { error: "aborted" };
  const b = main.getBounds(); // the listening window opens over the middle of ARIA
  return voice.listen({ langs, at: { x: Math.round(b.x + b.width / 2 - 200), y: Math.round(b.y + b.height / 2 - 165) } })
    .finally(() => { if (main && !main.isDestroyed() && main.isVisible()) main.focus(); });
});
ipcMain.on("aria:listen-stop", (event) => { if (ours(event)) voice.stop(); });
const google = require("./google.cjs");
ipcMain.handle("aria:google", async (event, client) => {
  if (!ours(event)) return { error: "failed" };
  const answer = await google.signIn({ client: String(client), open: (url) => shell.openExternal(url) });
  if (answer.token) showMain();
  return answer;
});
ipcMain.on("aria:retry", () => main?.loadURL(home));
const update = require("./update.cjs")((state) => { if (main && !main.isDestroyed()) main.webContents.send("aria:update", state); }, () => app.quit());
ipcMain.on("aria:update", (event, ask) => { if (ours(event) && ["state", "check", "start"].includes(ask)) update[ask](); });
// A window without a frame can't be resized by its edges, so the Walkman's
// corner does it: the pointer's place on the screen sets the size.
let grip = null;
ipcMain.on("aria:resize", (event, phase) => {
  if (!mini || !ours(event)) return;
  const at = screen.getCursorScreenPoint();
  if (phase === "start") grip = { at, was: mini.getBounds() };
  else if (phase === "end") grip = null;
  else if (grip) {
    const { was } = grip, area = screen.getDisplayMatching(was).workArea;
    mini.setBounds({ x: was.x, y: was.y,
      width: Math.max(smallest.width, Math.min(area.width, was.width + at.x - grip.at.x)),
      height: Math.max(smallest.height, Math.min(area.height, was.height + at.y - grip.at.y)) });
  }
});

const uninstall = async () => { if (await setup.askUninstall()) app.quit(); else if (!main) app.quit(); };

if (!app.requestSingleInstanceLock()) app.quit();
else if (settingUp) app.whenReady().then(() => { Menu.setApplicationMenu(null); setup.openSetup(process.argv.includes("--update")); });
else {
  // Started again: bring ARIA back, or uninstall it if Windows asked for that.
  app.on("second-instance", (_event, args) => (args.includes("--uninstall") ? uninstall() : showMain()));
  app.on("before-quit", () => (quitting = true));
  app.on("window-all-closed", () => app.quit());
  app.whenReady().then(() => {
    try { places = JSON.parse(fs.readFileSync(placesFile(), "utf8")); } catch {}
    Menu.setApplicationMenu(null);
    if (process.argv.includes("--uninstall")) return uninstall();
    // Only what ARIA uses.
    // Folders are the ones you pick in Windows' own window, and only for reading.
    const fine = (permission, details) => ["fullscreen", "screen-wake-lock", "speaker-selection"].includes(permission) ||
      (permission === "fileSystem" && details?.fileAccessType !== "writable");
    session.defaultSession.setPermissionRequestHandler((_web, permission, answer, details) => answer(fine(permission, details)));
    // Whole drives' system folders, and Downloads or Documents themselves, are kept private.
    session.defaultSession.on("file-system-access-restricted", async (_event, { isDirectory }, answer) => {
      if (!isDirectory) return answer("deny");
      const { response } = await dialog.showMessageBox(main, { type: "info", title: "ARIA", message: "ARIA can't use this whole folder",
        detail: "It holds private or system files. Choose a folder inside it, such as one with only music.", buttons: ["Choose another", "Cancel"], cancelId: 1 });
      answer(response === 0 ? "tryAgain" : "deny");
    });
    openMain();
    if (app.isPackaged) update.watch();
  });
}
